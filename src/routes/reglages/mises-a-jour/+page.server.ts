import { fail } from '@sveltejs/kit';
import { checkForUpdate, installUpdate, RELEASES_URL, updateStatus } from '#lib/server/update.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ status: updateStatus(), releasesUrl: RELEASES_URL });

export const actions: Actions = {
	rechercher: async () => {
		await checkForUpdate();
	},
	installer: async () => {
		const message = await installUpdate();
		if (message) return fail(502, { message });
		return { started: true };
	}
};
