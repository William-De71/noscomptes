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
	BACKUP_COPY_DIR: {
		description: 'Dossier de copie des sauvegardes (NAS, disque…), monté dans le conteneur. Vide : pas de copie.',
		schema: optional
	},
	BACKUP_COPY_KEEP: {
		description: 'Nombre de sauvegardes automatiques gardées dans le dossier de copie (défaut : 90)',
		schema: (v) => {
			const n = v === undefined || v === '' ? 90 : Number(v);
			if (!Number.isInteger(n) || n < 1) throw new Error('BACKUP_COPY_KEEP doit être un entier supérieur ou égal à 1');
			return n;
		}
	},
	TLS_HOSTS: {
		description: 'Adresses du serveur (IP fixe, nom) pour le HTTPS local, séparées par des virgules. Vide : HTTP.',
		schema: optional
	},
	TLS_DIR: {
		description: 'Dossier des certificats HTTPS (défaut : dossier « tls » à côté de la base ; fixé par server.js)',
		schema: optional
	},
	NOSCOMPTES_IMAGE: {
		description: 'Image du conteneur (fixée par compose.yaml), pour savoir si elle suit les nouvelles versions',
		schema: optional
	},
	UPDATER_URL: {
		description: 'Adresse de Watchtower (défaut : http://watchtower:8080)',
		schema: (v) => v || 'http://watchtower:8080'
	},
	UPDATER_TOKEN: {
		description: 'Jeton de Watchtower. Vide : pas de bouton « Mettre à jour maintenant ».',
		schema: optional
	},
	ALLOWED_NETWORKS: {
		description: 'Réseaux autorisés (CIDR séparés par des virgules). Défaut : réseaux privés.',
		schema: optional
	}
});
