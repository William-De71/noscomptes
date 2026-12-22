// Petits utilitaires de lecture des formulaires.
import { parseAmount } from '#lib/format.ts';

export class FormError extends Error {
	constructor(
		public field: string,
		message: string
	) {
		super(message);
	}
}

export const str = (data: FormData, key: string) => String(data.get(key) ?? '').trim();

export function required(data: FormData, key: string, label: string) {
	const value = str(data, key);
	if (!value) throw new FormError(key, `${label} est obligatoire.`);
	return value;
}

export function amount(data: FormData, key: string, label: string, opts: { required?: boolean } = {}) {
	const raw = str(data, key);
	if (!raw) {
		if (opts.required) throw new FormError(key, `${label} est obligatoire.`);
		return null;
	}
	const cents = parseAmount(raw);
	if (cents === null) throw new FormError(key, `${label} : montant invalide (ex. 1234,56).`);
	return cents;
}

export function date(data: FormData, key: string, label: string, opts: { required?: boolean } = {}) {
	const value = str(data, key);
	if (!value) {
		if (opts.required) throw new FormError(key, `${label} est obligatoire.`);
		return null;
	}
	// Aller-retour par Date : rejette aussi les jours inexistants (31 février…)
	const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
	if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value)
		throw new FormError(key, `${label} : date invalide.`);
	return value;
}

export function oneOf<T extends string>(data: FormData, key: string, allowed: readonly T[], label: string): T {
	const value = str(data, key) as T;
	if (!allowed.includes(value)) throw new FormError(key, `${label} : valeur invalide.`);
	return value;
}

export const bool = (data: FormData, key: string) => data.get(key) === 'on' || data.get(key) === 'true';

export function color(data: FormData, key: string, fallback: string) {
	const value = str(data, key);
	return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

export function intId(value: string | undefined | null) {
	const n = Number(value);
	return Number.isInteger(n) && n > 0 ? n : null;
}
