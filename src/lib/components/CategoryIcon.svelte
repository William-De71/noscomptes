<script lang="ts">
	import { iconFor } from '#lib/icons.ts';

	let { icon, color, size = 'md' }: { icon: string; color: string; size?: 'sm' | 'md' } = $props();
	const Icon = $derived(iconFor(icon));
</script>

<span class="flex shrink-0 items-center justify-center rounded-xl {size === 'sm' ? 'size-8' : 'size-10'}" style="background:{color}1f; color:{color}">
	<Icon class={size === 'sm' ? 'size-4' : 'size-5'} />
</span>
