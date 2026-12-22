import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { SAVINGS_ACCOUNT_TYPES } from '#lib/constants.ts';
import { currentMonth, shiftMonth } from '#lib/format.ts';
import { listAccounts } from '#lib/server/accounts.ts';
import { db } from '#lib/server/db/index.ts';
import { goalMoves, goals } from '#lib/server/db/schema.ts';
import { amount, color, date, FormError, intId, required, str } from '#lib/server/forms.ts';
import { envelopes, getGoal, goalHistory, GoalError, moveGoal, runAutoMoves } from '#lib/server/goals.ts';
import { GOAL_ICONS } from '#lib/icons.ts';
import { moveAction } from '#lib/server/goalForm.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	runAutoMoves();
	const all = listAccounts({ includeArchived: true });
	const env = envelopes(all);
	// Livrets et épargne salariale d'abord : ce sont eux qui portent les objectifs
	const accounts = all
		.filter((a) => !a.archived)
		.sort((a, b) => Number(SAVINGS_ACCOUNT_TYPES.includes(b.type)) - Number(SAVINGS_ACCOUNT_TYPES.includes(a.type)))
		.map((a) => ({ id: a.id, name: a.name, type: a.type, balance: a.value, free: env.get(a.id)!.free }));

	if (params.id === 'nouveau') {
		const wanted = intId(url.searchParams.get('compte'));
		return { goal: null, history: [], accounts, accountId: accounts.find((a) => a.id === wanted)?.id ?? accounts[0]?.id ?? null };
	}
	const id = intId(params.id);
	const goal = id ? getGoal(id) : null;
	if (!goal) error(404, 'Objectif introuvable');
	if (!accounts.some((a) => a.id === goal.accountId)) {
		const a = all.find((x) => x.id === goal.accountId)!;
		accounts.push({ id: a.id, name: a.name, type: a.type, balance: a.value, free: env.get(a.id)!.free });
	}
	return { goal, history: goalHistory(goal.id), accounts, accountId: goal.accountId };
};

function readForm(data: FormData) {
	const accountId = intId(str(data, 'accountId'));
	if (!accountId || !listAccounts({ includeArchived: true }).some((a) => a.id === accountId)) throw new FormError('accountId', 'Choisis un compte.');
	const target = amount(data, 'target', 'Le montant visé', { required: true })!;
	if (target <= 0) throw new FormError('target', 'Le montant visé doit être positif.');
	const monthly = amount(data, 'monthly', 'Le versement mensuel') ?? 0;
	if (monthly < 0) throw new FormError('monthly', 'Le versement mensuel ne peut pas être négatif.');
	const icon = str(data, 'icon');
	return {
		name: required(data, 'name', 'Le nom').slice(0, 80),
		accountId,
		target,
		targetDate: date(data, 'targetDate', 'La date visée'),
		monthly,
		icon: GOAL_ICONS.includes(icon) ? icon : 'target',
		color: color(data, 'color', '#10b981')
	};
}

const fails = (e: unknown) => {
	if (e instanceof FormError) return fail(400, { error: { field: e.field, message: e.message } });
	if (e instanceof GoalError) return fail(400, { error: { field: 'initial', message: e.message } });
	throw e;
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const data = await request.formData();
		let id: number;
		try {
			const values = readForm(data);
			if (params.id === 'nouveau') {
				const initial = amount(data, 'initial', 'Le montant déjà mis de côté') ?? 0;
				if (initial < 0) throw new FormError('initial', 'Le montant déjà mis de côté ne peut pas être négatif.');
				const free = envelopes().get(values.accountId)!.free;
				if (initial > free) throw new FormError('initial', `Il ne reste que ${(free / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} non affectés sur ce compte.`);
				id = db.transaction((t) => {
					const goal = t.insert(goals).values(values).returning({ id: goals.id }).get();
					if (initial) t.insert(goalMoves).values({ goalId: goal.id, amount: initial, date: new Date().toISOString().slice(0, 10), note: 'Déjà mis de côté' }).run();
					return goal.id;
				});
			} else {
				id = intId(params.id)!;
				const before = getGoal(id);
				if (!before) error(404);
				if (before.accountId !== values.accountId && before.saved > 0)
					throw new FormError('accountId', 'Vide d’abord l’enveloppe (bouton Retirer) pour changer de compte.');
				db.transaction((t) => {
					t.update(goals).set(values).where(eq(goals.id, id)).run();
					// Versement mensuel ajouté après coup : il démarre ce mois-ci, sans rattraper les mois passés
					if (!before.monthly && values.monthly)
						t.insert(goalMoves).values({ goalId: id, amount: 0, date: `${shiftMonth(currentMonth(), -1)}-01`, autoMonth: shiftMonth(currentMonth(), -1) }).onConflictDoNothing().run();
				});
			}
		} catch (e) {
			return fails(e);
		}
		runAutoMoves();
		redirect(303, `/objectifs/${id}`);
	},

	mouvement: ({ request, params }) => moveAction(request, intId(params.id)),

	annulerMouvement: async ({ request, params }) => {
		const id = intId(params.id);
		const moveId = intId(str(await request.formData(), 'move'));
		if (!id || !moveId) error(404);
		const move = db.select().from(goalMoves).where(and(eq(goalMoves.id, moveId), eq(goalMoves.goalId, id))).get();
		if (!move) error(404);
		// Annuler un retrait, c'est réaffecter : même contrôle que pour un ajout
		if (move.amount < 0) {
			try {
				const free = envelopes().get(getGoal(id)!.accountId)!.free;
				if (-move.amount > free) throw new GoalError('Le solde non affecté du compte ne suffit plus pour annuler ce retrait.');
			} catch (e) {
				return fails(e);
			}
		}
		// Un versement automatique annulé ne revient pas : on garde le mois, à zéro
		if (move.autoMonth) db.update(goalMoves).set({ amount: 0, note: 'Versement mensuel annulé' }).where(eq(goalMoves.id, moveId)).run();
		else db.delete(goalMoves).where(eq(goalMoves.id, moveId)).run();
	},

	archive: ({ params }) => {
		const goal = getGoal(intId(params.id) ?? 0);
		if (!goal) error(404);
		db.update(goals).set({ archived: !goal.archived }).where(eq(goals.id, goal.id)).run();
		redirect(303, '/objectifs');
	},

	delete: ({ params }) => {
		const id = intId(params.id);
		if (!id) error(404);
		db.delete(goals).where(eq(goals.id, id)).run();
		redirect(303, '/objectifs');
	}
};
