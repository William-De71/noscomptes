<script lang="ts">
	import { enhanced } from '#lib/forms.ts';
	import { Archive, ChevronRight, Goal, Minus, Plus } from '@lucide/svelte';
	import AccountIcon from '#lib/components/AccountIcon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import GoalCard from '#lib/components/GoalCard.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { formatMoney } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let showArchived = $state(false);
</script>

<PageHeader title="Objectifs" subtitle="Des enveloppes dans tes livrets : un compte, plusieurs projets">
	{#snippet actions()}
		<a href="/objectifs/nouveau" class="btn-primary"><Plus class="size-4" /> Nouvel objectif</a>
	{/snippet}
</PageHeader>

{#if data.sections.length === 0}
	<EmptyState icon={Goal} title="Aucun objectif pour l’instant">
		<p>
			Vacances, voiture, épargne de précaution… Crée un objectif sur un livret et mets-y de l’argent de côté : le solde du livret se répartit entre tes
			objectifs, le reste demeure libre.
		</p>
		<a href={data.hasSavings ? '/objectifs/nouveau' : '/reglages/comptes/nouveau'} class="btn-primary mt-5">
			<Plus class="size-4" />
			{data.hasSavings ? 'Créer un objectif' : 'Ajouter d’abord un livret'}
		</a>
	</EmptyState>
{/if}

{#each data.sections as s (s.id)}
	<section class="mb-8">
		<div class="card p-4 sm:p-5">
			<div class="flex items-center gap-3">
				<AccountIcon type={s.type} color={s.color} />
				<div class="min-w-0 flex-1">
					<p class="truncate font-medium">{s.name}</p>
					<p class="text-xs text-slate-500 dark:text-slate-400">
						{s.goals.length} objectif{s.goals.length > 1 ? 's' : ''} · {formatMoney(s.allocated)} affectés
					</p>
				</div>
				<div class="text-right">
					<p class="text-lg font-semibold tabular-nums">{formatMoney(s.balance)}</p>
					<p class="text-xs tabular-nums {s.free < 0 ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}">
						{s.free < 0 ? `${formatMoney(-s.free)} affectés en trop` : `${formatMoney(s.free)} libres`}
					</p>
				</div>
			</div>
			<!-- Répartition du solde : une part par objectif, le reste libre -->
			{#if s.balance > 0}
				<div class="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label="Répartition du solde de {s.name} : {s.goals.map((g) => `${g.name} ${formatMoney(g.saved)}`).join(', ')}, libre {formatMoney(Math.max(0, s.free))}">
					{#each s.goals.filter((g) => g.saved > 0) as g (g.id)}
						<div class="h-full first:rounded-l-full" style="width:{(g.saved / Math.max(s.balance, s.allocated)) * 100}%; background:{g.color}" title="{g.name} : {formatMoney(g.saved)}"></div>
					{/each}
				</div>
				<ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
					{#each s.goals as g (g.id)}
						<li class="flex items-center gap-1.5"><span class="size-2.5 rounded-full" style="background:{g.color}"></span>{g.name}</li>
					{/each}
					<li class="flex items-center gap-1.5"><span class="size-2.5 rounded-full bg-slate-200 dark:bg-slate-700"></span>Libre</li>
				</ul>
			{/if}
		</div>

		<div class="mt-3 grid gap-3 lg:grid-cols-2">
			{#each s.goals as g (g.id)}
				<div class="card p-4 sm:p-5">
					<a href="/objectifs/{g.id}" class="group block">
						<GoalCard goal={g} />
					</a>
					<form method="POST" action="?/mouvement" {@attach enhanced()} class="mt-4 flex items-start gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
						<input type="hidden" name="goal" value={g.id} />
						<div class="min-w-0 flex-1">
							<input class="input py-2 text-sm" name="amount" inputmode="decimal" placeholder="Montant (€)" aria-label="Montant à affecter ou retirer pour {g.name}" required />
							{#if form?.goal === g.id}
								<p class="mt-1 text-xs {form.message ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}" role="status">
									{form.message ?? (form.done === 'retire' ? 'Montant retiré de l’enveloppe.' : 'Montant affecté.')}
								</p>
							{/if}
						</div>
						<button class="btn-primary px-3 py-2" name="sens" value="ajouter" title="Affecter ce montant"><Plus class="size-4" /><span class="hidden sm:inline">Affecter</span></button>
						<button class="btn-ghost border border-slate-300 px-3 py-2 dark:border-slate-700" name="sens" value="retirer" title="Retirer ce montant" disabled={g.saved <= 0}><Minus class="size-4" /><span class="hidden sm:inline">Retirer</span></button>
					</form>
				</div>
			{/each}
		</div>
	</section>
{/each}

{#if data.archived.length}
	<button type="button" class="btn-ghost text-sm" onclick={() => (showArchived = !showArchived)}>
		<Archive class="size-4" />
		{showArchived ? 'Cacher' : 'Voir'} {data.archived.length > 1 ? `les ${data.archived.length} objectifs terminés` : 'l’objectif terminé'}
	</button>
	{#if showArchived}
		<div class="mt-3 grid gap-3 lg:grid-cols-2">
			{#each data.archived as g (g.id)}
				<a href="/objectifs/{g.id}" class="card flex items-center gap-3 p-4 opacity-75 transition hover:opacity-100">
					<span class="min-w-0 flex-1 truncate">{g.name} <span class="text-xs text-slate-500 dark:text-slate-400">· {g.account.name}</span></span>
					<span class="text-sm tabular-nums">{formatMoney(g.target)}</span>
					<ChevronRight class="size-4 text-slate-400" />
				</a>
			{/each}
		</div>
	{/if}
{/if}
