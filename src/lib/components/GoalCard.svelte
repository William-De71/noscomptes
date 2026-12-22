<script lang="ts">
	// Résumé d'un objectif : icône, progression, statut et rythme nécessaire.
	import CategoryIcon from './CategoryIcon.svelte';
	import { formatDate, formatMoney } from '#lib/format.ts';

	type GoalLike = {
		name: string;
		icon: string;
		color: string;
		saved: number;
		target: number;
		targetDate: string | null;
		monthly: number;
		progress: number;
		status: 'atteint' | 'avance' | 'en_route' | 'retard' | 'echu' | 'sans_date';
		neededMonthly: number | null;
		monthsLeft: number | null;
	};
	let { goal: g }: { goal: GoalLike } = $props();

	const STATUS = {
		atteint: { label: 'Atteint', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
		avance: { label: 'En avance', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
		en_route: { label: 'Dans les temps', cls: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
		retard: { label: 'En retard', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
		echu: { label: 'Date dépassée', cls: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' },
		sans_date: { label: 'Sans date', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' }
	};
</script>

<div class="flex items-center gap-3">
	<CategoryIcon icon={g.icon} color={g.color} />
	<div class="min-w-0 flex-1">
		<p class="truncate font-medium group-hover:underline">{g.name}</p>
		<p class="text-xs text-slate-500 dark:text-slate-400">{g.targetDate ? `Pour le ${formatDate(g.targetDate)}` : 'Pas de date'}</p>
	</div>
	<span class="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium {STATUS[g.status].cls}">{STATUS[g.status].label}</span>
</div>

<div class="mt-4 flex items-baseline justify-between gap-2">
	<p class="text-lg font-semibold tabular-nums">{formatMoney(g.saved)}</p>
	<p class="text-sm text-slate-500 tabular-nums dark:text-slate-400">sur {formatMoney(g.target)} · {Math.floor(g.progress * 100)} %</p>
</div>
<div class="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(g.progress * 100)} aria-label="Progression de {g.name}">
	<div class="h-full rounded-full transition-all" style="width:{g.progress * 100}%; background:{g.color}"></div>
</div>

<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">
	{#if g.status === 'atteint'}
		Objectif atteint : archive-le une fois l’argent utilisé, pour libérer l’enveloppe.
	{:else if g.status === 'echu'}
		Il manque {formatMoney(g.target - g.saved)} : repousse la date ou complète l’enveloppe.
	{:else if g.neededMonthly}
		Encore {formatMoney(g.target - g.saved)} : {formatMoney(g.neededMonthly)} par mois pendant {g.monthsLeft} mois{g.monthly ? ` · versement auto ${formatMoney(g.monthly)}/mois` : ''}.
	{:else}
		Encore {formatMoney(g.target - g.saved)}{g.monthly ? ` · versement auto ${formatMoney(g.monthly)}/mois` : ''}.
	{/if}
</p>
