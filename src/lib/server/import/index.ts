// Import de relevés : mise en attente du fichier, analyse (doublons, opérations
// déjà saisies, suggestions de catégorie) puis enregistrement.
//
// Anti-doublons : chaque opération importée garde une empreinte (import_hash),
// unique par compte. Avec l'OFX, c'est l'identifiant de la banque (FITID) ;
// sinon une empreinte de la date, du montant et du libellé. Réimporter un
// relevé qui chevauche le précédent n'ajoute donc que les nouvelles opérations.
import { createHash, randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNotNull, isNull, lte, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { db } from '../db/index.ts';
import { accounts, categories, imports, recurring, rules, transactions } from '../db/schema.ts';
import { undoExcelChanges } from './excel.ts';
import { dueDate, isDue, listRecurring } from '../recurring.ts';
import { ruleMatcher, saveRule } from '../rules.ts';
import { labelKey, normalize, parseStatement, type CsvMapping, type ParsedRow, type ParseResult } from './parse.ts';

// ——— Fichiers en attente (entre l'envoi et la confirmation) ———

type Staged = { bytes: Uint8Array; filename: string; created: number };
const staged = new Map<string, Staged>();
const TTL = 2 * 60 * 60 * 1000;

export function stageFile(bytes: Uint8Array, filename: string) {
	const now = Date.now();
	for (const [k, v] of staged) if (now - v.created > TTL) staged.delete(k);
	while (staged.size >= 10) staged.delete(staged.keys().next().value!);
	const token = randomUUID();
	staged.set(token, { bytes, filename, created: now });
	return token;
}

export const getStaged = (token: string) => staged.get(token) ?? null;
export const dropStaged = (token: string) => staged.delete(token);

/** Lit le fichier en attente avec l'éventuelle correction des colonnes CSV. */
export function readStaged(token: string, csv?: Partial<CsvMapping>): (ParseResult & { filename: string }) | null {
	const s = getStaged(token);
	return s ? { ...parseStatement(s.bytes, s.filename, csv), filename: s.filename } : null;
}

// ——— Analyse ———

export type RowStatus = 'nouveau' | 'doublon' | 'saisi';

export type AnalysedRow = ParsedRow & {
	index: number;
	hash: string;
	key: string;
	status: RowStatus;
	/** Opération saisie à la main qui semble être la même */
	existing: { id: number; label: string; date: string } | null;
	/** 'c12' : catégorie 12 · 'a3' : virement avec le compte 3 · '' : rien */
	suggestion: string;
	source: 'regle' | 'echeance' | 'historique' | null;
	/** Échéance reconnue, et le choix qui la paie (catégorie ou virement de l'échéance) */
	recurring: { id: number; name: string; target: string } | null;
};

const daysBetween = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const other = alias(transactions, 'other');

function rowHashes(rows: ParsedRow[]) {
	const seen = new Map<string, number>();
	return rows.map((r) => {
		if (r.fitid) return `ofx:${r.fitid}`;
		// Deux opérations identiques le même jour : on les distingue par leur rang
		const base = `${r.date}|${r.amount}|${normalize(r.label)}|${normalize(r.detail)}`;
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		return `h:${createHash('sha1').update(`${base}|${n}`).digest('hex').slice(0, 24)}`;
	});
}

export function analyseRows(accountId: number, rows: ParsedRow[]): AnalysedRow[] {
	const hashes = rowHashes(rows);
	const known = new Set(
		db
			.select({ h: transactions.importHash })
			.from(transactions)
			.where(and(eq(transactions.accountId, accountId), isNotNull(transactions.importHash)))
			.all()
			.map((r) => r.h)
	);

	// Opérations saisies à la main sur ce compte, rangées par montant
	const manual = new Map<number, { id: number; date: string; label: string }[]>();
	for (const t of db
		.select({ id: transactions.id, date: transactions.date, amount: transactions.amount, label: transactions.label })
		.from(transactions)
		.where(and(eq(transactions.accountId, accountId), isNull(transactions.importHash)))
		.all()) {
		const list = manual.get(t.amount) ?? [];
		list.push(t);
		manual.set(t.amount, list);
	}
	const claimed = new Set<number>();

	// Historique : dernière catégorie par libellé, dernier compte d'en face pour un virement
	const history = new Map<string, string>();
	for (const t of db
		.select({ label: transactions.label, categoryId: transactions.categoryId, transferId: transactions.transferId, accountId: transactions.accountId, otherAccount: other.accountId })
		.from(transactions)
		.leftJoin(other, and(eq(other.transferId, transactions.transferId), ne(other.id, transactions.id)))
		.where(ne(transactions.label, ''))
		.orderBy(transactions.date, transactions.id)
		.all()) {
		if (t.transferId && t.otherAccount && t.accountId === accountId) history.set(labelKey(t.label), `a${t.otherAccount}`);
		else if (!t.transferId && t.categoryId) history.set(labelKey(t.label), `c${t.categoryId}`);
	}

	// Échéances de ce compte : déjà payées, mois par mois
	const recurring = listRecurring().filter((r) => r.accountId === accountId);
	const paid = new Set(
		recurring.length
			? db
					.select({ r: transactions.recurringId, m: sql<string>`substr(${transactions.date}, 1, 7)` })
					.from(transactions)
					.where(and(eq(transactions.accountId, accountId), inArray(transactions.recurringId, recurring.map((r) => r.id))))
					.all()
					.map((x) => `${x.r}|${x.m}`)
			: []
	);

	const match = ruleMatcher();
	const inFile = new Set<string>();

	return rows.map((row, index) => {
		const hash = hashes[index];
		const key = labelKey(row.label);
		const base = { ...row, index, hash, key, existing: null, suggestion: '', source: null, recurring: null } satisfies Partial<AnalysedRow>;
		if (known.has(hash) || inFile.has(hash)) return { ...base, status: 'doublon' as const };
		inFile.add(hash);

		// Même montant, à quelques jours près, saisi à la main : probablement la même opération
		const candidates = (manual.get(row.amount) ?? [])
			.filter((t) => !claimed.has(t.id) && daysBetween(t.date, row.date) <= 4)
			.sort((a, b) => daysBetween(a.date, row.date) - daysBetween(b.date, row.date));
		if (candidates[0]) {
			claimed.add(candidates[0].id);
			return { ...base, status: 'saisi' as const, existing: candidates[0] };
		}

		let suggestion = '';
		let source: AnalysedRow['source'] = null;
		const month = row.date.slice(0, 7);
		const rec = recurring.find(
			(r) =>
				isDue(r, month) &&
				!paid.has(`${r.id}|${month}`) &&
				(r.kind === 'revenu' ? r.amount : -r.amount) === row.amount &&
				daysBetween(dueDate(r.dayOfMonth, month), row.date) <= 10
		);
		if (rec) paid.add(`${rec.id}|${month}`);

		const recTarget = rec ? (rec.kind === 'virement' ? `a${rec.toAccountId}` : `c${rec.categoryId}`) : '';
		const byRule = match(`${row.label} ${row.detail}`);
		if (rec) [suggestion, source] = [recTarget, 'echeance'];
		else if (byRule) [suggestion, source] = [`c${byRule}`, 'regle'];
		else if (history.has(key)) [suggestion, source] = [history.get(key)!, 'historique'];

		return { ...base, status: 'nouveau' as const, suggestion, source, recurring: rec ? { id: rec.id, name: rec.name, target: recTarget } : null };
	});
}

/** Solde comptable du compte à une date (solde de départ + opérations jusqu'à ce jour). */
export function balanceAt(accountId: number, date: string) {
	const a = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
	if (!a) return 0;
	const sum = db
		.select({ s: sql<number>`coalesce(sum(${transactions.amount}), 0)` })
		.from(transactions)
		.where(and(eq(transactions.accountId, accountId), lte(transactions.date, date)))
		.get()!.s;
	return a.initialBalance + sum;
}

// ——— Enregistrement ———

export type CommitChoice = {
	/** Opérations nouvelles cochées */
	selected: Set<number>;
	/** Catégorie ou virement choisi : 'c12', 'a3' ou '' */
	targets: Map<number, string>;
	/** Opérations déjà saisies : 'lier' (par défaut), 'importer' ou 'ignorer' */
	duplicates: Map<number, string>;
	/** Règles à retenir : motif → catégorie */
	rules: { pattern: string; categoryId: number }[];
	adjustBalance: boolean;
};

export function commitImport(opts: {
	accountId: number;
	filename: string;
	format: string;
	statement: ParseResult['statements'][number];
	choice: CommitChoice;
}) {
	const { accountId, statement, choice } = opts;
	const rows = analyseRows(accountId, statement.rows);
	const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get()!;
	const validCategories = new Set(db.select({ id: categories.id }).from(categories).all().map((c) => c.id));
	const validAccounts = new Set(db.select({ id: accounts.id }).from(accounts).all().map((a) => a.id));

	const result = { importId: 0, added: 0, linked: 0, skipped: 0, ignored: 0, adjusted: null as number | null };

	db.transaction((t) => {
		const importId = t
			.insert(imports)
			.values({ accountId, filename: opts.filename.slice(0, 200), format: opts.format })
			.returning({ id: imports.id })
			.get().id;
		result.importId = importId;

		for (const row of rows) {
			if (row.status === 'doublon') {
				result.skipped++;
				continue;
			}
			if (row.status === 'saisi') {
				const action = choice.duplicates.get(row.index) ?? 'lier';
				if (action === 'lier') {
					// L'opération saisie reçoit l'empreinte : elle ne sera plus proposée
					t.update(transactions).set({ importHash: row.hash, reconciled: true }).where(eq(transactions.id, row.existing!.id)).run();
					result.linked++;
					continue;
				}
				if (action !== 'importer') {
					result.ignored++;
					continue;
				}
			} else if (!choice.selected.has(row.index)) {
				result.ignored++;
				continue;
			}

			const target = choice.targets.get(row.index) ?? '';
			const toAccount = target.startsWith('a') ? Number(target.slice(1)) : null;
			const categoryId = target.startsWith('c') ? Number(target.slice(1)) : null;
			// L'échéance n'est payée que si l'on garde sa catégorie (ou son virement)
			const recurringId = row.recurring && row.recurring.target === target ? row.recurring.id : null;
			const common = { date: row.date, label: row.label.slice(0, 200), note: row.detail.slice(0, 1000), importId, recurringId };

			if (toAccount && toAccount !== accountId && validAccounts.has(toAccount)) {
				const transferId = randomUUID();
				t.insert(transactions).values({ ...common, accountId, amount: row.amount, transferId, importHash: row.hash, reconciled: true }).run();
				t.insert(transactions).values({ ...common, accountId: toAccount, amount: -row.amount, transferId }).run();
			} else {
				t.insert(transactions)
					.values({ ...common, accountId, amount: row.amount, categoryId: categoryId && validCategories.has(categoryId) ? categoryId : null, importHash: row.hash, reconciled: true })
					.run();
			}
			result.added++;
		}

		// Ce numéro de compte désignera ce compte aux prochains imports
		if (statement.acctId && account.bankRef !== statement.acctId) {
			t.update(accounts).set({ bankRef: null }).where(eq(accounts.bankRef, statement.acctId)).run();
			t.update(accounts).set({ bankRef: statement.acctId }).where(eq(accounts.id, accountId)).run();
		}

		// Ajuste le solde de départ pour retomber sur le solde donné par la banque
		const balanceUpdate: { balanceBefore?: number; initialDateBefore?: string } = {};
		if (choice.adjustBalance && statement.balance) {
			const sum = t
				.select({ s: sql<number>`coalesce(sum(${transactions.amount}), 0)` })
				.from(transactions)
				.where(and(eq(transactions.accountId, accountId), lte(transactions.date, statement.balance.date)))
				.get()!.s;
			const first = t
				.select({ d: sql<string | null>`min(${transactions.date})` })
				.from(transactions)
				.where(eq(transactions.accountId, accountId))
				.get()!.d;
			const initialBalance = statement.balance.amount - sum;
			const initialDate = first && first < account.initialDate ? first : account.initialDate;
			if (initialBalance !== account.initialBalance || initialDate !== account.initialDate) {
				t.update(accounts).set({ initialBalance, initialDate }).where(eq(accounts.id, accountId)).run();
				Object.assign(balanceUpdate, { balanceBefore: account.initialBalance, initialDateBefore: account.initialDate });
				result.adjusted = initialBalance;
			}
		}

		t.update(imports)
			.set({ added: result.added, linked: result.linked, skipped: result.skipped, ...balanceUpdate })
			.where(eq(imports.id, importId))
			.run();
	});

	for (const r of choice.rules) if (validCategories.has(r.categoryId)) saveRule(r.pattern, r.categoryId);
	return result;
}

// ——— Historique ———

export const listImports = () =>
	db
		.select({
			id: imports.id,
			filename: imports.filename,
			format: imports.format,
			added: imports.added,
			linked: imports.linked,
			skipped: imports.skipped,
			createdAt: imports.createdAt,
			adjusted: sql<boolean>`${imports.balanceBefore} is not null`,
			accountName: accounts.name,
			accountColor: accounts.color,
			accountType: accounts.type
		})
		.from(imports)
		.innerJoin(accounts, eq(accounts.id, imports.accountId))
		.orderBy(desc(imports.id))
		.limit(50)
		.all();

/**
 * Annule un import : supprime les opérations créées (les deux lignes d'un
 * virement) et rétablit le solde de départ s'il avait été ajusté. Les opérations
 * saisies à la main et rapprochées restent en place.
 */
export function undoImport(id: number) {
	const imp = db.select().from(imports).where(eq(imports.id, id)).get();
	if (!imp) return false;
	db.transaction((t) => {
		// Import Excel : catégories appliquées, virements, budgets, échéances…
		const created = imp.undo ? undoExcelChanges(t, imp.undo) : [];
		t.delete(transactions).where(eq(transactions.importId, id)).run();
		if (imp.balanceBefore !== null && imp.initialDateBefore)
			t.update(accounts).set({ initialBalance: imp.balanceBefore, initialDate: imp.initialDateBefore }).where(eq(accounts.id, imp.accountId)).run();
		// Catégories créées par l'import : supprimées si plus rien ne les utilise
		for (const categoryId of created) {
			const used =
				t.select({ id: transactions.id }).from(transactions).where(eq(transactions.categoryId, categoryId)).limit(1).get() ??
				t.select({ id: recurring.id }).from(recurring).where(eq(recurring.categoryId, categoryId)).limit(1).get() ??
				t.select({ id: rules.id }).from(rules).where(eq(rules.categoryId, categoryId)).limit(1).get();
			if (!used) t.delete(categories).where(eq(categories.id, categoryId)).run();
		}
		t.delete(imports).where(eq(imports.id, id)).run();
	});
	return true;
}
