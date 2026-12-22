<script lang="ts">
	import { CircleAlert, CircleCheck, CloudUpload, DatabaseBackup, Download, FileSpreadsheet, HardDrive, Save, Trash } from '@lucide/svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { confirmed, enhanced } from '#lib/forms.ts';
	import { currentMonth } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const when = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
	const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);
	const lastAuto = $derived(data.backups.find((b) => b.kind === 'auto'));
	let saving = $state(false);
	let copying = $state(false);

	const copy = $derived(data.copy);
	// Une copie qui date de plus de 3 jours mérite d'être signalée
	const stale = $derived(!!copy?.status.success && Date.now() - new Date(copy.status.success).getTime() > 3 * 86_400_000);
</script>

<PageHeader title="Sauvegarde et export" back="/reglages" />

<section>
	<h2 class="mb-1 px-1 font-semibold">Sauvegardes</h2>
	<p class="mb-3 px-1 text-sm text-slate-500 dark:text-slate-400">
		{#if data.keep > 0}
			Une copie complète de la base est faite automatiquement chaque jour ; les {data.keep} dernières sont gardées.
			{lastAuto ? `Dernière : ${when.format(new Date(lastAuto.date))}.` : 'La première sera faite dans la minute qui suit le démarrage.'}
		{:else}
			La sauvegarde automatique est désactivée (BACKUP_KEEP=0).
		{/if}
		Elles sont rangées dans le dossier <code class="rounded bg-slate-100 px-1 dark:bg-slate-800">{data.folder}</code> des données{data.copy ? ', et copiées dans le dossier externe ci-dessous.' : ' : configure une copie externe (plus bas) pour les mettre à l’abri sur un autre disque.'}
	</p>

	<form
		method="POST"
		action="?/sauvegarder"
		class="mb-3"
		{@attach enhanced(() => {
			saving = true;
			return async ({ update }) => {
				await update();
				saving = false;
			};
		})}
	>
		<button class="btn-primary" disabled={saving}><Save class="size-4" /> {saving ? 'Sauvegarde…' : 'Sauvegarder maintenant'}</button>
	</form>
	{#if form && 'message' in form}<p class="mb-3 text-sm text-red-600 dark:text-red-400" role="alert">{form.message}</p>{/if}
	{#if form && 'created' in form}<p class="mb-3 text-sm text-emerald-700 dark:text-emerald-400" role="status">Sauvegarde faite.</p>{/if}

	{#if data.backups.length === 0}
		<div class="card flex items-center gap-3 p-4 text-sm text-slate-500 dark:text-slate-400"><DatabaseBackup class="size-5" /> Aucune sauvegarde pour l’instant.</div>
	{:else}
		<div class="card divide-y divide-slate-100 dark:divide-slate-800">
			{#each data.backups as b (b.name)}
				<div class="flex items-center gap-3 px-3 py-2.5 text-sm sm:px-4">
					<div class="min-w-0 flex-1">
						<p class="font-medium">{when.format(new Date(b.date))}</p>
						<p class="text-xs text-slate-500 dark:text-slate-400">{b.kind === 'auto' ? 'Automatique' : 'Manuelle'} · {size(b.size)}</p>
					</div>
					<a href="/reglages/sauvegarde/{b.name}" download class="btn-ghost px-2 text-slate-600 dark:text-slate-300" aria-label="Télécharger la sauvegarde du {when.format(new Date(b.date))}"><Download class="size-4" /></a>
					<form method="POST" action="?/supprimer" {@attach confirmed('Supprimer cette sauvegarde ?')}>
						<input type="hidden" name="nom" value={b.name} />
						<button class="btn-ghost px-2 text-slate-500" aria-label="Supprimer la sauvegarde du {when.format(new Date(b.date))}"><Trash class="size-4" /></button>
					</form>
				</div>
			{/each}
		</div>
		<p class="mt-3 px-1 text-xs text-slate-500 dark:text-slate-400">Pour restaurer une sauvegarde, suis la procédure du README (arrêt du conteneur, remplacement du fichier noscomptes.db).</p>
	{/if}
</section>

<section class="mt-8">
	<h2 class="mb-1 px-1 font-semibold">Copie externe</h2>
	{#if !copy}
		<div class="card flex gap-3 p-4 text-sm text-slate-600 dark:text-slate-300">
			<HardDrive class="mt-0.5 size-5 shrink-0 text-slate-400" />
			<p>
				Aucune copie externe n’est configurée : les sauvegardes restent sur le même disque que la base. Pour les copier aussi sur un NAS ou un autre disque, monte un dossier dans le conteneur et indique-le dans
				<code class="rounded bg-slate-100 px-1 dark:bg-slate-800">BACKUP_COPY_DIR</code> (voir le README).
			</p>
		</div>
	{:else}
		<p class="mb-3 px-1 text-sm text-slate-500 dark:text-slate-400">
			Chaque sauvegarde est copiée dans <code class="rounded bg-slate-100 px-1 dark:bg-slate-800">{copy.dir}</code> ; les {copy.keep} dernières sauvegardes automatiques y sont gardées, les manuelles restent jusqu’à ce que tu les supprimes.
		</p>
		<div class="card p-4 text-sm">
			{#if copy.status.error}
				<p class="flex gap-2 text-red-700 dark:text-red-400" role="alert"><CircleAlert class="mt-0.5 size-4 shrink-0" /> <span>Dernière tentative ({when.format(new Date(copy.status.attempt!))}) : {copy.status.error}.</span></p>
				{#if copy.status.error.includes(copy.marker)}
					<p class="mt-2 text-slate-500 dark:text-slate-400">
						Une fois le dossier monté, crée-y un fichier vide nommé <code class="rounded bg-slate-100 px-1 dark:bg-slate-800">{copy.marker}</code> : il prouve que la copie part bien sur le NAS et pas dans un dossier vide du serveur.
					</p>
				{/if}
			{:else if copy.status.success}
				<p class="flex gap-2 {stale ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}">
					{#if stale}<CircleAlert class="mt-0.5 size-4 shrink-0" />{:else}<CircleCheck class="mt-0.5 size-4 shrink-0" />{/if}
					<span>Dernière copie réussie : {when.format(new Date(copy.status.success))}{stale ? ' (il y a plus de 3 jours)' : ''}.</span>
				</p>
			{:else}
				<p class="text-slate-500 dark:text-slate-400">Aucune copie pour l’instant : la première aura lieu à la prochaine sauvegarde.</p>
			{/if}
			{#if copy.status.success}<p class="mt-1 text-slate-500 dark:text-slate-400">{copy.status.count} sauvegarde{copy.status.count > 1 ? 's' : ''} dans le dossier de copie.</p>{/if}
		</div>
		<form
			method="POST"
			action="?/copier"
			class="mt-3"
			{@attach enhanced(() => {
				copying = true;
				return async ({ update }) => {
					await update();
					copying = false;
				};
			})}
		>
			<button class="btn-ghost border border-slate-300 dark:border-slate-700" disabled={copying}><CloudUpload class="size-4" /> {copying ? 'Copie…' : 'Copier maintenant'}</button>
		</form>
		{#if form && 'copyMessage' in form}<p class="mt-2 text-sm text-red-600 dark:text-red-400" role="alert">{form.copyMessage}</p>{/if}
		{#if form && 'copied' in form}<p class="mt-2 text-sm text-emerald-700 dark:text-emerald-400" role="status">{form.copied ? `${form.copied} sauvegarde${form.copied > 1 ? 's' : ''} copiée${form.copied > 1 ? 's' : ''}.` : 'Tout est déjà copié.'}</p>{/if}
	{/if}
</section>

<section class="mt-8">
	<h2 class="mb-1 px-1 font-semibold">Export CSV</h2>
	<p class="mb-3 px-1 text-sm text-slate-500 dark:text-slate-400">
		Un fichier lisible par Excel ou LibreOffice (séparateur « ; », virgule décimale). Tu peux aussi exporter la liste des transactions affichée, avec ses filtres, ou le bilan d’une année depuis leurs pages.
	</p>
	<form method="GET" action="/transactions/export" data-sveltekit-reload class="card grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
		<input type="hidden" name="mois" value="tout" />
		<label class="text-sm">
			<span class="mb-1 block text-slate-600 dark:text-slate-300">Compte</span>
			<select name="compte" class="input">
				<option value="">Tous les comptes</option>
				{#each data.accounts as a (a.id)}<option value={a.id}>{a.name}{a.archived ? ' (archivé)' : ''}</option>{/each}
			</select>
		</label>
		<label class="text-sm">
			<span class="mb-1 block text-slate-600 dark:text-slate-300">Période</span>
			<select name="annee" class="input">
				<option value="">Tout l’historique</option>
				{#each data.years as y (y)}<option value={y} selected={y === currentMonth().slice(0, 4)}>{y}</option>{/each}
			</select>
		</label>
		<button class="btn-primary"><FileSpreadsheet class="size-4" /> Exporter les transactions</button>
	</form>
</section>
