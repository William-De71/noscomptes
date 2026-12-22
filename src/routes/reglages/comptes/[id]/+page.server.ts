import { error, fail, redirect } from '@sveltejs/kit';
import { eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { accounts } from '#lib/server/db/schema.ts';
import { ACCOUNT_TYPES, BUDGET_ACCOUNT_TYPES } from '#lib/constants.ts';
import { getAccount, transactionCount } from '#lib/server/accounts.ts';
import { amount, bool, color, date, FormError, intId, oneOf, required, str } from '#lib/server/forms.ts';
import { todayISO } from '#lib/format.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const owners = db
		.selectDistinct({ owner: accounts.owner })
		.from(accounts)
		.where(sql`${accounts.owner} <> ''`)
		.all()
		.map((r) => r.owner);

	if (params.id === 'nouveau') return { account: null, owners, transactionCount: 0 };
	const id = intId(params.id);
	const account = id ? getAccount(id) : undefined;
	if (!account) error(404, 'Compte introuvable');
	return { account, owners, transactionCount: transactionCount(account.id) };
};

function readForm(data: FormData) {
	const type = oneOf(data, 'type', ACCOUNT_TYPES, 'Type');
	const rate = str(data, 'interestRate').replace(',', '.').replace('%', '');
	if (rate && Number.isNaN(Number(rate))) throw new FormError('interestRate', 'Taux invalide (ex. 2,4).');
	const isLivret = type === 'livret';
	return {
		name: required(data, 'name', 'Le nom'),
		type,
		owner: str(data, 'owner'),
		institution: str(data, 'institution'),
		initialBalance: amount(data, 'initialBalance', 'Le solde initial') ?? 0,
		initialDate: date(data, 'initialDate', 'La date du solde') ?? todayISO(),
		inBudget: data.has('inBudget') ? bool(data, 'inBudget') : BUDGET_ACCOUNT_TYPES.includes(type),
		interestRate: isLivret && rate ? Math.round(Number(rate) * 100) : null,
		ceiling: isLivret ? amount(data, 'ceiling', 'Le plafond') : null,
		unlockDate: type === 'epargne_salariale' ? date(data, 'unlockDate', 'La date de disponibilité') : null,
		lowBalance: amount(data, 'lowBalance', 'Le seuil d’alerte'),
		color: color(data, 'color', '#6366f1')
	};
}

const handle = (fn: () => void) => {
	try {
		fn();
	} catch (e) {
		if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
		throw e;
	}
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const data = await request.formData();
		const result = handle(() => {
			const values = readForm(data);
			if (params.id === 'nouveau') db.insert(accounts).values(values).run();
			else db.update(accounts).set(values).where(eq(accounts.id, Number(params.id))).run();
		});
		if (result) return result;
		redirect(303, '/reglages/comptes');
	},

	archive: ({ params }) => {
		const id = intId(params.id);
		const account = id ? getAccount(id) : undefined;
		if (!account) error(404);
		db.update(accounts).set({ archived: !account.archived }).where(eq(accounts.id, account.id)).run();
		redirect(303, '/reglages/comptes');
	},

	delete: ({ params }) => {
		const id = intId(params.id);
		if (!id) error(404);
		if (transactionCount(id) > 0)
			return fail(400, { error: { field: 'delete', message: 'Ce compte a des transactions : archive-le plutôt.' } });
		db.delete(accounts).where(eq(accounts.id, id)).run();
		redirect(303, '/reglages/comptes');
	}
};
