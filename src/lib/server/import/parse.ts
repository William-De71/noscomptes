// Lecture des relevés bancaires : OFX (Money/Quicken), QIF et CSV.
// Module sans base de données, testable seul. Les montants sont rendus en
// centimes signés (négatif = débit), les dates au format 'YYYY-MM-DD'.

export type ParsedRow = {
	date: string;
	amount: number;
	/** Libellé court (OFX <NAME>, colonne « Libellé »…) */
	label: string;
	/** Détail complet (OFX <MEMO>, « Détail de l'écriture »…) */
	detail: string;
	/** Identifiant unique de l'opération fourni par la banque (OFX) */
	fitid: string | null;
};

export type Statement = {
	/** Numéro de compte lu dans le fichier, s'il y en a un */
	acctId: string | null;
	bankId: string | null;
	/** Solde donné par la banque à une date */
	balance: { amount: number; date: string } | null;
	rows: ParsedRow[];
};

export type CsvMapping = {
	date: number;
	label: number;
	detail: number | null;
	amount: number | null;
	debit: number | null;
	credit: number | null;
	/** Index de la ligne d'en-tête (-1 : pas d'en-tête) */
	header: number;
};

export type ParseResult = {
	format: 'ofx' | 'qif' | 'csv';
	statements: Statement[];
	/** CSV : de quoi afficher et corriger l'association des colonnes */
	csv?: { columns: string[]; sample: string[][]; mapping: CsvMapping; detected: boolean };
	/** Lignes illisibles ignorées */
	skipped: number;
};

// ——— Texte ———

/** UTF-8 si possible, sinon Windows-1252 (cas fréquent des banques françaises). */
export function decode(bytes: Uint8Array) {
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		text = new TextDecoder('windows-1252').decode(bytes);
	}
	return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Minuscules, sans accents ni ponctuation : pour comparer des noms de colonnes ou des libellés. */
export const normalize = (s: string) =>
	s
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

// ——— Dates et montants ———

function validDate(y: number, m: number, d: number) {
	const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
	const t = new Date(`${iso}T00:00:00Z`);
	return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso && y > 1970 && y < 2100 ? iso : null;
}

