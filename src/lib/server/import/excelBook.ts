// Lecture d'un classeur de suivi de budget mensuel (une feuille par mois) :
// la « liste des transactions » de chaque mois et les montants prévus des
// tableaux récapitulatifs (revenus, dépenses, frais fixes, crédits, épargne).
//
// Les colonnes sont retrouvées par leurs en-têtes (DATE, CATÉGORIE, PRÉVU…) et
// non par position, pour accepter les variantes du modèle d'une année à l'autre.
import type { CategoryGroup } from '#lib/constants.ts';
import { excelDate, readXlsx, XlsxError, type CellValue, type Sheet } from './xlsx.ts';

export type ExcelTx = {
	index: number;
	date: string;
	group: CategoryGroup;
	category: string;
	/** Montant signé en centimes (revenu positif, le reste négatif) */
	amount: number;
	description: string;
};

export type ExcelPlanned = {
	month: string;
	group: CategoryGroup;
	category: string;
	/** Montant prévu positif, en centimes */
	amount: number;
	/** Jour d'échéance (frais fixes, crédits), s'il est indiqué */
	day: number | null;
};

export type ExcelCategory = { key: string; group: CategoryGroup; name: string; count: number; total: number; planned: boolean; day: number | null };

export type ExcelBook = {
	year: number;
	months: string[];
	transactions: ExcelTx[];
	planned: ExcelPlanned[];
	categories: ExcelCategory[];
};

export { XlsxError };

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

/** Majuscules sans accents ni espaces superflus : « Frais  Fixes » → « FRAIS FIXES » */
export const norm = (s: string) =>
	s
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[\u00a0\s]+/g, ' ')
		.trim()
		.toUpperCase();

/** Nom de catégorie nettoyé (espaces insécables, doubles espaces). */
const clean = (s: string) => s.replace(/[\u00a0\s]+/g, ' ').trim();

/** Clé d'une catégorie Excel : groupe + nom normalisé. */
export const categoryKey = (group: string, name: string) => `${group}|${norm(name)}`;

/** Type de transaction (colonne TRANSACTION) ou titre de tableau → groupe de catégorie */
function groupOf(label: string): CategoryGroup | null {
	const n = norm(label);
	if (n.includes('ENTREES')) return null; // récapitulatif général, pas une catégorie
	if (n.includes('REVENU')) return 'revenu';
	if (n.includes('FRAIS FIXE')) return 'frais_fixe';
	if (n.includes('CREDIT') || n.includes('DETTE')) return 'credit';
	if (n.includes('EPARGNE') || n.includes('INVESTISSEMENT')) return 'epargne';
	if (n.includes('DEPENSE')) return 'depense';
	return null;
}

const cents = (v: CellValue | undefined) => (typeof v === 'number' ? Math.round(v * 100) : 0);
const str = (v: CellValue | undefined) => (typeof v === 'string' ? clean(v) : typeof v === 'number' ? String(v) : '');

/** Cellules d'une ligne dont le texte (normalisé) vaut l'un des en-têtes cherchés. */
function headers(row: Map<number, CellValue> | undefined, names: string[]) {
	const found = new Map<string, number>();
	for (const [col, v] of row ?? []) if (typeof v === 'string' && names.includes(norm(v)) && !found.has(norm(v))) found.set(norm(v), col);
	return found;
}

function monthOfSheet(name: string) {
	const i = MONTHS.indexOf(norm(name).toLowerCase());
	return i < 0 ? null : i + 1;
}

/** Liste des transactions : ligne d'en-têtes DATE … MONTANT, puis une transaction par ligne. */
function readTransactions(sheet: Sheet): Omit<ExcelTx, 'index'>[] {
	const out: Omit<ExcelTx, 'index'>[] = [];
	for (let r = 1; r <= sheet.maxRow; r++) {
		const h = headers(sheet.cells.get(r), ['DATE', 'TRANSACTION', 'CATEGORIE', 'MONTANT', 'DESCRIPTION']);
		if (!h.has('DATE') || !h.has('MONTANT') || !h.has('CATEGORIE')) continue;
		for (let rr = r + 1; rr <= sheet.maxRow; rr++) {
			const row = sheet.cells.get(rr);
			const d = row?.get(h.get('DATE')!);
			const amount = cents(row?.get(h.get('MONTANT')!));
			if (typeof d !== 'number' || d < 20000 || d > 80000 || !amount) continue;
			const category = str(row?.get(h.get('CATEGORIE')!));
			const type = h.has('TRANSACTION') ? str(row?.get(h.get('TRANSACTION')!)) : '';
			const group = groupOf(type) ?? 'depense';
			const value = Math.abs(amount);
			out.push({
				date: excelDate(d),
				group,
				category: category || 'Sans catégorie',
				amount: group === 'revenu' ? value : -value,
				description: h.has('DESCRIPTION') ? str(row?.get(h.get('DESCRIPTION')!)).slice(0, 200) : ''
			});
		}
		break;
	}
	return out;
}

