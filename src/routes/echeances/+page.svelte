<script lang="ts">
	import { ArrowLeftRight, CalendarCheck, Check, Link, ListPlus, Plus } from '@lucide/svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import MonthNav from '#lib/components/MonthNav.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { confirmed, enhanced } from '#lib/forms.ts';
	import { formatDate, formatMoney, formatMonth } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.schedule);
	const q = $derived(`?mois=${data.month}`);

	type Item = (typeof data.schedule.items)[number];
	const SECTIONS = [
		{ key: 'frais_fixe', title: 'Frais fixes' },
		{ key: 'credit', title: 'Crédits / Dettes' },
		{ key: 'depense', title: 'Autres dépenses' },
		{ key: 'epargne', title: 'Épargne' },
		{ key: 'revenu', title: 'Revenus' }
	];
	const sectionOf = (i: { kind: string; category: { group: string | null } | null }) =>
		i.kind === 'virement' ? 'epargne' : i.kind === 'revenu' ? 'revenu' : i.category?.group === 'frais_fixe' || i.category?.group === 'credit' ? i.category.group : 'depense';

	const FREQ: Record<string, string> = { mensuel: 'mensuelle', trimestriel: 'trimestrielle', semestriel: 'semestrielle', annuel: 'annuelle' };
	const progress = $derived(s.totals.total ? Math.round((s.totals.paid / s.totals.total) * 100) : 0);
	// Retour visuel immédiat pendant l'envoi
	let pending = $state<number | null>(null);
	const submitting = (id: number) => enhanced(() => {
		pending = id;
		return async ({ update }) => {
			await update({ reset: false });
			pending = null;
		};
	});
	const shortDate = (iso: string) => formatDate(iso).replace(/ \d{4}$/, '');
</script>

