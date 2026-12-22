// Schéma de la base. Tous les montants sont stockés en centimes (entiers)
// pour éviter les erreurs d'arrondi des nombres à virgule.
// Les dates sont au format texte ISO : 'YYYY-MM-DD' (jour) ou 'YYYY-MM' (mois).
import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { ACCOUNT_TYPES, CATEGORY_GROUPS, FREQUENCIES, RECURRING_KINDS } from '../../constants';
export * from '../../constants';

// Types de compte : courant, joint, livret (Livret A, LDDS, LEP, PEL…),
// epargne_salariale (PEE, PER collectif… avec valorisation suivie à part),
// especes, autre. Groupes de catégories : revenus, dépenses, frais fixes,
// crédits, épargne.

const createdAt = () =>
	text('created_at')
		.notNull()
		.default(sql`(datetime('now'))`);


export const accounts = sqliteTable('accounts', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	type: text('type', { enum: ACCOUNT_TYPES }).notNull(),
	/** Titulaire(s) libre(s) : « Alex », « Sam », « Commun »… */
	owner: text('owner').notNull().default(''),
	/** Banque ou gestionnaire de l'épargne salariale */
	institution: text('institution').notNull().default(''),
	/** Solde à la date d'ouverture du suivi, en centimes */
	initialBalance: integer('initial_balance').notNull().default(0),
	initialDate: text('initial_date').notNull(),
	/** Compté dans le budget mensuel (vrai pour les comptes du quotidien) */
	inBudget: integer('in_budget', { mode: 'boolean' }).notNull().default(true),
	/** Livrets : taux en points de base (300 = 3,00 %) et plafond en centimes */
	interestRate: integer('interest_rate'),
	ceiling: integer('ceiling'),
	/** Épargne salariale : date de disponibilité (déblocage) */
	unlockDate: text('unlock_date'),
	/** Alerte quand le solde passe sous ce montant (centimes) ; vide = pas d'alerte (sauf découvert) */
	lowBalance: integer('low_balance'),
	color: text('color').notNull().default('#6366f1'),
	sortOrder: integer('sort_order').notNull().default(0),
	archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
	/** Numéro de compte lu dans les relevés importés : choisit le compte automatiquement */
	bankRef: text('bank_ref'),
	createdAt: createdAt()
});

/**
 * Valorisations ponctuelles (épargne salariale surtout) : la valeur réelle d'un
 * PEE/PER bouge avec les marchés, indépendamment des versements.
 */
export const valuations = sqliteTable(
	'valuations',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		accountId: integer('account_id')
			.notNull()
			.references(() => accounts.id, { onDelete: 'cascade' }),
		date: text('date').notNull(),
		value: integer('value').notNull(),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('valuations_account_date').on(t.accountId, t.date)]
);


export const categories = sqliteTable(
	'categories',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		name: text('name').notNull(),
		group: text('group', { enum: CATEGORY_GROUPS }).notNull(),
		/** Budget mensuel prévu par défaut, en centimes (surchargeable par mois) */
		defaultBudget: integer('default_budget').notNull().default(0),
		color: text('color').notNull().default('#64748b'),
		icon: text('icon').notNull().default('tag'),
		sortOrder: integer('sort_order').notNull().default(0),
		archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('categories_group_name').on(t.group, t.name)]
);

/** Budget prévu d'un mois donné, quand il diffère du budget par défaut. */
export const budgets = sqliteTable(
	'budgets',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		month: text('month').notNull(),
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'cascade' }),
		amount: integer('amount').notNull()
	},
	(t) => [uniqueIndex('budgets_month_category').on(t.month, t.categoryId)]
);

/**
 * Échéances récurrentes : frais fixes et crédits (jour du mois, montant).
 * Chaque mois, elles forment la liste « payé ✓ » ; payer une échéance crée
 * la transaction correspondante (liée par recurring_id).
 */

export const recurring = sqliteTable('recurring', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	/** depense (frais fixe, crédit…), revenu (salaire…) ou virement (versement épargne) */
	kind: text('kind', { enum: RECURRING_KINDS }).notNull().default('depense'),
	/** Facultative pour un virement */
	categoryId: integer('category_id').references(() => categories.id, { onDelete: 'restrict' }),
	accountId: integer('account_id')
		.notNull()
		.references(() => accounts.id, { onDelete: 'restrict' }),
	/** Virement : compte d'arrivée */
	toAccountId: integer('to_account_id').references(() => accounts.id, { onDelete: 'restrict' }),
	/** Montant positif en centimes */
	amount: integer('amount').notNull(),
	dayOfMonth: integer('day_of_month').notNull(),
	frequency: text('frequency', { enum: FREQUENCIES }).notNull().default('mensuel'),
	/** Premier et dernier mois concernés ('YYYY-MM'), fin facultative (crédits) */
	startMonth: text('start_month').notNull(),
	endMonth: text('end_month'),
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
	createdAt: createdAt()
});

