import { fail, redirect } from '@sveltejs/kit';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { categories, recurring } from '#lib/server/db/schema.ts';
import { amount, FormError, intId, str } from '#lib/server/forms.ts';
import { listRecurring } from '#lib/server/recurring.ts';
import { activeAccounts } from '#lib/server/transactions.ts';
import { listAccounts } from '#lib/server/accounts.ts';
import { currentMonth } from '#lib/format.ts';
import type { Actions, PageServerLoad } from './$types';

/** Frais fixes et crédits sans échéance. */
function candidates() {
	const used = new Set(listRecurring().map((r) => r.categoryId));
	return db
		.select()
		.from(categories)
		.where(and(inArray(categories.group, ['frais_fixe', 'credit']), eq(categories.archived, false)))
		.orderBy(categories.group, categories.sortOrder, categories.name)
		.all()
		.filter((c) => !used.has(c.id));
}

export const load: PageServerLoad = () => {
	const accounts = activeAccounts();
	const daily = listAccounts().find((a) => a.inBudget);
	return {
		accounts,
		defaultAccountId: daily?.id ?? accounts[0]?.id ?? null,
		rows: candidates().map((c) => ({
			id: c.id,
			name: c.name,
			group: c.group,
			icon: c.icon,
			color: c.color,
			amount: c.defaultBudget,
			day: 1,
			selected: c.defaultBudget > 0
		}))
	};
};

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const accountId = intId(str(data, 'accountId'));
		if (!accountId || !activeAccounts().some((a) => a.id === accountId))
			return fail(400, { error: { field: 'accountId', message: 'Choisis le compte qui paie ces échéances.' } });

		const values: (typeof recurring.$inferInsert)[] = [];
		try {
			for (const c of candidates()) {
				if (!data.has(`on${c.id}`)) continue;
				const cents = Math.abs(amount(data, `amount${c.id}`, c.name, { required: true })!);
				if (cents === 0) throw new FormError(`amount${c.id}`, `${c.name} : montant à zéro.`);
				const day = Number(str(data, `day${c.id}`));
				if (!Number.isInteger(day) || day < 1 || day > 31) throw new FormError(`day${c.id}`, `${c.name} : jour entre 1 et 31.`);
				values.push({ name: c.name, kind: 'depense', categoryId: c.id, accountId, amount: cents, dayOfMonth: day, frequency: 'mensuel', startMonth: currentMonth() });
			}
		} catch (e) {
			if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
			throw e;
		}
		if (values.length) db.insert(recurring).values(values).run();
		redirect(303, '/echeances');
	}
};
