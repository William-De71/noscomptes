// Bilan annuel : les douze budgets mensuels mis bout à bout, avec les mêmes
// règles de calcul (comptes du budget, épargne = virements vers les comptes
// hors budget), pour que les chiffres concordent avec la page Budget.
import { currentMonth } from '#lib/format.ts';
import { monthBudget } from './budget.ts';

export type MonthRow = {
	month: string;
	future: boolean;
	revenus: number;
	depenses: number;
	fraisFixes: number;
	credits: number;
	epargne: number;
	/** Total des sorties (dépenses + frais fixes + crédits) */
	sorties: number;
	/** Reste en fin de mois (solde des comptes du budget) */
	reste: number;
};

export function yearSummary(year: number) {
	const now = currentMonth();
	const rows: MonthRow[] = [];
	const planned = { revenus: 0, sorties: 0, epargne: 0 };
	const top = new Map<string, { name: string; icon: string; color: string; href: string; amount: number }>();
	let hasBudgetAccounts = false;

	for (let m = 1; m <= 12; m++) {
		const month = `${year}-${String(m).padStart(2, '0')}`;
		const b = monthBudget(month);
		hasBudgetAccounts = b.hasBudgetAccounts;
		const g = Object.fromEntries(b.groups.map((x) => [x.group, x]));
		const future = month > now;

		planned.revenus += g.revenu.planned;
		planned.sorties += g.depense.planned + g.frais_fixe.planned + g.credit.planned;
		planned.epargne += g.epargne.planned;

		rows.push({
			month,
			future,
			revenus: g.revenu.actual,
			depenses: g.depense.actual,
			fraisFixes: g.frais_fixe.actual,
			credits: g.credit.actual,
			epargne: g.epargne.actual,
			sorties: g.depense.actual + g.frais_fixe.actual + g.credit.actual,
			reste: b.remaining.actual
		});

		// Postes de dépense de l'année (catégories des dépenses, frais fixes et crédits)
		for (const line of [...g.depense.lines, ...g.frais_fixe.lines, ...g.credit.lines]) {
			if (!line.actual) continue;
			const t = top.get(line.key) ?? { name: line.name, icon: line.icon, color: line.color, href: line.href.replace(/mois=[\d-]+/, 'mois=tout'), amount: 0 };
			t.amount += line.actual;
			top.set(line.key, t);
		}
	}

	const past = rows.filter((r) => !r.future);
	const sum = (k: keyof Omit<MonthRow, 'month' | 'future'>) => past.reduce((s, r) => s + r[k], 0);
	const totals = {
		revenus: sum('revenus'),
		depenses: sum('depenses'),
		fraisFixes: sum('fraisFixes'),
		credits: sum('credits'),
		epargne: sum('epargne'),
		sorties: sum('sorties')
	};
	const categories = [...top.values()].filter((t) => t.amount > 0).sort((a, b) => b.amount - a.amount);

	return {
		hasBudgetAccounts,
		rows,
		totals,
		planned,
		/** Solde des comptes du budget au début et à la fin de la période écoulée */
		start: rows.length ? monthBudget(`${year}-01`).carry : 0,
		end: past.at(-1)?.reste ?? null,
		categories,
		monthsElapsed: past.length
	};
}