/** « 05/12/2026 », « 05/12/26 », « 2026-12-05 », « 20261205 » (jour avant mois, à la française). */
export function parseDate(input: string): string | null {
	const s = input.trim();
	let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
	if (m) return validDate(+m[1], +m[2], +m[3]);
	m = /^(\d{4})(\d{2})(\d{2})/.exec(s);
	if (m) return validDate(+m[1], +m[2], +m[3]);
	m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
	if (m) return validDate(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
	return null;
}

/** « -1 234,56 », « 1.234,56 », « +12.00 », « 12,5 € » → centimes. */
export function parseMoney(input: string): number | null {
	let s = input.replace(/[\s\u00a0\u202f€]|EUR/gi, '');
	if (!s) return null;
	let negative = false;
	if (/^\(.*\)$/.test(s)) [negative, s] = [true, s.slice(1, -1)];
	if (s.endsWith('-')) [negative, s] = [true, s.slice(0, -1)];
	if (s.includes(',') && s.includes('.')) {
		// Le dernier séparateur est la décimale
		s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
	} else if (s.includes(',')) {
		s = s.replace(',', '.');
	}
	if (!/^[-+]?\d+(\.\d+)?$/.test(s)) return null;
	const cents = Math.round(Number(s) * 100);
	return negative ? -Math.abs(cents) : cents;
}

// ——— OFX ———

/** OFX 1.x (SGML, balises non fermées) comme OFX 2.x (XML). */
export function parseOfx(text: string): ParseResult {
	const tag = (block: string, name: string) => {
		const m = new RegExp(`<${name}>([^<\\n]*)`, 'i').exec(block);
		return m ? decodeEntities(m[1]).trim() : '';
	};
	const statements: Statement[] = [];
	let skipped = 0;

	// Un fichier peut contenir plusieurs comptes (relevés bancaires ou de carte)
	const blocks = text.split(/<STMTRS>|<CCSTMTRS>/i).slice(1);
	for (const block of blocks) {
		const rows: ParsedRow[] = [];
		for (const trn of block.split(/<STMTTRN>/i).slice(1)) {
			const date = parseDate(tag(trn, 'DTPOSTED'));
			const amount = parseMoney(tag(trn, 'TRNAMT'));
			if (!date || amount === null) {
				skipped++;
				continue;
			}
			const name = clean(tag(trn, 'NAME') || tag(trn, 'PAYEE'));
			const memo = clean(tag(trn, 'MEMO'));
			rows.push({ date, amount, label: name || memo, detail: memo && memo !== name ? memo : '', fitid: tag(trn, 'FITID') || null });
		}
		const balAmount = parseMoney(tag(block.split(/<LEDGERBAL>/i)[1] ?? '', 'BALAMT'));
		const balDate = parseDate(tag(block.split(/<LEDGERBAL>/i)[1] ?? '', 'DTASOF'));
		statements.push({
			acctId: tag(block, 'ACCTID') || null,
			bankId: tag(block, 'BANKID') || null,
			balance: balAmount !== null && balDate ? { amount: balAmount, date: balDate } : null,
			rows
		});
	}
	return { format: 'ofx', statements, skipped };
}

const decodeEntities = (s: string) =>
	s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// ——— QIF ———

export function parseQif(text: string): ParseResult {
	const rows: ParsedRow[] = [];
	let skipped = 0;
	let cur: Record<string, string> = {};
	for (const raw of text.split('\n')) {
		const line = raw.trimEnd();
		if (!line || line.startsWith('!')) continue;
		if (line === '^') {
			const date = parseDate(cur.D ?? '');
			const amount = parseMoney(cur.T ?? cur.U ?? '');
			if (date && amount !== null) {
				const payee = clean(cur.P ?? '');
				const memo = clean(cur.M ?? '');
				rows.push({ date, amount, label: payee || memo, detail: memo && memo !== payee ? memo : '', fitid: null });
			} else if (Object.keys(cur).length) skipped++;
			cur = {};
			continue;
		}
		cur[line[0]] = line.slice(1);
	}
	return { format: 'qif', statements: [{ acctId: null, bankId: null, balance: null, rows }], skipped };
}

// ——— CSV ———

/** Découpe un CSV (guillemets, retours à la ligne dans les champs). */
export function splitCsv(text: string, sep: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"') {
				if (text[i + 1] === '"') [field, i] = [field + '"', i + 1];
				else quoted = false;
			} else field += c;
		} else if (c === '"' && field.trim() === '') {
			[quoted, field] = [true, ''];
		} else if (c === sep) {
			row.push(field);
			field = '';
		} else if (c === '\n') {
			row.push(field);
			rows.push(row);
			[row, field] = [[], ''];
		} else field += c;
	}
	if (field || row.length) rows.push([...row, field]);
	// Excel écrit parfois ="0123" pour garder les zéros
	return rows.map((r) => r.map((f) => f.replace(/^="(.*)"$/, '$1').trim())).filter((r) => r.some((f) => f !== ''));
}

function detectSeparator(text: string) {
	const head = text.split('\n').slice(0, 30).join('\n');
	const counts = [';', '\t', ','].map((sep) => ({ sep, n: head.split(sep).length - 1 }));
	return counts.sort((a, b) => b.n - a.n)[0].sep;
}

const find = (cols: string[], tests: ((c: string) => boolean)[], exclude: number[] = []) => {
	for (const test of tests) {
		const i = cols.findIndex((c, idx) => !exclude.includes(idx) && test(c));
		if (i >= 0) return i;
	}
	return null;
};

/** Associe les colonnes d'après leurs noms (« Date de l'opération », « Débit »…). */
function mappingFromHeader(header: string[], headerIndex: number): CsvMapping | null {
	const cols = header.map(normalize);
	const date = find(cols, [
		(c) => c === 'date operation' || c === 'date de l operation' || c === 'date d operation',
		(c) => c === 'date de comptabilisation' || c === 'date comptable',
		(c) => c === 'date',
		(c) => c.includes('date') && !c.includes('valeur')
	]);
	if (date === null) return null;
	const amount = find(cols, [(c) => c.startsWith('montant'), (c) => c === 'somme' || c === 'amount']);
	const debit = find(cols, [(c) => c.startsWith('debit')]);
	const credit = find(cols, [(c) => c.startsWith('credit')]);
	if (amount === null && debit === null && credit === null) return null;
	const label = find(
		cols,
		[(c) => c === 'libelle simplifie', (c) => c === 'libelle', (c) => c.startsWith('libelle'), (c) => c.includes('nature'), (c) => c.includes('intitule') || c.includes('description')],
		[date]
	);
	if (label === null) return null;
	const detail = find(
		cols,
		[(c) => c.startsWith('detail'), (c) => c === 'libelle operation', (c) => c.includes('informations complementaires')],
		[date, label]
	);
	return { date, label, detail, amount, debit, credit, header: headerIndex };
}

