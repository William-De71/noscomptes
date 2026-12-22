// Copie externe des sauvegardes (NAS, disque USB…) : BACKUP_COPY_DIR désigne un
// dossier monté dans le conteneur. Après chaque sauvegarde, et toutes les heures,
// les sauvegardes absentes du dossier y sont copiées ; les copies automatiques
// au-delà de BACKUP_COPY_KEEP sont supprimées (les manuelles restent).
//
// Garde-fous :
// - un fichier témoin (.noscomptes-copie) doit exister dans le dossier : si le
//   NAS n'est pas monté, on ne remplit pas en silence un dossier vide du serveur ;
// - toutes les opérations sont asynchrones et limitées dans le temps : un NAS
//   qui ne répond plus ne fige jamais l'application.
import { constants } from 'node:fs';
import { access, copyFile, readdir, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { BACKUP_COPY_DIR, BACKUP_COPY_KEEP } from '$app/env/private';
import { backupDir, listBackups, NAME } from './backup.ts';
import { db } from './db/index.ts';
import { settings } from './db/schema.ts';

export const copyDir = BACKUP_COPY_DIR ? resolve(BACKUP_COPY_DIR) : null;
export const copyKeep = BACKUP_COPY_KEEP;
export const MARKER = '.noscomptes-copie';

/** Délai maximal d'une opération sur le dossier de copie. */
const TIMEOUT = 60_000;
/** Délai maximal pour copier un fichier (une base de quelques Mo). */
const FILE_TIMEOUT = 5 * 60_000;

export type CopyStatus = {
	/** Dernière tentative (ISO) */
	attempt: string | null;
	/** Dernière copie réussie (ISO) */
	success: string | null;
	/** Fichiers copiés lors de la dernière réussite */
	copied: number;
	/** Sauvegardes présentes dans le dossier de copie */
	count: number;
	/** Message d'erreur de la dernière tentative, ou null si elle a réussi */
	error: string | null;
};

const KEY = 'backup_copy_status';
const EMPTY: CopyStatus = { attempt: null, success: null, copied: 0, count: 0, error: null };

export function copyStatus(): CopyStatus {
	const row = db.select().from(settings).where(eq(settings.key, KEY)).get();
	if (!row) return EMPTY;
	try {
		return { ...EMPTY, ...JSON.parse(row.value) };
	} catch {
		return EMPTY;
	}
}

function saveStatus(status: CopyStatus) {
	const value = JSON.stringify(status);
	db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();
}

class CopyError extends Error {}

/**
 * Opérations abandonnées après leur délai mais toujours en cours : elles occupent
 * une des rares tâches de fond de Node. Tant qu'il en reste, on ne relance pas de
 * copie, sinon un NAS figé finirait par bloquer toute l'application.
 */
let stuck = 0;

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
	let timer: NodeJS.Timeout;
	return Promise.race([
		promise,
		new Promise<never>((_, reject) => {
			timer = setTimeout(() => {
				stuck++;
				promise.then(
					() => stuck--,
					() => stuck--
				);
				reject(new CopyError(`le dossier de copie ne répond pas (${what})`));
			}, ms);
		})
	]).finally(() => clearTimeout(timer));
}

/** Traduit une erreur système en message compréhensible. */
function explain(e: unknown) {
	if (e instanceof CopyError) return e.message;
	const code = (e as NodeJS.ErrnoException)?.code;
	if (code === 'EACCES' || code === 'EPERM') return 'droits insuffisants sur le dossier de copie';
	if (code === 'ENOSPC') return 'plus de place dans le dossier de copie';
	if (code === 'ENOENT') return 'dossier de copie introuvable';
	return (e as Error)?.message ?? String(e);
}

let running: Promise<CopyStatus> | null = null;

/**
 * Copie dans BACKUP_COPY_DIR les sauvegardes qui n'y sont pas encore, puis fait
 * le ménage. Sans dossier configuré, ne fait rien. Ne lève jamais d'erreur :
 * le résultat est enregistré et affiché dans Réglages › Sauvegarde.
 */
export function syncCopy(): Promise<CopyStatus | null> {
	if (!copyDir) return Promise.resolve(null);
	// Une copie à la fois ; si la précédente est bloquée (NAS figé), on ne s'empile pas
	running ??= run(copyDir).finally(() => (running = null));
	return running;
}

async function run(dir: string): Promise<CopyStatus> {
	const previous = copyStatus();
	const attempt = new Date().toISOString();
	try {
		if (stuck > 0) throw new CopyError('une copie précédente est toujours bloquée sur le dossier de copie (NAS injoignable ?) ; nouvel essai quand elle se sera débloquée');
		try {
			await withTimeout(access(join(dir, MARKER), constants.F_OK), TIMEOUT, 'vérification');
		} catch (e) {
			if (e instanceof CopyError) throw e;
			throw new CopyError(`fichier témoin ${MARKER} absent : le dossier de copie n'est pas monté, ou le témoin n'a pas encore été créé`);
		}

		const present = new Set((await withTimeout(readdir(dir), TIMEOUT, 'lecture')).filter((n) => NAME.test(n)));
		const local = listBackups();
		// Copies automatiques à garder : les plus récentes, d'un côté comme de l'autre.
		// Inutile de copier une ancienne sauvegarde qui serait aussitôt supprimée.
		const keepAuto = new Set(
			[...new Set([...present, ...local.map((b) => b.name)])]
				.filter((n) => n.endsWith('-auto.db'))
				.sort()
				.reverse()
				.slice(0, copyKeep)
		);
		let copied = 0;
		// Des plus anciennes aux plus récentes : si on est interrompu, l'ordre reste logique
		for (const b of local.toReversed()) {
			if (present.has(b.name) || (b.kind === 'auto' && !keepAuto.has(b.name))) continue;
			const tmp = join(dir, `.${b.name}.part`);
			await withTimeout(copyFile(join(backupDir, b.name), tmp), FILE_TIMEOUT, `copie de ${b.name}`);
			await withTimeout(rename(tmp, join(dir, b.name)), TIMEOUT, 'renommage');
			present.add(b.name);
			copied++;
		}

		// Ménage : seules les copies automatiques les plus anciennes sont supprimées
		for (const name of [...present].filter((n) => n.endsWith('-auto.db') && !keepAuto.has(n))) {
			await withTimeout(unlink(join(dir, name)), TIMEOUT, 'suppression');
			present.delete(name);
		}

		const status = { attempt, success: attempt, copied, count: present.size, error: null };
		saveStatus(status);
		if (copied) console.log(`[noscomptes] copie externe : ${copied} sauvegarde(s) copiée(s)`);
		return status;
	} catch (e) {
		const status = { ...previous, attempt, error: explain(e) };
		saveStatus(status);
		console.error(`[noscomptes] copie externe impossible : ${status.error}`);
		return status;
	}
}
