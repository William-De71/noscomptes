// Budget du mois : prévu / réel par catégorie, comme une feuille de suivi mensuelle.
//
// Seuls les comptes « comptés dans le budget » (courant, joint, espèces…) entrent
// dans le calcul. Un virement entre deux de ces comptes s'annule ; un virement
// vers un compte hors budget (livret, PEE…) compte comme de l'épargne.
// Le « reste du mois précédent » est le solde de ces comptes au début du mois :
// ainsi, le reste réel en fin de mois est exactement leur solde réel.
import { and, eq, gte, inArray, isNull, like, lt, ne, notInArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { CATEGORY_GROUPS, type CategoryGroup } from '#lib/constants.ts';
import { shiftMonth } from '#lib/format.ts';
import { db } from './db/index.ts';
import { accounts, budgets, categories, transactions } from './db/schema.ts';
import { isDue, listRecurring } from './recurring.ts';

export type BudgetLine = {
	key: string;
	name: string;
	icon: string;
	color: string;
	planned: number;
	actual: number;
	/** Prévu déduit des échéances (aucun budget saisi pour la catégorie) */
	fromRecurring: boolean;
	/** Liste des transactions correspondantes */
	href: string;
	/** Compte d'épargne plutôt que catégorie */
	isAccount?: boolean;
};

const other = alias(transactions, 'other');

/** Budgets prévus du mois : surcharge du mois, sinon budget par défaut. */
function plannedByCategory(month: string) {
	const overrides = new Map(
		db.select().from(budgets).where(eq(budgets.month, month)).all().map((b) => [b.categoryId, b.amount])
	);
	return { overrides, get: (c: { id: number; defaultBudget: number }) => overrides.get(c.id) ?? c.defaultBudget };
}

export function monthBudget(month: string) {
	const next = shiftMonth(month, 1);
	const tx = `/transactions?mois=${month}`;

	const budgetAccounts = db
		.select({ id: accounts.id, initialBalance: accounts.initialBalance, initialDate: accounts.initialDate })
		.from(accounts)
		.where(eq(accounts.inBudget, true))
		.all();
	const ids = budgetAccounts.map((a) => a.id);

	// Reste du mois précédent = solde des comptes du budget au 1er du mois
	const initial = budgetAccounts.filter((a) => a.initialDate < `${next}-01`).reduce((s, a) => s + a.initialBalance, 0);
	const before = ids.length
		? db
				.select({ s: sql<number>`coalesce(sum(${transactions.amount}), 0)` })
				.from(transactions)
				.where(and(inArray(transactions.accountId, ids), lt(transactions.date, `${month}-01`)))
				.get()!.s
		: 0;
	const carry = initial + before;

	// Réel par catégorie (hors virements)
	const categoryRows = ids.length
		? db
				.select({
					categoryId: transactions.categoryId,
					total: sql<number>`sum(${transactions.amount})`,
					// Sans catégorie, entrées et sorties restent séparées (sinon elles se compensent)
					credits: sql<number>`coalesce(sum(case when ${transactions.amount} > 0 then ${transactions.amount} end), 0)`
				})
				.from(transactions)
				.where(and(inArray(transactions.accountId, ids), isNull(transactions.transferId), like(transactions.date, `${month}-%`)))
				.groupBy(transactions.categoryId)
				.all()
		: [];
	const byCategory = new Map(categoryRows.map((r) => [r.categoryId, r.total]));

	// Virements vers des comptes hors budget = épargne (montant négatif = versé)
	const savingsFlows = ids.length
		? db
				.select({ accountId: other.accountId, name: accounts.name, color: accounts.color, total: sql<number>`sum(${transactions.amount})` })
				.from(transactions)
				.innerJoin(other, and(eq(other.transferId, transactions.transferId), ne(other.id, transactions.id)))
				.innerJoin(accounts, eq(accounts.id, other.accountId))
				.where(and(inArray(transactions.accountId, ids), notInArray(other.accountId, ids), like(transactions.date, `${month}-%`)))
				.groupBy(other.accountId)
				.all()
		: [];

	// Échéances du mois, pour le prévu des catégories sans budget et l'épargne prévue
	const due = listRecurring().filter((r) => r.accountInBudget && isDue(r, month));
	const recurringByCategory = new Map<number, number>();
	const plannedSavings = new Map<number, { name: string; amount: number }>();
	for (const r of due) {
		if (r.kind === 'virement') {
			if (r.toAccountId && !r.toAccountInBudget) {
				const p = plannedSavings.get(r.toAccountId) ?? { name: r.toAccountName ?? '', amount: 0 };
				p.amount += r.amount;
				plannedSavings.set(r.toAccountId, p);
			}
		} else if (r.categoryId) {
			recurringByCategory.set(r.categoryId, (recurringByCategory.get(r.categoryId) ?? 0) + r.amount);
		}
	}

	const planned = plannedByCategory(month);
	const lines = new Map<CategoryGroup, BudgetLine[]>(CATEGORY_GROUPS.map((g) => [g, []]));

	for (const c of db.select().from(categories).orderBy(categories.sortOrder, categories.name).all()) {
		const total = byCategory.get(c.id) ?? 0;
		const budget = planned.get(c);
		const fromRecurring = budget === 0 && recurringByCategory.has(c.id);
		const plannedAmount = fromRecurring ? recurringByCategory.get(c.id)! : budget;
		if (c.archived && total === 0 && plannedAmount === 0) continue;
		lines.get(c.group)!.push({
			key: `c${c.id}`,
			name: c.name,
			icon: c.icon,
			color: c.color,
			planned: plannedAmount,
			actual: c.group === 'revenu' ? total : 0 - total, // 0 - x évite « -0 »
			fromRecurring,
			href: `${tx}&categorie=${c.id}`
		});
	}

	// Transactions sans catégorie
	const none = categoryRows.find((r) => r.categoryId === null);
	if (none) {
		const line = { name: 'Sans catégorie', icon: 'tag', color: '#94a3b8', planned: 0, fromRecurring: false, href: `${tx}&categorie=sans` };
		const debits = none.credits - none.total;
		if (none.credits) lines.get('revenu')!.push({ ...line, key: 'none+', actual: none.credits });
		if (debits) lines.get('depense')!.push({ ...line, key: 'none-', actual: debits });
	}

	// Épargne : un compte par ligne (versements réels / virements prévus)
	const savingsAccounts = new Set([...savingsFlows.map((f) => f.accountId), ...plannedSavings.keys()]);
	for (const id of savingsAccounts) {
		const flow = savingsFlows.find((f) => f.accountId === id);
		lines.get('epargne')!.push({
			key: `a${id}`,
			name: flow?.name ?? plannedSavings.get(id)!.name,
			icon: 'piggy-bank',
			color: flow?.color ?? '#10b981',
			planned: plannedSavings.get(id)?.amount ?? 0,
			actual: 0 - (flow?.total ?? 0),
			fromRecurring: plannedSavings.has(id),
			href: `/transactions?mois=${month}&compte=${id}`,
			isAccount: true
		});
	}

	const groups = CATEGORY_GROUPS.map((group) => {
		const list = lines.get(group)!;
		return {
			group,
			lines: list,
			planned: list.reduce((s, l) => s + l.planned, 0),
			actual: list.reduce((s, l) => s + l.actual, 0)
		};
	});
	const total = (g: CategoryGroup, k: 'planned' | 'actual') => groups.find((x) => x.group === g)![k];
	const remaining = (k: 'planned' | 'actual') =>
		carry + total('revenu', k) - total('depense', k) - total('frais_fixe', k) - total('credit', k) - total('epargne', k);

	return {
		hasBudgetAccounts: ids.length > 0,
		carry,
		groups,
		remaining: { planned: remaining('planned'), actual: remaining('actual') }
	};
}

export type MonthBudget = ReturnType<typeof monthBudget>;

/** Premier mois suivi (transactions ou ouverture d'un compte), ou null. */
function firstTrackedMonth() {
	const row = db
		.select({
			m: sql<string | null>`min(
				(select min(substr(date, 1, 7)) from ${transactions}),
				(select min(substr(initial_date, 1, 7)) from ${accounts}))`
		})
		.from(sql`(select 1)`)
		.get();
	return row?.m ?? null;
}

/**
 * Change le budget par défaut d'une catégorie à partir d'un mois donné.
 * Les mois passés gardent leur prévu : on y fige l'ancien montant s'ils
 * n'avaient pas de budget propre. Les budgets propres de ce mois et des
 * suivants sont effacés pour laisser place au nouveau montant.
 */
export function applyDefaultBudget(categoryId: number, amount: number, fromMonth: string) {
	const cat = db.select().from(categories).where(eq(categories.id, categoryId)).get();
	if (!cat) return;
	db.transaction((t) => {
		if (cat.defaultBudget !== amount) {
			const first = firstTrackedMonth();
			for (let m = first; m && m < fromMonth; m = shiftMonth(m, 1)) {
				t.insert(budgets).values({ month: m, categoryId, amount: cat.defaultBudget }).onConflictDoNothing().run();
			}
			t.update(categories).set({ defaultBudget: amount }).where(eq(categories.id, categoryId)).run();
		}
		t.delete(budgets).where(and(eq(budgets.categoryId, categoryId), gte(budgets.month, fromMonth))).run();
	});
}

/** Budget propre à un mois (ou retour au budget par défaut s'il est identique). */
export function setMonthBudget(categoryId: number, amount: number, month: string) {
	const cat = db.select().from(categories).where(eq(categories.id, categoryId)).get();
	if (!cat) return;
	if (amount === cat.defaultBudget) {
		db.delete(budgets).where(and(eq(budgets.categoryId, categoryId), eq(budgets.month, month))).run();
	} else {
		db.insert(budgets)
			.values({ month, categoryId, amount })
			.onConflictDoUpdate({ target: [budgets.month, budgets.categoryId], set: { amount } })
			.run();
	}
}

/** Catégories et budget prévu de ce mois, pour l'écran de modification. */
export function budgetForm(month: string) {
	const planned = plannedByCategory(month);
	return db
		.select()
		.from(categories)
		.where(eq(categories.archived, false))
		.orderBy(categories.group, categories.sortOrder, categories.name)
		.all()
		.map((c) => ({
			id: c.id,
			name: c.name,
			group: c.group,
			icon: c.icon,
			color: c.color,
			defaultBudget: c.defaultBudget,
			amount: planned.get(c),
			custom: planned.overrides.has(c.id)
		}));
}
