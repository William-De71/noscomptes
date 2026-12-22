// Sauvegardes de la base SQLite : copie à chaud (API de sauvegarde de SQLite,
// cohérente même pendant une écriture), une fois par jour automatiquement, ou à
// la demande. Les copies automatiques au-delà de BACKUP_KEEP sont supprimées ;
// les copies manuelles restent jusqu'à ce qu'on les supprime.
import { existsSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { BACKUP_DIR, BACKUP_KEEP } from '$app/env/private';
import { syncCopy } from './backupCopy.ts';
import { dbPath, sqlite } from './db/index.ts';

export type BackupKind = 'auto' | 'manuelle';
export type Backup = { name: string; kind: BackupKind; date: string; size: number };

export const backupDir = resolve(BACKUP_DIR ?? join(dirname(dbPath), 'sauvegardes'));
export const backupKeep = BACKUP_KEEP;

// noscomptes-2026-12-22_031500-auto.db
export const NAME = /^noscomptes-(\d{4}-\d{2}-\d{2})_(\d{2})(\d{2})(\d{2})-(auto|manuelle)\.db$/;
const pad = (n: number) => String(n).padStart(2, '0');

/** Date et heure locales (fuseau du conteneur, TZ) : « 2026-12-22 » et « 031500 ». */
function stamp(d = new Date()) {
	return {
		day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
		time: `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
	};
}

export function listBackups(): Backup[] {
	if (!existsSync(backupDir)) return [];
	return readdirSync(backupDir)
		.map((name) => {
			const m = NAME.exec(name);
			if (!m) return null;
			return { name, kind: m[5] as BackupKind, date: `${m[1]}T${m[2]}:${m[3]}:${m[4]}`, size: statSync(join(backupDir, name)).size };
		})
		.filter((b): b is Backup => b !== null)
		.sort((a, b) => b.date.localeCompare(a.date) || b.name.localeCompare(a.name));
}

/** Chemin d'une sauvegarde existante, ou null (le nom est vérifié : pas de « ../ »). */
export function backupPath(name: string) {
	if (!NAME.test(name)) return null;
	const path = join(backupDir, name);
	return existsSync(path) ? path : null;
}

let running: Promise<string> | null = null;

export function createBackup(kind: BackupKind): Promise<string> {
	// Deux demandes simultanées partagent la même copie
	running ??= (async () => {
		try {
			mkdirSync(backupDir, { recursive: true });
			const { day, time } = stamp();
			const name = `noscomptes-${day}_${time}-${kind}.db`;
			const tmp = join(backupDir, `.${name}.part`);
			await sqlite.backup(tmp);
			renameSync(tmp, join(backupDir, name)); // la copie n'apparaît qu'une fois complète
			if (kind === 'auto') prune();
			void syncCopy(); // copie externe en arrière-plan, sans attendre
			return name;
		} finally {
			running = null;
		}
	})();
	return running;
}

export function deleteBackup(name: string) {
	const path = backupPath(name);
	if (path) unlinkSync(path);
}

/** Ne garde que les BACKUP_KEEP sauvegardes automatiques les plus récentes. */
function prune() {
	for (const b of listBackups().filter((b) => b.kind === 'auto').slice(Math.max(backupKeep, 1))) deleteBackup(b.name);
}

/** Sauvegarde automatique : une par jour, vérifiée toutes les heures. */
export function startAutoBackup() {
	if (backupKeep === 0) return;
	const check = async () => {
		const today = stamp().day;
		if (listBackups().some((b) => b.kind === 'auto' && b.date.startsWith(today))) {
			void syncCopy(); // rattrape les copies manquées (NAS éteint la veille…)
			return;
		}
		try {
			const name = await createBackup('auto');
			console.log(`[noscomptes] sauvegarde automatique : ${name}`);
		} catch (e) {
			console.error('[noscomptes] échec de la sauvegarde automatique', e);
		}
	};
	setTimeout(check, 60_000).unref();
	setInterval(check, 3_600_000).unref();
}
