import { alertCount } from '#lib/server/alerts.ts';
import { authEnabled } from '#lib/server/security.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	authenticated: locals.authenticated,
	authEnabled: authEnabled(),
	// Badge du menu : recalculé à chaque navigation et après chaque action
	alerts: locals.authenticated ? alertCount() : 0
});
