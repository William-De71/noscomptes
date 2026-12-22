import { error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { categories } from '#lib/server/db/schema.ts';
import { intId } from '#lib/server/forms.ts';
import { isDue, linkTransaction, listRecurring, monthSchedule, payRecurring, unpayRecurring } from '#lib/server/recurring.ts';
import { parseMonth } from '#lib/format.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const month = parseMonth(url.searchParams.get('mois'));
	const all = listRecurring();
	const used = new Set(all.map((r) => r.categoryId));
	// Frais fixes et crédits budgétés qui n'ont pas encore d'échéance
	const toSetup = db
		.select({ id: categories.id, group: categories.group, defaultBudget: categories.defaultBudget, archived: categories.archived })
		.from(categories)
		.all()
		.filter((c) => (c.group === 'frais_fixe' || c.group === 'credit') && !c.archived && c.defaultBudget > 0 && !used.has(c.id)).length;

	return {
		month,
		schedule: monthSchedule(month),
		others: all.filter((r) => !isDue(r, month)),
		hasAny: all.length > 0,
		toSetup
	};
};

const read = async (request: Request, url: URL) => {
	const data = await request.formData();
	const id = intId(String(data.get('id')));
	if (!id) error(400);
	return { id, data, month: parseMonth(url.searchParams.get('mois')) };
};

export const actions: Actions = {
	pay: async ({ request, url }) => {
		const { id, month } = await read(request, url);
		if (!monthSchedule(month).items.some((i) => i.id === id && !i.tx)) return;
		payRecurring(id, month);
	},
	link: async ({ request, url }) => {
		const { id, data } = await read(request, url);
		const txId = intId(String(data.get('txId')));
		if (!txId) error(400);
		linkTransaction(id, txId);
	},
	unpay: async ({ request, url }) => {
		const { id, month } = await read(request, url);
		unpayRecurring(id, month);
	}
};
