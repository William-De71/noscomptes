<script lang="ts">
	import { ChevronRight, Lock, LockOpen, PiggyBank, Plus } from '@lucide/svelte';
	import AccountIcon from '#lib/components/AccountIcon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LineChart from '#lib/components/LineChart.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { formatDate, formatMoney, formatMonth, formatShortMonth, formatSigned, todayISO } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const total = $derived(data.accounts.reduce((s, a) => s + a.value, 0));
	const livrets = $derived(data.accounts.filter((a) => a.type === 'livret'));
	const salariale = $derived(data.accounts.filter((a) => a.type === 'epargne_salariale'));
	const deposits = $derived(data.accounts.reduce((s, a) => s + a.deposits, 0));
	const income = $derived(data.accounts.reduce((s, a) => s + a.income, 0));
	// Évolution sur un an : valeur il y a 12 mois (ou au début du suivi)
	const yearAgo = $derived(data.total.length ? data.total[Math.max(0, data.total.length - 13)] : 0);

	// Étiquettes de l'axe : le mois, avec l'année si l'historique dépasse un an (« août 24 »)
	const axis = $derived(data.months.map((m) => (data.months.length > 13 ? `${formatShortMonth(m)} ${m.slice(2, 4)}` : formatShortMonth(m))));
	const interest = (a: (typeof data.accounts)[number]) => (a.interestRate ? Math.round((a.balance * a.interestRate) / 10000) : null);
	const unlocked = (d: string | null) => !d || d <= todayISO();
</script>

<PageHeader title="Épargne" subtitle="Livrets et épargne salariale" />

