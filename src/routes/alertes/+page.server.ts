import { computeAlerts, dismissAlert, restoreAlerts } from '#lib/server/alerts.ts';
import { str } from '#lib/server/forms.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => computeAlerts({ includeDismissed: true });

export const actions: Actions = {
	masquer: async ({ request }) => {
		const key = str(await request.formData(), 'key');
		if (key) dismissAlert(key);
	},
	reafficher: () => restoreAlerts()
};
