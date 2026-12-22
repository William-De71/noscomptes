import { fail, redirect } from '@sveltejs/kit';
import { FormError, intId } from '#lib/server/forms.ts';
import { activeAccounts, activeCategories, createTransaction, recentLabels } from '#lib/server/transactions.ts';
import { readTxForm } from '#lib/server/txForm.ts';
import { todayISO } from '#lib/format.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const accounts = activeAccounts();
	const p = url.searchParams;
	const type = p.get('type');
	const date = p.get('date');
	return {
		accounts,
		categories: activeCategories(),
		labels: recentLabels(),
		saved: p.get('ok') === '1',
		// Change à chaque chargement : force un formulaire vierge après « ajouter une autre »
		formKey: Date.now(),
		values: {
			kind: type === 'revenu' || type === 'virement' ? type : 'depense',
			amount: '',
			accountId: intId(p.get('compte')) ?? accounts[0]?.id ?? null,
			toAccountId: intId(p.get('vers')),
			categoryId: null,
			date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayISO(),
			label: '',
			note: ''
		} as const
	};
};

export const actions: Actions = {
	save: async ({ request }) => {
		const data = await request.formData();
		let input;
		try {
			input = readTxForm(data);
		} catch (e) {
			if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
			throw e;
		}
		createTransaction(input);

		if (data.get('intent') === 'again') {
			const params = new URLSearchParams({ compte: String(input.accountId), type: input.kind, date: input.date, ok: '1' });
			if (input.toAccountId) params.set('vers', String(input.toAccountId));
			redirect(303, `/transactions/nouvelle?${params}`);
		}
		redirect(303, `/transactions?mois=${input.date.slice(0, 7)}`);
	}
};
