<script lang="ts">
	import { CalendarClock, ChartPie, Eye, EyeOff, Pencil, Plus } from '@lucide/svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import MonthNav from '#lib/components/MonthNav.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { CategoryGroup } from '#lib/constants.ts';
	import { currentMonth, formatMoney, formatMonth, todayISO } from '#lib/format.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const b = $derived(data.budget);
	let showAll = $state(false);

	const SIGN: Record<CategoryGroup, string> = { revenu: '+', depense: '−', frais_fixe: '−', credit: '−', epargne: '−' };
	const SUMMARY_LABEL: Record<CategoryGroup, string> = {
		revenu: 'Revenus',
		depense: 'Dépenses',
		frais_fixe: 'Frais fixes',
		credit: 'Crédits / Dettes',
		epargne: 'Épargne'
	};

	/** Jours restants dans le mois affiché, s'il s'agit du mois en cours. */
	const daysLeft = $derived.by(() => {
		if (data.month !== currentMonth()) return null;
		const [y, m] = data.month.split('-').map(Number);
		return new Date(y, m, 0).getDate() - Number(todayISO().slice(8)) + 1;
	});

	const visible = (l: { planned: number; actual: number }) => showAll || l.planned !== 0 || l.actual !== 0;
	const hiddenCount = $derived(b.groups.reduce((n, g) => n + g.lines.filter((l) => !visible(l)).length, 0));

	/** Barre de progression : couleur selon le dépassement (dépenses) ou neutre (revenus, épargne). */
	function bar(group: CategoryGroup, planned: number, actual: number) {
		const ratio = planned > 0 ? actual / planned : actual > 0 ? 1.01 : 0;
		const width = Math.max(0, Math.min(100, ratio * 100));
		if (group === 'revenu' || group === 'epargne') return { width, cls: 'bg-emerald-500', over: false };
		if (ratio > 1) return { width, cls: 'bg-red-500', over: true };
		// Frais fixe ou crédit réglé pile au montant prévu : c'est en ordre
		if (ratio === 1 && (group === 'frais_fixe' || group === 'credit')) return { width, cls: 'bg-emerald-500', over: false };
		if (ratio > 0.85) return { width, cls: 'bg-amber-500', over: false };
		return { width, cls: 'bg-brand-500', over: false };
	}

	const href = (m: string) => `/budget?mois=${m}`;
</script>

