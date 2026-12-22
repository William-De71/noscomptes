<script lang="ts">
	import { Banknote, Building, Landmark, PiggyBank, Users, Wallet } from '@lucide/svelte';
	import type { AccountType } from '#lib/constants.ts';

	let { type, color, size = 'md' }: { type: AccountType; color: string; size?: 'sm' | 'md' } = $props();
	const ICON: Record<AccountType, typeof Wallet> = { courant: Wallet, joint: Users, livret: PiggyBank, epargne_salariale: Building, especes: Banknote, autre: Landmark };
	const Icon = $derived(ICON[type] ?? Landmark);
</script>

<span class="flex shrink-0 items-center justify-center rounded-xl text-white {size === 'sm' ? 'size-8' : 'size-10'}" style="background:{color}">
	<Icon class={size === 'sm' ? 'size-4' : 'size-5'} />
</span>
