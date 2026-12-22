<script lang="ts">
	import { ArrowLeftRight, Lock, LockOpen, Pencil, Plus, Trash } from '@lucide/svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import LineChart from '#lib/components/LineChart.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { confirmed, enhanced } from '#lib/forms.ts';
	import { currentMonth, formatDate, formatMoney, formatMonth, formatPercentSigned, formatShortMonth, formatSigned, todayISO } from '#lib/format.ts';
	import { ACCOUNT_TYPE_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const a = $derived(data.account);
	const err = $derived(form && 'error' in form ? form.error : null);
	const year = currentMonth().slice(0, 4);

	const axis = $derived(data.months.map((m) => (data.months.length > 13 ? `${formatShortMonth(m)} ${m.slice(2, 4)}` : formatShortMonth(m))));
	// Avec des valorisations : versements cumulés et valeur estimée ; sinon le solde seul
	const series = $derived(
		data.hasValuations
			? [
					{ name: 'Valeur estimée', color: 'var(--series-1)', values: data.value },
					{ name: 'Versements cumulés', color: 'var(--series-2)', values: data.balance }
				]
			: [{ name: 'Solde', color: 'var(--series-1)', values: data.balance }]
	);
	const gain = $derived(a.valuation ? a.value - a.balance : null);
</script>

<PageHeader title={a.name} subtitle={[ACCOUNT_TYPE_LABELS[a.type], a.owner, a.institution].filter(Boolean).join(' · ')} back="/epargne">
	{#snippet actions()}
		<a href="/transactions?compte={a.id}&mois=tout" class="btn-ghost border border-slate-300 dark:border-slate-700"><ArrowLeftRight class="size-4" /> Mouvements</a>
		<a href="/reglages/comptes/{a.id}" class="btn-ghost border border-slate-300 dark:border-slate-700"><Pencil class="size-4" /> Modifier</a>
	{/snippet}
</PageHeader>

<div class="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
	<div class="card col-span-2 p-4 sm:p-5">
		<p class="text-sm text-slate-500 dark:text-slate-400">{a.valuation ? 'Valeur estimée' : 'Solde'}</p>
		<p class="mt-1 text-3xl font-semibold tracking-tight">{formatMoney(a.value)}</p>
		{#if a.valuation}<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Valorisation du {formatDate(a.valuation.date)} ({formatMoney(a.valuation.value)}) + versements depuis</p>{/if}
	</div>
	{#if a.type === 'epargne_salariale'}
		<div class="card p-4 sm:p-5">
			<p class="text-sm text-slate-500 dark:text-slate-400">Plus-value</p>
			<p class="mt-1 text-lg font-semibold sm:text-2xl">{gain === null ? '—' : formatSigned(gain)}</p>
			{#if gain !== null && a.balance > 0}<p class="text-xs text-slate-500 dark:text-slate-400">{formatPercentSigned(gain / a.balance)} sur {formatMoney(a.balance)} versés</p>{/if}
		</div>
		<div class="card p-4 sm:p-5">
			<p class="text-sm text-slate-500 dark:text-slate-400">Disponibilité</p>
			<p class="mt-1 flex items-center gap-1.5 text-lg font-semibold sm:text-xl">
				{#if !a.unlockDate || a.unlockDate <= todayISO()}<LockOpen class="size-5" /> Disponible{:else}<Lock class="size-5" /> {formatDate(a.unlockDate)}{/if}
			</p>
		</div>
	{:else}
		<div class="card p-4 sm:p-5">
			<p class="text-sm text-slate-500 dark:text-slate-400">Versé en {year}</p>
			<p class="mt-1 text-lg font-semibold sm:text-2xl">{formatSigned(data.deposits)}</p>
		</div>
		<div class="card p-4 sm:p-5">
			<p class="text-sm text-slate-500 dark:text-slate-400">Intérêts {year}</p>
			<p class="mt-1 text-lg font-semibold sm:text-2xl">{formatSigned(data.income)}</p>
			{#if a.interestRate}<p class="text-xs text-slate-500 dark:text-slate-400">Taux {(a.interestRate / 100).toLocaleString('fr-FR')} % · ≈ {formatMoney(Math.round((a.balance * a.interestRate) / 10000))} / an</p>{/if}
		</div>
	{/if}
</div>

{#if data.months.length > 1}
	<section class="card mt-6 p-4 sm:p-5">
		<h2 class="mb-3 font-semibold">Évolution</h2>
		<LineChart labels={axis} tooltipLabels={data.months.map(formatMonth)} {series} label="Évolution de {a.name}, mois par mois" />
	</section>
{/if}

<div class="mt-6 grid gap-6 lg:grid-cols-2">
	<section>
		<h2 class="mb-1 px-1 font-semibold">Valorisations</h2>
		<p class="mb-3 px-1 text-sm text-slate-500 dark:text-slate-400">
			{a.type === 'epargne_salariale' ? 'La valeur d’un PEE ou d’un PER varie avec les marchés : reporte celle de ton relevé de temps en temps.' : 'Facultatif pour un livret : le solde suffit.'}
		</p>
		<form method="POST" action="?/valoriser" {@attach enhanced()} class="card mb-3 grid grid-cols-[1fr_1fr_auto] items-start gap-2 p-3">
			<div>
				<label class="sr-only" for="vdate">Date</label>
				<input id="vdate" name="date" type="date" class="input" value={todayISO()} max={todayISO()} required />
				<FieldError error={err} field="date" />
			</div>
			<div>
				<label class="sr-only" for="vvalue">Valeur</label>
				<input id="vvalue" name="value" class="input tabular-nums" inputmode="decimal" placeholder="Valeur (€)" required />
				<FieldError error={err} field="value" />
			</div>
			<button class="btn-primary px-3" aria-label="Ajouter la valorisation"><Plus class="size-4" /></button>
		</form>
		{#if data.valuations.length}
			<div class="card divide-y divide-slate-100 dark:divide-slate-800">
				{#each data.valuations as v (v.id)}
					<div class="flex items-center gap-3 px-3 py-2 text-sm sm:px-4">
						<span class="flex-1 text-slate-500 dark:text-slate-400">{formatDate(v.date)}</span>
						<span class="font-medium tabular-nums">{formatMoney(v.value)}</span>
						<form method="POST" action="?/supprimer" {@attach confirmed('Supprimer cette valorisation ?')}>
							<input type="hidden" name="id" value={v.id} />
							<button class="btn-ghost px-2 text-slate-500" aria-label="Supprimer la valorisation du {formatDate(v.date)}"><Trash class="size-4" /></button>
						</form>
					</div>
				{/each}
			</div>
		{/if}
	</section>

	<section>
		<h2 class="mb-3 px-1 font-semibold">Derniers mouvements</h2>
		{#if data.recent.length === 0}
			<p class="card p-4 text-sm text-slate-500 dark:text-slate-400">Aucun mouvement. Un versement depuis le compte courant se saisit comme un virement.</p>
		{:else}
			<div class="card divide-y divide-slate-100 dark:divide-slate-800">
				{#each data.recent as t (t.id)}
					<a href="/transactions/{t.id}" class="flex items-center gap-3 px-3 py-2.5 text-sm first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50 sm:px-4 dark:hover:bg-slate-800/50">
						<div class="min-w-0 flex-1">
							<p class="truncate font-medium">{t.label || (t.transferId ? 'Virement' : (t.category ?? 'Sans libellé'))}</p>
							<p class="text-xs text-slate-500 dark:text-slate-400">{formatDate(t.date)}{t.transferId ? ' · virement' : t.category ? ` · ${t.category}` : ''}</p>
						</div>
						<span class="font-semibold tabular-nums {t.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}">{formatSigned(t.amount)}</span>
					</a>
				{/each}
			</div>
		{/if}
	</section>
</div>
