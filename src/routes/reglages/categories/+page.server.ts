import { listCategories } from '#lib/server/categories.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ categories: listCategories({ includeArchived: true }) });
