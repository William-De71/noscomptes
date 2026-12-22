import { yearSummary } from '#lib/server/bilan.ts';
import { currentMonth } from '#lib/format.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const param = Number(url.searchParams.get('annee'));
	const year = Number.isInteger(param) && param > 1970 && param < 2100 ? param : Number(currentMonth().slice(0, 4));
	return { year, summary: yearSummary(year) };
};
