// Import de l'historique d'un classeur Excel de suivi de budget, sur un compte.
//
// 1. Catégories : chaque catégorie du classeur est reliée à une catégorie de
//    l'application, à un virement vers un compte (livret…), ou créée.
// 2. Transactions : une ligne qui correspond à une opération déjà présente sur le
//    compte (même montant, à quelques jours près, en général importée de la
//    banque) n'est pas recréée : l'opération reçoit la catégorie du classeur.
//    Les autres sont ajoutées comme des saisies manuelles (un relevé importé
//    plus tard les rapprochera).
// 3. Prévus : les montants prévus deviennent les budgets des mois du classeur ;
//    les frais fixes et crédits avec un jour d'échéance peuvent devenir des échéances.
//
// Tout est enregistré dans une seule transaction, et peut être annulé depuis la
// page Import (les modifications sont notées dans imports.undo).
import { randomUUID } from 'node:crypto';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { CategoryGroup } from '#lib/constants.ts';
import { createBackup } from '../backup.ts';
import { db } from '../db/index.ts';
import { accounts, budgets, categories, imports, recurring, settings, transactions } from '../db/schema.ts';
import { categoryKey, norm, type ExcelBook, type ExcelCategory, type ExcelTx } from './excelBook.ts';

/** 'c12' catégorie · 'a3' virement avec le compte 3 · 'new' à créer · '' sans catégorie */
export type Target = string;

const MAPPING_KEY = 'excel_mapping';
const daysBetween = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
/** Écart toléré entre la date du classeur et celle de la banque */
const MAX_DAYS = 5;

// ——— Correspondance des catégories ———

const STOP = new Set(['ET', 'DES', 'LES', 'DU', 'DE', 'LA', 'LE', 'AU', 'AUX', 'EN', 'POUR', 'SUR']);
/** Mots significatifs, réduits à leurs 5 premières lettres (« alimentaires » ≈ « alimentaire ») */
const stems = (s: string) =>
	new Set(
		norm(s)
			.replace(/[^A-Z0-9 ]+/g, ' ')
			.split(' ')
			.filter((w) => w.length >= 3 && !STOP.has(w))
			.map((w) => w.slice(0, 5))
	);

function similarity(a: string, b: string) {
	if (norm(a) === norm(b)) return 1;
	const A = stems(a);
	const B = stems(b);
	if (!A.size || !B.size) return 0;
	const common = [...A].filter((w) => B.has(w)).length;
	// Tous les mots de l'un se retrouvent dans l'autre (« Impôts » / « Impôts et taxes ») ;
	// à égalité, le premier mot l'emporte (« Animaux : Santé » → Animaux plutôt que Santé)
	if (common && common === Math.min(A.size, B.size)) return 0.75 + ([...A][0] === [...B][0] ? 0.01 : 0);
	return common / Math.max(A.size, B.size);
}

function savedMapping(): Record<string, Target> {
	const row = db.select().from(settings).where(eq(settings.key, MAPPING_KEY)).get();
	try {
		return row ? JSON.parse(row.value) : {};
	} catch {
		return {};
	}
}

/** Proposition pour chaque catégorie du classeur (choix retenus la dernière fois en priorité). */
export function suggestTargets(book: ExcelBook, accountId: number): Map<string, Target> {
	const saved = savedMapping();
	const cats = db.select({ id: categories.id, name: categories.name, group: categories.group }).from(categories).where(eq(categories.archived, false)).all();
	const accs = db.select({ id: accounts.id, name: accounts.name, type: accounts.type }).from(accounts).where(eq(accounts.archived, false)).all();
	const validCat = new Set(cats.map((c) => `c${c.id}`));
	const validAcc = new Set(accs.filter((a) => a.id !== accountId).map((a) => `a${a.id}`));

	const result = new Map<string, Target>();
	for (const c of book.categories) {
		const s = saved[c.key];
		if (s !== undefined && (s === '' || validCat.has(s) || validAcc.has(s))) {
			result.set(c.key, s);
			continue;
		}
		// Épargne (« Livret A … ») : un virement vers le compte du même nom
		const bestAccount = accs
			.filter((a) => a.id !== accountId)
			.map((a) => ({ a, score: similarity(c.name, a.name) }))
			.sort((x, y) => y.score - x.score)[0];
		if (bestAccount && bestAccount.score >= (c.group === 'epargne' ? 0.5 : 0.99)) {
			result.set(c.key, `a${bestAccount.a.id}`);
			continue;
		}
		const best = cats
			.map((x) => ({ x, score: similarity(c.name, x.name) + (x.group === c.group ? 0.02 : -0.1) }))
			.sort((p, q) => q.score - p.score)[0];
		result.set(c.key, best && best.score >= 0.5 ? `c${best.x.id}` : 'new');
	}
	return result;
}

