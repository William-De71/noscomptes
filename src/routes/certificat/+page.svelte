<script lang="ts">
	import { ChevronLeft, Download, LockKeyhole, ShieldAlert, ShieldCheck, Smartphone, Monitor, Tablet } from '@lucide/svelte';
	import { formatDate } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// Empreinte en groupes de 4 octets, plus lisible pour la comparer
	const fingerprint = $derived(data.tls.ca?.fingerprint.split(':').reduce<string[]>((acc, b, i) => (i % 4 ? (acc[acc.length - 1] += b) : acc.push(b), acc), []) ?? []);
</script>

<svelte:head><title>Connexion sécurisée · Nos Comptes</title></svelte:head>

<main class="mx-auto max-w-2xl px-4 py-8 sm:py-12">
	{#if data.authenticated}
		<a href="/reglages" class="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100">
			<ChevronLeft class="size-4" /> Réglages
		</a>
	{/if}
	<div class="flex items-center gap-3">
		<span class="flex size-11 items-center justify-center rounded-xl bg-brand-600 text-white shadow-md shadow-brand-600/30"><LockKeyhole class="size-5" /></span>
		<div>
			<h1 class="text-2xl font-semibold tracking-tight">Connexion sécurisée</h1>
			<p class="text-sm text-slate-500 dark:text-slate-400">Nos Comptes · HTTPS sur le réseau local</p>
		</div>
	</div>

	{#if !data.tls.enabled}
		<div class="card mt-6 p-5">
			<p class="font-medium">Le HTTPS n’est pas activé.</p>
			<p class="mt-2 text-sm text-slate-600 dark:text-slate-300">
				L’application est servie en HTTP. Pour l’activer, indique l’adresse fixe du serveur dans le fichier <code>.env</code> (par exemple
				<code>TLS_HOSTS=192.168.1.50</code>) puis relance le conteneur : un certificat est généré automatiquement, et cette page explique comment l’installer.
			</p>
		</div>
	{:else}
		{#if data.secure}
			<div class="card mt-6 flex items-start gap-3 border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
				<ShieldCheck class="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
				<p class="text-sm">Tu es connecté en <strong>HTTPS</strong>. Si le navigateur n’affiche aucun avertissement, le certificat est bien installé sur cet appareil.</p>
			</div>
		{:else}
			<div class="card mt-6 flex items-start gap-3 border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
				<ShieldAlert class="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
				<p class="text-sm">
					Tu es en HTTP. Installe d’abord le certificat ci-dessous sur cet appareil (une seule fois), puis ouvre
					<a href={data.httpsUrl} class="font-medium underline">{data.httpsUrl}</a>.
				</p>
			</div>
		{/if}

		<section class="card mt-4 p-5">
			<h2 class="font-semibold">1. Télécharger le certificat</h2>
			<p class="mt-1 text-sm text-slate-600 dark:text-slate-300">
				C’est l’« autorité locale » de Nos Comptes : elle ne vaut que pour l’adresse de ton serveur ({data.tls.hosts.join(', ')}), aucun autre site.
			</p>
			<a href="/certificat/noscomptes-ca.cer" class="btn-primary mt-4" download><Download class="size-4" /> Télécharger noscomptes-ca.cer</a>
			<p class="mt-4 text-xs text-slate-500 dark:text-slate-400">Empreinte SHA-256, à comparer si on te demande de vérifier :</p>
			<p class="mt-1 font-mono text-xs leading-relaxed break-all text-slate-700 dark:text-slate-300">{fingerprint.join(' ')}</p>
		</section>

		<section class="card mt-4 p-5">
			<h2 class="font-semibold">2. L’installer</h2>
			<div class="mt-3 space-y-2">
				<details class="group rounded-xl border border-slate-200 dark:border-slate-800">
					<summary class="flex cursor-pointer items-center gap-2 p-3 text-sm font-medium"><Smartphone class="size-4" /> Android</summary>
					<ol class="list-decimal space-y-1.5 px-8 pb-4 text-sm text-slate-600 dark:text-slate-300">
						<li>Télécharge le fichier avec le bouton ci-dessus.</li>
						<li>Ouvre <strong>Paramètres</strong> et cherche « <strong>certificat CA</strong> » (souvent : Sécurité › Plus de paramètres › Chiffrement et identifiants › Installer un certificat › Certificat CA).</li>
						<li>Confirme « Installer quand même », puis choisis <em>noscomptes-ca.cer</em> dans les téléchargements.</li>
					</ol>
				</details>
				<details class="group rounded-xl border border-slate-200 dark:border-slate-800">
					<summary class="flex cursor-pointer items-center gap-2 p-3 text-sm font-medium"><Tablet class="size-4" /> iPhone, iPad</summary>
					<ol class="list-decimal space-y-1.5 px-8 pb-4 text-sm text-slate-600 dark:text-slate-300">
						<li>Ouvre cette page dans <strong>Safari</strong> et touche le bouton de téléchargement, puis « Autoriser ».</li>
						<li><strong>Réglages</strong> › « Profil téléchargé » (en haut) › <strong>Installer</strong>.</li>
						<li><strong>Réglages › Général › Informations › Réglages des certificats</strong> : active la confiance totale pour « Nos Comptes – autorité locale ».</li>
					</ol>
				</details>
				<details class="group rounded-xl border border-slate-200 dark:border-slate-800">
					<summary class="flex cursor-pointer items-center gap-2 p-3 text-sm font-medium"><Monitor class="size-4" /> PC (Windows, Linux, Mac)</summary>
					<ul class="list-disc space-y-1.5 px-8 pb-4 text-sm text-slate-600 dark:text-slate-300">
						<li><strong>Windows</strong> : double-clic sur le fichier › Installer le certificat › Utilisateur actuel › « Placer tous les certificats dans le magasin suivant » › <em>Autorités de certification racines de confiance</em>.</li>
						<li><strong>Linux (Fedora…)</strong> : <code>sudo trust anchor --store noscomptes-ca.cer</code>, puis redémarre le navigateur.</li>
						<li><strong>Mac</strong> : double-clic › Trousseau « Session », puis dans le certificat › Se fier › « Toujours approuver ».</li>
						<li><strong>Firefox</strong> (tous systèmes, il a son propre magasin) : Paramètres › Vie privée et sécurité › Certificats › Afficher les certificats › Autorités › Importer, et coche « identifier des sites web ».</li>
					</ul>
				</details>
			</div>
		</section>

		<section class="card mt-4 p-5">
			<h2 class="font-semibold">3. Ouvrir Nos Comptes en HTTPS</h2>
			<p class="mt-1 text-sm text-slate-600 dark:text-slate-300">
				Sur le téléphone, si l’application était déjà sur l’écran d’accueil, supprime l’ancien raccourci et ajoute-la de nouveau depuis l’adresse en HTTPS :
				elle fonctionne alors comme une vraie application installée.
			</p>
			<a href={data.httpsUrl} class="btn-ghost mt-3 border border-slate-300 dark:border-slate-700"><LockKeyhole class="size-4" /> {data.httpsUrl}</a>
		</section>

		<p class="mt-4 px-1 text-xs text-slate-500 dark:text-slate-400">
			Autorité valable jusqu’au {formatDate(data.tls.ca!.validTo)} · certificat du serveur jusqu’au {formatDate(data.tls.server!.validTo)}, renouvelé automatiquement (rien à refaire sur les appareils).
		</p>
	{/if}
</main>
