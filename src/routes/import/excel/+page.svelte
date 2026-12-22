<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ArrowLeftRight, CalendarClock, ChevronDown, FileSpreadsheet, Info, Landmark, Plus, Tag, TriangleAlert } from '@lucide/svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { enhanced } from '#lib/forms.ts';
	import { CATEGORY_GROUPS, type CategoryGroup } from '#lib/constants.ts';
	import { formatDate, formatMoney, formatMonth, formatSigned } from '#lib/format.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// ——— Choix (réinitialisés quand le compte change) ———
	let targets = $derived(data.excelCategories.map((c) => c.suggestion));
	// Une ligne sans équivalent, sur une période couverte par les relevés de la banque, est suspecte : non cochée
	let selected = $derived(data.rows.map((r) => r.status === 'nouveau' && !r.covered));
	let budgets = $derived(data.plannedCount > 0);
	let defaults = $derived(true);
	let echeances = $derived(data.recurring.map((r) => !r.exists && data.excelCategories[r.category].suggestion !== ''));
	let sending = $state(false);

	const s = (n: number) => (n > 1 ? 's' : '');
	const otherAccounts = $derived(data.accounts.filter((a) => a.id !== data.account?.id));
	const categoriesByGroup = $derived(CATEGORY_GROUPS.map((g) => ({ group: g, list: data.categories.filter((c) => c.group === g) })).filter((x) => x.list.length));
	const categoryName = (target: string, excelName: string) =>
		target === 'new'
			? `${excelName} (nouvelle)`
			: target.startsWith('c')
				? (data.categories.find((c) => `c${c.id}` === target)?.name ?? '—')
				: target.startsWith('a')
					? `Virement · ${data.accounts.find((a) => `a${a.id}` === target)?.name ?? '—'}`
					: 'Sans catégorie';

	/** Ce que deviendra une ligne déjà présente sur le compte, selon la correspondance choisie */
	function presentAction(r: (typeof data.rows)[number]): 'categorie' | 'virement' | 'inchangee' {
		const t = targets[r.category] ?? '';
		if (!r.existing || r.existing.transfer || !t) return 'inchangee';
		if (t.startsWith('a')) return 'virement';
		return r.existing.categorized ? 'inchangee' : 'categorie';
	}

	const present = $derived(data.rows.filter((r) => r.status === 'present'));
	const nearRows = $derived(data.rows.filter((r) => r.status === 'proche'));
	const fresh = $derived(data.rows.filter((r) => r.status === 'nouveau'));
	// Lignes rattachées à une opération du compte : identiques, ou proches non cochées
	const linked = $derived(data.rows.filter((r) => r.status === 'present' || (r.status === 'proche' && !selected[r.i])));
	const counts = $derived({
		categorie: linked.filter((r) => presentAction(r) === 'categorie').length,
		virement: linked.filter((r) => presentAction(r) === 'virement').length,
		inchangee: linked.filter((r) => presentAction(r) === 'inchangee').length,
		selected: data.rows.filter((r) => r.status !== 'present' && selected[r.i]).length,
		newCategories: targets.filter((t) => t === 'new').length,
		echeances: echeances.filter(Boolean).length
	});
	const lastPlanned = $derived(data.plannedMonths.at(-1));

	function setAccount(id: string) {
		const p = new URLSearchParams(page.url.search);
		p.set('compte', id);
		goto(`?${p}`, { reset: false });
	}
	const allSelected = $derived(fresh.length > 0 && fresh.every((r) => selected[r.i]));
	function toggleAll() {
		const value = !allSelected;
		selected = selected.map((v, i) => (data.rows[i].status === 'nouveau' ? value : v));
	}
	const groupBadge: Record<CategoryGroup, string> = {
		revenu: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
		depense: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300',
		frais_fixe: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300',
		credit: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
		epargne: 'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300'
	};
	const label = (r: (typeof data.rows)[number]) => r.description || data.excelCategories[r.category]?.name || '';
</script>

<PageHeader title="Historique Excel" subtitle="{data.filename} · {data.year}" back="/import" />

