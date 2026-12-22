import { tlsInfo } from '#lib/server/tls.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => ({
	tls: tlsInfo(),
	secure: url.protocol === 'https:',
	httpsUrl: `https://${url.host}/`,
	authenticated: locals.authenticated
});
