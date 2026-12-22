// Constantes partagées entre le serveur (schéma) et l'interface.

export const ACCOUNT_TYPES = ['courant', 'joint', 'livret', 'epargne_salariale', 'especes', 'autre'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const CATEGORY_GROUPS = ['revenu', 'depense', 'frais_fixe', 'credit', 'epargne'] as const;
export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];

export const FREQUENCIES = ['mensuel', 'trimestriel', 'semestriel', 'annuel'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
/** Nombre de mois entre deux échéances. */
export const FREQUENCY_MONTHS: Record<Frequency, number> = { mensuel: 1, trimestriel: 3, semestriel: 6, annuel: 12 };

export const RECURRING_KINDS = ['depense', 'revenu', 'virement'] as const;
export type RecurringKind = (typeof RECURRING_KINDS)[number];

/** Types de compte « du quotidien », comptés par défaut dans le budget mensuel. */
export const BUDGET_ACCOUNT_TYPES: AccountType[] = ['courant', 'joint', 'especes'];
/** Types de compte d'épargne. */
export const SAVINGS_ACCOUNT_TYPES: AccountType[] = ['livret', 'epargne_salariale'];
