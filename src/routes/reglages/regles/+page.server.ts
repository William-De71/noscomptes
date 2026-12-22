import { fail } from '@sveltejs/kit';
import { intId, str } from '#lib/server/forms.ts';
import { applyRulesToUncategorized, deleteRule, listRules, saveRule, uncategorizedMatches } from '#lib/server/rules.ts';
import { activeCategories } from '#lib/server/transactions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	rules: listRules(),
	categories: activeCategories(),
	pending: uncategorizedMatches()
});

export const actions: Actions = {
	ajouter: async ({ request }) => {
		const data = await request.formData();
		const pattern = str(data, 'pattern');
		const categoryId = intId(str(data, 'categoryId'));
		if (!pattern) return fail(400, { error: { field: 'pattern', message: 'Indique le texte à chercher dans le libellé.' } });
		if (!categoryId || !activeCategories().some((c) => c.id === categoryId))
			return fail(400, { error: { field: 'categoryId', message: 'Choisis une catégorie.' } });
		saveRule(pattern, categoryId);
		return { added: true };
	},
	supprimer: async ({ request }) => {
		const id = intId(String((await request.formData()).get('id')));
		if (id) deleteRule(id);
	},
	appliquer: () => ({ applied: applyRulesToUncategorized() })
};
