<script lang="ts">
	import { Trash } from '@lucide/svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import TransactionForm from '#lib/components/TransactionForm.svelte';
	import { confirmed } from '#lib/forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isTransfer = $derived(data.values.kind === 'virement');
</script>

<PageHeader title="Modifier la transaction" back="/transactions?mois={data.values.date.slice(0, 7)}" />

<div class="mx-auto max-w-2xl">
	{#if isTransfer}
		<p class="mb-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-700 dark:bg-brand-500/15 dark:text-brand-100">
			Virement entre deux comptes : les deux lignes sont modifiées ensemble.
		</p>
	{/if}
	<TransactionForm values={data.values} accounts={data.accounts} categories={data.categories} labels={data.labels} error={form?.error} />

	<form method="POST" action="?/delete" class="mt-6 flex justify-center border-t border-slate-200 pt-6 dark:border-slate-800" {@attach confirmed(isTransfer ? 'Supprimer ce virement (les deux lignes) ?' : 'Supprimer cette transaction ?')}>
		<button class="btn-danger"><Trash class="size-4" /> Supprimer</button>
	</form>
</div>
