// Lecture minimale d'un classeur Excel (.xlsx) : valeurs des cellules de chaque
// feuille (les formules sont lues par leur dernière valeur calculée). Un .xlsx
// est une archive ZIP de fichiers XML ; Node sait décompresser, il n'y a donc
// pas besoin de bibliothèque externe.
import { inflateRawSync } from 'node:zlib';

export type CellValue = string | number | boolean;

export type Sheet = {
	name: string;
	/** cells.get(ligne)?.get(colonne), numérotées à partir de 1 */
	cells: Map<number, Map<number, CellValue>>;
	maxRow: number;
};

export class XlsxError extends Error {}

/** Limites contre les archives piégées (« zip bombs ») */
const MAX_ENTRY = 50 * 1024 * 1024;
const MAX_TOTAL = 150 * 1024 * 1024;

/** Contenu des fichiers de l'archive ZIP (seulement ceux dont on a besoin). */
function readZip(bytes: Uint8Array, wanted: (name: string) => boolean) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	// Fin du répertoire central : signature 0x06054b50, dans les derniers 64 Ko
	let eocd = -1;
	for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
		if (view.getUint32(i, true) === 0x06054b50) {
			eocd = i;
			break;
		}
	}
	if (eocd < 0) throw new XlsxError('fichier Excel illisible (archive invalide)');
	const count = view.getUint16(eocd + 10, true);
	let p = view.getUint32(eocd + 16, true);
	const files = new Map<string, Uint8Array>();
	const decoder = new TextDecoder();
	let total = 0;

	for (let n = 0; n < count; n++) {
		if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) throw new XlsxError('fichier Excel illisible (répertoire)');
		const method = view.getUint16(p + 10, true);
		const compSize = view.getUint32(p + 20, true);
		const size = view.getUint32(p + 24, true);
		const nameLen = view.getUint16(p + 28, true);
		const extraLen = view.getUint16(p + 30, true);
		const commentLen = view.getUint16(p + 32, true);
		const offset = view.getUint32(p + 42, true);
		const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen));
		p += 46 + nameLen + extraLen + commentLen;
		if (!wanted(name)) continue;

		if (size > MAX_ENTRY || (total += size) > MAX_TOTAL) throw new XlsxError('fichier Excel trop volumineux');
		const localName = view.getUint16(offset + 26, true);
		const localExtra = view.getUint16(offset + 28, true);
		const start = offset + 30 + localName + localExtra;
		const raw = bytes.subarray(start, start + compSize);
		if (method === 0) files.set(name, raw);
		else if (method === 8) files.set(name, inflateRawSync(raw, { maxOutputLength: MAX_ENTRY }));
		else throw new XlsxError('fichier Excel illisible (compression inconnue)');
	}
	return files;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s: string) =>
	s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
		e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? m)
	);
/** Texte d'un élément pouvant contenir du texte enrichi (<r><t>…</t></r>…). */
const textOf = (xml: string) => unescape([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** 'C12' → [12, 3] */
function ref(r: string): [number, number] {
	const m = /^([A-Z]+)(\d+)$/.exec(r);
	if (!m) return [0, 0];
	let col = 0;
	for (const ch of m[1]) col = col * 26 + ch.charCodeAt(0) - 64;
	return [Number(m[2]), col];
}

export function readXlsx(bytes: Uint8Array): Sheet[] {
	const files = readZip(bytes, (n) => n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/[^/]+\.xml$/.test(n));
	const decoder = new TextDecoder();
	const text = (n: string) => (files.has(n) ? decoder.decode(files.get(n)) : null);

	const workbook = text('xl/workbook.xml');
	const rels = text('xl/_rels/workbook.xml.rels');
	if (!workbook || !rels) throw new XlsxError('ce fichier n’est pas un classeur Excel (.xlsx)');

	const targets = new Map<string, string>();
	for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
		const id = attr(m[0], 'Id');
		const target = attr(m[0], 'Target');
		if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
	}
	const shared = [...(text('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));

	const sheets: Sheet[] = [];
	for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
		const name = unescape(attr(m[0], 'name') ?? '');
		const path = targets.get(attr(m[0], 'r:id') ?? '');
		const xml = path ? text(path) : null;
		if (!xml) continue;
		const cells = new Map<number, Map<number, CellValue>>();
		let maxRow = 0;
		for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
			const [row, col] = ref(attr(c[1], 'r') ?? '');
			const body = c[2] ?? '';
			if (!row) continue;
			const type = attr(c[1], 't');
			const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
			let value: CellValue | undefined;
			if (type === 's') value = v !== undefined ? shared[Number(v)] : undefined;
			else if (type === 'inlineStr') value = textOf(body);
			else if (type === 'str') value = v !== undefined ? unescape(v) : undefined;
			else if (type === 'b') value = v === '1';
			else if (type === 'e') value = undefined; // #DIV/0!, #N/A… : ignorées
			else if (v !== undefined && v !== '') value = Number(v);
			if (value === undefined || value === '' || (typeof value === 'number' && !Number.isFinite(value))) continue;
			if (!cells.has(row)) cells.set(row, new Map());
			cells.get(row)!.set(col, value);
			if (row > maxRow) maxRow = row;
		}
		sheets.push({ name, cells, maxRow });
	}
	if (sheets.length === 0) throw new XlsxError('aucune feuille lisible dans ce classeur');
	return sheets;
}

/** Numéro de série Excel (jours depuis le 30/12/1899) → 'YYYY-MM-DD' */
export function excelDate(serial: number) {
	const d = new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000);
	return d.toISOString().slice(0, 10);
}
