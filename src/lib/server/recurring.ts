// Échéances récurrentes : frais fixes, crédits, revenus réguliers et
// virements d'épargne. Chaque mois, une échéance due est « payée » dès qu'une
// transaction lui est liée (recurring_id) : soit créée par le bouton « Payé »,
// soit une transaction existante (saisie ou importée) qu'on lui associe.
import { and, asc, eq, inArray, isNull, like, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { FREQUENCY_MONTHS, type Frequency, type RecurringKind } from '#lib/constants.ts';
import { todayISO } from '#lib/format.ts';
import { db } from './db/index.ts';
import { accounts, categories, recurring, transactions } from './db/schema.ts';
import { createTransaction } from './transactions.ts';

const toAccount = alias(accounts, 'to_account');

const monthIndex = (month: string) => {
	const [y, m] = month.split('-').map(Number);
	return y * 12 + (m - 1);
};

/** L'échéance tombe-t-elle ce mois-ci ? */
export function isDue(
	r: { startMonth: string; endMonth: string | null; frequency: Frequency; active: boolean },
	month: string
) {
	if (!r.active || month < r.startMonth || (r.endMonth && month > r.endMonth)) return false;
	return (monthIndex(month) - monthIndex(r.startMonth)) % FREQUENCY_MONTHS[r.frequency] === 0;
}

/** Date d'échéance dans le mois (le 31 devient le dernier jour du mois). */
export function dueDate(day: number, month: string) {
	const [y, m] = month.split('-').map(Number);
	const last = new Date(y, m, 0).getDate();
	return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

/** Montant signé de la transaction attendue sur le compte de départ. */
const signedAmount = (kind: RecurringKind, amount: number) => (kind === 'revenu' ? amount : -amount);

export function listRecurring() {
	return db
		.select({
			id: recurring.id,
			name: recurring.name,
			kind: recurring.kind,
			amount: recurring.amount,
			dayOfMonth: recurring.dayOfMonth,
			frequency: recurring.frequency,
			startMonth: recurring.startMonth,
			endMonth: recurring.endMonth,
			active: recurring.active,
			accountId: recurring.accountId,
			toAccountId: recurring.toAccountId,
			categoryId: recurring.categoryId,
			accountName: accounts.name,
			accountInBudget: accounts.inBudget,
			toAccountName: toAccount.name,
			toAccountInBudget: toAccount.inBudget,
			category: { name: categories.name, group: categories.group, icon: categories.icon, color: categories.color }
		})
		.from(recurring)
		.innerJoin(accounts, eq(accounts.id, recurring.accountId))
		.leftJoin(toAccount, eq(toAccount.id, recurring.toAccountId))
		.leftJoin(categories, eq(categories.id, recurring.categoryId))
		.all()
		.sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.name.localeCompare(b.name, 'fr'));
}

export type RecurringRow = ReturnType<typeof listRecurring>[number];

export const getRecurring = (id: number) => db.select().from(recurring).where(eq(recurring.id, id)).get();

export type ScheduleStatus = 'paye' | 'retard' | 'aujourdhui' | 'a_venir';

/**
 * Échéancier d'un mois : les échéances dues, leur date et leur état.
 * Pour une échéance non payée, propose une transaction du mois qui lui
 * correspond (même compte, même montant, pas encore associée).
 */
export function monthSchedule(month: string) {
	const due = listRecurring().filter((r) => isDue(r, month));
	const ids = due.map((r) => r.id);
	const today = todayISO();

	// Transactions déjà liées ce mois-ci (pour un virement : la ligne de départ)
	const paid = ids.length
		? db
				.select({ id: transactions.id, recurringId: transactions.recurringId, date: transactions.date, amount: transactions.amount, accountId: transactions.accountId })
				.from(transactions)
				.where(and(inArray(transactions.recurringId, ids), like(transactions.date, `${month}-%`)))
				.orderBy(asc(transactions.date))
				.all()
		: [];

	// Candidates à l'association : transactions du mois sans échéance
	const free = db
		.select({ id: transactions.id, date: transactions.date, amount: transactions.amount, accountId: transactions.accountId, label: transactions.label, transferId: transactions.transferId })
		.from(transactions)
		.where(and(isNull(transactions.recurringId), like(transactions.date, `${month}-%`)))
		.orderBy(asc(transactions.date))
		.all();
	const claimed = new Set<number>();

	const items = due.map((r) => {
		const date = dueDate(r.dayOfMonth, month);
		const tx = paid.find((t) => t.recurringId === r.id && t.accountId === r.accountId) ?? paid.find((t) => t.recurringId === r.id) ?? null;
		const expected = signedAmount(r.kind, r.amount);
		let match: (typeof free)[number] | null = null;
		if (!tx) {
			match =
				free.find(
					(t) => !claimed.has(t.id) && t.accountId === r.accountId && t.amount === expected && Boolean(t.transferId) === (r.kind === 'virement')
				) ?? null;
			if (match) claimed.add(match.id);
		}
		const status: ScheduleStatus = tx ? 'paye' : date < today ? 'retard' : date === today ? 'aujourdhui' : 'a_venir';
		return { ...r, date, status, tx, match };
	});

	const total = items.reduce((s, i) => s + (i.kind === 'revenu' ? 0 : i.amount), 0);
	const paidTotal = items.reduce((s, i) => s + (i.kind !== 'revenu' && i.tx ? Math.abs(i.tx.amount) : 0), 0);
	return {
		items,
		totals: {
			total,
			paid: paidTotal,
			remaining: items.reduce((s, i) => s + (i.kind !== 'revenu' && !i.tx ? i.amount : 0), 0),
			late: items.filter((i) => i.status === 'retard').length
		}
	};
}

export type ScheduleItem = ReturnType<typeof monthSchedule>['items'][number];

/** Crée la transaction d'une échéance pour le mois donné (montant et date prévus). */
export function payRecurring(id: number, month: string, opts: { amount?: number; date?: string } = {}) {
	const r = getRecurring(id);
	if (!r) return null;
	return createTransaction(
		{
			kind: r.kind,
			date: opts.date ?? dueDate(r.dayOfMonth, month),
			amount: opts.amount ?? r.amount,
			accountId: r.accountId,
			toAccountId: r.kind === 'virement' ? r.toAccountId : null,
			categoryId: r.kind === 'virement' ? null : r.categoryId,
			label: r.name,
			note: ''
		},
		{ recurringId: r.id }
	);
}

/** Associe une transaction existante (et l'autre ligne d'un virement) à l'échéance. */
export function linkTransaction(id: number, txId: number) {
	const tx = db.select().from(transactions).where(eq(transactions.id, txId)).get();
	if (!tx || tx.recurringId) return false;
	const where = tx.transferId ? eq(transactions.transferId, tx.transferId) : eq(transactions.id, tx.id);
	db.update(transactions).set({ recurringId: id }).where(where).run();
	return true;
}

/**
 * Annule le paiement d'un mois. Seule la transaction créée par le bouton
 * « Payé » (libellé = nom de l'échéance, sans note, non importée) est supprimée ;
 * une transaction saisie à part ou importée puis associée est seulement dissociée.
 */
export function unpayRecurring(id: number, month: string) {
	const r = getRecurring(id);
	if (!r) return;
	const rows = db
		.select()
		.from(transactions)
		.where(and(eq(transactions.recurringId, id), like(transactions.date, `${month}-%`)))
		.all();
	db.transaction((t) => {
		for (const tx of rows) {
			const where = tx.transferId ? eq(transactions.transferId, tx.transferId) : eq(transactions.id, tx.id);
			const createdByPay = !tx.importId && tx.label === r.name && tx.note === '';
			if (createdByPay) t.delete(transactions).where(where).run();
			else t.update(transactions).set({ recurringId: null }).where(where).run();
		}
	});
}

/** Nombre de paiements liés à une échéance (un virement compte une fois). */
export const recurringUsage = (id: number) =>
	db
		.select({ n: sql<number>`count(distinct coalesce(${transactions.transferId}, 'id' || ${transactions.id}))` })
		.from(transactions)
		.where(eq(transactions.recurringId, id))
		.get()!.n;
