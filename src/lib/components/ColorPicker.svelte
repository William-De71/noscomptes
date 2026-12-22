<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { ACCOUNT_COLORS } from '#lib/labels.ts';

	let {
		name,
		value: initial,
		colors = ACCOUNT_COLORS,
		onchange
	}: { name: string; value: string; colors?: string[]; onchange?: (color: string) => void } = $props();

	// Suit la valeur reçue, mais reste modifiable localement
	let value = $derived(initial);

	function pick(color: string) {
		value = color;
		onchange?.(color);
	}
</script>

<input type="hidden" {name} {value} />
<div class="flex flex-wrap gap-2">
	{#each colors as c (c)}
		<button type="button" class="flex size-8 items-center justify-center rounded-full ring-offset-2 transition dark:ring-offset-slate-900 {value === c ? 'ring-2 ring-slate-400' : ''}" style="background:{c}" onclick={() => pick(c)} aria-label="Couleur {c}" aria-pressed={value === c}>
			{#if value === c}<Check class="size-4 text-white" />{/if}
		</button>
	{/each}
	<label class="relative flex size-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-slate-300 text-xs text-slate-500 dark:border-slate-600" title="Autre couleur">
		+
		<input type="color" class="absolute inset-0 cursor-pointer opacity-0" {value} oninput={(e) => pick(e.currentTarget.value)} />
	</label>
</div>
