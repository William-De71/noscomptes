<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ArrowLeftRight, ChevronLeft, ChevronRight, Download, Plus, Search, SearchX, SlidersHorizontal, X } from '@lucide/svelte';
	import AccountIcon from '#lib/components/AccountIcon.svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { CATEGORY_GROUPS } from '#lib/constants.ts';
	import { currentMonth, formatDate, formatDayHeader, formatMoney, formatMonth, formatSigned, shiftMonth } from '#lib/format.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const f = $derived(data.filters);
	const hasFilters = $derived(Boolean(f.accountId || f.categoryId || f.kind || f.q));
	const selectFilters = $derived([f.accountId, f.categoryId, f.kind].filter(Boolean).length);
	// Téléphone : filtres repliés, sauf si l'un d'eux est actif
	let filtersOpen = $state(false);

	/** URL de la liste avec certains filtres modifiés. */
	function urlWith(changes: Record<string, string | null>) {
		const params = new URLSearchParams(page.url.search);
		for (const [k, v] of Object.entries(changes)) {
			if (v === null || v === '') params.delete(k);
			else params.set(k, v);
		}
		const qs = params.toString();
		return `/transactions${qs ? `?${qs}` : ''}`;
	}

	const setFilter = (key: string, value: string | null) => goto(urlWith({ [key]: value }), { reset: false });

	const month = $derived(f.month ?? currentMonth());

	// Regroupement par jour
	const days = $derived.by(() => {
		const groups: { date: string; rows: typeof data.rows; total: number }[] = [];
		for (const row of data.rows) {
			let g = groups.at(-1);
			if (!g || g.date !== row.date) groups.push((g = { date: row.date, rows: [], total: 0 }));
			g.rows.push(row);
			if (data.filters.accountId || !row.transferId) g.total += row.amount;
		}
		return groups;
	});

	const newHref = $derived(`/transactions/nouvelle${f.accountId ? `?compte=${f.accountId}` : ''}`);
	const sameYear = (iso: string) => iso.slice(0, 4) === currentMonth().slice(0, 4);
</script>

