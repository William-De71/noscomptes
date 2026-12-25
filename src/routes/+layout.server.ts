import { alertCount } from '#lib/server/alerts.ts';
import { authEnabled } from '#lib/server/security.ts';
import { updateStatus } from '#lib/server/update.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	// Rien sur la version avant la connexion
	const update = locals.authenticated ? updateStatus() : null;
	return {
		authenticated: locals.authenticated,
		authEnabled: authEnabled(),
		// Badge du menu : recalculé à chaque navigation et après chaque action
		alerts: locals.authenticated ? alertCount() : 0,
		version: update?.current ?? null,
		newVersion: update?.available ? update.latest.version : null
	};
};
