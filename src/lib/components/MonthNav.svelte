<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import { currentMonth, formatMonth, shiftMonth } from '#lib/format.ts';

	let { month, href, children }: { month: string; href: (month: string) => string; children?: Snippet } = $props();
	const isCurrent = $derived(month === currentMonth());
</script>

<div class="mb-4 flex items-center gap-2">
	<a href={href(shiftMonth(month, -1))} class="btn-ghost px-2.5" aria-label="Mois précédent" data-sveltekit-reset="false"><ChevronLeft class="size-5" /></a>
	<span class="min-w-32 text-center font-semibold whitespace-nowrap capitalize sm:min-w-36">{formatMonth(month)}</span>
	<a href={href(shiftMonth(month, 1))} class="btn-ghost px-2.5" aria-label="Mois suivant" data-sveltekit-reset="false"><ChevronRight class="size-5" /></a>
	{#if !isCurrent}
		<a href={href(currentMonth())} class="btn-ghost px-3 py-1.5 text-sm whitespace-nowrap" data-sveltekit-reset="false">Aujourd’hui</a>
	{/if}
	{#if children}<div class="ml-auto flex items-center gap-2">{@render children()}</div>{/if}
</div>