{#if data.accounts.length === 0}
	<EmptyState icon={PiggyBank} title="Aucun compte d’épargne">
		<p>Ajoute tes livrets (Livret A, LDDS, LEP…) et ton épargne salariale (PEE, PER collectif) pour suivre leur évolution.</p>
		<a href="/reglages/comptes/nouveau" class="btn-primary mt-5"><Plus class="size-4" /> Ajouter un compte</a>
	</EmptyState>
{:else}
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
		<div class="card col-span-2 !border-transparent bg-gradient-to-br from-emerald-600 to-teal-600 p-5 text-white">
			<p class="text-sm text-white/80">Épargne totale</p>
			<p class="mt-1 text-3xl font-semibold tracking-tight">{formatMoney(total)}</p>
			{#if data.total.length > 1}
				<p class="mt-1 text-sm text-white/80">{formatSigned(total - yearAgo)} {data.total.length > 12 ? 'en un an' : `depuis ${formatMonth(data.months[0])}`}</p>
			{/if}
		</div>
		<div class="card p-4 sm:p-5">
			<p class="text-sm text-slate-500 dark:text-slate-400">Versé en {data.year}</p>
			<p class="mt-1 text-lg font-semibold sm:text-2xl">{formatSigned(deposits)}</p>
		</div>
		<div class="card p-4 sm:p-5">
			<p class="text-sm text-slate-500 dark:text-slate-400">Intérêts et primes {data.year}</p>
			<p class="mt-1 text-lg font-semibold sm:text-2xl">{formatSigned(income)}</p>
		</div>
	</div>

	{#if data.months.length > 1}
		<section class="card mt-6 p-4 sm:p-5">
			<h2 class="mb-3 font-semibold">Évolution de l’épargne totale</h2>
			<LineChart labels={axis} tooltipLabels={data.months.map(formatMonth)} series={[{ name: 'Épargne totale', color: 'var(--series-1)', values: data.total }]} label="Évolution de l’épargne totale, mois par mois" />
		</section>
	{/if}

	{#each [{ title: 'Livrets', list: livrets }, { title: 'Épargne salariale', list: salariale }] as section (section.title)}
		{#if section.list.length}
			<h2 class="mt-8 mb-3 px-1 font-semibold">{section.title}</h2>
			<div class="grid gap-3 lg:grid-cols-2">
				{#each section.list as a (a.id)}
					<a href="/epargne/{a.id}" class="card block p-4 transition hover:shadow-md sm:p-5">
						<div class="flex items-center gap-3">
							<AccountIcon type={a.type} color={a.color} />
							<div class="min-w-0 flex-1">
								<p class="truncate font-medium">{a.name}</p>
								<p class="truncate text-xs text-slate-500 dark:text-slate-400">{[a.owner, a.institution].filter(Boolean).join(' · ') || (a.type === 'livret' ? 'Livret' : 'Épargne salariale')}</p>
							</div>
							<p class="text-lg font-semibold">{formatMoney(a.value)}</p>
							<ChevronRight class="size-4 text-slate-400" />
						</div>

						{#if a.type === 'livret'}
							{#if a.ceiling}
								<div class="mt-4">
									<div class="flex justify-between text-xs text-slate-500 dark:text-slate-400">
										<span>Plafond {formatMoney(a.ceiling)}</span>
										<span>{Math.min(100, Math.round((a.balance / a.ceiling) * 100))} %</span>
									</div>
									<div class="mt-1 h-2 overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-500/15">
										<div class="h-full rounded-full {a.balance >= a.ceiling ? 'bg-amber-500' : 'bg-emerald-500'}" style="width:{Math.min(100, (a.balance / a.ceiling) * 100)}%"></div>
									</div>
								</div>
							{/if}
							<dl class="mt-4 grid grid-cols-3 gap-2 text-xs">
								<div><dt class="text-slate-500 dark:text-slate-400">Taux</dt><dd class="mt-0.5 font-medium">{a.interestRate ? `${(a.interestRate / 100).toLocaleString('fr-FR')} %` : '—'}</dd></div>
								<div><dt class="text-slate-500 dark:text-slate-400">Intérêts / an</dt><dd class="mt-0.5 font-medium">{interest(a) !== null ? `≈ ${formatMoney(interest(a)!)}` : '—'}</dd></div>
								<div><dt class="text-slate-500 dark:text-slate-400">Versé en {data.year}</dt><dd class="mt-0.5 font-medium">{formatSigned(a.deposits)}</dd></div>
							</dl>
							{#if data.goals[a.id]}
								<p class="mt-3 text-xs text-slate-500 dark:text-slate-400">
									{data.goals[a.id].count} objectif{data.goals[a.id].count > 1 ? 's' : ''} · {formatMoney(data.goals[a.id].allocated)} affectés, {formatMoney(Math.max(0, a.value - data.goals[a.id].allocated))} libres
								</p>
							{/if}
						{:else}
							<dl class="mt-4 grid grid-cols-3 gap-2 text-xs">
								<div><dt class="text-slate-500 dark:text-slate-400">Versements</dt><dd class="mt-0.5 font-medium">{formatMoney(a.balance)}</dd></div>
								<div>
									<dt class="text-slate-500 dark:text-slate-400">Plus-value</dt>
									<dd class="mt-0.5 font-medium">{a.valuation ? formatSigned(a.value - a.balance) : '—'}</dd>
								</div>
								<div>
									<dt class="text-slate-500 dark:text-slate-400">Disponibilité</dt>
									<dd class="mt-0.5 flex items-center gap-1 font-medium">
										{#if unlocked(a.unlockDate)}<LockOpen class="size-3.5" /> Disponible{:else}<Lock class="size-3.5" /> {formatDate(a.unlockDate!)}{/if}
									</dd>
								</div>
							</dl>
							<p class="mt-3 text-xs text-slate-500 dark:text-slate-400">
								{a.valuation ? `Dernière valorisation le ${formatDate(a.valuation.date)}` : 'Aucune valorisation : ajoute la valeur indiquée par ton gestionnaire.'}
							</p>
						{/if}
					</a>
				{/each}
			</div>
		{/if}
	{/each}
{/if}
