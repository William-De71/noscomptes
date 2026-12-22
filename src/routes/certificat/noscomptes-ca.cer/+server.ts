import { error } from '@sveltejs/kit';
import { caDer } from '#lib/server/tls.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	const der = caDer();
	if (!der) error(404, 'HTTPS non configuré');
	return new Response(new Uint8Array(der), {
		headers: {
			'Content-Type': 'application/x-x509-ca-cert',
			'Content-Disposition': 'attachment; filename="noscomptes-ca.cer"',
			'Cache-Control': 'no-store'
		}
	});
};
