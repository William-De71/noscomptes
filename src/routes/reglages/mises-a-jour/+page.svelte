<script lang="ts">
	import { CircleAlert, CircleCheck, CloudDownload, ExternalLink, LoaderCircle, RefreshCw } from '@lucide/svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { enhanced } from '#lib/forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const when = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
	const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });
	const status = $derived(data.status);
	const latest = $derived(status.latest);

	let searching = $state(false);
	let updating = $state(false);
	let timedOut = $state(false);

	/** Attend que le conteneur revienne avec une autre version (5 minutes au plus). */
	async function waitForNewVersion(current: string) {
		const deadline = Date.now() + 5 * 60_000;
		while (Date.now() < deadline) {
			await new Promise((r) => setTimeout(r, 3000));
			try {
				const res = await fetch('/version', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
				const { version } = await res.json();
				if (version && version !== current) return true;
			} catch {
				// redémarrage en cours
			}
		}
		return false;
	}
</script>

<PageHeader title="Mises à jour" back="/reglages" />

<div class="card p-4 text-sm sm:p-5">
	<dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
		<dt class="text-slate-500 dark:text-slate-400">Version installée</dt>
		<dd class="font-medium">{status.current}</dd>
		<dt class="text-slate-500 dark:text-slate-400">Dernière version</dt>
		<dd class="font-medium">{latest.version ?? '—'}{#if latest.publishedAt}<span class="font-normal text-slate-500 dark:text-slate-400">{' '}du {day.format(new Date(latest.publishedAt))}</span>{/if}</dd>
		<dt class="text-slate-500 dark:text-slate-400">Vérifiée le</dt>
		<dd>{latest.checkedAt ? when.format(new Date(latest.checkedAt)) : '—'}</dd>
	</dl>

	<div class="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
		{#if updating}
			<p class="flex gap-2" role="status"><LoaderCircle class="mt-0.5 size-4 shrink-0 animate-spin" /> Mise à jour en cours… Nos Comptes redémarre, la page se rechargera toute seule.</p>
		{:else}
			{#if latest.error}
				<p class="mb-2 flex gap-2 text-amber-700 dark:text-amber-400" role="alert"><CircleAlert class="mt-0.5 size-4 shrink-0" /> Dernière vérification impossible : {latest.error}.</p>
			{/if}
			{#if status.available}
				<p class="flex gap-2 font-medium text-brand-700 dark:text-brand-100"><CloudDownload class="mt-0.5 size-4 shrink-0" /> Nos Comptes {latest.version} est disponible.</p>
			{:else if latest.version && !latest.error}
				<p class="flex gap-2 text-emerald-700 dark:text-emerald-400"><CircleCheck class="mt-0.5 size-4 shrink-0" /> L’application est à jour.</p>
			{:else if latest.checkedAt && !latest.error}
				<p class="text-slate-500 dark:text-slate-400">Aucune version publiée pour l’instant.</p>
			{:else if !latest.error}
				<p class="text-slate-500 dark:text-slate-400">Pas encore de vérification : elle se fait toute seule toutes les 6 heures.</p>
			{/if}
		{/if}
		{#if timedOut}
			<p class="mt-2 flex gap-2 text-red-700 dark:text-red-400" role="alert"><CircleAlert class="mt-0.5 size-4 shrink-0" /> Toujours pas de nouvelle version après 5 minutes : regarde le journal de Watchtower (docker logs noscomptes-watchtower).</p>
		{/if}
		{#if form && 'message' in form && !updating}
			<p class="mt-2 flex gap-2 text-red-700 dark:text-red-400" role="alert"><CircleAlert class="mt-0.5 size-4 shrink-0" /> {form.message}</p>
		{/if}
	</div>

	<div class="mt-4 flex flex-wrap items-center gap-2">
		{#if status.canInstall}
			<form
				method="POST"
				action="?/installer"
				{@attach enhanced(() => {
					updating = true;
					timedOut = false;
					const current = status.current;
					return async ({ result, update }) => {
						if (result.type === 'success') {
							if (await waitForNewVersion(current)) return location.reload();
							timedOut = true;
						} else await update();
						updating = false;
					};
				})}
			>
				<button class="btn-primary" disabled={updating || searching}><CloudDownload class="size-4" /> Mettre à jour maintenant</button>
			</form>
		{/if}
		<form
			method="POST"
			action="?/rechercher"
			{@attach enhanced(() => {
				searching = true;
				return async ({ update }) => {
					await update();
					searching = false;
				};
			})}
		>
			<button class="btn-ghost border border-slate-300 dark:border-slate-700" disabled={updating || searching}><RefreshCw class="size-4 {searching ? 'animate-spin' : ''}" /> {searching ? 'Recherche…' : 'Rechercher une mise à jour'}</button>
		</form>
		<a href={status.available && latest.url ? latest.url : data.releasesUrl} target="_blank" rel="noreferrer" class="btn-ghost">Notes de version <ExternalLink class="size-4" /></a>
	</div>
	{#if status.canInstall}<p class="mt-3 text-slate-500 dark:text-slate-400">Une sauvegarde de la base est faite juste avant.</p>{/if}
</div>

{#if status.available && !status.canInstall}
	<div class="card mt-4 p-4 text-sm sm:p-5">
		{#if status.image === 'local'}
			<p>L’image de Nos Comptes a été construite sur le serveur. Pour mettre à jour, dans le dossier du code :</p>
			{@render command('git pull && docker compose up -d --build')}
		{:else if status.image === 'figee'}
			<p>L’étiquette de l’image choisie dans <code>.env</code> (NOSCOMPTES_IMAGE ou NOSCOMPTES_TAG) ne suit pas cette version. Remplace-la par <code>latest</code> ou <code>{latest.version}</code>, puis lance sur le serveur :</p>
			{@render command('docker compose pull && docker compose up -d')}
		{:else}
			<p>Pour mettre à jour, sur le serveur :</p>
			{@render command('docker compose pull && docker compose up -d')}
			<p class="mt-3 text-slate-500 dark:text-slate-400">Pour avoir un bouton de mise à jour ici, active Watchtower (voir « Mettre à jour » dans le README).</p>
		{/if}
	</div>
{/if}

{#snippet command(text: string)}
	<pre class="mt-2 overflow-x-auto rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800"><code>{text}</code></pre>
{/snippet}
