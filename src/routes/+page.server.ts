import { listAccounts } from '#lib/server/accounts.ts';
import { computeAlerts } from '#lib/server/alerts.ts';
import { monthBudget } from '#lib/server/budget.ts';
import { listRecurring, monthSchedule } from '#lib/server/recurring.ts';
import { currentMonth, shiftMonth } from '#lib/format.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const accounts = listAccounts();
	if (accounts.length === 0) return { accounts, recent: null, month: null, upcoming: null, alerts: [] };

	const b = monthBudget(currentMonth());
	const spending = b.groups.filter((g) => g.group === 'depense' || g.group === 'frais_fixe' || g.group === 'credit');
	const schedule = listRecurring().length ? monthSchedule(currentMonth()) : null;

	// Six derniers mois : revenus et dépenses (mêmes calculs que la page Budget)
	const recent = b.hasBudgetAccounts
		? [5, 4, 3, 2, 1, 0].map((n) => {
				const month = shiftMonth(currentMonth(), -n);
				const g = Object.fromEntries((n === 0 ? b : monthBudget(month)).groups.map((x) => [x.group, x.actual]));
				return { month, revenus: g.revenu, sorties: g.depense + g.frais_fixe + g.credit };
			})
		: null;

	return {
		accounts,
		alerts: computeAlerts().alerts.slice(0, 3),
		recent,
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