/** Historique des imports de relevés bancaires. */
export const imports = sqliteTable('imports', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	accountId: integer('account_id')
		.notNull()
		.references(() => accounts.id, { onDelete: 'cascade' }),
	filename: text('filename').notNull(),
	format: text('format').notNull(),
	added: integer('added').notNull().default(0),
	/** Opérations déjà saisies à la main, rapprochées au lieu d'être recréées */
	linked: integer('linked').notNull().default(0),
	skipped: integer('skipped').notNull().default(0),
	/** Solde de départ du compte avant ajustement, pour pouvoir annuler l'import */
	balanceBefore: integer('balance_before'),
	initialDateBefore: text('initial_date_before'),
	/** Import d'historique Excel : modifications à défaire en cas d'annulation (JSON) */
	undo: text('undo'),
	createdAt: createdAt()
});

/** Règles de catégorisation automatique à l'import (« LECLERC » → Courses). */
export const rules = sqliteTable('rules', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	pattern: text('pattern').notNull(),
	categoryId: integer('category_id')
		.notNull()
		.references(() => categories.id, { onDelete: 'cascade' }),
	priority: integer('priority').notNull().default(0),
	createdAt: createdAt()
});

/**
 * Transactions. Le montant est signé : négatif = sortie, positif = entrée.
 * Un virement entre deux comptes = deux lignes partageant le même transfer_id.
 */
export const transactions = sqliteTable(
	'transactions',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		accountId: integer('account_id')
			.notNull()
			.references(() => accounts.id, { onDelete: 'cascade' }),
		date: text('date').notNull(),
		amount: integer('amount').notNull(),
		categoryId: integer('category_id').references(() => categories.id, {
			onDelete: 'set null'
		}),
		label: text('label').notNull().default(''),
		note: text('note').notNull().default(''),
		transferId: text('transfer_id'),
		recurringId: integer('recurring_id').references(() => recurring.id, {
			onDelete: 'set null'
		}),
		importId: integer('import_id').references(() => imports.id, { onDelete: 'set null' }),
		/** Empreinte de la ligne de relevé importée, pour ne jamais l'importer deux fois */
		importHash: text('import_hash'),
		/** Pointée / rapprochée avec le relevé */
		reconciled: integer('reconciled', { mode: 'boolean' }).notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [
		index('transactions_account_date').on(t.accountId, t.date),
		index('transactions_date').on(t.date),
		index('transactions_category').on(t.categoryId),
		index('transactions_transfer').on(t.transferId),
		uniqueIndex('transactions_import_hash').on(t.accountId, t.importHash)
	]
);

/** Réglages clé/valeur (devise, secret de session…). */
export const settings = sqliteTable('settings', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});

/**
 * Objectifs d'épargne : des enveloppes dans un compte (un même livret peut en
 * porter plusieurs). Le montant mis de côté est la somme des mouvements.
 */
export const goals = sqliteTable('goals', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	accountId: integer('account_id')
		.notNull()
		.references(() => accounts.id, { onDelete: 'cascade' }),
	/** Montant visé, en centimes */
	target: integer('target').notNull(),
	/** Date visée 'YYYY-MM-DD', facultative */
	targetDate: text('target_date'),
	/** Versement automatique dans l'enveloppe chaque mois (centimes, 0 = aucun) */
	monthly: integer('monthly').notNull().default(0),
	icon: text('icon').notNull().default('target'),
	color: text('color').notNull().default('#10b981'),
	archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
	createdAt: createdAt()
});

/** Mouvements d'une enveloppe : + affecter, − retirer ; « auto » = versement mensuel. */
export const goalMoves = sqliteTable(
	'goal_moves',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		goalId: integer('goal_id')
			.notNull()
			.references(() => goals.id, { onDelete: 'cascade' }),
		date: text('date').notNull(),
		amount: integer('amount').notNull(),
		note: text('note').notNull().default(''),
		/** Mois 'YYYY-MM' du versement automatique (un seul par mois et par objectif) */
		autoMonth: text('auto_month'),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('goal_moves_auto').on(t.goalId, t.autoMonth)]
);

export type Goal = typeof goals.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Recurring = typeof recurring.$inferSelect;
