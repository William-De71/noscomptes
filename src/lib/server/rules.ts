// Règles d'import : « si le libellé contient LECLERC, alors Courses ».
// La comparaison ignore majuscules, accents et ponctuation.
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from './db/index.ts';
import { categories, rules, transactions } from './db/schema.ts';
import { normalize } from './import/parse.ts';

export const listRules = () =>
	db
		.select({ id: rules.id, pattern: rules.pattern, categoryId: rules.categoryId, category: { name: categories.name, icon: categories.icon, color: categories.color } })
		.from(rules)
		.innerJoin(categories, eq(categories.id, rules.categoryId))
		.orderBy(desc(rules.priority), desc(sql`length(${rules.pattern})`), rules.pattern)
		.all();

/** Ajoute une règle (ou change la catégorie d'une règle au même motif). */
export function saveRule(pattern: string, categoryId: number) {
	const p = pattern.trim().slice(0, 100);
	if (!normalize(p)) return;
	const existing = db.select().from(rules).all().find((r) => normalize(r.pattern) === normalize(p));
	if (existing) db.update(rules).set({ categoryId }).where(eq(rules.id, existing.id)).run();
	else db.insert(rules).values({ pattern: p, categoryId }).run();
}

export const deleteRule = (id: number) => db.delete(rules).where(eq(rules.id, id)).run();

/** Fonction de correspondance : renvoie la catégorie de la première règle qui s'applique. */
export function ruleMatcher() {
	// Les motifs les plus longs (les plus précis) passent en premier
	const compiled = listRules().map((r) => ({ needle: ` ${normalize(r.pattern)} `, categoryId: r.categoryId }));
	return (text: string) => {
		const hay = ` ${normalize(text)} `;
		return compiled.find((r) => hay.includes(r.needle))?.categoryId ?? null;
	};
}

/** Range les transactions sans catégorie (hors virements) d'après les règles. */
export function applyRulesToUncategorized() {
	const match = ruleMatcher();
	const rows = db
		.select({ id: transactions.id, label: transactions.label, note: transactions.note })
		.from(transactions)
		.where(and(isNull(transactions.categoryId), isNull(transactions.transferId)))
		.all();
	let n = 0;
	db.transaction((t) => {
		for (const r of rows) {
			const categoryId = match(`${r.label} ${r.note}`);
			if (categoryId) {
				t.update(transactions).set({ categoryId }).where(eq(transactions.id, r.id)).run();
				n++;
			}
		}
	});
	return n;
}

/** Nombre de transactions sans catégorie qu'une règle rangerait. */
export function uncategorizedMatches() {
	const match = ruleMatcher();
	return db
		.select({ label: transactions.label, note: transactions.note })
		.from(transactions)
		.where(and(isNull(transactions.categoryId), isNull(transactions.transferId)))
		.all()
		.filter((r) => match(`${r.label} ${r.note}`)).length;
}
