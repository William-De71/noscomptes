import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { recurring } from '#lib/server/db/schema.ts';
import { getCategory } from '#lib/server/categories.ts';
import { FormError, intId } from '#lib/server/forms.ts';
import { getRecurring, recurringUsage } from '#lib/server/recurring.ts';
import { readRecurringForm } from '#lib/server/recurringForm.ts';
import { activeAccounts, activeCategories } from '#lib/server/transactions.ts';
import { listAccounts } from '#lib/server/accounts.ts';
import { currentMonth } from '#lib/format.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const accounts = activeAccounts();
	const common = { accounts, categories: activeCategories() };

	if (params.id === 'nouvelle') {
		// Pré-remplissage depuis une catégorie (« Créer l'échéance » d'un frais fixe)
		const cat = intId(url.searchParams.get('categorie'));
		const c = cat ? getCategory(cat) : undefined;
		const daily = listAccounts().find((a) => a.inBudget);
		return {
			...common,
			recurring: null,
			usage: 0,
			values: {
				kind: (url.searchParams.get('type') === 'virement' ? 'virement' : c?.group === 'revenu' ? 'revenu' : 'depense') as 'depense' | 'revenu' | 'virement',
				name: c?.name ?? '',
				amount: c?.defaultBudget ?? null,
				accountId: daily?.id ?? accounts[0]?.id ?? null,
				toAccountId: null,
				categoryId: c?.id ?? null,
				dayOfMonth: 1,
				frequency: 'mensuel' as const,
				startMonth: currentMonth(),
				endMonth: null,
				active: true
			}
		};
	}

	const id = intId(params.id);
	const r = id ? getRecurring(id) : undefined;
	if (!r) error(404, 'Échéance introuvable');
	// Un compte archivé encore utilisé par l'échéance reste sélectionnable
	const all = listAccounts({ includeArchived: true });
	for (const accId of [r.accountId, r.toAccountId]) {
		const a = all.find((x) => x.id === accId);
		if (a && !accounts.some((x) => x.id === a.id)) accounts.push({ id: a.id, name: `${a.name} (archivé)`, type: a.type, color: a.color });
	}
	return { ...common, accounts, recurring: r, usage: recurringUsage(r.id), values: r };
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		try {
			const values = readRecurringForm(await request.formData());
			if (params.id === 'nouvelle') db.insert(recurring).values(values).run();
			else db.update(recurring).set(values).where(eq(recurring.id, Number(params.id))).run();
		} catch (e) {
			if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
			throw e;
		}
		redirect(303, '/echeances');
	},

	toggle: ({ params }) => {
		const r = getRecurring(Number(params.id));
		if (!r) error(404);
		db.update(recurring).set({ active: !r.active }).where(eq(recurring.id, r.id)).run();
		redirect(303, '/echeances');
	},

	// Les transactions déjà payées restent ; elles perdent seulement leur lien
	delete: ({ params }) => {
		const id = intId(params.id);
		if (!id) error(404);
		db.delete(recurring).where(eq(recurring.id, id)).run();
		redirect(303, '/echeances');
	}
};