<PageHeader title="Budget" subtitle={daysLeft ? `Encore ${daysLeft} jour${daysLeft > 1 ? 's' : ''} en ${formatMonth(data.month)}` : undefined}>
	{#snippet actions()}
		<a href="/budget/modifier?mois={data.month}" class="btn-ghost border border-slate-300 dark:border-slate-700"><Pencil class="size-4" /> Modifier les budgets</a>
	{/snippet}
</PageHeader>

<MonthNav month={data.month} {href} />

{#if !b.hasBudgetAccounts}
	<EmptyState icon={ChartPie} title="Aucun compte dans le budget">
		<p>Le budget suit les comptes du quotidien (compte courant, compte joint, espèces). Crée-en un, ou coche « Compté dans le budget » sur un compte existant.</p>
		<a href="/reglages/comptes" class="btn-primary mt-5"><Plus class="size-4" /> Gérer les comptes</a>
	</EmptyState>
{:else}
	<div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start">
		<!-- Résumé des entrées et sorties -->
		<section class="card overflow-hidden lg:sticky lg:top-6">
			<div class="bg-gradient-to-br from-brand-600 to-violet-600 p-5 text-white">
				<p class="text-sm text-white/80">Reste en fin de mois</p>
				<p class="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{formatMoney(b.remaining.actual)}</p>
				<p class="mt-1 text-sm text-white/80">Prévu : <span class="tabular-nums">{formatMoney(b.remaining.planned)}</span></p>
			</div>
			<table class="w-full text-sm">
				<thead>
					<tr class="text-xs text-slate-500 dark:text-slate-400">
						<th class="px-4 pt-3 pb-1 text-left font-medium sm:px-5">Résumé</th>
						<th class="px-2 pt-3 pb-1 text-right font-medium">Prévu</th>
						<th class="px-4 pt-3 pb-1 text-right font-medium sm:px-5">Réel</th>
					</tr>
				</thead>
				<tbody class="tabular-nums">
					<tr>
						<td class="px-4 py-1.5 sm:px-5"><span class="inline-block w-4 text-slate-400">+</span>Reste du mois précédent</td>
						<td class="px-2 py-1.5 text-right text-slate-500 dark:text-slate-400">{formatMoney(b.carry)}</td>
						<td class="px-4 py-1.5 text-right sm:px-5">{formatMoney(b.carry)}</td>
					</tr>
					{#each b.groups as g (g.group)}
						<tr>
							<td class="px-4 py-1.5 sm:px-5"><span class="inline-block w-4 text-slate-400">{SIGN[g.group]}</span>{SUMMARY_LABEL[g.group]}</td>
							<td class="px-2 py-1.5 text-right text-slate-500 dark:text-slate-400">{formatMoney(g.planned)}</td>
							<td class="px-4 py-1.5 text-right sm:px-5 {g.group === 'revenu' ? 'text-emerald-600 dark:text-emerald-400' : ''}">{formatMoney(g.actual)}</td>
						</tr>
					{/each}
				</tbody>
				<tfoot>
					<tr class="border-t border-slate-200 font-semibold tabular-nums dark:border-slate-800">
						<td class="px-4 py-3 sm:px-5"><span class="inline-block w-4 text-slate-400">=</span>Total restant</td>
						<td class="px-2 py-3 text-right">{formatMoney(b.remaining.planned)}</td>
						<td class="px-4 py-3 text-right sm:px-5 {b.remaining.actual < 0 ? 'text-red-600 dark:text-red-400' : ''}">{formatMoney(b.remaining.actual)}</td>
					</tr>
				</tfoot>
			</table>
		</section>

		<!-- Détail par groupe de catégories -->
		<div class="space-y-6">
			{#each b.groups as g (g.group)}
				{#if g.lines.some(visible)}
					<section>
						<div class="mb-2 flex items-baseline justify-between gap-3 px-1">
							<h2 class="font-semibold">{CATEGORY_GROUP_LABELS[g.group]}</h2>
							<p class="text-sm tabular-nums text-slate-500 dark:text-slate-400">
								<span class="font-medium text-slate-900 dark:text-slate-100">{formatMoney(g.actual)}</span> / {formatMoney(g.planned)}
							</p>
						</div>
						<div class="card divide-y divide-slate-100 dark:divide-slate-800">
							{#each g.lines.filter(visible) as line (line.key)}
								{@render row(g.group, line, bar(g.group, line.planned, line.actual))}
							{/each}
						</div>
					</section>
				{/if}
			{/each}

			{#if hiddenCount > 0 || showAll}
				<button type="button" class="btn-ghost w-full text-sm" onclick={() => (showAll = !showAll)}>
					{#if showAll}<EyeOff class="size-4" /> Masquer les catégories vides{:else}<Eye class="size-4" /> Afficher les {hiddenCount} catégories sans budget ni mouvement{/if}
				</button>
			{/if}
		</div>
	</div>
{/if}

{#snippet row(group: CategoryGroup, line: (typeof b.groups)[number]['lines'][number], p: ReturnType<typeof bar>)}
	<a href={line.href} class="flex items-center gap-3 px-3 py-3 first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50 sm:px-4 dark:hover:bg-slate-800/50">
		<CategoryIcon icon={line.icon} color={line.color} />
		<div class="min-w-0 flex-1">
			<div class="flex items-baseline justify-between gap-3">
				<p class="truncate text-sm font-medium">{line.name}</p>
				<p class="shrink-0 text-sm tabular-nums">
					<span class="font-semibold {p.over ? 'text-red-600 dark:text-red-400' : ''}">{formatMoney(line.actual)}</span>
					{#if line.planned}<span class="text-slate-500 dark:text-slate-400"> / {formatMoney(line.planned)}</span>{/if}
				</p>
			</div>
			<div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
				<div class="h-full rounded-full {p.cls}" style="width:{p.width}%"></div>
			</div>
			<p class="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
				{#if line.fromRecurring}<CalendarClock class="size-3.5" aria-label="Prévu d’après les échéances" />{/if}
				{#if group === 'revenu' || group === 'epargne'}
					{#if line.planned && line.actual < line.planned}Encore {formatMoney(line.planned - line.actual)} attendus{:else if line.planned}Objectif atteint{:else}Hors prévisions{/if}
				{:else if !line.planned}
					Hors budget
				{:else if line.actual === line.planned}
					Budget atteint
				{:else if p.over}
					<span class="text-red-600 dark:text-red-400">Dépassé de {formatMoney(line.actual - line.planned)}</span>
				{:else}
					Reste {formatMoney(line.planned - line.actual)}
				{/if}
			</p>
		</div>
	</a>
{/snippet}
