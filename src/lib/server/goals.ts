// Objectifs d'épargne en enveloppes : un compte (livret…) peut porter plusieurs
// objectifs ; chacun a sa part du solde (somme de ses mouvements). Ce qui n'est
// affecté à aucun objectif reste « libre ». On ne peut pas affecter plus que le
// solde libre ; si un retrait fait passer le solde sous le total affecté, une
// alerte demande de reprendre la différence sur un objectif.
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { currentMonth, shiftMonth, todayISO } from '#lib/format.ts';
import { listAccounts, type AccountWithBalance } from './accounts.ts';
import { db } from './db/index.ts';
import { goalMoves, goals, type Goal } from './db/schema.ts';

export type GoalStatus = 'atteint' | 'avance' | 'en_route' | 'retard' | 'echu' | 'sans_date';

export type GoalView = Goal & {
	saved: number;
	/** 0 à 1 */
	progress: number;
	status: GoalStatus;
	/** Montant à mettre de côté chaque mois pour tenir la date (null sans date ou si atteint) */
	neededMonthly: number | null;
	/** Écart avec le rythme régulier depuis la création (positif = en retard) */
	behind: number;
	monthsLeft: number | null;
	account: { id: number; name: string; color: string; type: string; balance: number };
};

/** Nombre de mois du mois courant (inclus) au mois visé (inclus). */
function monthsUntil(target: string, from = currentMonth()) {
	const [ty, tm] = target.split('-').map(Number);
	const [fy, fm] = from.split('-').map(Number);
	return (ty - fy) * 12 + (tm - fm) + 1;
}

const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

function evaluate(g: Goal, saved: number) {
	const progress = g.target > 0 ? Math.min(1, Math.max(0, saved / g.target)) : 1;
	if (saved >= g.target) return { progress, status: 'atteint' as const, neededMonthly: null, behind: 0, monthsLeft: null };
	if (!g.targetDate) return { progress, status: 'sans_date' as const, neededMonthly: null, behind: 0, monthsLeft: null };

	const monthsLeft = monthsUntil(g.targetDate.slice(0, 7));
	const today = todayISO();
	if (today > g.targetDate) return { progress, status: 'echu' as const, neededMonthly: g.target - saved, behind: g.target - saved, monthsLeft: 0 };

	const neededMonthly = Math.ceil((g.target - saved) / Math.max(1, monthsLeft));
	// Rythme régulier de la création à la date visée : où en serait-on aujourd'hui ?
	const start = g.createdAt.slice(0, 10);
	const total = Math.max(1, days(start, g.targetDate));
	const expected = Math.round((g.target * Math.min(total, Math.max(0, days(start, today)))) / total);
	const behind = expected - saved;
	// Tolérance : 5 % de l'objectif (un mois de décalage ne doit pas alarmer)
	const status = behind <= 0 ? 'avance' : behind <= g.target * 0.05 ? 'en_route' : 'retard';
	return { progress, status: status as GoalStatus, neededMonthly, behind: Math.max(0, behind), monthsLeft };
}

function savedByGoal(ids: number[]) {
	if (!ids.length) return new Map<number, number>();
	return new Map(
		db
			.select({ id: goalMoves.goalId, s: sql<number>`coalesce(sum(${goalMoves.amount}), 0)` })
			.from(goalMoves)
			.where(inArray(goalMoves.goalId, ids))
			.groupBy(goalMoves.goalId)
			.all()
			.map((r) => [r.id, r.s])
	);
}

export function listGoals(opts: { includeArchived?: boolean; accounts?: AccountWithBalance[] } = {}): GoalView[] {
	const accounts = new Map((opts.accounts ?? listAccounts({ includeArchived: true })).map((a) => [a.id, a]));
	const rows = db
		.select()
		.from(goals)
		.where(opts.includeArchived ? undefined : eq(goals.archived, false))
		.orderBy(asc(goals.targetDate), asc(goals.id))
		.all();
	const saved = savedByGoal(rows.map((g) => g.id));
	return rows
		.filter((g) => accounts.has(g.accountId))
		.map((g) => {
			const a = accounts.get(g.accountId)!;
			const s = saved.get(g.id) ?? 0;
			return { ...g, saved: s, ...evaluate(g, s), account: { id: a.id, name: a.name, color: a.color, type: a.type, balance: a.value } };
		});
}

