// Formatage et lecture des montants (centimes) et des dates, en français.

const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const moneySigned = new Intl.NumberFormat('fr-FR', {
	style: 'currency',
	currency: 'EUR',
	signDisplay: 'exceptZero'
});

/** 123456 → « 1 234,56 € » */
export const formatMoney = (cents: number) => money.format(cents / 100);
/** 123456 → « +1 234,56 € » */
export const formatSigned = (cents: number) => moneySigned.format(cents / 100);

/** « 1 234,5 », « 1234.50 », « -12 » → centimes ; null si illisible. */
export function parseAmount(input: string | null | undefined): number | null {
	if (input == null) return null;
	const cleaned = String(input).replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.');
	if (!/^[-+]?\d+(\.\d{0,2})?$/.test(cleaned)) return null;
	return Math.round(Number(cleaned) * 100);
}

/** Centimes → valeur pour un champ de saisie : 123456 → « 1234,56 » */
export const toInput = (cents: number | null | undefined) =>
	cents == null ? '' : (cents / 100).toFixed(2).replace('.', ',');

const dayFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

/** '2026-01-06' → « 6 janv. 2026 » */
export const formatDate = (iso: string) => dayFmt.format(new Date(`${iso}T12:00:00`));
/** '2026-01' → « janvier 2026 » */
export const formatMonth = (month: string) => monthFmt.format(new Date(`${month}-15T12:00:00`));

export const todayISO = () => {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const currentMonth = () => todayISO().slice(0, 7);

const dayHeaderFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
/** '2026-01-06' → « mardi 6 janvier » */
export const formatDayHeader = (iso: string) => dayHeaderFmt.format(new Date(`${iso}T12:00:00`));

/** Décale un mois 'YYYY-MM' de n mois. */
export function shiftMonth(month: string, n: number) {
	const [y, m] = month.split('-').map(Number);
	const d = new Date(y, m - 1 + n, 1);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Lit un paramètre « mois » 'YYYY-MM' (mois courant par défaut). */
export const parseMonth = (value: string | null) =>
	value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : currentMonth();

const compact = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 });
/** 123456 → « 1,2 k€ » (axes des graphiques) */
export const formatCompact = (cents: number) => compact.format(cents / 100);

const shortMonthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
/** '2026-01' → « janv. » */
export const formatShortMonth = (month: string) => shortMonthFmt.format(new Date(`${month}-15T12:00:00`));

const percentSigned = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
/** 0.1234 → « +12,3 % » */
export const formatPercentSigned = (ratio: number) => percentSigned.format(ratio);
/** 0.1234 → « 12,3 % » */
export const formatPercent = (ratio: number) => percent.format(ratio);
