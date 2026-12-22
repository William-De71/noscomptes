// Alertes : calculées à la demande à partir des données (rien n'est stocké sauf
// les alertes masquées). Chaque alerte a une clé qui inclut ce qui la rend
// nouvelle (le mois, le montant…) : masquée, elle revient si la situation change.
import { eq } from 'drizzle-orm';
import { BUDGET_ACCOUNT_TYPES, SAVINGS_ACCOUNT_TYPES } from '#lib/constants.ts';
import { currentMonth, formatDate, formatMoney, formatMonth, todayISO } from '#lib/format.ts';
import { listAccounts } from './accounts.ts';
import { monthBudget } from './budget.ts';
import { db } from './db/index.ts';
import { settings } from './db/schema.ts';
import { envelopes, runAutoMoves } from './goals.ts';
import { listRecurring, monthSchedule } from './recurring.ts';

export type AlertLevel = 'critique' | 'attention' | 'info' | 'bravo';
export type Alert = {
	key: string;
	level: AlertLevel;
	/** Nom d'icône (voir la page Alertes) */
	kind: 'solde' | 'prevision' | 'echeance' | 'budget' | 'objectif' | 'plafond' | 'deblocage';
	title: string;
	detail: string;
	href: string;
	/** Une alerte critique ne se masque pas : elle disparaît quand la situation est réglée */
	dismissible: boolean;
};

const DISMISSED = 'alerts_dismissed';
const ORDER: Record<AlertLevel, number> = { critique: 0, attention: 1, info: 2, bravo: 3 };

function dismissed(): Record<string, string> {
	const row = db.select().from(settings).where(eq(settings.key, DISMISSED)).get();
	try {
		return row ? JSON.parse(row.value) : {};
	} catch {
		return {};
	}
}

