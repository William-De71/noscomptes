<script lang="ts">
	import { CircleCheck, Landmark, Plus } from '@lucide/svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import TransactionForm from '#lib/components/TransactionForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageHeader title="Nouvelle transaction" back="/transactions" />

{#if data.accounts.length === 0}
	<EmptyState icon={Landmark} title="Aucun compte">
		<p>Crée d’abord un compte pour pouvoir y enregistrer des transactions.</p>
		<a href="/reglages/comptes/nouveau" class="btn-primary mt-5"><Plus class="size-4" /> Créer un compte</a>
	</EmptyState>
{:else}
	<div class="mx-auto max-w-2xl">
		{#if data.saved}
			<p class="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" role="status">
				<CircleCheck class="size-4" /> Transaction enregistrée. Tu peux saisir la suivante.
			</p>
		{/if}
		{#key data.formKey}
			<TransactionForm values={data.values} accounts={data.accounts} categories={data.categories} labels={data.labels} error={form?.error} autofocus>
				{#snippet extraActions()}
					<button class="btn-ghost py-3 sm:py-2.5" name="intent" value="again"><Plus class="size-4" /> Enregistrer et ajouter une autre</button>
				{/snippet}
			</TransactionForm>
		{/key}
	</div>
{/if}
