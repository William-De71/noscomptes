// Export CSV au format attendu par un tableur français : séparateur « ; »,
// virgule décimale, dates jj/mm/aaaa, et BOM UTF-8 pour qu'Excel lise les accents.
type Cell = string | number | null | undefined;

const quote = (v: Cell) => {
	const s = v === null || v === undefined ? '' : String(v);
	return /[";\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Centimes → « 1234,56 » (sans séparateur de milliers, pour rester un nombre dans le tableur). */
export const csvMoney = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
/** '2026-03-15' → '15/03/2026' */
export const csvDate = (iso: string) => iso.split('-').reverse().join('/');

export function toCsv(headers: string[], rows: Cell[][]) {
	return '\uFEFF' + [headers, ...rows].map((r) => r.map(quote).join(';')).join('\r\n') + '\r\n';
}

export function csvResponse(filename: string, body: string) {
	return new Response(body, {
		headers: {
			'Content-Type': 'text/csv; charset=utf-8',
			'Content-Disposition': `attachment; filename="${filename}"`,
			'Cache-Control': 'no-store'
		}
	});
}

/** Fragment de nom de fichier sans accents ni espaces (« Compte joint » → « compte-joint »). */
export const slug = (s: string) =>
	s
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '') || 'compte';