/** Tableaux « CATÉGORIE | (ÉCHÉANCE) | PRÉVU | RÉEL » : montants prévus du mois. */
function readPlanned(sheet: Sheet, month: string): ExcelPlanned[] {
	const out: ExcelPlanned[] = [];
	for (let r = 1; r <= sheet.maxRow; r++) {
		const row = sheet.cells.get(r);
		if (!row) continue;
		for (const [col, v] of row) {
			if (typeof v !== 'string' || norm(v) !== 'CATEGORIE') continue;
			// PRÉVU sur la même ligne, juste à droite
			const h = headers(row, ['PREVU', 'ECHEANCE']);
			const prevuCol = [...row].find(([c, x]) => c > col && c <= col + 4 && typeof x === 'string' && norm(x) === 'PREVU')?.[0];
			if (!prevuCol) continue;
			const dayCol = h.get('ECHEANCE');
			const useDay = dayCol !== undefined && dayCol > col && dayCol < prevuCol;

			// Titre du tableau, au-dessus : « RÉSUMÉ DES FRAIS FIXES »…
			let group: CategoryGroup | null = null;
			for (let up = r - 1; up >= Math.max(1, r - 4) && !group; up--)
				for (let c = col - 1; c <= col + 1; c++) {
					const t = sheet.cells.get(up)?.get(c);
					if (typeof t === 'string' && norm(t).startsWith('RESUME')) {
						group = groupOf(t);
						if (!group) break;
					}
				}
			if (!group) continue;

			for (let rr = r + 1; rr <= Math.min(sheet.maxRow, r + 60); rr++) {
				const line = sheet.cells.get(rr);
				const near = [col - 1, col, col + 1].map((c) => line?.get(c));
				if (near.some((x) => typeof x === 'string' && norm(x).startsWith('TOTAL'))) break;
				// Le nom peut être décalé d'une colonne (cellules fusionnées, coche « ✓ » de paiement)
				let name = '';
				for (let c = col; c < prevuCol && !name; c++) {
					if (useDay && c === dayCol) continue;
					const x = str(line?.get(c));
					if (/\p{L}.*\p{L}/u.test(x)) name = x;
				}
				if (!name) continue;
				const amount = Math.abs(cents(line?.get(prevuCol)));
				const dayValue = useDay ? line?.get(dayCol!) : undefined;
				const day = typeof dayValue === 'number' && dayValue >= 1 && dayValue <= 31 ? Math.round(dayValue) : null;
				out.push({ month, group, category: name, amount, day });
			}
		}
	}
	return out;
}

/** Lit le classeur ; lève XlsxError s'il n'a pas la forme attendue. */
export function readBudgetWorkbook(bytes: Uint8Array): ExcelBook {
	const sheets = readXlsx(bytes).filter((s) => monthOfSheet(s.name));
	if (sheets.length === 0) throw new XlsxError('aucune feuille de mois (Janvier, Février…) dans ce classeur');

	// L'année : celle des dates de transactions, sinon une année écrite en haut d'une feuille
	const raw = sheets.map((s) => ({ sheet: s, txs: readTransactions(s) }));
	const years = new Map<number, number>();
	for (const { txs } of raw) for (const t of txs) years.set(Number(t.date.slice(0, 4)), (years.get(Number(t.date.slice(0, 4))) ?? 0) + 1);
	let year = [...years].sort((a, b) => b[1] - a[1])[0]?.[0];
	if (!year)
		outer: for (const s of sheets)
			for (let r = 1; r <= 20; r++)
				for (const v of s.cells.get(r)?.values() ?? [])
					if (typeof v === 'number' && Number.isInteger(v) && v >= 2000 && v <= 2100) {
						year = v;
						break outer;
					}
	year ??= new Date().getFullYear();

	const transactions: ExcelTx[] = [];
	const planned: ExcelPlanned[] = [];
	const months: string[] = [];
	for (const { sheet, txs } of raw.sort((a, b) => monthOfSheet(a.sheet.name)! - monthOfSheet(b.sheet.name)!)) {
		const month = `${year}-${String(monthOfSheet(sheet.name)).padStart(2, '0')}`;
		months.push(month);
		for (const t of txs) transactions.push({ ...t, index: transactions.length });
		planned.push(...readPlanned(sheet, month));
	}
	if (transactions.length === 0 && planned.every((p) => !p.amount)) throw new XlsxError('aucune transaction ni montant prévu trouvé dans ce classeur');

	// Catégories rencontrées (transactions et tableaux prévus), avec leurs totaux
	const cats = new Map<string, ExcelCategory>();
	const touch = (group: CategoryGroup, name: string) => {
		const key = categoryKey(group, name);
		if (!cats.has(key)) cats.set(key, { key, group, name, count: 0, total: 0, planned: false, day: null });
		return cats.get(key)!;
	};
	for (const t of transactions) {
		const c = touch(t.group, t.category);
		c.count++;
		c.total += t.amount;
	}
	for (const p of planned) {
		if (!p.amount && !p.day) continue;
		const c = touch(p.group, p.category);
		if (p.amount) c.planned = true;
		if (p.day) c.day = p.day;
	}
	const order: CategoryGroup[] = ['revenu', 'depense', 'frais_fixe', 'credit', 'epargne'];
	const categories = [...cats.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || b.count - a.count || a.name.localeCompare(b.name, 'fr'));

	return { year, months, transactions, planned, categories };
}
