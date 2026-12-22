import { savingsOverview } from '#lib/server/savings.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => savingsOverview();
