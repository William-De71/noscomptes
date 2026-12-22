import { envelopes } from '#lib/server/goals.ts';
import { savingsOverview } from '#lib/server/savings.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const env = envelopes();
	return {
		...savingsOverview(),
		// Objectifs portés par chaque compte : nombre et montant affecté
		goals: Object.fromEntries([...env].filter(([, e]) => e.goals.length).map(([id, e]) => [id, { count: e.goals.length, allocated: e.allocated }]))
	};
};
