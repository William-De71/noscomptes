// Transactions : lecture filtrée, création, modification, suppression.
// Un virement entre deux comptes = deux lignes (sortie / entrée) partageant
// le même transfer_id ; elles sont toujours créées, modifiées et supprimées ensemble.
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, like, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { db } from './db/index.ts';
import { accounts, categories, transactions } from './db/schema.ts';
import { currentMonth } from '#lib/format.ts';
import { intId } from './forms.ts';

export type TxKind = 'depense' | 'revenu' | 'virement';

export type TxFilters = {
	/** 'YYYY-MM', ou null pour tous les mois */
	month: string | null;
	accountId: number | null;
	/** Une catégorie, ou 'sans' pour les opérations sans catégorie (hors virements) */
	categoryId: number | 'sans' | null;
	kind: TxKind | null;
	q: string;
	/** 'YYYY' : toute une année (pour l'export), quand month est null */
	year?: string | null;
};

const KINDS: TxKind[] = ['depense', 'revenu', 'virement'];

/** Filtres de la liste des transactions, lus dans l'adresse (?mois, ?compte, ?categorie, ?type, ?q, ?annee). */
export function parseTxFilters(p: URLSearchParams): TxFilters {
	const mois = p.get('mois');
	const annee = p.get('annee');
	const kind = p.get('type') as TxKind;
	const year = annee && /^\d{4}$/.test(annee) ? annee : null;
	return {
		month: mois === 'tout' || (year && !mois) ? null : mois && /^\d{4}-\d{2}$/.test(mois) ? mois : currentMonth(),
		year,
		accountId: intId(p.get('compte')),
		categoryId: p.get('categorie') === 'sans' ? 'sans' : intId(p.get('categorie')),
		kind: KINDS.includes(kind) ? kind : null,
		q: (p.get('q') ?? '').trim().slice(0, 100)
	};
}

const other = alias(transactions, 'other');
const otherAccount = alias(accounts, 'other_account');

export function listTransactions(f: TxFilters, limit = 1000) {
	const where: SQL[] = [];
	if (f.month) where.push(like(transactions.date, `${f.month}-%`));
	else if (f.year) where.push(like(transactions.date, `${f.year}-%`));
	if (f.accountId) where.push(eq(transactions.accountId, f.accountId));
	if (f.categoryId === 'sans') where.push(sql`${transactions.categoryId} is null and ${transactions.transferId} is null`);
	else if (f.categoryId) where.push(eq(transactions.categoryId, f.categoryId));
	if (f.kind === 'virement') where.push(sql`${transactions.transferId} is not null`);
	if (f.kind === 'depense') where.push(sql`${transactions.transferId} is null and ${transactions.amount} < 0`);
	if (f.kind === 'revenu') where.push(sql`${transactions.transferId} is null and ${transactions.amount} > 0`);
	if (f.q) {
		const pattern = `%${f.q.replace(/[%_\\]/g, '\\$&')}%`;
		where.push(
			or(
				sql`${transactions.label} like ${pattern} escape '\\'`,
				sql`${transactions.note} like ${pattern} escape '\\'`,
				sql`${categories.name} like ${pattern} escape '\\'`
			)!
		);
	}

	return db
		.select({
			id: transactions.id,
			date: transactions.date,
			amount: transactions.amount,
			label: transactions.label,
			note: transactions.note,
			transferId: transactions.transferId,
			reconciled: transactions.reconciled,
			account: { id: accounts.id, name: accounts.name, color: accounts.color, type: accounts.type },
			category: { id: categories.id, name: categories.name, icon: categories.icon, color: categories.color },
			// Pour un virement : le compte à l'autre bout
			otherAccountName: otherAccount.name
		})
		.from(transactions)
		.innerJoin(accounts, eq(accounts.id, transactions.accountId))
		.leftJoin(categories, eq(categories.id, transactions.categoryId))
		.leftJoin(other, and(eq(other.transferId, transactions.transferId), ne(other.id, transactions.id)))
		.leftJoin(otherAccount, eq(otherAccount.id, other.accountId))
		.where(where.length ? and(...where) : undefined)
		.orderBy(desc(transactions.date), desc(transactions.id))
		.limit(limit)
		.all();
}

export type TxRow = ReturnType<typeof listTransactions>[number];

export function getTransaction(id: number) {
	const tx = db.select().from(transactions).where(eq(transactions.id, id)).get();
	if (!tx) return null;
	if (!tx.transferId) return { tx, counterpart: null };
	const counterpart =
		db
			.select()
			.from(transactions)
			.where(and(eq(transactions.transferId, tx.transferId), ne(transactions.id, tx.id)))
			.get() ?? null;
	return { tx, counterpart };
}

