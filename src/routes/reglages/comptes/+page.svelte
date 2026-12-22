<script lang="ts">
	import { ChevronRight, Landmark, Plus } from '@lucide/svelte';
	import AccountIcon from '#lib/components/AccountIcon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { formatMoney } from '#lib/format.ts';
	import { ACCOUNT_TYPE_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageHeader title="Comptes" back="/reglages">
	{#snippet actions()}
		<a href="/reglages/comptes/nouveau" class="btn-primary"><Plus class="size-4" /> Ajouter un compte</a>
	{/snippet}
</PageHeader>

{#if data.accounts.length === 0}
	<EmptyState icon={Landmark} title="Aucun compte pour l’instant">
		Commence par ton compte courant, puis le compte joint, les livrets et l’épargne salariale.
	</EmptyState>
{:else}
	<div class="card divide-y divide-slate-200 dark:divide-slate-800">
		{#each data.accounts as account (account.id)}
			<a href="/reglages/comptes/{account.id}" class="flex items-center gap-4 p-4 first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50 dark:hover:bg-slate-800/50 {account.archived ? 'opacity-50' : ''}">
				<AccountIcon type={account.type} color={account.color} />
				<div class="min-w-0 flex-1">
					<p class="truncate font-medium">{account.name}{account.archived ? ' (archivé)' : ''}</p>
					<p class="truncate text-sm text-slate-500 dark:text-slate-400">
						{ACCOUNT_TYPE_LABELS[account.type]}{account.owner ? ` · ${account.owner}` : ''}{account.institution ? ` · ${account.institution}` : ''}
					</p>
				</div>
				<span class="font-semibold tabular-nums {account.value < 0 ? 'text-red-600 dark:text-red-400' : ''}">{formatMoney(account.value)}</span>
				<ChevronRight class="size-5 text-slate-400" />
			</a>
		{/each}
	</div>
{/if}