// ——— Rapprochement avec les opérations du compte ———

export type ExcelRow = ExcelTx & {
	/** present : même montant · proche : montant voisin (arrondi…) · nouveau : rien sur le compte */
	status: 'present' | 'proche' | 'nouveau';
	existing: { id: number; date: string; amount: number; label: string; categorized: boolean; transfer: boolean } | null;
};

/** Écart de montant toléré pour une opération « proche » : 2 € ou 2 % */
const near = (a: number, b: number) => Math.sign(a) === Math.sign(b) && Math.abs(a - b) <= Math.max(200, Math.abs(b) * 0.02);

export function analyseExcel(accountId: number, book: ExcelBook): ExcelRow[] {
	const byAmount = new Map<number, { id: number; date: string; amount: number; label: string; categoryId: number | null; transferId: string | null }[]>();
	for (const t of db
		.select({ id: transactions.id, date: transactions.date, amount: transactions.amount, label: transactions.label, categoryId: transactions.categoryId, transferId: transactions.transferId })
		.from(transactions)
		.where(eq(transactions.accountId, accountId))
		.all()) {
		const list = byAmount.get(t.amount) ?? [];
		list.push(t);
		byAmount.set(t.amount, list);
	}
	const all = [...byAmount.values()].flat();
	const claimed = new Set<number>();
	const describe = (m: (typeof all)[number]) => ({ id: m.id, date: m.date, amount: m.amount, label: m.label, categorized: m.categoryId !== null, transfer: m.transferId !== null });
	const sorted = book.transactions.toSorted((a, b) => a.date.localeCompare(b.date) || a.index - b.index);
	const result = new Map<number, ExcelRow>();

	// 1. Même montant : chaque ligne prend l'opération la plus proche en date encore libre
	for (const row of sorted) {
		const match = (byAmount.get(row.amount) ?? [])
			.filter((t) => !claimed.has(t.id) && daysBetween(t.date, row.date) <= MAX_DAYS)
			.sort((a, b) => daysBetween(a.date, row.date) - daysBetween(b.date, row.date))[0];
		if (!match) continue;
		claimed.add(match.id);
		result.set(row.index, { ...row, status: 'present', existing: describe(match) });
	}
	// 2. Montant voisin (saisie arrondie, frais…) parmi les opérations restées libres
	for (const row of sorted) {
		if (result.has(row.index)) continue;
		const match = all
			.filter((t) => !claimed.has(t.id) && near(t.amount, row.amount) && daysBetween(t.date, row.date) <= MAX_DAYS)
			.sort((a, b) => daysBetween(a.date, row.date) - daysBetween(b.date, row.date))[0];
		if (match) claimed.add(match.id);
		result.set(row.index, match ? { ...row, status: 'proche', existing: describe(match) } : { ...row, status: 'nouveau', existing: null });
	}
	return book.transactions.map((t) => result.get(t.index)!);
}

// ——— Échéances proposées ———

export type ProposedRecurring = { key: string; name: string; group: CategoryGroup; day: number; amount: number; startMonth: string; exists: boolean };

