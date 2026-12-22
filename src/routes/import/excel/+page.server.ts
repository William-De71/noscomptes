import { error, fail, redirect } from '@sveltejs/kit';
import { listAccounts } from '#lib/server/accounts.ts';
import { intId } from '#lib/server/forms.ts';
import { analyseExcel, commitExcel, proposedRecurring, suggestTargets } from '#lib/server/import/excel.ts';
import { categoryKey, readBudgetWorkbook, XlsxError, type ExcelBook } from '#lib/server/import/excelBook.ts';
import { dropStaged, getStaged } from '#lib/server/import/index.ts';
import { activeCategories } from '#lib/server/transactions.ts';
import { db } from '#lib/server/db/index.ts';
import { transactions } from '#lib/server/db/schema.ts';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';

// Classeurs déjà lus, le temps de l'assistant (la lecture prend quelques centaines de ms)
const books = new Map<string, ExcelBook>();

function resolve(url: URL) {
	const token = url.searchParams.get('jeton') ?? '';
	const staged = getStaged(token);
	if (!staged) {
		books.delete(token);
		error(410, 'Ce classeur n’est plus en attente : renvoie le fichier depuis la page Import.');
	}
	let book = books.get(token);
	if (!book) {
		try {
			book = readBudgetWorkbook(staged.bytes);
		} catch (e) {
			if (e instanceof XlsxError) error(422, `Classeur non reconnu : ${e.message}.`);
			throw e;
		}
		for (const k of books.keys()) if (!getStaged(k)) books.delete(k);
		books.set(token, book);
	}
	const accounts = listAccounts();
	const wanted = intId(url.searchParams.get('compte'));
	const account = accounts.find((a) => a.id === wanted) ?? accounts.find((a) => a.inBudget) ?? accounts[0];
	return { token, filename: staged.filename, book, accounts, account };
}

export const load: PageServerLoad = ({ url }) => {
	const { token, filename, book, accounts, account } = resolve(url);
	const keyIndex = new Map(book.categories.map((c, i) => [c.key, i]));
	const targets = account ? suggestTargets(book, account.id) : new Map<string, string>();
	const rows = account ? analyseExcel(account.id, book) : [];
	const txMonths = [...new Set(book.transactions.map((t) => t.date.slice(0, 7)))].sort();
	// Période couverte par les relevés importés sur ce compte : une ligne du classeur sans
	// opération correspondante y est suspecte (payée depuis un autre compte, erreur…)
	const coverage = account
		? db
				.select({ from: sql<string | null>`min(${transactions.date})`, to: sql<string | null>`max(${transactions.date})` })
				.from(transactions)
				.where(and(eq(transactions.accountId, account.id), isNotNull(transactions.importHash)))
				.get()
		: null;
	const covered = (date: string) => !!coverage?.from && date >= coverage.from && date <= coverage.to!;

	return {
		token,
		filename,
		year: book.year,
		months: book.months,
		txMonths,
		accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, color: a.color })),
		account: account ? { id: account.id, name: account.name, transactionCount: account.transactionCount } : null,
		categories: activeCategories(),
		excelCategories: book.categories.map((c, i) => ({ i, group: c.group, name: c.name, count: c.count, total: c.total, planned: c.planned, day: c.day, suggestion: targets.get(c.key) ?? 'new' })),
		rows: rows.map((r) => ({
			i: r.index,
			date: r.date,
			amount: r.amount,
			category: keyIndex.get(categoryKey(r.group, r.category)) ?? -1,
			description: r.description,
			status: r.status,
			covered: covered(r.date),
			existing: r.existing
		})),
		coverage: coverage?.from ? { from: coverage.from, to: coverage.to! } : null,
		recurring: account
			? proposedRecurring(book, account.id).map((r) => ({ category: keyIndex.get(r.key)!, name: r.name, day: r.day, amount: r.amount, startMonth: r.startMonth, exists: r.exists }))
			: [],
		plannedCount: new Set(book.planned.filter((p) => p.amount).map((p) => `${p.group}|${p.category}`)).size,
		plannedMonths: [...new Set(book.planned.filter((p) => p.amount).map((p) => p.month))].sort()
	};
};

export const actions: Actions = {
	importer: async ({ request, url }) => {
		const { token, filename, book, account } = resolve(url);
		if (!account) return fail(400, { error: 'Crée d’abord le compte concerné.' });
		const data = await request.formData();

		const targets = new Map<string, string>();
		book.categories.forEach((c, i) => {
			const v = String(data.get(`t${i}`) ?? 'new');
			targets.set(c.key, /^(c\d+|a\d+|new|)$/.test(v) ? v : 'new');
		});
		const ints = (name: string) => new Set(data.getAll(name).map(Number).filter(Number.isInteger));
		const echeances = ints('ech');

		const result = await commitExcel({
			accountId: account.id,
			filename,
			book,
			choice: {
				targets,
				selected: ints('sel'),
				budgets: data.get('budgets') === 'on',
				defaults: data.get('defauts') === 'on',
				recurring: new Set(book.categories.filter((_, i) => echeances.has(i)).map((c) => c.key))
			}
		});
		dropStaged(token);
		books.delete(token);
		const q = new URLSearchParams({
			excel: '1',
			ajoutees: String(result.added),
			categorisees: String(result.categorized),
			virements: String(result.transfers),
			sanscontrepartie: String(result.unmatched),
			inchangees: String(result.unchanged),
			budgets: String(result.budgets),
			echeances: String(result.recurring),
			categories: String(result.categories)
		});
		redirect(303, `/import?${q}`);
	}
};
