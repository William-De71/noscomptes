import { authEnabled } from '#lib/server/security.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	authenticated: locals.authenticated,
	authEnabled: authEnabled()
});
