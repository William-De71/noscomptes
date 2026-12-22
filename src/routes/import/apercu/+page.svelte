<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ArrowLeftRight, CalendarClock, Check, ChevronDown, Columns3, Copy, Download, Landmark, Search, Tag, Wand2, X } from '@lucide/svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { enhanced } from '#lib/forms.ts';
	import type { CategoryGroup } from '#lib/constants.ts';
	import { formatDate, formatMoney, formatMonth, formatSigned } from '#lib/format.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Row = (typeof data.rows)[number];

	// ——— Choix de l'utilisateur (réinitialisés quand l'aperçu change) ———
	let selected = $derived(data.rows.map((r) => r.status === 'nouveau'));
	let choice = $derived(data.rows.map((r) => r.suggestion));
	let dup = $derived<string[]>(data.rows.map((r) => (r.status === 'saisi' ? 'lier' : '')));
	let newRules = $derived.by(() => {
		void data.rows; // repart de zéro à chaque nouvel aperçu
		return [] as { pattern: string; categoryId: number }[];
	});
	let adjust = $derived(true);
	let view = $state<'tout' | 'sans' | 'saisies' | 'doublons'>('tout');
	let fromDate = $state('');
	let sending = $state(false);

	const counts = $derived({
		nouveau: data.rows.filter((r) => r.status === 'nouveau').length,
		saisi: data.rows.filter((r) => r.status === 'saisi').length,
		doublon: data.rows.filter((r) => r.status === 'doublon').length,
		selected: selected.filter(Boolean).length,
		uncategorized: data.rows.filter((r) => r.status === 'nouveau' && selected[r.i] && !choice[r.i]).length
	});
	const toImport = $derived(counts.selected + dup.filter((d) => d === 'importer').length);
	const toLink = $derived(dup.filter((d) => d === 'lier').length);

	const categoryById = $derived(new Map(data.categories.map((c) => [`c${c.id}`, c])));
	const accountById = $derived(new Map(data.accounts.map((a) => [`a${a.id}`, a])));

	// ——— Affichage ———
	const visibleRows = $derived(
		data.rows.filter((r) =>
			view === 'tout' ? r.status !== 'doublon' : view === 'sans' ? r.status === 'nouveau' && selected[r.i] && !choice[r.i] : view === 'saisies' ? r.status === 'saisi' : r.status === 'doublon'
		)
	);
	const months = $derived.by(() => {
		const groups: { month: string; rows: Row[] }[] = [];
		for (const r of visibleRows) {
			const m = r.date.slice(0, 7);
			let g = groups.at(-1);
			if (!g || g.month !== m) groups.push((g = { month: m, rows: [] }));
			g.rows.push(r);
		}
		return groups;
	});
	const period = $derived.by(() => {
		const dates = data.rows.map((r) => r.date).sort();
		return dates.length ? `du ${formatDate(dates[0])} au ${formatDate(dates.at(-1)!)}` : '';
	});

	// ——— Solde : projection après import et ajustement du solde de départ ———
	const projected = $derived.by(() => {
		if (!data.balance) return null;
		const asof = data.balance.date;
		let total = data.balance.now;
		for (const r of data.rows) {
			if (r.date > asof) continue;
			if ((r.status === 'nouveau' && selected[r.i]) || (r.status === 'saisi' && dup[r.i] === 'importer')) total += r.amount;
		}
		return total;
	});
	const gap = $derived(data.balance && projected !== null ? data.balance.amount - projected : 0);

	// ——— Navigation (compte, relevé, colonnes CSV) ———
	function setParam(changes: Record<string, string | null>) {
		const p = new URLSearchParams(page.url.search);
		for (const [k, v] of Object.entries(changes)) (v === null ? p.delete(k) : p.set(k, v));
		goto(`?${p}`, { reset: false });
	}
	const csvParam = (key: string, value: string) => {
		const m = data.csv!.mapping;
		// On fige toute l'association actuelle pour que la correction s'applique telle quelle
		const current: Record<string, string | null> = {
			cdate: String(m.date), clib: String(m.label), cdet: m.detail === null ? '' : String(m.detail),
			cmont: m.amount === null ? '' : String(m.amount), cdeb: m.debit === null ? '' : String(m.debit),
			ccre: m.credit === null ? '' : String(m.credit), centete: String(m.header)
		};
		setParam({ ...current, [key]: value });
	};

	// ——— Sélections groupées ———
	function selectAll(value: boolean) {
		selected = data.rows.map((r, i) => (r.status === 'nouveau' ? value : selected[i]));
	}
	function applyFromDate() {
		if (!fromDate) return;
		selected = data.rows.map((r, i) => (r.status === 'nouveau' ? r.date >= fromDate : selected[i]));
	}
	const toggle = (i: number) => (selected = selected.with(i, !selected[i]));

	// ——— Sélecteur de catégorie partagé ———
	let dialog: HTMLDialogElement;
	let editing = $state<Row | null>(null);
	let search = $state('');
	let applySame = $state(true);
	let remember = $state(false);
	let rulePattern = $state('');

	const sameCount = $derived(editing ? data.rows.filter((r) => r.status === 'nouveau' && r.key === editing!.key && r.i !== editing!.i).length : 0);
	const matches = (text: string) => !search || text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(search.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));

	function openPicker(row: Row) {
		editing = row;
		search = '';
		applySame = true;
		remember = false;
		rulePattern = row.key;
		dialog.showModal();
	}
	function pick(value: string) {
		if (!editing) return;
		const target = editing;
		choice = data.rows.map((r, i) => (i === target.i || (applySame && r.status === 'nouveau' && r.key === target.key) ? value : choice[i]));
		if (remember && value.startsWith('c') && rulePattern.trim()) newRules = [...newRules, { pattern: rulePattern.trim(), categoryId: Number(value.slice(1)) }];
		dialog.close();
		editing = null;
	}

	const ORDER_OUT: CategoryGroup[] = ['depense', 'frais_fixe', 'credit', 'epargne', 'revenu'];
	const ORDER_IN: CategoryGroup[] = ['revenu', 'epargne', 'depense', 'frais_fixe', 'credit'];
	const SOURCE: Record<string, string> = { regle: 'règle', echeance: 'échéance', historique: 'déjà utilisée' };
	const shortDate = (iso: string) => formatDate(iso).replace(/ \d{4}$/, '');