{#if !data.account}
	<EmptyState icon={Landmark} title="Aucun compte">
		<p>Crée d’abord le compte que suit ce classeur (en général le compte du quotidien ou le compte joint).</p>
		<a href="/reglages/comptes/nouveau" class="btn-primary mt-5"><Plus class="size-4" /> Créer un compte</a>
	</EmptyState>
{:else}
	<section class="card p-4 sm:p-5">
		<div class="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
			<div>
				<label for="compte" class="mb-1 block text-sm font-medium">Compte suivi par ce classeur</label>
				<select id="compte" class="input" value={data.account.id} onchange={(e) => setAccount(e.currentTarget.value)}>
					{#each data.accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
				</select>
			</div>
			<p class="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
				<FileSpreadsheet class="size-4 shrink-0" />
				{data.rows.length} transaction{s(data.rows.length)}{data.txMonths.length ? ` de ${formatMonth(data.txMonths[0])} à ${formatMonth(data.txMonths.at(-1)!)}` : ''}
			</p>
		</div>
		{#if data.account.transactionCount === 0 && data.rows.length}
			<p class="mt-4 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
				<TriangleAlert class="mt-0.5 size-4 shrink-0" />
				<span>Aucune opération sur ce compte : toutes les lignes seraient ajoutées. Si tu as les relevés de la banque pour cette période, importe-les d’abord : les lignes du classeur leur donneront leur catégorie au lieu de créer des doublons.</span>
			</p>
		{/if}
	</section>

	<form
		method="POST"
		action="{page.url.search}&/importer"
		{@attach enhanced(() => {
			sending = true;
			return async ({ update }) => {
				await update();
				sending = false;
			};
		})}
	>
		<!-- 1. Catégories -->
		<h2 class="mt-8 mb-1 flex items-center gap-2 px-1 font-semibold"><Tag class="size-4" /> 1. Catégories</h2>
		<p class="mb-3 px-1 text-sm text-slate-500 dark:text-slate-400">Relie chaque catégorie du classeur à une catégorie de l’application, ou à un virement vers un compte (versements sur un livret). Tes choix sont retenus pour les prochains classeurs.</p>
		<div class="card divide-y divide-slate-100 dark:divide-slate-800">
			{#each data.excelCategories as c (c.i)}
				<div class="grid gap-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-center sm:px-4">
					<div class="min-w-0">
						<p class="flex items-center gap-2">
							<span class="truncate font-medium">{c.name}</span>
							<span class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium {groupBadge[c.group]}">{CATEGORY_GROUP_LABELS[c.group]}</span>
						</p>
						<p class="text-xs text-slate-500 dark:text-slate-400">
							{c.count ? `${c.count} opération${s(c.count)} · ${formatSigned(c.total)}` : 'Montant prévu seulement'}{c.day ? ` · échéance le ${c.day}` : ''}
						</p>
					</div>
					<select name="t{c.i}" class="input py-1.5 text-sm" value={targets[c.i]} onchange={(e) => (targets = targets.with(c.i, e.currentTarget.value))} aria-label="Catégorie pour {c.name}">
						<option value="new">Créer « {c.name} »</option>
						{#each categoriesByGroup as g (g.group)}
							<optgroup label={CATEGORY_GROUP_LABELS[g.group]}>
								{#each g.list as cat (cat.id)}<option value="c{cat.id}">{cat.name}</option>{/each}
							</optgroup>
						{/each}
						{#if otherAccounts.length}
							<optgroup label="Virement avec un compte">
								{#each otherAccounts as a (a.id)}<option value="a{a.id}">Virement · {a.name}</option>{/each}
							</optgroup>
						{/if}
						<option value="">Sans catégorie</option>
					</select>
				</div>
			{/each}
		</div>

		<!-- 2. Transactions -->
		<h2 class="mt-8 mb-1 flex items-center gap-2 px-1 font-semibold"><ArrowLeftRight class="size-4" /> 2. Transactions</h2>
		<p class="mb-3 px-1 text-sm text-slate-500 dark:text-slate-400">Une ligne qui correspond à une opération du compte (même montant, à 5 jours près) n’est pas recréée : l’opération reçoit la catégorie du classeur, sauf si elle en a déjà une.</p>
		<div class="grid gap-3 sm:grid-cols-2">
			<div class="card p-4">
				<p class="text-sm text-slate-500 dark:text-slate-400">Déjà sur le compte</p>
				<p class="mt-1 text-2xl font-semibold">{linked.length}{#if nearRows.length}<span class="text-base font-normal text-slate-500 dark:text-slate-400"> dont {linked.length - present.length} à montant proche</span>{/if}</p>
				<ul class="mt-2 space-y-0.5 text-sm text-slate-600 dark:text-slate-300">
					<li>{counts.categorie} recevront leur catégorie</li>
					{#if counts.virement}<li>{counts.virement} deviendront des virements, si l’opération correspondante est trouvée sur le livret</li>{/if}
					<li>{counts.inchangee} inchangée{s(counts.inchangee)} (déjà rangée{s(counts.inchangee)})</li>
				</ul>
			</div>
			<div class="card p-4">
				<p class="text-sm text-slate-500 dark:text-slate-400">Nouvelles</p>
				<p class="mt-1 text-2xl font-semibold">{counts.selected}<span class="text-base font-normal text-slate-500 dark:text-slate-400"> / {fresh.length} à ajouter</span></p>
				<p class="mt-2 text-sm text-slate-600 dark:text-slate-300">
					Lignes sans opération correspondante.
					{#if data.coverage && fresh.some((r) => r.covered)}
						Celles du {formatDate(data.coverage.from)} au {formatDate(data.coverage.to)} ne sont pas cochées : les relevés de la banque couvrent cette période, elles ont sans doute été payées depuis un autre compte. Coche celles à ajouter quand même (espèces…).
					{/if}
				</p>
				{#if fresh.length}<button type="button" class="btn-ghost mt-2 -ml-2 px-2 py-1 text-sm" onclick={toggleAll}>{allSelected ? 'Tout décocher' : 'Tout cocher'}</button>{/if}
			</div>
		</div>

		{#if nearRows.length}
			<details class="card group mt-3">
				<summary class="flex cursor-pointer items-center gap-2 p-4 text-sm font-medium">
					<ChevronDown class="size-4 transition group-open:rotate-180" /> {nearRows.length} ligne{s(nearRows.length)} à montant proche d’une opération de la banque
				</summary>
				<p class="border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
					Probablement les mêmes opérations, saisies avec un montant arrondi : non cochées, elles donnent leur catégorie à l’opération de la banque. Coche celles qui sont vraiment des opérations à part, pour les ajouter.
				</p>
				<div class="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
					{#each nearRows as r (r.i)}
						<label class="flex items-center gap-3 px-3 py-2 text-sm sm:px-4">
							<input type="checkbox" name="sel" value={r.i} class="size-4 shrink-0 rounded text-brand-600" checked={selected[r.i]} onchange={() => (selected = selected.with(r.i, !selected[r.i]))} aria-label="Ajouter quand même {label(r)}" />
							<span class="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">{formatDate(r.date)}</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate">{label(r)}</span>
								<span class="block truncate text-xs text-slate-500 dark:text-slate-400">Banque : {r.existing?.label || '—'} · {formatDate(r.existing!.date)} · {formatSigned(r.existing!.amount)}</span>
							</span>
							<span class="shrink-0 font-medium tabular-nums">{formatSigned(r.amount)}</span>
						</label>
					{/each}
				</div>
			</details>
		{/if}
		{#if fresh.length}
			<details class="card group mt-3">
				<summary class="flex cursor-pointer items-center gap-2 p-4 text-sm font-medium">
					<ChevronDown class="size-4 transition group-open:rotate-180" /> Voir les {fresh.length} ligne{s(fresh.length)} nouvelle{s(fresh.length)}
				</summary>
				<div class="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
					{#each fresh as r (r.i)}
						<label class="flex items-center gap-3 px-3 py-2 text-sm sm:px-4">
							<input type="checkbox" name="sel" value={r.i} class="size-4 shrink-0 rounded text-brand-600" checked={selected[r.i]} onchange={() => (selected = selected.with(r.i, !selected[r.i]))} />
							<span class="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">{formatDate(r.date)}</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate">{label(r)}</span>
								<span class="block truncate text-xs text-slate-500 dark:text-slate-400">{categoryName(targets[r.category] ?? '', data.excelCategories[r.category]?.name ?? '')}</span>
							</span>
							<span class="shrink-0 font-medium tabular-nums {r.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}">{formatSigned(r.amount)}</span>
						</label>
					{/each}
				</div>
			</details>
		{/if}
		{#if present.length}
			<details class="card group mt-3">
				<summary class="flex cursor-pointer items-center gap-2 p-4 text-sm font-medium">
					<ChevronDown class="size-4 transition group-open:rotate-180" /> Voir les {present.length} ligne{s(present.length)} déjà sur le compte
				</summary>
				<div class="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
					{#each present as r (r.i)}
						<div class="flex items-center gap-3 px-3 py-2 text-sm sm:px-4">
							<span class="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">{formatDate(r.date)}</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate">{label(r)}</span>
								<span class="block truncate text-xs text-slate-500 dark:text-slate-400">Banque : {r.existing?.label || '—'} · {formatDate(r.existing!.date)}</span>
							</span>
							<span class="hidden shrink-0 text-xs sm:block {presentAction(r) === 'inchangee' ? 'text-slate-400' : 'text-brand-600 dark:text-brand-100'}">
								{presentAction(r) === 'categorie' ? categoryName(targets[r.category], data.excelCategories[r.category].name) : presentAction(r) === 'virement' ? 'virement' : 'inchangée'}
							</span>
							<span class="shrink-0 font-medium tabular-nums">{formatSigned(r.amount)}</span>
						</div>
					{/each}
				</div>
			</details>
		{/if}

		<!-- 3. Budgets et échéances -->
		<h2 class="mt-8 mb-1 flex items-center gap-2 px-1 font-semibold"><CalendarClock class="size-4" /> 3. Budgets et échéances</h2>
		<div class="card space-y-3 p-4 text-sm sm:p-5">
			{#if data.plannedCount}
				<label class="flex items-start gap-3">
					<input type="checkbox" name="budgets" class="mt-0.5 size-4 rounded text-brand-600" bind:checked={budgets} />
					<span>
						<span class="font-medium">Reprendre les montants prévus</span>
						<span class="block text-slate-500 dark:text-slate-400">{data.plannedCount} catégorie{s(data.plannedCount)}, de {formatMonth(data.plannedMonths[0])} à {formatMonth(lastPlanned!)} : ils deviennent les budgets de ces mois.</span>
					</span>
				</label>
				<label class="flex items-start gap-3 {budgets ? '' : 'opacity-50'}">
					<input type="checkbox" name="defauts" class="mt-0.5 size-4 rounded text-brand-600" bind:checked={defaults} disabled={!budgets} />
					<span>
						<span class="font-medium">Garder ceux de {formatMonth(lastPlanned!)} comme budget par défaut</span>
						<span class="block text-slate-500 dark:text-slate-400">Pour les mois suivants, tant que tu ne les changes pas.</span>
					</span>
				</label>
				<p class="flex gap-2 text-xs text-slate-500 dark:text-slate-400"><Info class="mt-0.5 size-3.5 shrink-0" /> Les catégories reliées à un virement n’ont pas de budget : leur montant prévu passe par l’échéance du virement.</p>
			{:else}
				<p class="text-slate-500 dark:text-slate-400">Aucun montant prévu dans ce classeur.</p>
			{/if}

			{#if data.recurring.length}
				<div class="border-t border-slate-100 pt-3 dark:border-slate-800">
					<p class="font-medium">Créer les échéances mensuelles</p>
					<p class="mb-2 text-slate-500 dark:text-slate-400">Frais fixes et crédits avec un jour d’échéance, au montant prévu le plus récent. Tu les cocheras chaque mois dans Échéances.</p>
					<div class="space-y-1.5">
						{#each data.recurring as r, k (r.category)}
							<label class="flex items-center gap-3 {targets[r.category] === '' ? 'opacity-50' : ''}">
								<input type="checkbox" name="ech" value={r.category} class="size-4 rounded text-brand-600" checked={echeances[k]} disabled={targets[r.category] === ''} onchange={() => (echeances = echeances.with(k, !echeances[k]))} />
								<span class="min-w-0 flex-1 truncate">{r.name}</span>
								<span class="shrink-0 text-slate-500 dark:text-slate-400">le {r.day} · {formatMoney(r.amount)}</span>
								{#if r.exists}<span class="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">existe déjà</span>{/if}
							</label>
						{/each}
					</div>
				</div>
			{/if}
		</div>

		{#if form && 'error' in form}<p class="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">{form.error}</p>{/if}

		<div class="sticky bottom-20 z-10 mt-6 lg:bottom-4">
			<div class="card flex flex-wrap items-center gap-3 p-3 shadow-lg sm:p-4">
				<p class="line-clamp-2 min-w-0 flex-1 text-xs text-slate-600 sm:text-sm dark:text-slate-300">
					{[
						counts.categorie ? `${counts.categorie} catégorisée${s(counts.categorie)}` : '',
						counts.virement ? `${counts.virement} virement${s(counts.virement)}` : '',
						counts.selected ? `${counts.selected} ajoutée${s(counts.selected)}` : '',
						counts.newCategories ? `${counts.newCategories} catégorie${s(counts.newCategories)} créée${s(counts.newCategories)}` : '',
						counts.echeances ? `${counts.echeances} échéance${s(counts.echeances)}` : ''
					]
						.filter(Boolean)
						.join(' · ') || 'Rien à importer'}
				</p>
				<button class="btn-primary" disabled={sending}><FileSpreadsheet class="size-4" /> {sending ? 'Import…' : 'Importer l’historique'}</button>
			</div>
		</div>
		<p class="mt-3 px-1 text-xs text-slate-500 dark:text-slate-400">Une sauvegarde complète est faite juste avant. L’import peut être annulé depuis la page Import.</p>
	</form>
{/if}
