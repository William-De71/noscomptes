import { monthBudget } from '#lib/server/budget.ts';
import { parseMonth } from '#lib/format.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const month = parseMonth(url.searchParams.get('mois'));
	return { month, budget: monthBudget(month) };
};
