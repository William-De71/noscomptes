import type { AccountType, CategoryGroup } from '#lib/constants.ts';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
	courant: 'Compte courant',
	joint: 'Compte joint',
	livret: 'Livret d’épargne',
	epargne_salariale: 'Épargne salariale',
	especes: 'Espèces',
	autre: 'Autre'
};

export const CATEGORY_GROUP_LABELS: Record<CategoryGroup, string> = {
	revenu: 'Revenus',
	depense: 'Dépenses',
	frais_fixe: 'Frais fixes',
	credit: 'Crédits / Dettes',
	epargne: 'Épargne & placements'
};

export const ACCOUNT_COLORS = [
	'#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#64748b'
];
