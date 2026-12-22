<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	let { icon: Icon, title, children }: { icon: Component; title: string; children?: Snippet } = $props();
</script>

<div class="card flex flex-col items-center px-6 py-12 text-center">
	<div class="mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-100">
		<Icon class="size-6" />
	</div>
	<h2 class="font-semibold">{title}</h2>
	{#if children}<div class="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">{@render children()}</div>{/if}
</div>
