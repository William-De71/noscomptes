<script lang="ts">
	let { error, field }: { error?: { field?: string; message?: string } | null; field: string } = $props();
</script>

{#if error?.field === field && error.message}
	<p class="mt-1 text-sm text-red-600 dark:text-red-400">{error.message}</p>
{/if}
