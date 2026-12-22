import { listAccounts } from '#lib/server/accounts.ts';
import { monthBudget } from '#lib/server/budget.ts';
import { listRecurring, monthSchedule } from '#lib/server/recurring.ts';
import { currentMonth } from '#lib/format.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const accounts = listAccounts();
	if (accounts.length === 0) return { accounts, month: null, upcoming: null };

	const b = monthBudget(currentMonth());
	const spending = b.groups.filter((g) => g.group === 'depense' || g.group === 'frais_fixe' || g.group === 'credit');
	const schedule = listRecurring().length ? monthSchedule(currentMonth()) : null;

	return {
		accounts,
		month: b.hasBudgetAccounts
			? {
					spent: spending.reduce((s, g) => s + g.actual, 0),
					planned: spending.reduce((s, g) => s + g.planned, 0),
					remaining: b.remaining.actual
				}
			: null,
		upcoming: schedule
			? { items: schedule.items.filter((i) => !i.tx && i.kind !== 'revenu').slice(0, 4), totals: schedule.totals }
			: null
	};
};