/** Sans en-tête reconnu : devine d'après le contenu (dates, montants, texte le plus long). */
function mappingFromContent(rows: string[][]): CsvMapping {
	const width = Math.max(...rows.map((r) => r.length));
	const sample = rows.slice(-50);
	const ratio = (i: number, test: (s: string) => boolean) => sample.filter((r) => r[i] && test(r[i])).length / sample.length;
	const indexes = [...Array(width).keys()];
	const date = indexes.find((i) => ratio(i, (s) => parseDate(s) !== null) > 0.6) ?? 0;
	const amount = indexes.find((i) => i !== date && ratio(i, (s) => parseDate(s) === null && parseMoney(s) !== null) > 0.6) ?? null;
	const avgLen = (i: number) => sample.reduce((n, r) => n + (r[i]?.length ?? 0), 0) / sample.length;
	const label = indexes.filter((i) => i !== date && i !== amount).sort((a, b) => avgLen(b) - avgLen(a))[0] ?? 0;
	return { date, label, detail: null, amount, debit: null, credit: null, header: -1 };
}

export function parseCsv(text: string, override?: Partial<CsvMapping>): ParseResult {
	const all = splitCsv(text, detectSeparator(text));

	// La première ligne qui ressemble à un en-tête (des banques ajoutent quelques lignes avant)
	let mapping: CsvMapping | null = null;
	for (let i = 0; i < Math.min(all.length, 40) && !mapping; i++) mapping = mappingFromHeader(all[i], i);
	const detected = mapping !== null;
	mapping = { ...(mapping ?? mappingFromContent(all)), ...override };

	const columns = mapping.header >= 0 ? all[mapping.header] : [];
	const data = all.slice(mapping.header + 1);
	const rows: ParsedRow[] = [];
	let skipped = 0;
	const cell = (r: string[], i: number | null) => (i === null ? '' : (r[i] ?? ''));

	for (const r of data) {
		const date = parseDate(cell(r, mapping.date));
		let amount: number | null = null;
		if (mapping.amount !== null) amount = parseMoney(cell(r, mapping.amount));
		else {
			const debit = parseMoney(cell(r, mapping.debit));
			const credit = parseMoney(cell(r, mapping.credit));
			if (debit) amount = -Math.abs(debit);
			else if (credit) amount = Math.abs(credit);
			else if (debit === 0 || credit === 0) amount = 0;
		}
		if (!date || amount === null) {
			skipped++;
			continue;
		}
		const label = clean(cell(r, mapping.label));
		const detail = clean(cell(r, mapping.detail));
		rows.push({ date, amount, label: label || detail, detail: detail && detail !== label ? detail : '', fitid: null });
	}

	const width = Math.max(columns.length, ...all.slice(0, 50).map((r) => r.length));
	return {
		format: 'csv',
		statements: [{ acctId: null, bankId: null, balance: null, rows }],
		csv: {
			columns: [...Array(width).keys()].map((i) => columns[i] || `Colonne ${i + 1}`),
			sample: data.slice(0, 5),
			mapping,
			detected
		},
		skipped
	};
}

/** Choisit le lecteur d'après le contenu (et l'extension en dernier recours). */
export function parseStatement(bytes: Uint8Array, filename: string, csvOverride?: Partial<CsvMapping>): ParseResult {
	const text = decode(bytes);
	const head = text.slice(0, 2000).toUpperCase();
	if (head.includes('OFXHEADER') || head.includes('<OFX>') || /\.(ofx|qfx)$/i.test(filename)) return parseOfx(text);
	if (/^\s*!TYPE:/i.test(text) || /\.qif$/i.test(filename)) return parseQif(text);
	return parseCsv(text, csvOverride);
}

const NOISE = new Set(['cb', 'carte', 'paiement', 'par', 'prlv', 'prelevement', 'sepa', 'vir', 'virement', 'fact', 'facture', 'du', 'de', 'le', 'la', 'en', 'votre', 'faveur', 'recu', 'emis', 'inst']);

/**
 * Clé d'un libellé, débarrassée des dates, numéros de carte et mots génériques :
 * « CB LECLERC FACT 181026 » et « CB LECLERC FACT 021126 » donnent « leclerc ».
 */
export function labelKey(label: string) {
	const words = normalize(label).split(' ').filter((w) => w.length > 1 && !/\d/.test(w));
	const meaningful = words.filter((w) => !NOISE.has(w));
	return (meaningful.length ? meaningful : words).join(' ') || normalize(label);
}
