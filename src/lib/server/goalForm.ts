import { error, fail } from '@sveltejs/kit';
import { amount, FormError, intId, str } from './forms.ts';
import { GoalError, moveGoal } from './goals.ts';

/** Affecter ou retirer un montant (formulaire rapide, aussi utilisé par la fiche). */
export async function moveAction(request: Request, goalId: number | null) {
	const data = await request.formData();
	const id = goalId ?? intId(str(data, 'goal'));
	if (!id) error(404);
	try {
		const value = amount(data, 'amount', 'Le montant', { required: true })!;
		if (value <= 0) throw new FormError('amount', 'Indique un montant positif.');
		moveGoal(id, str(data, 'sens') === 'retirer' ? -value : value, str(data, 'note'));
	} catch (e) {
		if (e instanceof FormError || e instanceof GoalError) return fail(400, { goal: id, message: e.message });
		throw e;
	}
	return { goal: id, done: str(data, 'sens') === 'retirer' ? 'retire' : 'ajoute' };
}
