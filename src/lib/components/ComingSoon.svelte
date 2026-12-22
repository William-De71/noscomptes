<script lang="ts">
	import { Hammer } from '@lucide/svelte';
	import EmptyState from './EmptyState.svelte';
	import PageHeader from './PageHeader.svelte';

	let { title, phase, text }: { title: string; phase: number; text: string } = $props();
</script>

<PageHeader {title} />
<EmptyState icon={Hammer} title="Bientôt disponible (phase {phase})">{text}</EmptyState>
