// Export CSV des transactions, avec les mêmes filtres que la liste (?mois, ?annee, ?compte…).
// Chaque ligne est une écriture sur un compte : un virement apparaît donc deux fois
// quand tous les comptes sont exportés (sortie d'un côté, entrée de l'autre).
import { listAccounts } from '#lib/server/accounts.ts';
import { csvDate, csvMoney, csvResponse, slug, toCsv } from '#lib/server/csv.ts';
import { listTransactions, parseTxFilters } from '#lib/server/transactions.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	const f = parseTxFilters(url.searchParams);
	const rows = listTransactions(f, 1_000_000);
	const account = f.accountId ? listAccounts({ includeArchived: true }).find((a) => a.id === f.accountId) : null;

	const body = toCsv(
		['Date', 'Compte', 'Libellé', 'Catégorie', 'Montant', 'Virement avec', 'Note', 'Pointée'],
		rows
			.toReversed()
			.map((r) => [csvDate(r.date), r.account.name, r.label, r.category?.name ?? '', csvMoney(r.amount), r.otherAccountName ?? '', r.note, r.reconciled ? 'oui' : ''])
	);
	const name = ['transactions', account ? slug(account.name) : null, f.month ?? f.year ?? 'tout'].filter(Boolean).join('-');
	return csvResponse(`${name}.csv`, body);
};