/** Frais fixes et crédits avec un jour d'échéance et un montant prévu (le plus récent). */
export function proposedRecurring(book: ExcelBook, accountId: number): ProposedRecurring[] {
	const existing = db.select({ name: recurring.name }).from(recurring).where(eq(recurring.accountId, accountId)).all();
	const names = new Set(existing.map((r) => norm(r.name)));
	const out: ProposedRecurring[] = [];
	for (const c of book.categories) {
		if (!c.day) continue;
		const lines = book.planned.filter((p) => categoryKey(p.group, p.category) === c.key && p.amount > 0);
		const last = lines.at(-1);
		if (!last) continue;
		out.push({ key: c.key, name: c.name, group: c.group, day: last.day ?? c.day, amount: last.amount, startMonth: lines[0].month, exists: names.has(norm(c.name)) });
	}
	return out;
}

// ——— Enregistrement ———

type Undo = {
	categorized: { id: number; prev: number | null }[];
	transfers: { ids: number[]; prev: (number | null)[] }[];
	budgets: { month: string; categoryId: number; prev: number | null }[];
	defaults: { categoryId: number; prev: number }[];
	recurring: number[];
	categories: number[];
};

export type ExcelChoice = {
	targets: Map<string, Target>;
	/** Lignes nouvelles à ajouter (index du classeur) */
	selected: Set<number>;
	budgets: boolean;
	defaults: boolean;
	recurring: Set<string>;
};

const GROUP_STYLE: Record<CategoryGroup, { icon: string; color: string }> = {
	revenu: { icon: 'coins', color: '#22c55e' },
	depense: { icon: 'shopping-bag', color: '#f97316' },
	frais_fixe: { icon: 'receipt', color: '#6366f1' },
	credit: { icon: 'landmark', color: '#ef4444' },
	epargne: { icon: 'piggy-bank', color: '#10b981' }
};