export const getGoal = (id: number) => listGoals({ includeArchived: true }).find((g) => g.id === id) ?? null;

/** Par compte : solde, total affecté aux objectifs actifs, part libre (négative = trop affecté). */
export function envelopes(accounts = listAccounts({ includeArchived: true })) {
	const active = listGoals({ accounts });
	const byAccount = new Map<number, { balance: number; allocated: number; free: number; goals: GoalView[] }>();
	// Valeur du compte (dernière valorisation pour l'épargne salariale), jamais négative pour les enveloppes
	for (const a of accounts) byAccount.set(a.id, { balance: a.value, allocated: 0, free: Math.max(0, a.value), goals: [] });
	for (const g of active) {
		const e = byAccount.get(g.accountId)!;
		e.allocated += g.saved;
		e.free -= g.saved;
		e.goals.push(g);
	}
	return byAccount;
}

export class GoalError extends Error {}

/** Affecte (+) ou retire (−) un montant d'un objectif, dans la limite du solde libre ou de l'enveloppe. */
export function moveGoal(goalId: number, amount: number, note = '', date = todayISO()) {
	const g = getGoal(goalId);
	if (!g) throw new GoalError('Objectif introuvable.');
	if (!amount) throw new GoalError('Indique un montant.');
	if (amount > 0) {
		const free = envelopes().get(g.accountId)!.free;
		if (amount > free) throw new GoalError(free > 0 ? `Il ne reste que ${(free / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} non affectés sur ${g.account.name}.` : `Tout le solde de ${g.account.name} est déjà affecté.`);
	} else if (-amount > g.saved) {
		throw new GoalError('On ne peut pas retirer plus que le montant de l’enveloppe.');
	}
	db.insert(goalMoves).values({ goalId, amount, note: note.slice(0, 200), date }).run();
}

export const goalHistory = (goalId: number) =>
	db
		.select()
		.from(goalMoves)
		.where(and(eq(goalMoves.goalId, goalId), sql`${goalMoves.amount} <> 0`))
		.orderBy(sql`${goalMoves.date} desc`, sql`${goalMoves.id} desc`)
		.all();

/**
 * Versements mensuels automatiques : pour chaque objectif qui en a un, un
 * mouvement par mois depuis sa création, dans la limite du solde libre et de ce
 * qu'il reste à atteindre. Un mois sans solde libre est noté (montant 0) pour ne
 * pas être rattrapé plus tard. Appelée au démarrage, toutes les heures et à
 * l'affichage des pages concernées ; sans effet si tout est à jour.
 */
export function runAutoMoves() {
	const list = listGoals().filter((g) => g.monthly > 0);
	if (!list.length) return 0;
	const now = currentMonth();
	const done = new Map<number, string>();
	for (const r of db
		.select({ id: goalMoves.goalId, m: sql<string>`max(${goalMoves.autoMonth})` })
		.from(goalMoves)
		.where(isNotNull(goalMoves.autoMonth))
		.groupBy(goalMoves.goalId)
		.all())
		done.set(r.id, r.m);

	let count = 0;
	for (const g of list) {
		const created = g.createdAt.slice(0, 7);
		for (let m = done.has(g.id) ? shiftMonth(done.get(g.id)!, 1) : created; m <= now; m = shiftMonth(m, 1)) {
			const fresh = getGoal(g.id)!;
			const free = envelopes().get(g.accountId)!.free;
			const amount = Math.max(0, Math.min(g.monthly, fresh.target - fresh.saved, free));
			const date = m === created ? g.createdAt.slice(0, 10) : `${m}-01`;
			db.insert(goalMoves)
				.values({ goalId: g.id, amount, date, autoMonth: m, note: amount ? 'Versement mensuel' : fresh.saved >= fresh.target ? 'Versement mensuel : objectif atteint' : 'Versement mensuel : pas de solde libre' })
				.onConflictDoNothing()
				.run();
			if (amount) count++;
		}
	}
	return count;
}
