import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from './db';
import { accounts, transactions, valuations, type Account } from './db/schema';

export type AccountWithBalance = Account & {
	/** Solde comptable : solde initial + toutes les transactions */
	balance: number;
	/** Dernière valorisation connue (épargne salariale), sinon null */
	valuation: { date: string; value: number } | null;
	/** Valeur à afficher : dernière valorisation + versements depuis, sinon le solde */
	value: number;
	transactionCount: number;
};

export function listAccounts(opts: { includeArchived?: boolean } = {}): AccountWithBalance[] {
	const rows = db
		.select({
			account: accounts,
			total: sql<number>`coalesce(sum(${transactions.amount}), 0)`,
			count: sql<number>`count(${transactions.id})`
		})
		.from(accounts)
		.leftJoin(transactions, eq(transactions.accountId, accounts.id))
		.where(opts.includeArchived ? undefined : eq(accounts.archived, false))
		.groupBy(accounts.id)
		.orderBy(asc(accounts.archived), asc(accounts.sortOrder), asc(accounts.name))
		.all();

	// Dernière valorisation de chaque compte
	const latest = db
		.select({ accountId: valuations.accountId, date: valuations.date, value: valuations.value })
		.from(valuations)
		.where(
			sql`${valuations.date} = (select max(v2.date) from valuations v2 where v2.account_id = ${valuations.accountId})`
		)
		.all();
	const byAccount = new Map(latest.map((v) => [v.accountId, { date: v.date, value: v.value }]));

	return rows.map(({ account, total, count }) => {
		const balance = account.initialBalance + total;
		const valuation = byAccount.get(account.id) ?? null;
		// Valeur estimée : dernière valorisation + versements (ou retraits) faits depuis
		const value = valuation ? valuation.value + (balance - balanceOn(account, valuation.date)) : balance;
		return { ...account, balance, valuation, value, transactionCount: count };
	});
}

/** Solde comptable d'un compte à la fin d'une journée. */
export function balanceOn(account: Pick<Account, 'id' | 'initialBalance'>, date: string) {
	const sum = db
		.select({ s: sql<number>`coalesce(sum(${transactions.amount}), 0)` })
		.from(transactions)
		.where(and(eq(transactions.accountId, account.id), sql`${transactions.date} <= ${date}`))
		.get()!.s;
	return account.initialBalance + sum;
}

export const getAccount = (id: number) => db.select().from(accounts).where(eq(accounts.id, id)).get();

export const listValuations = (accountId: number) =>
	db.select().from(valuations).where(eq(valuations.accountId, accountId)).orderBy(desc(valuations.date)).all();

export function saveValuation(accountId: number, date: string, value: number) {
	db.insert(valuations)
		.values({ accountId, date, value })
		.onConflictDoUpdate({ target: [valuations.accountId, valuations.date], set: { value } })
		.run();
}

export const deleteValuation = (accountId: number, id: number) =>
	db.delete(valuations).where(and(eq(valuations.id, id), eq(valuations.accountId, accountId))).run();

export function transactionCount(accountId: number) {
	return db
		.select({ n: sql<number>`count(*)` })
		.from(transactions)
		.where(eq(transactions.accountId, accountId))
		.get()!.n;
}
