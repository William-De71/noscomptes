import { sqlite } from '#lib/server/db/index.ts';

/** Utilisé par le healthcheck Docker. */
export function GET() {
	sqlite.prepare('SELECT 1').get();
	return new Response('ok');
}
