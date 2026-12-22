// Variables d'environnement de l'application (toutes facultatives, côté serveur).
import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => (value ? value : undefined);

export const variables = defineEnvVars({
	DATABASE_PATH: {
		description: 'Chemin du fichier SQLite (défaut : data/budget.db)',
		schema: (v) => v || 'data/budget.db'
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
	ALLOWED_NETWORKS: {
		description: 'Réseaux autorisés (CIDR séparés par des virgules). Défaut : réseaux privés.',
		schema: optional
	}
});
