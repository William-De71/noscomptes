import { error, redirect } from '@sveltejs/kit';
import { intId } from '#lib/server/forms.ts';
import { analyseRows, balanceAt, commitImport, dropStaged, readStaged, type CommitChoice } from '#lib/server/import/index.ts';
import type { CsvMapping } from '#lib/server/import/parse.ts';
import { listAccounts } from '#lib/server/accounts.ts';
import { activeCategories } from '#lib/server/transactions.ts';
import type { Actions, PageServerLoad } from './$types';

/** Correction des colonnes CSV passée dans l'adresse (cdate=0&clib=2…). */
const CSV_PARAMS = { date: 'cdate', label: 'clib', detail: 'cdet', amount: 'cmont', debit: 'cdeb', credit: 'ccre', header: 'centete' } as const;

function csvOverride(p: URLSearchParams) {
	const out: Partial<CsvMapping> = {};
	for (const [key, param] of Object.entries(CSV_PARAMS) as [keyof CsvMapping, string][]) {
		if (!p.has(param)) continue;
		const v = p.get(param)!;
		const n = v === '' ? null : Number(v);
		if (n === null || (Number.isInteger(n) && n >= (key === 'header' ? -1 : 0) && n < 200)) (out as Record<string, number | null>)[key] = n;
	}
	return Object.keys(out).length ? out : undefined;
}

/** Fichier en attente, relevé choisi et compte de destination. */
function resolve(url: URL) {
	const p = url.searchParams;
	const token = p.get('jeton') ?? '';
	const parsed = readStaged(token, csvOverride(p));
	if (!parsed) error(410, 'Ce relevé n’est plus en attente : renvoie le fichier depuis la page Import.');
	const index = Math.min(Math.max(Number(p.get('releve')) || 0, 0), Math.max(parsed.statements.length - 1, 0));
	const statement = parsed.statements[index] ?? { acctId: null, bankId: null, balance: null, rows: [] };

	const accounts = listAccounts();
	const wanted = intId(p.get('compte'));
	const account =
		accounts.find((a) => a.id === wanted) ??
		(statement.acctId ? accounts.find((a) => a.bankRef === statement.acctId) : undefined) ??
		accounts.find((a) => a.inBudget) ??
		accounts[0];
	return { token, parsed, index, statement, accounts, account };
}

export const load: PageServerLoad = ({ url }) => {
	const { token, parsed, index, statement, accounts, account } = resolve(url);
	const rows = account ? analyseRows(account.id, statement.rows) : [];
	const mask = (id: string | null) => (id ? `…${id.slice(-4)}` : null);

	return {
		token,
		filename: parsed.filename,
		format: parsed.format,
		skipped: parsed.skipped,
		csv: parsed.csv ?? null,
		statements: parsed.statements.map((s, i) => ({ index: i, acct: mask(s.acctId), count: s.rows.length })),
		statementIndex: index,
		acct: mask(statement.acctId),
		recognized: Boolean(account && statement.acctId && account.bankRef === statement.acctId),
		accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, color: a.color })),
		account: account ? { id: account.id, name: account.name, initialBalance: account.initialBalance, initialDate: account.initialDate, transactionCount: account.transactionCount } : null,
		categories: activeCategories(),
		balance: statement.balance && account ? { ...statement.balance, now: balanceAt(account.id, statement.balance.date) } : null,
		rows: rows.map((r) => ({
			i: r.index,
			date: r.date,
			amount: r.amount,
			label: r.label,
			detail: r.detail,
			key: r.key,
			status: r.status,
			existing: r.existing,
			suggestion: r.suggestion,
			source: r.source,
			recurring: r.recurring?.name ?? null
		}))
	};
};

export const actions: Actions = {
	importer: async ({ request, url }) => {
		const { token, parsed, statement, account } = resolve(url);
		if (!account) error(400, 'Aucun compte');
		const data = await request.formData();

		const choice: CommitChoice = {
			selected: new Set(data.getAll('sel').map(Number)),
			targets: new Map(),
			duplicates: new Map(),
			rules: [],
			adjustBalance: data.get('ajuster') === 'on'
		};
		for (const [k, v] of data) {
			const value = String(v).trim();
			if (/^c\d+$/.test(k) && /^([ca]\d+)?$/.test(value)) choice.targets.set(Number(k.slice(1)), value);
			if (/^d\d+$/.test(k)) choice.duplicates.set(Number(k.slice(1)), value);
		}
		for (const r of data.getAll('regle')) {
			const [cat, ...rest] = String(r).split('|');
			const categoryId = Number(cat);
			if (Number.isInteger(categoryId) && rest.join('|').trim()) choice.rules.push({ categoryId, pattern: rest.join('|') });
		}

		const result = commitImport({ accountId: account.id, filename: parsed.filename, format: parsed.format, statement, choice });
		dropStaged(token);
		const q = new URLSearchParams({
			ajoutees: String(result.added),
			rapprochees: String(result.linked),
			doublons: String(result.skipped),
			ignorees: String(result.ignored)
		});
		if (result.adjusted !== null) q.set('solde', String(result.adjusted));
		redirect(303, `/import?${q}`);
	}
};
