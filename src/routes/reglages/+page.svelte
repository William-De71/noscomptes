<script lang="ts">
	import { ChevronRight, CloudDownload, Landmark, LockKeyhole, Tags, Wand2, DatabaseBackup } from '@lucide/svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';

	const ITEMS = [
		{ href: '/reglages/comptes', icon: Landmark, title: 'Comptes', text: 'Comptes courants, joint, livrets, épargne salariale' },
		{ href: '/reglages/categories', icon: Tags, title: 'Catégories et budgets', text: 'Revenus, dépenses, frais fixes, crédits, budget prévu par défaut' },
		{ href: '/reglages/regles', icon: Wand2, title: 'Règles d’import', text: 'Catégorisation automatique des relevés importés' },
		{ href: '/reglages/sauvegarde', icon: DatabaseBackup, title: 'Sauvegarde et export', text: 'Sauvegardes automatiques de la base, export CSV' },
		{ href: '/certificat', icon: LockKeyhole, title: 'Connexion sécurisée (HTTPS)', text: 'Certificat à installer sur le téléphone et le PC' },
		{ href: '/reglages/mises-a-jour', icon: CloudDownload, title: 'Mises à jour', text: 'Version installée, nouvelle version de Nos Comptes' }
	];
</script>

<PageHeader title="Réglages" />

<div class="card divide-y divide-slate-200 dark:divide-slate-800">
	{#each ITEMS as item (item.title)}
		<svelte:element this={item.href ? 'a' : 'div'} href={item.href} class="flex items-center gap-4 p-4 {item.href ? 'hover:bg-slate-50 dark:hover:bg-slate-800/50' : 'opacity-50'} first:rounded-t-2xl last:rounded-b-2xl">
			<div class="flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
				<item.icon class="size-5" />
			</div>
			<div class="min-w-0 flex-1">
				<p class="font-medium">{item.title}</p>
				<p class="truncate text-sm text-slate-500 dark:text-slate-400">{item.text}</p>
			</div>
			{#if item.href}<ChevronRight class="size-5 text-slate-400" />{/if}
		</svelte:element>
	{/each}
</div>