<PageHeader title="Échéances" subtitle="Frais fixes, crédits et virements réguliers">
	{#snippet actions()}
		<a href="/echeances/nouvelle" class="btn-primary"><Plus class="size-4" /> Ajouter</a>
	{/snippet}
</PageHeader>

{#if !data.hasAny}
	<EmptyState icon={CalendarCheck} title="Aucune échéance">
		<p>Chaque frais fixe ou crédit a un jour d’échéance. Coche-le une fois payé : la transaction est créée toute seule.</p>
		<div class="mt-5 flex flex-wrap justify-center gap-2">
			{#if data.toSetup}<a href="/echeances/configurer" class="btn-primary"><ListPlus class="size-4" /> Créer depuis mes frais fixes et crédits</a>{/if}
			<a href="/echeances/nouvelle" class="btn-ghost border border-slate-300 dark:border-slate-700"><Plus class="size-4" /> Ajouter une échéance</a>
		</div>
	</EmptyState>
{:else}
	<MonthNav month={data.month} href={(m) => `/echeances?mois=${m}`} />

	<!-- Totaux du mois -->
	<div class="card mb-6 p-4 sm:p-5">
		<div class="grid grid-cols-3 gap-2 text-center sm:text-left">
			<div>
				<p class="text-xs text-slate-500 sm:text-sm dark:text-slate-400">Reste à payer</p>
				<p class="mt-0.5 text-base font-semibold tabular-nums sm:text-xl">{formatMoney(s.totals.remaining)}</p>
			</div>
			<div>
				<p class="text-xs text-slate-500 sm:text-sm dark:text-slate-400">Payé</p>
				<p class="mt-0.5 text-base font-semibold tabular-nums text-emerald-600 sm:text-xl dark:text-emerald-400">{formatMoney(s.totals.paid)}</p>
			</div>
			<div>
				<p class="text-xs text-slate-500 sm:text-sm dark:text-slate-400">En retard</p>
				<p class="mt-0.5 text-base font-semibold tabular-nums sm:text-xl {s.totals.late ? 'text-red-600 dark:text-red-400' : ''}">{s.totals.late}</p>
			</div>
		</div>
		<div class="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Part payée">
			<div class="h-full rounded-full bg-emerald-500 transition-all" style="width:{progress}%"></div>
		</div>
	</div>

	{#if data.toSetup}
		<a href="/echeances/configurer" class="card mb-6 flex items-center gap-3 border-dashed p-4 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50">
			<ListPlus class="size-5 shrink-0 text-brand-600 dark:text-brand-100" />
			<span class="flex-1">{data.toSetup} frais fixe{data.toSetup > 1 ? 's ou crédits budgétés n’ont' : ' ou crédit budgété n’a'} pas encore d’échéance.</span>
			<span class="font-medium text-brand-600 dark:text-brand-100">Créer</span>
		</a>
	{/if}

	{#if s.items.length === 0}
		<EmptyState icon={CalendarCheck} title="Rien ce mois-ci">
			<p>Aucune échéance ne tombe en {formatMonth(data.month)}.</p>
		</EmptyState>
	{:else}
		<div class="space-y-6">
			{#each SECTIONS as section (section.key)}
				{#if s.items.some((i) => sectionOf(i) === section.key)}
					<section>
						<h2 class="mb-2 px-1 font-semibold">{section.title}</h2>
						<div class="card divide-y divide-slate-100 dark:divide-slate-800">
							{#each s.items.filter((i) => sectionOf(i) === section.key) as item (item.id)}
								{@render row(item)}
							{/each}
						</div>
					</section>
				{/if}
			{/each}
		</div>
	{/if}

	{#if data.others.length}
		<section class="mt-8">
			<h2 class="mb-2 px-1 text-sm font-semibold text-slate-500 dark:text-slate-400">Hors de ce mois</h2>
			<div class="card divide-y divide-slate-100 dark:divide-slate-800">
				{#each data.others as r (r.id)}
					<a href="/echeances/{r.id}" class="flex items-center gap-3 px-3 py-2.5 text-sm first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50 sm:px-4 dark:hover:bg-slate-800/50">
						<span class="min-w-0 flex-1 truncate">{r.name}</span>
						<span class="shrink-0 text-xs text-slate-500 dark:text-slate-400">
							{!r.active ? 'En pause' : r.endMonth && data.month > r.endMonth ? 'Terminée' : data.month < r.startMonth ? `À partir de ${formatMonth(r.startMonth)}` : `Échéance ${FREQ[r.frequency]}`}
						</span>
						<span class="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">{formatMoney(r.amount)}</span>
					</a>
				{/each}
			</div>
		</section>
	{/if}
{/if}

{#snippet row(item: Item)}
	<div class="flex items-center gap-3 px-3 py-3 sm:px-4 {item.tx ? 'bg-emerald-50/40 dark:bg-emerald-500/5' : ''}">
		<!-- Case à cocher « payé » -->
		{#if item.tx}
			<form method="POST" action="{q}&/unpay" {@attach confirmed('Annuler ce paiement ? La transaction créée par « Payé » sera supprimée ; une transaction saisie à part ou importée sera seulement dissociée.')}>
				<input type="hidden" name="id" value={item.id} />
				<button class="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white transition hover:bg-emerald-600" aria-label="Payé — annuler">
					<Check class="size-5" strokeWidth={3} />
				</button>
			</form>
		{:else}
			<form method="POST" action="{q}&/pay" {@attach submitting(item.id)}>
				<input type="hidden" name="id" value={item.id} />
				<button class="flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/10
					{item.status === 'retard' ? 'border-red-400' : 'border-slate-300 dark:border-slate-600'}" aria-label="Marquer « {item.name} » comme payé" disabled={pending === item.id}>
					{#if pending === item.id}<Check class="size-5 text-emerald-500" strokeWidth={3} />{/if}
				</button>
			</form>
		{/if}

		{#if item.kind === 'virement'}
			<span class="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 sm:flex dark:bg-brand-500/15 dark:text-brand-100"><ArrowLeftRight class="size-5" /></span>
		{:else if item.category}
			<span class="hidden sm:block"><CategoryIcon icon={item.category.icon ?? 'tag'} color={item.category.color ?? '#64748b'} /></span>
		{/if}

		<div class="min-w-0 flex-1">
			<a href="/echeances/{item.id}" class="block truncate text-sm font-medium hover:underline {item.tx ? 'text-slate-500 dark:text-slate-400' : ''}">{item.name}</a>
			<p class="truncate text-xs text-slate-500 dark:text-slate-400">
				{#if item.tx}
					<a href="/transactions/{item.tx.id}" class="text-emerald-700 hover:underline dark:text-emerald-400">Payé le {shortDate(item.tx.date)}</a>
				{:else if item.status === 'retard'}
					<span class="font-medium text-red-600 dark:text-red-400">En retard · le {shortDate(item.date)}</span>
				{:else if item.status === 'aujourdhui'}
					<span class="font-medium text-amber-600 dark:text-amber-400">Aujourd’hui</span>
				{:else}
					Le {shortDate(item.date)}
				{/if}
				· {item.kind === 'virement' ? `${item.accountName} → ${item.toAccountName}` : item.accountName}
			</p>
			{#if item.match}
				<form method="POST" action="{q}&/link" {@attach enhanced()} class="mt-1.5">
					<input type="hidden" name="id" value={item.id} />
					<input type="hidden" name="txId" value={item.match.id} />
					<button class="inline-flex max-w-full items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-100">
						<Link class="size-3.5 shrink-0" /><span class="truncate">Déjà payé ? Associer « {item.match.label || 'sans libellé'} » du {shortDate(item.match.date)}</span>
					</button>
				</form>
			{/if}
		</div>

		<span class="shrink-0 text-right text-sm font-semibold tabular-nums {item.kind === 'revenu' ? 'text-emerald-600 dark:text-emerald-400' : ''}">
			{formatMoney(item.tx ? Math.abs(item.tx.amount) : item.amount)}
		</span>
	</div>
{/snippet}
