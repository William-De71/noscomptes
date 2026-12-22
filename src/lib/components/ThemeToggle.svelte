<script lang="ts">
	import { Monitor, Moon, Sun } from '@lucide/svelte';
	import { onMount } from 'svelte';

	type Theme = 'system' | 'light' | 'dark';
	let theme = $state<Theme>('system');
	let { showLabel = false }: { showLabel?: boolean } = $props();

	onMount(() => {
		const match = document.cookie.match(/(?:^|; )theme=(light|dark)/);
		theme = (match?.[1] as Theme) ?? 'system';
	});

	const LABELS: Record<Theme, string> = { system: 'Thème système', light: 'Thème clair', dark: 'Thème sombre' };

	function cycle() {
		theme = theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system';
		const root = document.documentElement;
		if (theme === 'system') {
			document.cookie = 'theme=; path=/; max-age=0; samesite=strict';
			root.classList.toggle('dark', matchMedia('(prefers-color-scheme: dark)').matches);
		} else {
			document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=strict`;
			root.classList.toggle('dark', theme === 'dark');
		}
	}
</script>

<button type="button" class="btn-ghost {showLabel ? 'w-full justify-start' : 'px-2.5'}" onclick={cycle} title={LABELS[theme]} aria-label={LABELS[theme]}>
	{#if theme === 'light'}<Sun class="size-5" />{:else if theme === 'dark'}<Moon class="size-5" />{:else}<Monitor class="size-5" />{/if}
	{#if showLabel}<span>{LABELS[theme]}</span>{/if}
</button>
