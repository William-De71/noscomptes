<script lang="ts">
	import { ChartColumn, ChevronLeft, ChevronRight, Download, Plus } from '@lucide/svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import ColumnChart from '#lib/components/ColumnChart.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { currentMonth, formatMoney, formatMonth, formatPercent, formatShortMonth, formatSigned } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.summary);
	const t = $derived(s.totals);
	const net = $derived(t.revenus - t.sorties - t.epargne);
	const rate = $derived(t.revenus > 0 ? t.epargne / t.revenus : null);
	const thisYear = Number(currentMonth().slice(0, 4));

	let showAll = $state(false);
	const topTotal = $derived(s.categories.reduce((n, c) => n + c.amount, 0));
	const shown = $derived(showAll ? s.categories : s.categories.slice(0, 10));
	const topMax = $derived(s.categories[0]?.amount ?? 1);
</script>

<PageHeader title="Bilan annuel" subtitle={s.monthsElapsed && s.monthsElapsed < 12 ? `${s.monthsElapsed} mois écoulé${s.monthsElapsed > 1 ? 's' : ''} en ${data.year}` : undefined} />

<div class="mb-4 flex items-center gap-2">
	<a href="/bilan?annee={data.year - 1}" class="btn-ghost px-2.5" aria-label="Année précédente" data-sveltekit-reset="false"><ChevronLeft class="size-5" /></a>
	<span class="min-w-16 text-center font-semibold">{data.year}</span>
	<a href="/bilan?annee={data.year + 1}" class="btn-ghost px-2.5" aria-label="Année suivante" data-sveltekit-reset="false"><ChevronRight class="size-5" /></a>
	{#if data.year !== thisYear}<a href="/bilan" class="btn-ghost px-3 py-1.5 text-sm" data-sveltekit-reset="false">Cette année</a>{/if}
	{#if s.hasBudgetAccounts && s.monthsElapsed}
		<a href="/bilan/export?annee={data.year}" download class="btn-ghost ml-auto border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700" title="Exporter le bilan {data.year} en CSV"><Download class="size-4" /> CSV</a>
	{/if}
</div>

{#if !s.hasBudgetAccounts}
	<EmptyState icon={ChartColumn} title="Pas encore de données">
		<p>Le bilan suit les comptes du quotidien (compte courant, compte joint…). Crée-les pour commencer.</p>
		<a href="/reglages/comptes" class="btn-primary mt-5"><Plus class="size-4" /> Gérer les comptes</a>
	</EmptyState>
{:else if s.monthsElapsed === 0}
	<EmptyState icon={ChartColumn} title="Année à venir">
		<p>Aucun mois de {data.year} n’est encore écoulé.</p>
	</EmptyState>
{:else}
	<!-- Chiffres clés -->
	<div class="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
		{#each [{ label: 'Revenus', value: formatMoney(t.revenus), sub: s.planned.revenus ? `prévu ${formatMoney(s.planned.revenus)} sur l’année` : '' }, { label: 'Dépenses', value: formatMoney(t.sorties), sub: 'dépenses, frais fixes et crédits' }, { label: 'Épargne versée', value: formatMoney(t.epargne), sub: rate !== null ? `${formatPercent(rate)} des revenus` : '' }, { label: 'Solde de l’année', value: formatSigned(net), sub: 'revenus − dépenses − épargne' }] as tile (tile.label)}
			<div class="card p-4 sm:p-5">
				<p class="text-sm text-slate-500 dark:text-slate-400">{tile.label}</p>
				<p class="mt-1 text-lg font-semibold tracking-tight sm:text-2xl">{tile.value}</p>
				{#if tile.sub}<p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{tile.sub}</p>{/if}
			</div>
		{/each}
	</div>

	<section class="card mt-6 p-4 sm:p-5">
		<h2 class="mb-3 font-semibold">Revenus et dépenses, mois par mois</h2>
		<ColumnChart
			labels={s.rows.map((r) => formatShortMonth(r.month))}
			tooltipLabels={s.rows.map((r) => formatMonth(r.month))}
			series={[
				{ name: 'Revenus', color: 'var(--series-1)', values: s.rows.map((r) => (r.future ? null : r.revenus)) },
				{ name: 'Dépenses', color: 'var(--series-2)', values: s.rows.map((r) => (r.future ? null : r.sorties)) }
			]}
			label="Revenus et dépenses de {data.year}, mois par mois ; le détail est dans le tableau plus bas"
		/>
	</section>

	<div class="mt-6 grid gap-6">
		<!-- Principaux postes de dépense -->
		<section class="card p-4 sm:p-5">
			<h2 class="mb-3 font-semibold">Principaux postes de dépense</h2>
			{#if s.categories.length === 0}
				<p class="text-sm text-slate-500 dark:text-slate-400">Aucune dépense enregistrée.</p>
			{:else}
				<ul class="space-y-3">
					{#each shown as c (c.name)}
						<li>
							<a href={c.href} class="group flex items-center gap-3">
								<CategoryIcon icon={c.icon} color={c.color} size="sm" />
								<div class="min-w-0 flex-1">
									<div class="flex items-baseline justify-between gap-2 text-sm">
										<span class="truncate group-hover:underline">{c.name}</span>
										<span class="shrink-0 font-medium tabular-nums">{formatMoney(c.amount)}</span>
									</div>
									<div class="mt-1 flex items-center gap-2">
										<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
											<div class="h-full rounded-full" style="width:{(c.amount / topMax) * 100}%; background:var(--series-1)"></div>
										</div>
										<span class="w-11 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">{formatPercent(c.amount / topTotal)}</span>
									</div>
								</div>
							</a>
						</li>
					{/each}
				</ul>
				{#if s.categories.length > 10}
					<button type="button" class="btn-ghost mt-3 w-full text-sm" onclick={() => (showAll = !showAll)}>{showAll ? 'Afficher les 10 premiers' : `Afficher les ${s.categories.length} postes`}</button>
				{/if}
			{/if}
		</section>

		<!-- Tableau mois par mois (sert aussi de vue texte du graphique) -->
		<section class="card overflow-hidden">
			<h2 class="p-4 pb-2 font-semibold sm:p-5 sm:pb-2">Détail par mois</h2>
			<div class="overflow-x-auto">
				<table class="w-full min-w-[40rem] text-sm tabular-nums">
					<thead class="text-xs text-slate-500 dark:text-slate-400">
						<tr class="border-b border-slate-200 dark:border-slate-800">
							<th class="px-4 py-2 text-left font-medium sm:px-5">Mois</th>
							<th class="px-2 py-2 text-right font-medium">Revenus</th>
							<th class="px-2 py-2 text-right font-medium">Dépenses</th>
							<th class="px-2 py-2 text-right font-medium">Frais fixes</th>
							<th class="px-2 py-2 text-right font-medium">Crédits</th>
							<th class="px-2 py-2 text-right font-medium">Épargne</th>
							<th class="px-4 py-2 text-right font-medium sm:px-5">Reste</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100 dark:divide-slate-800">
						{#each s.rows as r (r.month)}
							<tr class={r.future ? 'text-slate-400 dark:text-slate-600' : ''}>
								<td class="px-4 py-2 sm:px-5"><a href="/budget?mois={r.month}" class="capitalize hover:underline">{formatMonth(r.month).split(' ')[0]}</a></td>
								{#if r.future}
									<td colspan="6" class="px-4 py-2 text-right text-xs sm:px-5">à venir</td>
								{:else}
									<td class="px-2 py-2 text-right">{formatMoney(r.revenus)}</td>
									<td class="px-2 py-2 text-right">{formatMoney(r.depenses)}</td>
									<td class="px-2 py-2 text-right">{formatMoney(r.fraisFixes)}</td>
									<td class="px-2 py-2 text-right">{formatMoney(r.credits)}</td>
									<td class="px-2 py-2 text-right">{formatMoney(r.epargne)}</td>
									<td class="px-4 py-2 text-right font-medium sm:px-5 {r.reste < 0 ? 'text-red-600 dark:text-red-400' : ''}">{formatMoney(r.reste)}</td>
								{/if}
							</tr>
						{/each}
					</tbody>
					<tfoot>
						<tr class="border-t border-slate-200 font-semibold dark:border-slate-800">
							<td class="px-4 py-2.5 sm:px-5">Total</td>
							<td class="px-2 py-2.5 text-right">{formatMoney(t.revenus)}</td>
							<td class="px-2 py-2.5 text-right">{formatMoney(t.depenses)}</td>
							<td class="px-2 py-2.5 text-right">{formatMoney(t.fraisFixes)}</td>
							<td class="px-2 py-2.5 text-right">{formatMoney(t.credits)}</td>
							<td class="px-2 py-2.5 text-right">{formatMoney(t.epargne)}</td>
							<td class="px-4 py-2.5 text-right sm:px-5"></td>
						</tr>
					</tfoot>
				</table>
			</div>
		</section>
	</div>
{/if}
