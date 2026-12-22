import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { categories } from '#lib/server/db/schema.ts';
import { CATEGORY_GROUPS, type CategoryGroup } from '#lib/constants.ts';
import { categoryUsage, getCategory } from '#lib/server/categories.ts';
import { amount, color, FormError, intId, oneOf, required, str } from '#lib/server/forms.ts';
import { ICONS } from '#lib/icons.ts';
import { applyDefaultBudget } from '#lib/server/budget.ts';
import { currentMonth } from '#lib/format.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	if (params.id === 'nouvelle') {
		const g = url.searchParams.get('group') as CategoryGroup;
		return { category: null, group: CATEGORY_GROUPS.includes(g) ? g : 'depense', usage: 0 };
	}
	const id = intId(params.id);
	const category = id ? getCategory(id) : undefined;
	if (!category) error(404, 'Catégorie introuvable');
	return { category, group: category.group, usage: categoryUsage(category.id) };
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const data = await request.formData();
		try {
			const icon = str(data, 'icon');
			const values = {
				name: required(data, 'name', 'Le nom'),
				group: oneOf(data, 'group', CATEGORY_GROUPS, 'Groupe'),
				defaultBudget: Math.abs(amount(data, 'defaultBudget', 'Le budget') ?? 0),
				icon: icon in ICONS ? icon : 'tag',
				color: color(data, 'color', '#64748b')
			};
			if (params.id === 'nouvelle') db.insert(categories).values(values).run();
			else {
				// Le budget par défaut change à partir du mois en cours (les mois passés gardent leur prévu)
				const { defaultBudget, ...rest } = values;
				db.update(categories).set(rest).where(eq(categories.id, Number(params.id))).run();
				if (getCategory(Number(params.id))?.defaultBudget !== defaultBudget)
					applyDefaultBudget(Number(params.id), defaultBudget, currentMonth());
			}
		} catch (e) {
			if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
			if (e instanceof Error && e.message.includes('UNIQUE'))
				return fail(400, { error: { field: 'name', message: 'Une catégorie porte déjà ce nom dans ce groupe.' } });
			throw e;
		}
		redirect(303, '/reglages/categories');
	},

	archive: ({ params }) => {
		const c = getCategory(Number(params.id));
		if (!c) error(404);
		db.update(categories).set({ archived: !c.archived }).where(eq(categories.id, c.id)).run();
		redirect(303, '/reglages/categories');
	},

	delete: ({ params }) => {
		const id = intId(params.id);
		if (!id) error(404);
		if (categoryUsage(id) > 0)
			return fail(400, { error: { field: 'delete', message: 'Catégorie utilisée : archive-la plutôt.' } });
		db.delete(categories).where(eq(categories.id, id)).run();
		redirect(303, '/reglages/categories');
	}
};
