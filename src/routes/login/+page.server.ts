import { fail, redirect } from '@sveltejs/kit';
import {
	authEnabled,
	checkPassword,
	clearFailedLogins,
	createSessionToken,
	loginBlockedFor,
	recordFailedLogin,
	SESSION_COOKIE,
	SESSION_DAYS
} from '#lib/server/security.ts';
import type { Actions, PageServerLoad } from './$types';

/** N'accepte que des chemins internes, pour éviter toute redirection externe. */
const safeTarget = (value: string | null) =>
	value && value.startsWith('/') && !value.startsWith('//') ? value : '/';

export const load: PageServerLoad = ({ locals, url }) => {
	if (!authEnabled() || locals.authenticated) redirect(303, safeTarget(url.searchParams.get('redirect')));
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const address = getClientAddress();
		const wait = loginBlockedFor(address);
		if (wait) return fail(429, { error: `Trop d’essais. Réessaie dans ${Math.ceil(wait / 60)} min.` });

		const data = await request.formData();
		if (!checkPassword(String(data.get('password') ?? ''))) {
			recordFailedLogin(address);
			return fail(401, { error: 'Mot de passe incorrect.' });
		}

		clearFailedLogins(address);
		cookies.set(SESSION_COOKIE, createSessionToken(), {
			path: '/',
			httpOnly: true,
			sameSite: 'strict',
			// Réseau local en HTTP : un cookie « Secure » ne serait jamais renvoyé.
			secure: url.protocol === 'https:',
			maxAge: SESSION_DAYS * 24 * 3600
		});
		redirect(303, safeTarget(url.searchParams.get('redirect')));
	}
};
