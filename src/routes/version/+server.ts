import { json } from '@sveltejs/kit';
import { version } from '#lib/server/update.ts';

/** Interrogé pendant une mise à jour, pour savoir quand la nouvelle version répond. */
export const GET = () => json({ version }, { headers: { 'Cache-Control': 'no-store' } });