<PageHeader title={data.account ? data.account.name : 'Transactions'} subtitle={data.account ? `Solde actuel : ${formatMoney(data.account.balance)}` : undefined}>
	{#snippet actions()}
		{#if data.rows.length}
			<a href="/transactions/export{page.url.search}" download class="btn-ghost border border-slate-300 dark:border-slate-700" title="Exporter les transactions affichées en CSV"><Download class="size-4" /> CSV</a>
		{/if}
		<a href={newHref} class="btn-primary hidden lg:inline-flex"><Plus class="size-4" /> Ajouter</a>
	{/snippet}
</PageHeader>

<!-- Navigation par mois -->
<div class="mb-4 flex items-center gap-2">
	{#if f.month}
		<a href={urlWith({ mois: shiftMonth(month, -1) })} class="btn-ghost px-2.5" aria-label="Mois précédent" data-sveltekit-reset="false"><ChevronLeft class="size-5" /></a>
		<span class="min-w-32 text-center font-semibold whitespace-nowrap capitalize sm:min-w-36">{formatMonth(month)}</span>
		<a href={urlWith({ mois: shiftMonth(month, 1) })} class="btn-ghost px-2.5" aria-label="Mois suivant" data-sveltekit-reset="false"><ChevronRight class="size-5" /></a>
		<a href={urlWith({ mois: 'tout' })} class="btn-ghost ml-auto px-3 py-1.5 text-sm whitespace-nowrap" data-sveltekit-reset="false">Tous les mois</a>
	{:else}
		<span class="font-semibold">Tous les mois</span>
		<a href={urlWith({ mois: null })} class="btn-ghost ml-auto px-3 py-1.5 text-sm" data-sveltekit-reset="false">Par mois</a>
	{/if}
</div>

<!-- Filtres -->
<div class="card mb-4 grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
	<div class="flex gap-2 sm:col-span-2 lg:col-span-1">
	<form class="relative flex-1" onsubmit={(e) => { e.preventDefault(); setFilter('q', new FormData(e.currentTarget).get('q') as string); }}>
		<Search class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
		<input name="q" type="search" class="input pl-9" placeholder="Rechercher…" value={f.q} onchange={(e) => setFilter('q', e.currentTarget.value)} aria-label="Rechercher" />
	</form>
	<button type="button" class="btn-ghost relative border border-slate-300 px-3 sm:hidden dark:border-slate-700" onclick={() => (filtersOpen = !filtersOpen)} aria-expanded={filtersOpen || selectFilters > 0} aria-label="Filtres">
		<SlidersHorizontal class="size-4" />
		{#if selectFilters}<span class="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-brand-600 text-[11px] text-white">{selectFilters}</span>{/if}
	</button>
	</div>
	<div class="{filtersOpen || selectFilters ? 'grid' : 'hidden'} gap-2 sm:col-span-2 sm:grid sm:grid-cols-3 lg:col-span-3">
	<select class="input" aria-label="Compte" value={f.accountId ?? ''} onchange={(e) => setFilter('compte', e.currentTarget.value)}>
		<option value="">Tous les comptes</option>
		{#each data.accounts as a (a.id)}<option value={a.id}>{a.name}{a.archived ? ' (archivé)' : ''}</option>{/each}
	</select>
	<select class="input" aria-label="Catégorie" value={f.categoryId ?? ''} onchange={(e) => setFilter('categorie', e.currentTarget.value)}>
		<option value="">Toutes les catégories</option>
		<option value="sans">Sans catégorie</option>
		{#each CATEGORY_GROUPS as g (g)}
			<optgroup label={CATEGORY_GROUP_LABELS[g]}>
				{#each data.categories.filter((c) => c.group === g) as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
			</optgroup>
		{/each}
	</select>
	<select class="input" aria-label="Type" value={f.kind ?? ''} onchange={(e) => setFilter('type', e.currentTarget.value)}>
		<option value="">Tous les types</option>
		<option value="depense">Dépenses</option>
		<option value="revenu">Revenus</option>
		<option value="virement">Virements</option>
	</select>
	</div>
	{#if hasFilters}
		<a href={urlWith({ q: null, compte: null, categorie: null, type: null })} class="btn-ghost justify-start px-2 py-1 text-sm sm:col-span-2 lg:col-span-4" data-sveltekit-reset="false">
			<X class="size-4" /> Effacer les filtres
		</a>
	{/if}
</div>

<!-- Totaux -->
<div class="mb-6 grid grid-cols-3 gap-2 sm:gap-4">
	{#each [{ label: 'Entrées', value: data.totals.income, cls: 'text-emerald-600 dark:text-emerald-400' }, { label: 'Sorties', value: data.totals.expense, cls: '' }, { label: 'Solde', value: data.totals.net, cls: data.totals.net < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400' }] as t (t.label)}
		<div class="card px-3 py-3 sm:px-5 sm:py-4">
			<p class="text-xs text-slate-500 sm:text-sm dark:text-slate-400">{t.label}</p>
			<p class="mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base lg:text-xl {t.cls}">{formatSigned(t.value)}</p>
		</div>
	{/each}
</div>

<!-- Liste -->
{#if data.rows.length === 0}
	<EmptyState icon={hasFilters ? SearchX : ArrowLeftRight} title={hasFilters ? 'Aucun résultat' : 'Aucune transaction'}>
		{#if hasFilters}
			<p>Aucune transaction ne correspond à ces filtres.</p>
		{:else}
			<p>Rien d’enregistré {f.month ? `en ${formatMonth(month)}` : 'pour l’instant'}.</p>
			<a href={newHref} class="btn-primary mt-5"><Plus class="size-4" /> Ajouter une transaction</a>
		{/if}
	</EmptyState>
{:else}
	<div class="space-y-5">
		{#each days as day (day.date)}
			<section>
				<div class="mb-1.5 flex items-baseline justify-between px-1 text-sm">
					<h2 class="font-medium text-slate-600 first-letter:uppercase dark:text-slate-300">
						{f.month || sameYear(day.date) ? formatDayHeader(day.date) : formatDate(day.date)}
					</h2>
					<span class="tabular-nums text-slate-500 dark:text-slate-400">{formatSigned(day.total)}</span>
				</div>
				<div class="card divide-y divide-slate-100 dark:divide-slate-800">
					{#each day.rows as row (row.id)}
						<a href="/transactions/{row.id}" class="flex items-center gap-3 px-3 py-3 first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50 sm:px-4 dark:hover:bg-slate-800/50">
							{#if row.transferId}
								<span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-100"><ArrowLeftRight class="size-5" /></span>
							{:else if row.category?.id}
								<CategoryIcon icon={row.category.icon!} color={row.category.color!} />
							{:else}
								<AccountIcon type={row.account.type} color={row.account.color} />
							{/if}

							<div class="min-w-0 flex-1">
								<p class="truncate text-sm font-medium">
									{#if row.transferId}
										{row.label || (row.amount < 0 ? `Virement vers ${row.otherAccountName}` : `Virement de ${row.otherAccountName}`)}
									{:else}
										{row.label || row.category?.name || 'Sans libellé'}
									{/if}
								</p>
								<p class="truncate text-xs text-slate-500 dark:text-slate-400">
									{#if row.transferId}
										{row.amount < 0 ? row.account.name : row.otherAccountName} → {row.amount < 0 ? row.otherAccountName : row.account.name}
									{:else}
										{[row.label ? row.category?.name : null, f.accountId ? null : row.account.name].filter(Boolean).join(' · ') || 'Sans catégorie'}
									{/if}
								</p>
							</div>

							<span class="shrink-0 text-sm font-semibold tabular-nums
								{row.transferId && !f.accountId ? 'text-slate-500 dark:text-slate-400' : row.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}">
								{row.transferId && !f.accountId ? formatMoney(Math.abs(row.amount)) : formatSigned(row.amount)}
							</span>
						</a>
					{/each}
				</div>
			</section>
		{/each}
		{#if data.rows.length >= 1000}
			<p class="text-center text-sm text-slate-500">Seules les 1 000 transactions les plus récentes sont affichées : précise les filtres.</p>
		{/if}
	</div>
{/if}
