<script lang="ts">
	import { enhanced } from '#lib/forms.ts';
	import { Lock, Wallet } from '@lucide/svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	let pending = $state(false);
</script>

<svelte:head><title>Connexion · Nos Comptes</title></svelte:head>

<main class="flex min-h-dvh items-center justify-center p-6">
	<div class="w-full max-w-sm">
		<div class="mb-8 flex flex-col items-center gap-3 text-center">
			<div class="flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30">
				<Wallet class="size-7" />
			</div>
			<h1 class="text-2xl font-semibold tracking-tight">Nos Comptes</h1>
			<p class="text-sm text-slate-500 dark:text-slate-400">Comptes, épargne et budget du foyer</p>
		</div>

		<form
			method="POST"
			class="card space-y-4 p-6"
			{@attach enhanced(() => {
				pending = true;
				return async ({ update }) => {
					await update();
					pending = false;
				};
			})}
		>
			<div>
				<label for="password" class="label">Mot de passe</label>
				<!-- svelte-ignore a11y_autofocus -->
				<input
					id="password"
					name="password"
					type="password"
					class="input"
					autocomplete="current-password"
					required
					autofocus
				/>
			</div>
			{#if form?.error}
				<p class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300" role="alert">
					{form.error}
				</p>
			{/if}
			<button class="btn-primary w-full" disabled={pending}>
				<Lock class="size-4" /> Se connecter
			</button>
		</form>
	</div>
</main>
