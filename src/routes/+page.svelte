<script lang="ts">
	import { Bell, CalendarCheck, ChartColumn, ChartPie, ChevronRight, Landmark, Plus } from '@lucide/svelte';
	import AccountIcon from '#lib/components/AccountIcon.svelte';
	import ColumnChart from '#lib/components/ColumnChart.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { SAVINGS_ACCOUNT_TYPES } from '#lib/constants.ts';
	import { formatDate, formatMoney, formatMonth, formatShortMonth, currentMonth } from '#lib/format.ts';
	import { ACCOUNT_TYPE_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const daily = $derived(data.accounts.filter((a) => !SAVINGS_ACCOUNT_TYPES.includes(a.type)));
	const savings = $derived(data.accounts.filter((a) => SAVINGS_ACCOUNT_TYPES.includes(a.type)));
	const sum = (list: typeof data.accounts) => list.reduce((s, a) => s + a.value, 0);

	const month = formatMonth(currentMonth());
</script>

<PageHeader title="Bonjour 👋" subtitle={`Vue d’ensemble · ${month}`} />

{#if data.accounts.length === 0}
	<EmptyState icon={Landmark} title="Bienvenue !">
		<p>Pour commencer, crée tes comptes : compte courant, compte joint, livrets, épargne salariale…</p>
		<a href="/reglages/comptes/nouveau" class="btn-primary mt-5"><Plus class="size-4" /> Créer mon premier compte</a>
	</EmptyState>
{:else}
	<!-- Téléphone : total en haut, puis quotidien et épargne côte à côte -->
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
		<div class="card col-span-2 !border-transparent bg-gradient-to-br from-brand-600 to-violet-600 p-5 text-white sm:order-last sm:col-span-1">
			<p class="text-sm text-white/80">Total</p>
			<p class="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{formatMoney(sum(data.accounts))}</p>
		</div>
		{#each [{ label: 'Quotidien', value: sum(daily) }, { label: 'Épargne', value: sum(savings) }] as tile (tile.label)}
			<div class="card p-4 sm:p-5">
				<p class="text-sm text-slate-500 dark:text-slate-400">{tile.label}</p>
				<p class="mt-1 text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">{formatMoney(tile.value)}</p>
			</div>
		{/each}
	</div>

	{#if data.alerts.length}
		<a href="/alertes" class="card mt-6 block p-4 transition hover:shadow-md sm:p-5">
			<div class="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
				<Bell class="size-4" /> Alertes
				<ChevronRight class="ml-auto size-4" />
			</div>
			<ul class="mt-2 space-y-1.5 text-sm">
				{#each data.alerts as a (a.key)}
					<li class="flex items-start gap-2">
						<span class="mt-1.5 size-2 shrink-0 rounded-full {a.level === 'critique' ? 'bg-red-600' : a.level === 'attention' ? 'bg-amber-500' : a.level === 'bravo' ? 'bg-emerald-500' : 'bg-sky-500'}" aria-hidden="true"></span>
						<span class="min-w-0"><span class="font-medium">{a.title}</span> <span class="text-slate-500 dark:text-slate-400">· {a.detail}</span></span>
					</li>
				{/each}
			</ul>
		</a>
	{/if}

	{#if data.month || data.upcoming}
		<div class="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
			{#if data.month}
				{@render budgetCard(data.month)}
			{/if}
			{#if data.upcoming}
				<a href="/echeances" class="card block p-4 transition hover:shadow-md sm:p-5">
					<div class="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
						<CalendarCheck class="size-4" /> Échéances à payer
						<ChevronRight class="ml-auto size-4" />
					</div>
					{#if data.upcoming.items.length === 0}
						<p class="mt-2 font-semibold text-emerald-600 dark:text-emerald-400">Tout est payé ce mois-ci ✓</p>
					{:else}
						<p class="mt-1 text-lg font-semibold tabular-nums sm:text-2xl">{formatMoney(data.upcoming.totals.remaining)}</p>
						<ul class="mt-2 space-y-1 text-sm">
							{#each data.upcoming.items as item (item.id)}
								<li class="flex gap-2">
									<span class="w-14 shrink-0 tabular-nums {item.status === 'retard' ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}">{item.status === 'retard' ? 'retard' : `le ${Number(item.date.slice(8))}`}</span>
									<span class="min-w-0 flex-1 truncate">{item.name}</span>
									<span class="shrink-0 tabular-nums">{formatMoney(item.amount)}</span>
								</li>
							{/each}
						</ul>
					{/if}
				</a>
			{/if}
		</div>
	{/if}

	{#if data.recent && data.recent.some((r) => r.revenus || r.sorties)}
		<a href="/bilan" class="card mt-6 block p-4 transition hover:shadow-md sm:p-5">
			<div class="mb-3 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
				<ChartColumn class="size-4" /> Six derniers mois
				<ChevronRight class="ml-auto size-4" />
			</div>
			<ColumnChart
				height={180}
				labels={data.recent.map((r) => formatShortMonth(r.month))}
				tooltipLabels={data.recent.map((r) => formatMonth(r.month))}
				series={[
					{ name: 'Revenus', color: 'var(--series-1)', values: data.recent.map((r) => r.revenus) },
					{ name: 'Dépenses', color: 'var(--series-2)', values: data.recent.map((r) => r.sorties) }
				]}
				label="Revenus et dépenses des six derniers mois"
			/>
		</a>
	{/if}

	{#each [{ title: 'Comptes du quotidien', list: daily }, { title: 'Épargne', list: savings }] as section (section.title)}
		{#if section.list.length}
			<h2 class="mt-8 mb-3 px-1 font-semibold">{section.title}</h2>
			<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each section.list as account (account.id)}
					<a href={SAVINGS_ACCOUNT_TYPES.includes(account.type) ? `/epargne/${account.id}` : `/transactions?compte=${account.id}`} class="card flex items-center gap-4 p-4 transition hover:shadow-md">
						<AccountIcon type={account.type} color={account.color} />
						<div class="min-w-0 flex-1">
							<p class="truncate font-medium">{account.name}</p>
							<p class="truncate text-xs text-slate-500 dark:text-slate-400">
								{#if account.valuation}Valeur estimée · valorisé le {formatDate(account.valuation.date)}{:else}{ACCOUNT_TYPE_LABELS[account.type]}{account.owner ? ` · ${account.owner}` : ''}{/if}
							</p>
						</div>
						<p class="font-semibold tabular-nums {account.value < 0 ? 'text-red-600 dark:text-red-400' : ''}">{formatMoney(account.value)}</p>
					</a>
				{/each}
			</div>
		{/if}
	{/each}
{/if}

{#snippet budgetCard(m: { spent: number; planned: number; remaining: number })}
	<a href="/budget" class="card block p-4 transition hover:shadow-md sm:p-5">
		<div class="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
			<ChartPie class="size-4" /> Budget de {month.split(' ')[0]}
			<ChevronRight class="ml-auto size-4" />
		</div>
		<p class="mt-1 text-lg font-semibold tabular-nums sm:text-2xl">
			{formatMoney(m.spent)}<span class="text-sm font-normal text-slate-500 dark:text-slate-400"> / {formatMoney(m.planned)} dépensés</span>
		</p>
		<div class="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
			<div class="h-full rounded-full {m.planned && m.spent > m.planned ? 'bg-red-500' : 'bg-brand-500'}" style="width:{m.planned ? Math.min(100, (m.spent / m.planned) * 100) : 0}%"></div>
		</div>
		<p class="mt-2 text-sm text-slate-500 dark:text-slate-400">
			Reste en fin de mois : <span class="font-medium tabular-nums {m.remaining < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}">{formatMoney(m.remaining)}</span>
		</p>
	</a>
{/snippet}
