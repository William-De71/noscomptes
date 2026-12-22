// Lecture et validation du formulaire de transaction (création et modification).
import { eq } from 'drizzle-orm';
import { db } from './db/index.ts';
import { accounts, categories } from './db/schema.ts';
import { amount, date, FormError, intId, oneOf, str } from './forms.ts';
import type { TxInput, TxKind } from './transactions.ts';

const KINDS: readonly TxKind[] = ['depense', 'revenu', 'virement'];

const accountExists = (id: number) => Boolean(db.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, id)).get());
const categoryExists = (id: number) =>
	Boolean(db.select({ id: categories.id }).from(categories).where(eq(categories.id, id)).get());

export function readTxForm(data: FormData): TxInput {
	const kind = oneOf(data, 'kind', KINDS, 'Type');

	const cents = amount(data, 'amount', 'Le montant', { required: true })!;
	if (cents <= 0) throw new FormError('amount', 'Le montant doit être supérieur à zéro.');

	const accountId = intId(str(data, 'accountId'));
	if (!accountId || !accountExists(accountId))
		throw new FormError('accountId', kind === 'virement' ? 'Choisis le compte de départ.' : 'Choisis un compte.');

	let toAccountId: number | null = null;
	let categoryId: number | null = null;
	if (kind === 'virement') {
		toAccountId = intId(str(data, 'toAccountId'));
		if (!toAccountId || !accountExists(toAccountId)) throw new FormError('toAccountId', 'Choisis le compte d’arrivée.');
		if (toAccountId === accountId) throw new FormError('toAccountId', 'Les deux comptes doivent être différents.');
	} else {
		categoryId = intId(str(data, 'categoryId'));
		if (categoryId && !categoryExists(categoryId)) throw new FormError('categoryId', 'Catégorie inconnue.');
	}

	return {
		kind,
		amount: cents,
		accountId,
		toAccountId,
		categoryId,
		date: date(data, 'date', 'La date', { required: true })!,
		label: str(data, 'label').slice(0, 200),
		note: str(data, 'note').slice(0, 1000)
	};
}
