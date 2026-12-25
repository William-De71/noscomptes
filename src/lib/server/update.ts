// Nouvelles versions de Nos Comptes : la dernière release GitHub est comparée à la
// version installée. Seule cette question part sur Internet, sans aucune donnée.
//
// « Mettre à jour maintenant » passe par Watchtower (facultatif, voir
// compose.yaml) : Nos Comptes n'a pas accès à Docker, il demande à Watchtower de
// télécharger l'image et de recréer son conteneur.
import { eq } from 'drizzle-orm';
import { NOSCOMPTES_IMAGE, UPDATER_TOKEN, UPDATER_URL } from '$app/env/private';
import { imageKind, isNewer } from '#lib/version.ts';
import { version } from '../../../package.json';
import { createBackup } from './backup.ts';
import { db } from './db/index.ts';
import { settings } from './db/schema.ts';

export { version };

const LATEST_URL = 'https://api.github.com/repos/William-De71/noscomptes/releases/latest';
export const RELEASES_URL = 'https://github.com/William-De71/noscomptes/releases';
const KEY = 'update';
const EVERY = 6 * 3_600_000;

type Stored = { version: string | null; url: string | null; publishedAt: string | null; checkedAt: string | null; error: string | null };
const EMPTY: Stored = { version: null, url: null, publishedAt: null, checkedAt: null, error: null };

function stored(): Stored {
	const row = db.select().from(settings).where(eq(settings.key, KEY)).get();
	return row ? { ...EMPTY, ...(JSON.parse(row.value) as Partial<Stored>) } : EMPTY;
}

function save(state: Stored) {
	const value = JSON.stringify(state);
	db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();
}

/** État connu, sans appel réseau : l'affichage des pages n'attend jamais GitHub. */
export function updateStatus() {
	const latest = stored();
	const available = !!latest.version && isNewer(latest.version, version);
	const image = imageKind(NOSCOMPTES_IMAGE, available ? latest.version! : undefined);
	return { current: version, latest, available, image, updater: !!UPDATER_TOKEN, canInstall: available && !!UPDATER_TOKEN && image === 'suivie' };
}

/** Interroge GitHub. En cas d'échec, la dernière version connue est gardée. */
export async function checkForUpdate() {
	const previous = stored();
	try {
		const res = await fetch(LATEST_URL, {
			headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'noscomptes' },
			signal: AbortSignal.timeout(15_000)
		});
		// Dépôt sans aucune version publiée : ce n'est pas une panne
		if (res.status === 404) return save({ ...EMPTY, checkedAt: new Date().toISOString() });
		if (!res.ok) throw new Error(`GitHub a répondu ${res.status}`);
		const r = (await res.json()) as { tag_name: string; html_url: string; published_at: string };
		save({ version: r.tag_name.replace(/^v/, ''), url: r.html_url, publishedAt: r.published_at, checkedAt: new Date().toISOString(), error: null });
	} catch (e) {
		const message = e instanceof Error && e.message.startsWith('GitHub a répondu') ? e.message : 'GitHub est injoignable depuis le serveur';
		save({ ...previous, error: message });
	}
}

/** Sauvegarde la base, puis demande la mise à jour. Renvoie un message en cas d'échec. */
export async function installUpdate(): Promise<string | null> {
	if (!updateStatus().canInstall) return 'La mise à jour depuis l’application n’est pas possible avec cette installation.';
	try {
		await createBackup('manuelle');
	} catch (e) {
		console.error('[noscomptes] échec de la sauvegarde avant mise à jour', e);
		return 'La sauvegarde préalable a échoué : la mise à jour n’a pas été lancée.';
	}
	try {
		// async : Watchtower répond tout de suite, puis remplace ce conteneur
		const res = await fetch(`${UPDATER_URL.replace(/\/+$/, '')}/v1/update?async=true`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${UPDATER_TOKEN}` },
			signal: AbortSignal.timeout(15_000)
		});
		if (res.status === 401) return 'Watchtower a refusé le jeton : vérifie WATCHTOWER_TOKEN, puis relance docker compose up -d.';
		if (res.status === 429) return 'Une mise à jour est déjà en cours.';
		if (!res.ok) return `Watchtower a répondu ${res.status}.`;
	} catch (e) {
		console.error('[noscomptes] Watchtower injoignable', e);
		return 'Watchtower est injoignable : vérifie que COMPOSE_PROFILES=updater est dans .env et que son conteneur tourne.';
	}
	return null;
}

/** Vérification automatique, une minute après le démarrage puis toutes les 6 heures. */
export function startUpdateCheck() {
	setTimeout(checkForUpdate, 60_000).unref();
	setInterval(checkForUpdate, EVERY).unref();
}
