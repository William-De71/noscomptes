// Épargne : livrets et épargne salariale. Historique mois par mois des soldes
// (versements cumulés) et de la valeur estimée (dernière valorisation + versements
// faits depuis), et chiffres de l'année pour chaque compte.
import { and, eq, inArray, like, sql } from 'drizzle-orm';
import { SAVINGS_ACCOUNT_TYPES } from '#lib/constants.ts';
import { currentMonth, shiftMonth } from '#lib/format.ts';
import { db } from './db/index.ts';
import { categories, transactions, valuations } from './db/schema.ts';
import { balanceOn, listAccounts, type AccountWithBalance } from './accounts.ts';

const monthEnd = (month: string) => {
	const [y, m] = month.split('-').map(Number);
	return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

/**
 * Pour chaque compte : solde et valeur estimée à la fin de chaque mois,
 * du premier mois suivi au mois en cours.
 */
export function monthlyHistory(list: AccountWithBalance[]) {
	if (list.length === 0) return { months: [] as string[], byAccount: new Map<number, { balance: number[]; value: (number | null)[] }>() };
	const ids = list.map((a) => a.id);

	const sums = db
		.select({ accountId: transactions.accountId, month: sql<string>`substr(${transactions.date}, 1, 7)`, total: sql<number>`sum(${transactions.amount})` })
		.from(transactions)
		.where(inArray(transactions.accountId, ids))
		.groupBy(transactions.accountId, sql`substr(${transactions.date}, 1, 7)`)
		.all();
	const vals = db.select().from(valuations).where(inArray(valuations.accountId, ids)).orderBy(valuations.date).all();

	const firsts = [...sums.map((s) => s.month), ...list.map((a) => a.initialDate.slice(0, 7)), ...vals.map((v) => v.date.slice(0, 7))];
	const now = currentMonth();
	const months: string[] = [];
	for (let m = firsts.reduce((a, b) => (b < a ? b : a), now); m <= now; m = shiftMonth(m, 1)) months.push(m);

	const byAccount = new Map<number, { balance: number[]; value: (number | null)[] }>();
	for (const a of list) {
		const perMonth = new Map(sums.filter((s) => s.accountId === a.id).map((s) => [s.month, s.total]));
		// Solde comptable à la date de chaque valorisation, pour y ajouter les versements suivants
		const accVals = vals.filter((v) => v.accountId === a.id).map((v) => ({ ...v, balanceThen: balanceOn(a, v.date) }));
		let running = 0;
		const balance: number[] = [];
		const value: (number | null)[] = [];
		for (const m of months) {
			running += perMonth.get(m) ?? 0;
			const b = (a.initialDate.slice(0, 7) <= m ? a.initialBalance : 0) + running;
			balance.push(b);
			const v = accVals.findLast((x) => x.date <= monthEnd(m));
			value.push(v ? v.value + (b - v.balanceThen) : a.type === 'epargne_salariale' && accVals.length ? null : b);
		}
		byAccount.set(a.id, { balance, value });
	}
	return { months, byAccount };
}

/** Chiffres de l'année en cours pour un compte d'épargne. */
function yearFigures(accountId: number, year: string) {
	const rows = db
		.select({ amount: transactions.amount, transferId: transactions.transferId, group: categories.group })
		.from(transactions)
		.leftJoin(categories, eq(categories.id, transactions.categoryId))
		.where(and(eq(transactions.accountId, accountId), like(transactions.date, `${year}-%`)))
		.all();
	// Intérêts, intéressement, abondement… : opérations classées dans le groupe Épargne
	const isIncome = (r: (typeof rows)[number]) => !r.transferId && r.group === 'epargne';
	return {
		/** Versements nets : tous les mouvements (virements, versements importés…) moins les retraits, hors intérêts et primes */
		deposits: rows.filter((r) => !isIncome(r)).reduce((s, r) => s + r.amount, 0),
		income: rows.filter(isIncome).reduce((s, r) => s + r.amount, 0)
	};
}

export function savingsOverview() {
	const list = listAccounts().filter((a) => SAVINGS_ACCOUNT_TYPES.includes(a.type));
	const year = currentMonth().slice(0, 4);
	const history = monthlyHistory(list);
	const total = history.months.map((_, i) =>
		list.reduce((s, a) => {
			const h = history.byAccount.get(a.id)!;
			return s + (h.value[i] ?? h.balance[i]);
		}, 0)
	);

	return {
		year,
		months: history.months,
		total,
		accounts: list.map((a) => ({
			id: a.id,
			name: a.name,
			type: a.type,
			color: a.color,
			owner: a.owner,
			institution: a.institution,
			balance: a.balance,
			value: a.value,
			valuation: a.valuation,
			interestRate: a.interestRate,
			ceiling: a.ceiling,
			unlockDate: a.unlockDate,
			...yearFigures(a.id, year)
		}))
	};
}

/** Détail d'un compte d'épargne : historique, valorisations, derniers mouvements. */
export function savingsAccount(id: number) {
	const account = listAccounts({ includeArchived: true }).find((a) => a.id === id);
	if (!account) return null;
	const history = monthlyHistory([account]);
	const h = history.byAccount.get(id)!;
	const recent = db
		.select({ id: transactions.id, date: transactions.date, amount: transactions.amount, label: transactions.label, transferId: transactions.transferId, category: categories.name })
		.from(transactions)
		.leftJoin(categories, eq(categories.id, transactions.categoryId))
		.where(eq(transactions.accountId, id))
		.orderBy(sql`${transactions.date} desc`, sql`${transactions.id} desc`)
		.limit(8)
		.all();
	return {
		account,
		months: history.months,
		balance: h.balance,
		value: h.value,
		hasValuations: account.valuation !== null,
		recent,
		...yearFigures(id, currentMonth().slice(0, 4))
	};
}