function saveDismissed(map: Record<string, string>) {
	const value = JSON.stringify(map);
	db.insert(settings).values({ key: DISMISSED, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();
}

export function dismissAlert(key: string) {
	const map = dismissed();
	map[key.slice(0, 200)] = todayISO();
	// Oublie les clés masquées depuis plus d'un an
	const limit = `${Number(todayISO().slice(0, 4)) - 1}${todayISO().slice(4)}`;
	for (const [k, d] of Object.entries(map)) if (d < limit) delete map[k];
	saveDismissed(map);
}

export const restoreAlerts = () => saveDismissed({});

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function computeAlerts(opts: { includeDismissed?: boolean } = {}) {
	runAutoMoves();
	const month = currentMonth();
	const today = todayISO();
	const accounts = listAccounts();
	const alerts: Alert[] = [];
	const add = (a: Omit<Alert, 'dismissible'> & { dismissible?: boolean }) => alerts.push({ dismissible: true, ...a });

	// 1. Soldes : découvert, seuil choisi par compte
	for (const a of accounts) {
		const daily = !SAVINGS_ACCOUNT_TYPES.includes(a.type);
		if (daily && a.balance < 0)
			add({ key: `decouvert:${a.id}`, level: 'critique', kind: 'solde', title: `${a.name} est à découvert`, detail: `Solde : ${formatMoney(a.balance)}.`, href: `/transactions?compte=${a.id}`, dismissible: false });
		else if (a.lowBalance != null && a.balance < a.lowBalance)
			add({ key: `seuil:${a.id}:${month}`, level: 'attention', kind: 'solde', title: `${a.name} sous ton seuil d’alerte`, detail: `Solde ${formatMoney(a.balance)}, seuil ${formatMoney(a.lowBalance)}.`, href: `/transactions?compte=${a.id}` });
	}

	// 2. Échéances : en retard, et solde prévu après les échéances restantes du mois
	if (listRecurring().length) {
		const schedule = monthSchedule(month);
		const late = schedule.items.filter((i) => i.status === 'retard');
		if (late.length)
			add({
				key: `retard:${month}:${late.map((i) => i.id).join('-')}`,
				level: 'attention',
				kind: 'echeance',
				title: `${plural(late.length, 'échéance')} en retard`,
				detail: late.slice(0, 3).map((i) => `${i.name} (${formatMoney(i.amount)}, le ${formatDate(i.date)})`).join(', ') + (late.length > 3 ? '…' : '') + '.',
				href: '/echeances'
			});
		const pending = schedule.items.filter((i) => !i.tx && !i.match);
		for (const a of accounts.filter((x) => BUDGET_ACCOUNT_TYPES.includes(x.type) || x.inBudget)) {
			if (a.balance < 0) continue; // déjà signalé
			const flow = pending
				.filter((i) => i.accountId === a.id || (i.kind === 'virement' && i.toAccountId === a.id))
				.reduce((s, i) => s + (i.kind === 'revenu' || (i.kind === 'virement' && i.toAccountId === a.id) ? i.amount : -i.amount), 0);
			const projected = a.balance + flow;
			const floor = Math.max(0, a.lowBalance ?? 0);
			if (flow < 0 && projected < floor)
				add({
					key: `prevision:${a.id}:${month}:${Math.round(projected / 1000)}`,
					level: projected < 0 ? 'critique' : 'attention',
					kind: 'prevision',
					title: projected < 0 ? `${a.name} risque le découvert ce mois-ci` : `${a.name} passera sous ton seuil ce mois-ci`,
					detail: `Après les échéances restantes de ${formatMonth(month)} : ${formatMoney(projected)} prévus (${formatMoney(flow)}).`,
					href: '/echeances',
					dismissible: projected >= 0
				});
		}
	}

	// 3. Budget du mois : catégories dépassées
	const b = monthBudget(month);
	if (b.hasBudgetAccounts) {
		const over = b.groups
			.filter((g) => g.group === 'depense' || g.group === 'frais_fixe' || g.group === 'credit')
			.flatMap((g) => g.lines)
			.filter((l) => !l.isAccount && l.planned > 0 && l.actual > l.planned)
			.sort((x, y) => y.actual - y.planned - (x.actual - x.planned));
		for (const l of over)
			add({
				key: `budget:${l.key}:${month}`,
				level: l.actual > l.planned * 1.2 ? 'attention' : 'info',
				kind: 'budget',
				title: `Budget ${l.name} dépassé`,
				detail: `${formatMoney(l.actual)} dépensés pour ${formatMoney(l.planned)} prévus (+${formatMoney(l.actual - l.planned)}).`,
				href: l.href
			});
	}

	// 4. Objectifs d'épargne
	const env = envelopes(listAccounts({ includeArchived: true }));
	for (const [id, e] of env) {
		if (!e.goals.length) continue;
		const name = e.goals[0].account.name;
		if (e.free < 0)
			add({
				key: `surallocation:${id}`,
				level: 'critique',
				kind: 'objectif',
				title: `Objectifs de ${name} : solde insuffisant`,
				detail: `${formatMoney(e.allocated)} affectés pour ${formatMoney(Math.max(0, e.balance))} sur le compte : retire ${formatMoney(-e.free)} d’un objectif.`,
				href: '/objectifs',
				dismissible: false
			});
		for (const g of e.goals) {
			const href = `/objectifs/${g.id}`;
			if (g.status === 'atteint')
				add({ key: `atteint:${g.id}:${g.target}`, level: 'bravo', kind: 'objectif', title: `Objectif « ${g.name} » atteint 🎉`, detail: `${formatMoney(g.saved)} mis de côté sur ${name}.`, href });
			else if (g.status === 'echu')
				add({ key: `echu:${g.id}:${g.targetDate}`, level: 'attention', kind: 'objectif', title: `Objectif « ${g.name} » : date dépassée`, detail: `Il manque ${formatMoney(g.target - g.saved)} (prévu le ${formatDate(g.targetDate!)}). Repousse la date ou complète l’enveloppe.`, href });
			else if (g.status === 'retard')
				add({ key: `objectif:${g.id}:${month}`, level: 'attention', kind: 'objectif', title: `Objectif « ${g.name} » en retard`, detail: `${formatMoney(g.behind)} de retard sur un rythme régulier : mets ${formatMoney(g.neededMonthly!)} de côté par mois pour tenir le ${formatDate(g.targetDate!)}.`, href });
		}
	}

	// 5. Livrets au plafond, épargne salariale bientôt disponible
	for (const a of accounts) {
		if (a.type === 'livret' && a.ceiling && a.balance >= a.ceiling)
			add({ key: `plafond:${a.id}:${a.ceiling}`, level: 'info', kind: 'plafond', title: `${a.name} a atteint son plafond`, detail: `${formatMoney(a.balance)} pour un plafond de ${formatMoney(a.ceiling)} : les versements suivants n’y rapporteront plus.`, href: `/epargne/${a.id}` });
		if (a.type === 'epargne_salariale' && a.value > 0 && a.unlockDate && a.unlockDate >= today) {
			const days = (Date.parse(a.unlockDate) - Date.parse(today)) / 86_400_000;
			if (days <= 60)
				add({ key: `deblocage:${a.id}:${a.unlockDate}`, level: 'info', kind: 'deblocage', title: `${a.name} bientôt disponible`, detail: `Disponible le ${formatDate(a.unlockDate)} (${formatMoney(a.value)}).`, href: `/epargne/${a.id}` });
		}
	}

	const hidden = dismissed();
	const visible = alerts.filter((a) => !a.dismissible || !(a.key in hidden));
	const sort = (l: Alert[]) => l.sort((x, y) => ORDER[x.level] - ORDER[y.level]);
	return {
		alerts: sort(visible),
		hidden: opts.includeDismissed ? sort(alerts.filter((a) => a.dismissible && a.key in hidden)) : [],
		hiddenCount: alerts.length - visible.length
	};
}

/** Nombre d'alertes à traiter (hors informations), pour le badge du menu. */
export const alertCount = () => computeAlerts().alerts.filter((a) => a.level === 'critique' || a.level === 'attention').length;
