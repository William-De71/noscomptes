import { error, fail } from '@sveltejs/kit';
import { deleteValuation, listValuations, saveValuation } from '#lib/server/accounts.ts';
import { amount, date, FormError, intId } from '#lib/server/forms.ts';
import { savingsAccount } from '#lib/server/savings.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const id = intId(params.id);
	const detail = id ? savingsAccount(id) : null;
	if (!detail) error(404, 'Compte introuvable');
	return { ...detail, valuations: listValuations(detail.account.id) };
};

export const actions: Actions = {
	valoriser: async ({ request, params }) => {
		const id = intId(params.id);
		if (!id || !savingsAccount(id)) error(404);
		const data = await request.formData();
		try {
			const d = date(data, 'date', 'La date', { required: true })!;
			const v = amount(data, 'value', 'La valeur', { required: true })!;
			if (v < 0) throw new FormError('value', 'La valeur ne peut pas être négative.');
			saveValuation(id, d, v);
		} catch (e) {
			if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
			throw e;
		}
		return { saved: true };
	},
	supprimer: async ({ request, params }) => {
		const id = intId(params.id);
		const valuationId = intId(String((await request.formData()).get('id')));
		if (id && valuationId) deleteValuation(id, valuationId);
	}
};