</script>

<PageHeader title="Aperçu de l’import" subtitle={data.filename} back="/import" />

{#if !data.account}
	<div class="card p-6 text-sm">
		<p>Crée d’abord le compte qui correspond à ce relevé.</p>
		<a href="/reglages/comptes/nouveau" class="btn-primary mt-4">Créer un compte</a>
	</div>
{:else}
	<!-- Compte et fichier -->
	<div class="card mb-4 grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
		<div>
			<label class="label" for="compte">Importer dans le compte</label>
			<select id="compte" class="input" value={data.account.id} onchange={(e) => setParam({ compte: e.currentTarget.value })}>
				{#each data.accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
			</select>
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
				{#if data.recognized}<span class="text-emerald-600 dark:text-emerald-400">Reconnu d’après le numéro de compte {data.acct}.</span>
				{:else if data.acct}Compte {data.acct} dans le fichier : il sera associé à ce compte pour les prochains imports.
				{:else}Vérifie que c’est le bon compte.{/if}
			</p>
		</div>
		<div class="text-sm">
			{#if data.statements.length > 1}
				<label class="label" for="releve">Relevé du fichier</label>
				<select id="releve" class="input mb-2" value={data.statementIndex} onchange={(e) => setParam({ releve: e.currentTarget.value })}>
					{#each data.statements as s (s.index)}<option value={s.index}>Compte {s.acct ?? s.index + 1} · {s.count} opérations</option>{/each}
				</select>
			{/if}
			<p class="text-slate-500 dark:text-slate-400">Format <span class="font-medium text-slate-900 uppercase dark:text-slate-100">{data.format}</span></p>
			<p class="text-slate-500 dark:text-slate-400">{data.rows.length} opérations {period}</p>
			{#if data.skipped}<p class="text-amber-600 dark:text-amber-400">{data.skipped} ligne{data.skipped > 1 ? 's' : ''} illisible{data.skipped > 1 ? 's' : ''} ignorée{data.skipped > 1 ? 's' : ''}</p>{/if}
		</div>
	</div>

	<!-- Colonnes CSV -->
	{#if data.csv}
		<details class="card mb-4 p-4 sm:p-5" open={!data.csv.detected || data.rows.length === 0}>
			<summary class="flex cursor-pointer items-center gap-2 text-sm font-medium">
				<Columns3 class="size-4 text-brand-600 dark:text-brand-100" />
				{data.csv.detected ? 'Colonnes reconnues automatiquement' : 'Colonnes à vérifier'}
				<ChevronDown class="ml-auto size-4 text-slate-400" />
			</summary>
			<div class="mt-4 grid gap-3 sm:grid-cols-3">
				{#each [{ key: 'cdate', label: 'Date', value: data.csv.mapping.date, optional: false }, { key: 'clib', label: 'Libellé', value: data.csv.mapping.label, optional: false }, { key: 'cdet', label: 'Détail', value: data.csv.mapping.detail, optional: true }, { key: 'cmont', label: 'Montant (signé)', value: data.csv.mapping.amount, optional: true }, { key: 'cdeb', label: 'Débit', value: data.csv.mapping.debit, optional: true }, { key: 'ccre', label: 'Crédit', value: data.csv.mapping.credit, optional: true }] as f (f.key)}
					<div>
						<label class="label" for={f.key}>{f.label}</label>
						<select id={f.key} class="input" value={f.value ?? ''} onchange={(e) => csvParam(f.key, e.currentTarget.value)}>
							{#if f.optional}<option value="">—</option>{/if}
							{#each data.csv.columns as col, i (i)}<option value={i}>{col}</option>{/each}
						</select>
					</div>
				{/each}
			</div>
			<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">Indique soit une colonne « Montant » signée, soit des colonnes « Débit » et « Crédit » séparées.</p>
			{#if data.csv.sample.length}
				<div class="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
					<table class="w-full text-xs">
						<thead class="bg-slate-50 dark:bg-slate-800/60"><tr>{#each data.csv.columns as col, i (i)}<th class="px-2 py-1.5 text-left font-medium whitespace-nowrap">{col}</th>{/each}</tr></thead>
						<tbody>{#each data.csv.sample as r, ri (ri)}<tr class="border-t border-slate-100 dark:border-slate-800">{#each data.csv.columns as _, i (i)}<td class="max-w-48 truncate px-2 py-1.5">{r[i] ?? ''}</td>{/each}</tr>{/each}</tbody>
					</table>
				</div>
			{/if}
		</details>
	{/if}

	<form method="POST" action="{page.url.search}&/importer" {@attach enhanced(() => { sending = true; return async ({ update }) => { await update(); sending = false; }; })}>
		<!-- Solde de la banque -->
		{#if data.balance && projected !== null}
			<div class="card mb-4 p-4 text-sm sm:p-5">
				<div class="flex flex-wrap items-baseline gap-x-6 gap-y-1">
					<p><span class="text-slate-500 dark:text-slate-400">Solde selon la banque au {formatDate(data.balance.date)} :</span> <span class="font-semibold tabular-nums">{formatMoney(data.balance.amount)}</span></p>
					<p><span class="text-slate-500 dark:text-slate-400">Dans l’application après import :</span> <span class="font-semibold tabular-nums {gap ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">{formatMoney(projected)}</span> {#if !gap}<Check class="inline size-4 text-emerald-600" />{/if}</p>
				</div>
				{#if gap}
					<label class="mt-3 flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
						<input type="checkbox" name="ajuster" bind:checked={adjust} class="mt-0.5 size-4 rounded text-brand-600" />
						<span>
							<span class="font-medium">Ajuster le solde de départ</span> de « {data.account.name} » : {formatMoney(data.account.initialBalance)} → <span class="tabular-nums">{formatMoney(data.account.initialBalance + gap)}</span>
							<span class="block text-xs text-slate-500 dark:text-slate-400">Pour que le solde corresponde exactement à celui de la banque. Utile au premier import d’un compte ; réversible en annulant l’import.</span>
						</span>
					</label>
				{/if}
			</div>
		{/if}

		<!-- Résumé et filtres -->
		<div class="mb-4 flex flex-wrap gap-2 text-sm">
			{#each [{ v: 'tout', label: `Toutes (${counts.nouveau + counts.saisi})` }, { v: 'sans', label: `Sans catégorie (${counts.uncategorized})` }, ...(counts.saisi ? [{ v: 'saisies', label: `Déjà saisies (${counts.saisi})` }] : []), ...(counts.doublon ? [{ v: 'doublons', label: `Déjà importées (${counts.doublon})` }] : [])] as tab (tab.v)}
				<button type="button" class="rounded-full border px-3 py-1.5 transition {view === tab.v ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'}" onclick={() => (view = tab.v as typeof view)}>{tab.label}</button>
			{/each}
		</div>

		{#if counts.nouveau > 0}
			<div class="card mb-4 flex flex-wrap items-center gap-2 p-3 text-sm">
				<button type="button" class="btn-ghost px-2.5 py-1.5" onclick={() => selectAll(true)}>Tout cocher</button>
				<button type="button" class="btn-ghost px-2.5 py-1.5" onclick={() => selectAll(false)}>Tout décocher</button>
				<div class="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
					<label for="from" class="w-full whitespace-nowrap text-slate-500 sm:w-auto dark:text-slate-400">Seulement à partir du</label>
					<input id="from" type="date" class="input min-w-0 flex-1 py-1.5 sm:w-auto sm:flex-none" bind:value={fromDate} />
					<button type="button" class="btn-ghost border border-slate-300 px-2.5 py-1.5 dark:border-slate-700" disabled={!fromDate} onclick={applyFromDate}>Appliquer</button>
				</div>
			</div>
		{/if}

		{#if data.rows.length === 0}
			<div class="card p-6 text-center text-sm text-slate-500 dark:text-slate-400">Aucune opération lisible dans ce fichier{data.csv ? ' : vérifie les colonnes ci-dessus' : ''}.</div>
		{:else if counts.nouveau + counts.saisi === 0}
			<div class="card p-6 text-center text-sm text-slate-500 dark:text-slate-400">Toutes les opérations de ce relevé sont déjà importées : rien à ajouter.</div>
		{/if}

		<!-- Opérations -->
		<div class="space-y-5">
			{#each months as m (m.month)}
				<section>
					<h2 class="mb-1.5 px-1 text-sm font-medium text-slate-600 capitalize dark:text-slate-300">{formatMonth(m.month)} <span class="font-normal text-slate-400">· {m.rows.length}</span></h2>
					<div class="card divide-y divide-slate-100 dark:divide-slate-800">
						{#each m.rows as row (row.i)}
							{@render line(row)}
						{/each}
					</div>
				</section>
			{/each}
		</div>

		<!-- Champs envoyés : choix de toutes les lignes, même hors du filtre affiché -->
		{#each data.rows as r (r.i)}
			{#if r.status === 'nouveau' && selected[r.i]}<input type="hidden" name="sel" value={r.i} />{/if}
			{#if r.status !== 'doublon' && choice[r.i]}<input type="hidden" name="c{r.i}" value={choice[r.i]} />{/if}
			{#if r.status === 'saisi'}<input type="hidden" name="d{r.i}" value={dup[r.i]} />{/if}
		{/each}
		{#each newRules as rule, k (k)}<input type="hidden" name="regle" value="{rule.categoryId}|{rule.pattern}" />{/each}

		<div class="sticky bottom-24 z-10 mt-6 flex items-center justify-end gap-3 lg:bottom-6">
			{#if newRules.length}<span class="card px-3 py-2 text-xs text-slate-600 shadow-lg dark:text-slate-300"><Wand2 class="inline size-3.5" /> {newRules.length} règle{newRules.length > 1 ? 's' : ''} à créer</span>{/if}
			<button class="btn-primary shadow-lg" disabled={sending || (toImport === 0 && toLink === 0)}>
				<Download class="size-4" />
				{sending ? 'Import…' : `Importer ${toImport} opération${toImport > 1 ? 's' : ''}${toLink ? ` · rapprocher ${toLink}` : ''}`}
			</button>
		</div>
	</form>
{/if}

{#snippet line(row: Row)}
	<div class="flex items-start gap-3 px-3 py-2.5 sm:px-4 {row.status === 'nouveau' && !selected[row.i] ? 'opacity-50' : ''}">
		{#if row.status === 'nouveau'}
			<input type="checkbox" class="mt-1 size-5 shrink-0 rounded text-brand-600" checked={selected[row.i]} onchange={() => toggle(row.i)} aria-label="Importer {row.label}" />
		{:else if row.status === 'saisi'}
			<span class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" title="Déjà saisie"><Copy class="size-3.5" /></span>
		{:else}
			<span class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800" title="Déjà importée"><Check class="size-3.5" /></span>
		{/if}

		<div class="min-w-0 flex-1">
			<div class="flex items-baseline justify-between gap-3">
				<p class="truncate text-sm font-medium" title={row.detail || row.label}>{row.label || 'Sans libellé'}</p>
				<span class="shrink-0 text-sm font-semibold tabular-nums {row.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}">{formatSigned(row.amount)}</span>
			</div>
			<p class="truncate text-xs text-slate-500 dark:text-slate-400">{shortDate(row.date)}{row.detail ? ` · ${row.detail}` : ''}</p>

			{#if row.status === 'saisi' && row.existing}
				<div class="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
					<span class="text-amber-700 dark:text-amber-300">Déjà saisie : « {row.existing.label || 'sans libellé'} » du {shortDate(row.existing.date)}</span>
					<select class="input w-auto py-1 text-xs" value={dup[row.i]} onchange={(e) => (dup = dup.with(row.i, e.currentTarget.value))} aria-label="Que faire de {row.label}">
						<option value="lier">Rapprocher (ne rien créer)</option>
						<option value="importer">Importer quand même</option>
						<option value="ignorer">Ignorer</option>
					</select>
				</div>
			{/if}

			{#if row.status === 'nouveau' || (row.status === 'saisi' && dup[row.i] === 'importer')}
				<div class="mt-1.5 flex flex-wrap items-center gap-2">
					<button type="button" class="inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800
						{choice[row.i] ? 'border-slate-200 dark:border-slate-700' : 'border-dashed border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-400'}" onclick={() => openPicker(row)}>
						{#if categoryById.get(choice[row.i])}
							<span class="size-2 shrink-0 rounded-full" style="background:{categoryById.get(choice[row.i])!.color}"></span>
							<span class="truncate">{categoryById.get(choice[row.i])!.name}</span>
						{:else if accountById.get(choice[row.i])}
							<ArrowLeftRight class="size-3.5 shrink-0 text-brand-600 dark:text-brand-100" />
							<span class="truncate">Virement {row.amount < 0 ? 'vers' : 'depuis'} {accountById.get(choice[row.i])!.name}</span>
						{:else}
							<Tag class="size-3.5 shrink-0" /> Choisir une catégorie
						{/if}
					</button>
					{#if row.source && choice[row.i] === row.suggestion}<span class="text-[11px] text-slate-400">{SOURCE[row.source]}</span>{/if}
					{#if row.recurring}<span class="inline-flex items-center gap-1 text-[11px] text-brand-600 dark:text-brand-100"><CalendarClock class="size-3" /> {row.recurring}</span>{/if}
				</div>
			{/if}
		</div>
	</div>
{/snippet}

<!-- Sélecteur de catégorie -->
<dialog bind:this={dialog} class="m-auto outline-none w-[min(32rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 dark:bg-slate-900 dark:text-slate-100" onclose={() => (editing = null)}>
	{#if editing}
		<div class="flex items-start gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
			<div class="min-w-0 flex-1">
				<p class="truncate font-medium">{editing.label}</p>
				<p class="text-sm text-slate-500 tabular-nums dark:text-slate-400">{formatSigned(editing.amount)} · {shortDate(editing.date)}</p>
			</div>
			<button type="button" class="btn-ghost px-2" onclick={() => dialog.close()} aria-label="Fermer"><X class="size-5" /></button>
		</div>
		<div class="space-y-2 border-b border-slate-200 p-4 text-sm dark:border-slate-800">
			<div class="relative">
				<Search class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
				<!-- svelte-ignore a11y_autofocus -->
				<input class="input pl-9" placeholder="Rechercher une catégorie…" bind:value={search} autofocus />
			</div>
			{#if sameCount}
				<label class="flex items-center gap-2"><input type="checkbox" bind:checked={applySame} class="rounded text-brand-600" /> Appliquer aussi aux {sameCount} autres opérations « {editing.key} »</label>
			{/if}
			<label class="flex items-center gap-2"><input type="checkbox" bind:checked={remember} class="rounded text-brand-600" /> Créer une règle pour les prochains imports</label>
			{#if remember}
				<input class="input" bind:value={rulePattern} aria-label="Le libellé contient" placeholder="Le libellé contient…" />
			{/if}
		</div>
		<div class="max-h-[50vh] overflow-y-auto p-2">
			<button type="button" class="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800" onclick={() => pick('')}>
				<Tag class="size-4 text-slate-400" /> Sans catégorie
			</button>
			{#if data.accounts.some((a) => a.id !== data.account?.id && matches(`virement ${a.name}`))}
				<p class="px-3 pt-3 pb-1 text-xs font-medium text-slate-500 uppercase dark:text-slate-400">Virement {editing.amount < 0 ? 'vers' : 'depuis'}</p>
				{#each data.accounts.filter((a) => a.id !== data.account?.id && matches(`virement ${a.name}`)) as a (a.id)}
					<button type="button" class="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 {choice[editing.i] === `a${a.id}` ? 'bg-brand-50 dark:bg-brand-500/15' : ''}" onclick={() => pick(`a${a.id}`)}>
						<Landmark class="size-4" style="color:{a.color}" /> {a.name}
					</button>
				{/each}
			{/if}
			{#each editing.amount > 0 ? ORDER_IN : ORDER_OUT as g (g)}
				{#if data.categories.some((c) => c.group === g && matches(c.name))}
					<p class="px-3 pt-3 pb-1 text-xs font-medium text-slate-500 uppercase dark:text-slate-400">{CATEGORY_GROUP_LABELS[g]}</p>
					{#each data.categories.filter((c) => c.group === g && matches(c.name)) as c (c.id)}
						<button type="button" class="flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 {choice[editing.i] === `c${c.id}` ? 'bg-brand-50 dark:bg-brand-500/15' : ''}" onclick={() => pick(`c${c.id}`)}>
							<CategoryIcon icon={c.icon} color={c.color} size="sm" /> {c.name}
						</button>
					{/each}
				{/if}
			{/each}
		</div>
	{/if}
</dialog>
