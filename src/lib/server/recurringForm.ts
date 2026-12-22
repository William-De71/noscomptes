// Lecture et validation du formulaire d'échéance.
import { eq } from 'drizzle-orm';
import { FREQUENCIES, RECURRING_KINDS } from '#lib/constants.ts';
import { db } from './db/index.ts';
import { accounts, categories, recurring } from './db/schema.ts';
import { amount, bool, FormError, intId, oneOf, required, str } from './forms.ts';

const exists = (table: typeof accounts | typeof categories, id: number) =>
	Boolean(db.select({ id: table.id }).from(table).where(eq(table.id, id)).get());

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function readRecurringForm(data: FormData): typeof recurring.$inferInsert {
	const kind = oneOf(data, 'kind', RECURRING_KINDS, 'Type');
	const name = required(data, 'name', 'Le nom').slice(0, 100);

	const cents = amount(data, 'amount', 'Le montant', { required: true })!;
	if (cents <= 0) throw new FormError('amount', 'Le montant doit être supérieur à zéro.');

	const accountId = intId(str(data, 'accountId'));
	if (!accountId || !exists(accounts, accountId)) throw new FormError('accountId', 'Choisis un compte.');

	let toAccountId: number | null = null;
	let categoryId: number | null = null;
	if (kind === 'virement') {
		toAccountId = intId(str(data, 'toAccountId'));
		if (!toAccountId || !exists(accounts, toAccountId)) throw new FormError('toAccountId', 'Choisis le compte d’arrivée.');
		if (toAccountId === accountId) throw new FormError('toAccountId', 'Les deux comptes doivent être différents.');
	} else {
		categoryId = intId(str(data, 'categoryId'));
		if (!categoryId || !exists(categories, categoryId)) throw new FormError('categoryId', 'Choisis une catégorie.');
	}

	const day = Number(str(data, 'dayOfMonth'));
	if (!Number.isInteger(day) || day < 1 || day > 31) throw new FormError('dayOfMonth', 'Jour entre 1 et 31.');

	const startMonth = str(data, 'startMonth');
	if (!MONTH_RE.test(startMonth)) throw new FormError('startMonth', 'Choisis le premier mois.');
	const endMonth = str(data, 'endMonth') || null;
	if (endMonth && !MONTH_RE.test(endMonth)) throw new FormError('endMonth', 'Mois invalide.');
	if (endMonth && endMonth < startMonth) throw new FormError('endMonth', 'La dernière échéance doit suivre la première.');

	return {
		kind,
		name,
		amount: cents,
		accountId,
		toAccountId,
		categoryId,
		dayOfMonth: day,
		frequency: oneOf(data, 'frequency', FREQUENCIES, 'Fréquence'),
		startMonth,
		endMonth,
		active: data.has('active') ? bool(data, 'active') : true
	};
}
