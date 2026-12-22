// Variables d'environnement de l'application (toutes facultatives, côté serveur).
import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => (value ? value : undefined);

export const variables = defineEnvVars({
	DATABASE_PATH: {
		description: 'Chemin du fichier SQLite (défaut : data/noscomptes.db)',
		schema: (v) => v || 'data/noscomptes.db'
	},
	MIGRATIONS_DIR: {
		description: 'Dossier des migrations SQL (défaut : drizzle)',
		schema: (v) => v || 'drizzle'
	},
	APP_PASSWORD: {
		description: 'Mot de passe d’accès. Vide : pas de connexion demandée (déconseillé hors développement).',
		schema: optional
	},
	SESSION_SECRET: {
		description: 'Secret de signature des cookies. Vide : généré et gardé en base.',
		schema: optional
	},
	BACKUP_DIR: {
		description: 'Dossier des sauvegardes (défaut : dossier « sauvegardes » à côté de la base)',
		schema: optional
	},
	BACKUP_KEEP: {
		description: 'Nombre de sauvegardes automatiques quotidiennes gardées (défaut : 30 ; 0 = pas de sauvegarde automatique)',
		schema: (v) => {
			const n = v === undefined || v === '' ? 30 : Number(v);
			if (!Number.isInteger(n) || n < 0) throw new Error('BACKUP_KEEP doit être un entier positif ou nul');
			return n;
		}
	},
	ALLOWED_NETWORKS: {
		description: 'Réseaux autorisés (CIDR séparés par des virgules). Défaut : réseaux privés.',
		schema: optional
	}
});
