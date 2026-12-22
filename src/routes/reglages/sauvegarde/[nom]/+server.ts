// Téléchargement d'une sauvegarde (fichier SQLite complet).
import { error } from '@sveltejs/kit';
import { readFileSync } from 'node:fs';
import { backupPath } from '#lib/server/backup.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => {
	const path = backupPath(params.nom);
	if (!path) error(404, 'Sauvegarde introuvable');
	return new Response(readFileSync(path), {
		headers: {
			'Content-Type': 'application/vnd.sqlite3',
			'Content-Disposition': `attachment; filename="${params.nom}"`,
			'Cache-Control': 'no-store'
		}
	});
};
