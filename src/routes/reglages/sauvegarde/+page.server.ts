import { fail } from '@sveltejs/kit';
import { listAccounts } from '#lib/server/accounts.ts';
import { backupDir, backupKeep, createBackup, deleteBackup, listBackups } from '#lib/server/backup.ts';
import { copyDir, copyKeep, copyStatus, MARKER, syncCopy } from '#lib/server/backupCopy.ts';
import { monthsWithData } from '#lib/server/transactions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	backups: listBackups(),
	keep: backupKeep,
	// Le chemin dans le conteneur n'aide personne : on ne montre que le nom du dossier
	folder: backupDir.split('/').at(-1),
	accounts: listAccounts({ includeArchived: true }).map((a) => ({ id: a.id, name: a.name, archived: a.archived })),
	years: [...new Set(monthsWithData().map((m) => m.slice(0, 4)))],
	copy: copyDir ? { dir: copyDir, keep: copyKeep, marker: MARKER, status: copyStatus() } : null
});

export const actions: Actions = {
	sauvegarder: async () => {
		try {
			return { created: await createBackup('manuelle') };
		} catch (e) {
			console.error('[noscomptes] échec de la sauvegarde', e);
			return fail(500, { message: 'La sauvegarde a échoué : vérifie la place disponible et les droits sur le dossier des données.' });
		}
	},
	copier: async () => {
		const status = await syncCopy();
		if (!status) return fail(400, { copyMessage: 'Aucun dossier de copie configuré (BACKUP_COPY_DIR).' });
		if (status.error) return fail(500, { copyMessage: `La copie a échoué : ${status.error}.` });
		return { copied: status.copied };
	},
	supprimer: async ({ request }) => {
		deleteBackup(String((await request.formData()).get('nom') ?? ''));
	}
};