export async function commitExcel(opts: { accountId: number; filename: string; book: ExcelBook; choice: ExcelChoice }) {
	const { accountId, book, choice } = opts;
	const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
	if (!account) throw new Error('Compte introuvable');

	// Filet de sécurité : une sauvegarde complète juste avant
	await createBackup('manuelle');

	const rows = analyseExcel(accountId, book);
	const validAccounts = new Set(db.select({ id: accounts.id }).from(accounts).all().map((a) => a.id));
	const undo: Undo = { categorized: [], transfers: [], budgets: [], defaults: [], recurring: [], categories: [] };
	const result = { importId: 0, added: 0, categorized: 0, transfers: 0, unmatched: 0, unchanged: 0, budgets: 0, recurring: 0, categories: 0 };
	// Comptes dont les relevés sont importés : leur solde vient de la banque, on n'y crée rien
	const bankFed = new Set(
		db.selectDistinct({ id: transactions.accountId }).from(transactions).where(isNotNull(transactions.importHash)).all().map((r) => r.id)
	);

	db.transaction((t) => {
		// 1. Catégories : création de celles qui manquent
		const resolved = new Map<string, Target>();
		const catByName = new Map(t.select({ id: categories.id, name: categories.name, group: categories.group }).from(categories).all().map((c) => [categoryKey(c.group, c.name), c.id]));
		const validCats = new Set(catByName.values());
		for (const c of book.categories) {
			let target = choice.targets.get(c.key) ?? '';
			if (target === 'new') {
				let id = catByName.get(c.key);
				if (!id) {
					id = t.insert(categories).values({ name: c.name.slice(0, 60), group: c.group, ...GROUP_STYLE[c.group], sortOrder: 999 }).returning({ id: categories.id }).get().id;
					catByName.set(c.key, id);
					validCats.add(id);
					undo.categories.push(id);
					result.categories++;
				}
				target = `c${id}`;
			}
			if (target.startsWith('c') && !validCats.has(Number(target.slice(1)))) target = '';
			if (target.startsWith('a') && (!validAccounts.has(Number(target.slice(1))) || Number(target.slice(1)) === accountId)) target = '';
			resolved.set(c.key, target);
		}

		const importId = t.insert(imports).values({ accountId, filename: opts.filename.slice(0, 200), format: 'xlsx' }).returning({ id: imports.id }).get().id;
		result.importId = importId;

		// 2. Transactions
		const claimedOpposite = new Set<number>();
		for (const row of rows) {
			const target = resolved.get(categoryKey(row.group, row.category)) ?? '';
			const categoryId = target.startsWith('c') ? Number(target.slice(1)) : null;
			const toAccount = target.startsWith('a') ? Number(target.slice(1)) : null;

			// Une ligne « proche » non cochée vaut une ligne identique ; cochée, elle est ajoutée
			if (row.status === 'present' || (row.status === 'proche' && !choice.selected.has(row.index))) {
				const ex = row.existing!;
				if (ex.transfer || (ex.categorized && !toAccount) || !target) {
					result.unchanged++;
					continue;
				}
				if (categoryId) {
					t.update(transactions).set({ categoryId }).where(eq(transactions.id, ex.id)).run();
					undo.categorized.push({ id: ex.id, prev: null });
					result.categorized++;
					continue;
				}
				// Virement : l'opération du compte devient une jambe de virement ; l'autre jambe
				// est l'opération opposée déjà présente sur le livret (relevé importé). Elle
				// n'est créée que sur un compte tenu à la main : sur un compte importé, ce
				// serait un doublon, l'opération reste donc telle quelle.
				const current = t.select({ categoryId: transactions.categoryId }).from(transactions).where(eq(transactions.id, ex.id)).get()!;
				const opposite = t
					.select({ id: transactions.id, date: transactions.date, categoryId: transactions.categoryId })
					.from(transactions)
					.where(and(eq(transactions.accountId, toAccount!), eq(transactions.amount, -ex.amount), isNull(transactions.transferId)))
					.all()
					.filter((o) => !claimedOpposite.has(o.id) && daysBetween(o.date, ex.date) <= MAX_DAYS)
					.sort((a, b) => daysBetween(a.date, ex.date) - daysBetween(b.date, ex.date))[0];
				if (!opposite && bankFed.has(toAccount!)) {
					result.unmatched++;
					continue;
				}
				const transferId = randomUUID();
				t.update(transactions).set({ transferId, categoryId: null }).where(eq(transactions.id, ex.id)).run();
				if (opposite) {
					claimedOpposite.add(opposite.id);
					t.update(transactions).set({ transferId, categoryId: null }).where(eq(transactions.id, opposite.id)).run();
					undo.transfers.push({ ids: [ex.id, opposite.id], prev: [current.categoryId, opposite.categoryId] });
				} else {
					t.insert(transactions).values({ accountId: toAccount!, date: ex.date, amount: -ex.amount, label: ex.label.slice(0, 200), transferId, importId }).run();
					undo.transfers.push({ ids: [ex.id], prev: [current.categoryId] });
				}
				result.transfers++;
				continue;
			}

			if (!choice.selected.has(row.index)) continue;
			const label = (row.description || row.category).slice(0, 200);
			if (toAccount) {
				const transferId = randomUUID();
				t.insert(transactions).values({ accountId, date: row.date, amount: row.amount, label, transferId, importId }).run();
				t.insert(transactions).values({ accountId: toAccount, date: row.date, amount: -row.amount, label, transferId, importId }).run();
			} else {
				t.insert(transactions).values({ accountId, date: row.date, amount: row.amount, label, categoryId, importId }).run();
			}
			result.added++;
		}

		// 3. Budgets prévus, mois par mois (plusieurs catégories Excel peuvent aller dans la même)
		if (choice.budgets) {
			const perCategory = new Map<number, Map<string, number>>();
			for (const p of book.planned) {
				const target = resolved.get(categoryKey(p.group, p.category)) ?? '';
				if (!target.startsWith('c') || !p.amount) continue;
				const id = Number(target.slice(1));
				const months = perCategory.get(id) ?? new Map<string, number>();
				months.set(p.month, (months.get(p.month) ?? 0) + p.amount);
				perCategory.set(id, months);
			}
			for (const [categoryId, values] of perCategory) {
				const cat = t.select().from(categories).where(eq(categories.id, categoryId)).get()!;
				let def = cat.defaultBudget;
				if (choice.defaults) {
					// Budget par défaut : le montant du mois le plus récent qui en a un
					const latest = book.months.toReversed().find((m) => values.get(m));
					if (latest && values.get(latest) !== def) {
						undo.defaults.push({ categoryId, prev: def });
						def = values.get(latest)!;
						t.update(categories).set({ defaultBudget: def }).where(eq(categories.id, categoryId)).run();
					}
				}
				for (const month of book.months) {
					const wanted = values.get(month) ?? 0;
					const row = t.select().from(budgets).where(and(eq(budgets.month, month), eq(budgets.categoryId, categoryId))).get();
					const prev = row?.amount ?? null;
					if (wanted === def) {
						if (row) {
							t.delete(budgets).where(eq(budgets.id, row.id)).run();
							undo.budgets.push({ month, categoryId, prev });
						}
					} else if (prev !== wanted) {
						t.insert(budgets).values({ month, categoryId, amount: wanted }).onConflictDoUpdate({ target: [budgets.month, budgets.categoryId], set: { amount: wanted } }).run();
						undo.budgets.push({ month, categoryId, prev });
					}
				}
				result.budgets++;
			}
		}

		// 4. Échéances
		for (const r of proposedRecurring(book, accountId)) {
			if (!choice.recurring.has(r.key)) continue;
			const target = resolved.get(r.key) ?? '';
			const toAccountId = target.startsWith('a') ? Number(target.slice(1)) : null;
			const categoryId = target.startsWith('c') ? Number(target.slice(1)) : null;
			if (!toAccountId && !categoryId) continue;
			const id = t
				.insert(recurring)
				.values({
					name: r.name.slice(0, 80),
					kind: toAccountId ? 'virement' : r.group === 'revenu' ? 'revenu' : 'depense',
					categoryId,
					accountId,
					toAccountId,
					amount: r.amount,
					dayOfMonth: r.day,
					frequency: 'mensuel',
					startMonth: r.startMonth
				})
				.returning({ id: recurring.id })
				.get().id;
			undo.recurring.push(id);
			result.recurring++;
		}

		// Choix retenus pour le prochain classeur (autre année…)
		const mapping = savedMapping();
		for (const [key, target] of resolved) mapping[key] = target;
		const value = JSON.stringify(mapping);
		t.insert(settings).values({ key: MAPPING_KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();

		t.update(imports)
			.set({ added: result.added, linked: result.categorized + result.transfers, skipped: result.unchanged + result.unmatched, undo: JSON.stringify(undo) })
			.where(eq(imports.id, importId))
			.run();
	});
	return result;
}

/** Défait les modifications d'un import Excel (les transactions créées sont supprimées à part). */
export function undoExcelChanges(t: Parameters<Parameters<typeof db.transaction>[0]>[0], raw: string) {
	const u: Undo = JSON.parse(raw);
	for (const id of u.recurring) {
		t.update(transactions).set({ recurringId: null }).where(eq(transactions.recurringId, id)).run();
		t.delete(recurring).where(eq(recurring.id, id)).run();
	}
	for (const tr of u.transfers) tr.ids.forEach((id, i) => t.update(transactions).set({ transferId: null, categoryId: tr.prev[i] }).where(eq(transactions.id, id)).run());
	for (const c of u.categorized) t.update(transactions).set({ categoryId: c.prev }).where(eq(transactions.id, c.id)).run();
	for (const b of u.budgets.toReversed()) {
		if (b.prev === null) t.delete(budgets).where(and(eq(budgets.month, b.month), eq(budgets.categoryId, b.categoryId))).run();
		else t.insert(budgets).values({ month: b.month, categoryId: b.categoryId, amount: b.prev }).onConflictDoUpdate({ target: [budgets.month, budgets.categoryId], set: { amount: b.prev } }).run();
	}
	for (const d of u.defaults) t.update(categories).set({ defaultBudget: d.prev }).where(eq(categories.id, d.categoryId)).run();
	return u.categories;
}

export type { ExcelCategory };
