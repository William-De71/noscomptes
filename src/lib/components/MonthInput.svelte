<script lang="ts">
	// Choix d'un mois 'YYYY-MM' avec deux listes (mois, année) : fonctionne
	// partout, y compris dans Firefox qui n'a pas de champ <input type="month">.
	let {
		name,
		value = '',
		optional = false,
		id
	}: { name: string; value?: string; optional?: boolean; id?: string } = $props();

	const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
	const thisYear = new Date().getFullYear();

	let month = $derived(value ? value.slice(5, 7) : '');
	let year = $derived(value ? value.slice(0, 4) : optional ? '' : String(thisYear));
	const years = $derived.by(() => {
		const list = Array.from({ length: 41 }, (_, i) => String(thisYear - 10 + i));
		return year && !list.includes(year) ? [year, ...list].sort() : list;
	});
	const combined = $derived(month && year ? `${year}-${month}` : '');
</script>

<input type="hidden" {name} value={combined} />
<div class="flex gap-2">
	<select {id} class="input flex-1" bind:value={month} aria-label="Mois">
		{#if optional}<option value="">—</option>{/if}
		{#each MONTHS as label, i (label)}<option value={String(i + 1).padStart(2, '0')}>{label}</option>{/each}
	</select>
	<select class="input w-28" bind:value={year} aria-label="Année">
		{#if optional}<option value="">—</option>{/if}
		{#each years as y (y)}<option value={y}>{y}</option>{/each}
	</select>
</div>