export type TxInput = {
	kind: TxKind;
	date: string;
	/** Montant positif en centimes ; le signe dépend du type */
	amount: number;
	accountId: number;
	/** Virement uniquement */
	toAccountId: number | null;
	categoryId: number | null;
	label: string;
	note: string;
};

function legs(input: TxInput) {
	const common = { date: input.date, label: input.label, note: input.note };
	if (input.kind === 'virement') {
		return {
			out: { ...common, accountId: input.accountId, amount: -input.amount, categoryId: null },
			in: { ...common, accountId: input.toAccountId!, amount: input.amount, categoryId: null }
		};
	}
	const sign = input.kind === 'depense' ? -1 : 1;
	return {
		out: { ...common, accountId: input.accountId, amount: sign * input.amount, categoryId: input.categoryId },
		in: null
	};
}

/** `extra.recurringId` : échéance payée par cette transaction (sur les deux lignes d'un virement). */
export function createTransaction(input: TxInput, extra: { recurringId?: number } = {}) {
	const l = legs(input);
	const recurringId = extra.recurringId ?? null;
	return db.transaction((t) => {
		if (!l.in) return t.insert(transactions).values({ ...l.out, recurringId }).returning({ id: transactions.id }).get().id;
		const transferId = randomUUID();
		const id = t.insert(transactions).values({ ...l.out, transferId, recurringId }).returning({ id: transactions.id }).get().id;
		t.insert(transactions).values({ ...l.in, transferId, recurringId }).run();
		return id;
	});
}

/**
 * Modifie une transaction. Le type peut changer : une dépense peut devenir
 * un virement (on crée la ligne d'en face) et inversement (on la supprime).
 */
export function updateTransaction(id: number, input: TxInput) {
	const current = getTransaction(id);
	if (!current) return false;
	const l = legs(input);

	db.transaction((t) => {
		// Pour un virement existant, la ligne « sortie » est celle au montant négatif
		let outId = id;
		let inId: number | null = current.counterpart?.id ?? null;
		if (current.counterpart && current.tx.amount > 0) [outId, inId] = [current.counterpart.id, id];

		if (l.in) {
			const transferId = current.tx.transferId ?? randomUUID();
			t.update(transactions).set({ ...l.out, transferId }).where(eq(transactions.id, outId)).run();
			if (inId) t.update(transactions).set({ ...l.in, transferId }).where(eq(transactions.id, inId)).run();
			else t.insert(transactions).values({ ...l.in, transferId, recurringId: current.tx.recurringId }).run();
		} else {
			t.update(transactions).set({ ...l.out, transferId: null }).where(eq(transactions.id, outId)).run();
			if (inId) t.delete(transactions).where(eq(transactions.id, inId)).run();
		}
	});
	return true;
}

export function deleteTransaction(id: number) {
	const current = getTransaction(id);
	if (!current) return;
	const ids = [id, ...(current.counterpart ? [current.counterpart.id] : [])];
	db.delete(transactions).where(inArray(transactions.id, ids)).run();
}

/**
 * Libellés déjà saisis, avec la dernière catégorie utilisée : sert à
 * l'autocomplétion et à proposer la catégorie automatiquement.
 */
export function recentLabels(limit = 300) {
	return db
		.select({
			label: transactions.label,
			categoryId: sql<number | null>`(
				select t2.category_id from transactions t2
				where t2.label = ${transactions.label} and t2.transfer_id is null
				order by t2.date desc, t2.id desc limit 1)`
		})
		.from(transactions)
		.where(and(ne(transactions.label, ''), sql`${transactions.transferId} is null`))
		.groupBy(transactions.label)
		.orderBy(desc(sql`max(${transactions.date})`))
		.limit(limit)
		.all();
}

/** Mois (YYYY-MM) où il existe au moins une transaction, du plus récent au plus ancien. */
export function monthsWithData() {
	return db
		.selectDistinct({ month: sql<string>`substr(${transactions.date}, 1, 7)` })
		.from(transactions)
		.orderBy(desc(sql`substr(${transactions.date}, 1, 7)`))
		.all()
		.map((r) => r.month);
}

export const activeAccounts = () =>
	db
		.select({ id: accounts.id, name: accounts.name, type: accounts.type, color: accounts.color })
		.from(accounts)
		.where(eq(accounts.archived, false))
		.orderBy(asc(accounts.sortOrder), asc(accounts.name))
		.all();

export const activeCategories = () =>
	db
		.select({ id: categories.id, name: categories.name, group: categories.group, icon: categories.icon, color: categories.color })
		.from(categories)
		.where(eq(categories.archived, false))
		.orderBy(asc(categories.group), asc(categories.sortOrder), asc(categories.name))
		.all();
