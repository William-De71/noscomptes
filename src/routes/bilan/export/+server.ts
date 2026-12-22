// Export CSV du bilan annuel : une ligne par mois, puis le total.
import { error } from '@sveltejs/kit';
import { yearSummary } from '#lib/server/bilan.ts';
import { csvMoney, csvResponse, toCsv } from '#lib/server/csv.ts';
import { formatMonth } from '#lib/format.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	const year = Number(url.searchParams.get('annee'));
	if (!Number.isInteger(year) || year < 1970 || year > 2100) error(400, 'Année invalide');
	const s = yearSummary(year);
	const t = s.totals;
	const body = toCsv(
		['Mois', 'Revenus', 'Dépenses', 'Frais fixes', 'Crédits', 'Épargne', 'Reste fin de mois'],
		[
			...s.rows
				.filter((r) => !r.future)
				.map((r) => [formatMonth(r.month), csvMoney(r.revenus), csvMoney(r.depenses), csvMoney(r.fraisFixes), csvMoney(r.credits), csvMoney(r.epargne), csvMoney(r.reste)]),
			['Total', csvMoney(t.revenus), csvMoney(t.depenses), csvMoney(t.fraisFixes), csvMoney(t.credits), csvMoney(t.epargne), '']
		]
	);
	return csvResponse(`bilan-${year}.csv`, body);
};
