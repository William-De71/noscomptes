<script lang="ts">
	import { ChevronLeft } from '@lucide/svelte';
	import type { Snippet } from 'svelte';

	let {
		title,
		subtitle,
		back,
		actions
	}: { title: string; subtitle?: string; back?: string; actions?: Snippet } = $props();
</script>

<svelte:head><title>{title} · Nos Comptes</title></svelte:head>

<div class="mb-6 flex flex-wrap items-end justify-between gap-4 lg:mb-8">
	<div class="min-w-0">
		{#if back}
			<a href={back} class="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100">
				<ChevronLeft class="size-4" /> Retour
			</a>
		{/if}
		<h1 class="text-2xl font-semibold tracking-tight lg:text-3xl">{title}</h1>
		{#if subtitle}<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>{/if}
	</div>
	{#if actions}<div class="flex flex-wrap gap-2">{@render actions()}</div>{/if}
</div>
