// Catégories de départ, génériques et sans budget : chacun les adapte et
// saisit ses montants depuis Réglages → Catégories ou Budget → Modifier.
// Elles ne sont insérées qu'au premier démarrage (table vide).
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { categories, type CategoryGroup } from './schema';

type Seed = { name: string; budget?: number; icon: string; color: string };

const SEED: Record<CategoryGroup, Seed[]> = {
	revenu: [
		{ name: 'Salaires', icon: 'briefcase', color: '#10b981' },
		{ name: 'Remboursements santé', icon: 'heart-pulse', color: '#06b6d4' },
		{ name: 'Allocations', icon: 'hand-coins', color: '#0ea5e9' },
		{ name: 'Autres revenus', icon: 'coins', color: '#22c55e' }
	],
	depense: [
		{ name: 'Carburant', icon: 'fuel', color: '#f97316' },
		{ name: 'Entretien véhicules', icon: 'wrench', color: '#fb923c' },
		{ name: 'Parking et péages', icon: 'car', color: '#fdba74' },
		{ name: 'Courses alimentaires', icon: 'shopping-cart', color: '#ef4444' },
		{ name: 'Hygiène et entretien', icon: 'spray-can', color: '#f43f5e' },
		{ name: 'Santé', icon: 'stethoscope', color: '#ec4899' },
		{ name: 'Sorties et restaurants', icon: 'utensils', color: '#d946ef' },
		{ name: 'Culture et loisirs', icon: 'ticket', color: '#a855f7' },
		{ name: 'Vacances et week-ends', icon: 'plane', color: '#8b5cf6' },
		{ name: 'Cadeaux', icon: 'gift', color: '#6366f1' },
		{ name: 'Vêtements et chaussures', icon: 'shirt', color: '#3b82f6' },
		{ name: 'Éducation et formation', icon: 'graduation-cap', color: '#0ea5e9' },
		{ name: 'Maison et équipement', icon: 'sofa', color: '#84cc16' },
		{ name: 'Chauffage', icon: 'flame', color: '#eab308' },
		{ name: 'High-tech', icon: 'laptop', color: '#64748b' },
		{ name: 'Animaux', icon: 'paw-print', color: '#a16207' },
		{ name: 'Coiffeur et beauté', icon: 'scissors', color: '#be185d' },
		{ name: 'Retraits d’espèces', icon: 'banknote', color: '#78716c' },
		{ name: 'Divers', icon: 'tag', color: '#94a3b8' }
	],
	frais_fixe: [
		{ name: 'Loyer', icon: 'house', color: '#7c3aed' },
		{ name: 'Internet', icon: 'wifi', color: '#0284c7' },
		{ name: 'Téléphonie mobile', icon: 'smartphone', color: '#2563eb' },
		{ name: 'Assurances', icon: 'shield', color: '#0369a1' },
		{ name: 'Électricité', icon: 'zap', color: '#eab308' },
		{ name: 'Eau', icon: 'droplet', color: '#0ea5e9' },
		{ name: 'Impôts et taxes', icon: 'landmark', color: '#57534e' },
		{ name: 'Frais bancaires', icon: 'building-2', color: '#71717a' },
		{ name: 'Abonnements', icon: 'music', color: '#16a34a' }
	],
	credit: [
		{ name: 'Crédit immobilier', icon: 'house', color: '#dc2626' },
		{ name: 'Crédit auto', icon: 'car', color: '#b91c1c' },
		{ name: 'Crédit à la consommation', icon: 'credit-card', color: '#991b1b' }
	],
	// Mouvements propres aux comptes d'épargne (les versements depuis le compte
	// courant sont, eux, des virements entre comptes).
	epargne: [
		{ name: 'Intérêts', icon: 'percent', color: '#059669' },
		{ name: 'Intéressement', icon: 'building', color: '#0d9488' },
		{ name: 'Participation', icon: 'building', color: '#0f766e' },
		{ name: 'Abondement employeur', icon: 'hand-coins', color: '#115e59' },
		{ name: 'Plus/moins-values', icon: 'trending-up', color: '#4f46e5' }
	]
};

export function seedIfEmpty(db: BetterSQLite3Database<Record<string, unknown>>) {
	const existing = db.select({ id: categories.id }).from(categories).limit(1).all();
	if (existing.length > 0) return;

	const rows = Object.entries(SEED).flatMap(([group, items]) =>
		items.map((c, i) => ({
			name: c.name,
			group: group as CategoryGroup,
			defaultBudget: Math.round((c.budget ?? 0) * 100),
			icon: c.icon,
			color: c.color,
			sortOrder: i
		}))
	);
	db.insert(categories).values(rows).run();
	console.log(`[noscomptes] ${rows.length} catégories de départ créées`);
}
