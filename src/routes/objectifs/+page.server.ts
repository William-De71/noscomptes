import { SAVINGS_ACCOUNT_TYPES } from '#lib/constants.ts';
import { listAccounts } from '#lib/server/accounts.ts';
import { envelopes, listGoals, runAutoMoves } from '#lib/server/goals.ts';
import { moveAction } from '#lib/server/goalForm.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	runAutoMoves();
	const accounts = listAccounts({ includeArchived: true });
	const env = envelopes(accounts);
	const sections = accounts
		.filter((a) => env.get(a.id)!.goals.length)
		.map((a) => ({ id: a.id, name: a.name, type: a.type, color: a.color, ...env.get(a.id)! }));
	return {
		sections,
		archived: listGoals({ includeArchived: true, accounts }).filter((g) => g.archived),
		hasSavings: accounts.some((a) => !a.archived && SAVINGS_ACCOUNT_TYPES.includes(a.type))
	};
};

export const actions: Actions = {
	mouvement: ({ request }) => moveAction(request, null)
};
