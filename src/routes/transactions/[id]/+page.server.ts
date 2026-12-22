import { error, fail, redirect } from '@sveltejs/kit';
import { FormError, intId } from '#lib/server/forms.ts';
import { getAccount } from '#lib/server/accounts.ts';
import {
	activeAccounts,
	activeCategories,
	deleteTransaction,
	getTransaction,
	recentLabels,
	updateTransaction
} from '#lib/server/transactions.ts';
import { readTxForm } from '#lib/server/txForm.ts';
import { toInput } from '#lib/format.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const id = intId(params.id);
	const found = id ? getTransaction(id) : null;
	if (!found) error(404, 'Transaction introuvable');
	const { tx, counterpart } = found;

	// Virement : on présente toujours « depuis » (sortie) → « vers » (entrée)
	const out = counterpart && tx.amount > 0 ? counterpart : tx;
	const inn = counterpart ? (out === tx ? counterpart : tx) : null;

	// Un compte archivé reste sélectionnable pour ses propres transactions
	const accounts = activeAccounts();
	for (const accId of [out.accountId, inn?.accountId]) {
		if (accId && !accounts.some((a) => a.id === accId)) {
			const a = getAccount(accId);
			if (a) accounts.push({ id: a.id, name: `${a.name} (archivé)`, type: a.type, color: a.color });
		}
	}

	return {
		accounts,
		categories: activeCategories(),
		labels: recentLabels(),
		imported: tx.importHash !== null,
		values: {
			kind: counterpart ? 'virement' : tx.amount < 0 ? 'depense' : 'revenu',
			amount: toInput(Math.abs(tx.amount)),
			accountId: out.accountId,
			toAccountId: inn?.accountId ?? null,
			categoryId: tx.categoryId,
			date: tx.date,
			label: tx.label,
			note: tx.note
		} as const
	};
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const data = await request.formData();
		let input;
		try {
			input = readTxForm(data);
		} catch (e) {
			if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
			throw e;
		}
		if (!updateTransaction(Number(params.id), input)) error(404);
		redirect(303, `/transactions?mois=${input.date.slice(0, 7)}`);
	},

	delete: ({ params }) => {
		const id = intId(params.id);
		const found = id ? getTransaction(id) : null;
		if (!found) redirect(303, '/transactions');
		deleteTransaction(found.tx.id);
		redirect(303, `/transactions?mois=${found.tx.date.slice(0, 7)}`);
	}
};
