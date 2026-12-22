<script lang="ts">
	import { ChevronRight, Plus } from '@lucide/svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { CATEGORY_GROUPS } from '#lib/constants.ts';
	import { formatMoney } from '#lib/format.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const groups = $derived(
		CATEGORY_GROUPS.map((g) => {
			const items = data.categories.filter((c) => c.group === g);
			const total = items.filter((c) => !c.archived).reduce((s, c) => s + c.defaultBudget, 0);
			return { group: g, items, total };
		})
	);
</script>

<PageHeader title="Catégories et budgets" subtitle="Le budget indiqué est le montant prévu chaque mois par défaut." back="/reglages" />

<div class="space-y-6">
	{#each groups as { group, items, total } (group)}
		<section>
			<div class="mb-2 flex items-center justify-between px-1">
				<h2 class="font-semibold">
					{CATEGORY_GROUP_LABELS[group]}
					{#if total > 0}<span class="ml-2 text-sm font-normal text-slate-500 dark:text-slate-400">{formatMoney(total)} / mois</span>{/if}
				</h2>
				<a href="/reglages/categories/nouvelle?group={group}" class="btn-ghost px-3 py-1.5"><Plus class="size-4" /> Ajouter</a>
			</div>
			<div class="card divide-y divide-slate-200 dark:divide-slate-800">
				{#each items as c (c.id)}
					<a href="/reglages/categories/{c.id}" class="flex items-center gap-3 px-4 py-3 first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50 dark:hover:bg-slate-800/50 {c.archived ? 'opacity-50' : ''}">
						<CategoryIcon icon={c.icon} color={c.color} size="sm" />
						<span class="min-w-0 flex-1 truncate text-sm font-medium">{c.name}{c.archived ? ' (archivée)' : ''}</span>
						{#if c.defaultBudget > 0}<span class="text-sm tabular-nums text-slate-600 dark:text-slate-300">{formatMoney(c.defaultBudget)}</span>{/if}
						<ChevronRight class="size-4 text-slate-400" />
					</a>
				{:else}
					<p class="px-4 py-3 text-sm text-slate-500">Aucune catégorie.</p>
				{/each}
			</div>
		</section>
	{/each}
</div>
