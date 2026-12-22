<script lang="ts">
	import { CircleCheck, FileUp, History, Info, Undo2, Upload } from '@lucide/svelte';
	import AccountIcon from '#lib/components/AccountIcon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { confirmed, enhanced } from '#lib/forms.ts';
	import { formatDate, formatMoney } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let fileName = $state('');
	let sending = $state(false);
	const s = (n: number) => (n > 1 ? 's' : '');
	const summary = (r: NonNullable<typeof data.result>) =>
		[
			r.linked ? `${r.linked} déjà saisie${s(r.linked)}, rapprochée${s(r.linked)}` : '',
			r.skipped ? `${r.skipped} déjà importée${s(r.skipped)}` : '',
			r.ignored ? `${r.ignored} ignorée${s(r.ignored)}` : '',
			r.adjusted ? `solde de départ ajusté à ${formatMoney(Number(r.adjusted))}` : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

<PageHeader title="Import de relevés" subtitle="OFX, QIF ou CSV depuis ta banque, ou ton historique Excel" />

{#if data.excel}
	<div class="card mb-6 flex gap-3 border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
		<CircleCheck class="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
		<div>
			<p class="font-medium text-emerald-800 dark:text-emerald-200">Historique Excel importé.</p>
			<p class="mt-0.5 text-emerald-700 dark:text-emerald-300">
				{[
					data.excel.categorized ? `${data.excel.categorized} opération${s(data.excel.categorized)} de la banque catégorisée${s(data.excel.categorized)}` : '',
					data.excel.transfers ? `${data.excel.transfers} virement${s(data.excel.transfers)} reconnu${s(data.excel.transfers)}` : '',
					data.excel.unmatched ? `${data.excel.unmatched} virement${s(data.excel.unmatched)} sans opération correspondante sur le livret, laissé${s(data.excel.unmatched)} tel${s(data.excel.unmatched)} quel${s(data.excel.unmatched)}` : '',
					data.excel.added ? `${data.excel.added} opération${s(data.excel.added)} ajoutée${s(data.excel.added)}` : '',
					data.excel.budgets ? `budgets de ${data.excel.budgets} catégorie${s(data.excel.budgets)}` : '',
					data.excel.recurring ? `${data.excel.recurring} échéance${s(data.excel.recurring)} créée${s(data.excel.recurring)}` : '',
					data.excel.categories ? `${data.excel.categories} catégorie${s(data.excel.categories)} créée${s(data.excel.categories)}` : ''
				]
					.filter(Boolean)
					.join(' · ') || 'Aucune modification.'}
			</p>
			<p class="mt-1 text-xs text-emerald-700/80 dark:text-emerald-300/80">Une sauvegarde a été faite juste avant ; l’import peut aussi être annulé ci-dessous.</p>
		</div>
	</div>
{/if}

{#if data.result}
	<div class="card mb-6 flex gap-3 border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
		<CircleCheck class="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
		<div>
			<p class="font-medium text-emerald-800 dark:text-emerald-200">Import terminé : {data.result.added} opération{s(data.result.added)} ajoutée{s(data.result.added)}.</p>
			<p class="mt-0.5 text-emerald-700 dark:text-emerald-300">
				{summary(data.result)}
			</p>
		</div>
	</div>
{/if}

<form method="POST" action="?/analyser" enctype="multipart/form-data" {@attach enhanced(() => { sending = true; return async ({ update }) => { await update(); sending = false; }; })} class="card p-5 sm:p-6">
	<label class="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 px-4 py-10 text-center transition hover:border-brand-500 hover:bg-brand-50/50 dark:border-slate-700 dark:hover:bg-brand-500/5">
		<span class="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-100"><FileUp class="size-6" /></span>
		{#if fileName}
			<span class="font-medium break-all">{fileName}</span>
			<span class="text-sm text-slate-500 dark:text-slate-400">Touche pour changer de fichier</span>
		{:else}
			<span class="font-medium">Choisir un relevé</span>
			<span class="text-sm text-slate-500 dark:text-slate-400">Fichier .ofx, .qif ou .csv, ou classeur Excel .xlsx</span>
		{/if}
		<input type="file" name="file" accept=".ofx,.qfx,.qif,.csv,.txt,.xlsx" class="sr-only" required onchange={(e) => (fileName = e.currentTarget.files?.[0]?.name ?? '')} />
	</label>
	{#if form?.error}<p class="mt-3 text-sm text-red-600 dark:text-red-400">{form.error}</p>{/if}
	<div class="mt-4 flex justify-end">
		<button class="btn-primary" disabled={!fileName || sending}><Upload class="size-4" /> {sending ? 'Lecture…' : 'Analyser le relevé'}</button>
	</div>
	<p class="mt-3 text-xs text-slate-500 dark:text-slate-400">Rien n’est enregistré avant ta confirmation. Le fichier ne quitte pas ton réseau local.</p>
</form>

<details class="card mt-4 p-4 text-sm sm:p-5">
	<summary class="flex cursor-pointer items-center gap-2 font-medium"><Info class="size-4 text-brand-600 dark:text-brand-100" /> Comment exporter mes relevés ?</summary>
	<div class="mt-3 space-y-2 text-slate-600 dark:text-slate-300">
		<p>Dans l’espace en ligne de ta banque, cherche « Télécharger » ou « Exporter » sur la liste des opérations d’un compte.</p>
		<p><strong>Choisis le format OFX</strong> (parfois appelé « Money » ou « Quicken ») : c’est le plus fiable. Chaque opération y a un identifiant unique, et le fichier donne le solde du compte, ce qui permet de vérifier que tout correspond.</p>
		<p>Le CSV (« Excel ») fonctionne aussi : les colonnes sont reconnues automatiquement, et tu peux les corriger si besoin.</p>
		<p>Tu peux réimporter une période qui chevauche un import précédent : les opérations déjà présentes sont ignorées.</p>
	</div>
</details>

<details class="card mt-4 p-4 text-sm sm:p-5">
	<summary class="flex cursor-pointer items-center gap-2 font-medium"><Info class="size-4 text-brand-600 dark:text-brand-100" /> Importer mon historique Excel</summary>
	<div class="mt-3 space-y-2 text-slate-600 dark:text-slate-300">
		<p>Un classeur de suivi mensuel (une feuille par mois, avec une liste des transactions et des tableaux prévu / réel) peut être importé sur un compte.</p>
		<p><strong>Importe d’abord les relevés de la banque</strong> : les lignes du classeur qui correspondent à une opération bancaire ne sont pas recréées, elles lui donnent leur catégorie.</p>
		<p>Les montants prévus deviennent tes budgets mois par mois, et les frais fixes avec un jour d’échéance peuvent devenir des échéances.</p>
	</div>
</details>

{#if data.imports.length}
	<h2 class="mt-8 mb-3 flex items-center gap-2 px-1 font-semibold"><History class="size-4" /> Derniers imports</h2>
	<div class="card divide-y divide-slate-100 dark:divide-slate-800">
		{#each data.imports as imp (imp.id)}
			<div class="flex items-center gap-3 px-3 py-3 sm:px-4">
				<AccountIcon type={imp.accountType} color={imp.accountColor} />
				<div class="min-w-0 flex-1">
					<p class="truncate text-sm font-medium">{imp.accountName} <span class="font-normal text-slate-500 dark:text-slate-400">· {formatDate(imp.createdAt.slice(0, 10))}</span></p>
					<p class="truncate text-xs text-slate-500 dark:text-slate-400">
						{#if imp.format === 'xlsx'}
							{imp.filename} · historique Excel · {imp.added} ajoutée{imp.added > 1 ? 's' : ''}{imp.linked ? ` · ${imp.linked} catégorisée${imp.linked > 1 ? 's' : ''}` : ''}
						{:else}
							{imp.filename} · {imp.added} ajoutée{imp.added > 1 ? 's' : ''}{imp.linked ? ` · ${imp.linked} rapprochée${imp.linked > 1 ? 's' : ''}` : ''}{imp.skipped ? ` · ${imp.skipped} doublon${imp.skipped > 1 ? 's' : ''}` : ''}
						{/if}
					</p>
				</div>
				{#if imp.canUndo}
					<form method="POST" action="?/annuler" {@attach confirmed(imp.format === 'xlsx' ? 'Annuler cet import Excel ? Les opérations ajoutées seront supprimées, les catégories appliquées retirées, et les budgets, échéances et catégories créés défaits.' : `Annuler cet import ? Les ${imp.added} opérations ajoutées seront supprimées${imp.adjusted ? ' et le solde de départ rétabli' : ''}.`)}>
						<input type="hidden" name="id" value={imp.id} />
						<button class="btn-ghost px-2.5 text-sm" title="Annuler cet import"><Undo2 class="size-4" /><span class="hidden sm:inline">Annuler</span></button>
					</form>
				{/if}
			</div>
		{/each}
	</div>
{/if}
