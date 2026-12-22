import { asc, eq, sql } from 'drizzle-orm';
import { db } from './db';
import { categories, recurring, transactions } from './db/schema';

export function listCategories(opts: { includeArchived?: boolean } = {}) {
	return db
		.select()
		.from(categories)
		.where(opts.includeArchived ? undefined : eq(categories.archived, false))
		.orderBy(asc(categories.group), asc(categories.archived), asc(categories.sortOrder), asc(categories.name))
		.all();
}

export const getCategory = (id: number) => db.select().from(categories).where(eq(categories.id, id)).get();

/** Nombre d'utilisations (transactions + échéances) : on ne supprime pas une catégorie utilisée. */
export function categoryUsage(id: number) {
	const t = db.select({ n: sql<number>`count(*)` }).from(transactions).where(eq(transactions.categoryId, id)).get()!.n;
	const r = db.select({ n: sql<number>`count(*)` }).from(recurring).where(eq(recurring.categoryId, id)).get()!.n;
	return t + r;
}
