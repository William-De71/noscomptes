<script lang="ts">
	import { enhanced } from '#lib/forms.ts';
	import {
		BellRing, CalendarClock, ChartPie, ChevronRight, CircleCheck, Goal, Landmark, LockOpen, PartyPopper, PiggyBank, TrendingDown, X
	} from '@lucide/svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const ICON = { solde: Landmark, prevision: TrendingDown, echeance: CalendarClock, budget: ChartPie, objectif: Goal, plafond: PiggyBank, deblocage: LockOpen };
	const STYLE = {
		critique: { box: 'border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10', icon: 'bg-red-600 text-white', label: 'Urgent' },
		attention: { box: '', icon: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300', label: 'À surveiller' },
		info: { box: '', icon: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300', label: 'Information' },
		bravo: { box: '', icon: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300', label: 'Bravo' }
	};
	let showHidden = $state(false);
</script>

<PageHeader title="Alertes" subtitle="Ce qui mérite ton attention, calculé à partir de tes comptes" />

{#if data.alerts.length === 0}
	<EmptyState icon={CircleCheck} title="Rien à signaler">
		<p>Pas de découvert, pas d’échéance en retard, budgets et objectifs dans les clous.</p>
	</EmptyState>
{:else}
	<ul class="space-y-3">
		{#each data.alerts as a (a.key)}
			{@render alert(a, true)}
		{/each}
	</ul>
{/if}

<div class="mt-6 flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
	{#if data.hidden.length}
		<button type="button" class="btn-ghost" onclick={() => (showHidden = !showHidden)}>
			{showHidden ? 'Cacher' : 'Voir'} {data.hidden.length} alerte{data.hidden.length > 1 ? 's' : ''} masquée{data.hidden.length > 1 ? 's' : ''}
		</button>
		<form method="POST" action="?/reafficher" {@attach enhanced()}><button class="btn-ghost">Tout réafficher</button></form>
	{/if}
	<p class="basis-full text-xs">
		Une alerte masquée revient si la situation change (nouveau mois, autre montant). Les urgences ne se masquent pas : elles disparaissent une fois réglées. Le seuil d’alerte de chaque compte se règle dans Réglages › Comptes.
	</p>
</div>

{#if showHidden && data.hidden.length}
	<ul class="mt-3 space-y-3 opacity-70">
		{#each data.hidden as a (a.key)}
			{@render alert(a, false)}
		{/each}
	</ul>
{/if}

{#snippet alert(a: (typeof data.alerts)[number], canHide: boolean)}
	<li class="card flex items-start gap-3 p-4 sm:p-5 {STYLE[a.level].box}">
		<span class="flex size-10 shrink-0 items-center justify-center rounded-xl {STYLE[a.level].icon}">
			{#if a.level === 'bravo'}<PartyPopper class="size-5" />{:else if a.level === 'critique'}<BellRing class="size-5" />{:else}{@render icon(ICON[a.kind])}{/if}
		</span>
		<a href={a.href} class="group min-w-0 flex-1">
			<p class="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">{STYLE[a.level].label}</p>
			<p class="mt-0.5 flex items-center gap-1 font-medium group-hover:underline">{a.title} <ChevronRight class="size-4 shrink-0 text-slate-400" /></p>
			<p class="mt-1 text-sm text-slate-600 dark:text-slate-300">{a.detail}</p>
		</a>
		{#if canHide && a.dismissible}
			<form method="POST" action="?/masquer" {@attach enhanced()}>
				<input type="hidden" name="key" value={a.key} />
				<button class="btn-ghost px-2" title="Masquer" aria-label="Masquer l’alerte {a.title}"><X class="size-4" /></button>
			</form>
		{/if}
	</li>
{/snippet}

{#snippet icon(Icon: (typeof ICON)[keyof typeof ICON])}
	<Icon class="size-5" />
{/snippet}
