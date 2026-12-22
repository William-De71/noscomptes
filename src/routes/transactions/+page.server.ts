import { intId } from '#lib/server/forms.ts';
import { listAccounts } from '#lib/server/accounts.ts';
import { activeCategories, listTransactions, type TxFilters, type TxKind } from '#lib/server/transactions.ts';
import { currentMonth } from '#lib/format.ts';
import type { PageServerLoad } from './$types';

const KINDS: TxKind[] = ['depense', 'revenu', 'virement'];

export const load: PageServerLoad = ({ url }) => {
	const p = url.searchParams;
	const mois = p.get('mois');
	const kind = p.get('type') as TxKind;

	const filters: TxFilters = {
		month: mois === 'tout' ? null : mois && /^\d{4}-\d{2}$/.test(mois) ? mois : currentMonth(),
		accountId: intId(p.get('compte')),
		categoryId: p.get('categorie') === 'sans' ? 'sans' : intId(p.get('categorie')),
		kind: KINDS.includes(kind) ? kind : null,
		q: (p.get('q') ?? '').trim().slice(0, 100)
	};

	let rows = listTransactions(filters);
	// Sans filtre de compte, un virement n'est affiché qu'une fois (sa ligne de départ)
	if (!filters.accountId) rows = rows.filter((r) => !(r.transferId && r.amount > 0));

	// Totaux : les virements ne comptent que si l'on regarde un compte précis
	const counted = filters.accountId ? rows : rows.filter((r) => !r.transferId);
	const income = counted.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0);
	const expense = counted.filter((r) => r.amount < 0).reduce((s, r) => s + r.amount, 0);

	const accounts = listAccounts({ includeArchived: true });
	return {
		filters,
		rows,
		totals: { income, expense, net: income + expense },
		accounts: accounts.map((a) => ({ id: a.id, name: a.name, archived: a.archived })),
		account: filters.accountId ? (accounts.find((a) => a.id === filters.accountId) ?? null) : null,
		categories: activeCategories()
	};
};
