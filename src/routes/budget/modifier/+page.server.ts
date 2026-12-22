import { fail, redirect } from '@sveltejs/kit';
import { applyDefaultBudget, budgetForm, setMonthBudget } from '#lib/server/budget.ts';
import { amount, FormError, str } from '#lib/server/forms.ts';
import { parseMonth } from '#lib/format.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const month = parseMonth(url.searchParams.get('mois'));
	return { month, categories: budgetForm(month) };
};

export const actions: Actions = {
	save: async ({ request, url }) => {
		const month = parseMonth(url.searchParams.get('mois'));
		const data = await request.formData();
		const scope = str(data, 'scope') === 'mois' ? 'mois' : 'suivants';
		const current = budgetForm(month);

		const changes: { id: number; amount: number }[] = [];
		try {
			for (const c of current) {
				const value = Math.abs(amount(data, `b${c.id}`, c.name) ?? 0);
				if (value !== c.amount) changes.push({ id: c.id, amount: value });
			}
		} catch (e) {
			if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
			throw e;
		}

		for (const c of changes) {
			if (scope === 'suivants') applyDefaultBudget(c.id, c.amount, month);
			else setMonthBudget(c.id, c.amount, month);
		}
		redirect(303, `/budget?mois=${month}`);
	}
};
