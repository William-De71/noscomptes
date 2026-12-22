<script lang="ts">
	import { confirmed, enhanced } from '#lib/forms.ts';
	import { Archive, ArchiveRestore, Minus, Plus, Repeat, Save, Trash, Undo2 } from '@lucide/svelte';
	import ColorPicker from '#lib/components/ColorPicker.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import GoalCard from '#lib/components/GoalCard.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { formatDate, formatMoney, formatSigned, toInput } from '#lib/format.ts';
	import { GOAL_ICONS, iconFor } from '#lib/icons.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const g = $derived(data.goal);

	const COLORS = ['#10b981', '#14b8a6', '#0ea5e9', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#ef4444', '#f97316', '#eab308', '#84cc16', '#64748b'];
	let icon = $derived(g?.icon ?? 'target');
	let goalColor = $derived(g?.color ?? '#10b981');
	let accountId = $derived(data.accountId);
	const account = $derived(data.accounts.find((a) => a.id === accountId));
	const fieldError = $derived(form && 'error' in form ? form.error : undefined);
</script>

<PageHeader title={g ? g.name : 'Nouvel objectif'} subtitle={g ? `Sur ${g.account.name}` : 'Une enveloppe dans un compte d’épargne'} back="/objectifs" />

{#if g}
	<div class="grid gap-4 lg:grid-cols-2">
		<div class="card p-4 sm:p-5"><GoalCard goal={g} /></div>
		<form method="POST" action="?/mouvement" {@attach enhanced()} class="card p-4 sm:p-5">
			<h2 class="font-semibold">Mettre de côté ou reprendre</h2>
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
				L’argent reste sur {g.account.name} : affecter, c’est le réserver pour cet objectif. {formatMoney(Math.max(0, data.accounts.find((a) => a.id === g.accountId)?.free ?? 0))} encore libres sur ce compte.
			</p>
			<div class="mt-4 grid gap-2 sm:grid-cols-2">
				<input class="input" name="amount" inputmode="decimal" placeholder="Montant (€)" aria-label="Montant" required />
				<input class="input" name="note" placeholder="Note (facultatif)" aria-label="Note" maxlength="200" />
			</div>
			{#if form && 'message' in form && form.message}<p class="mt-2 text-sm text-red-600 dark:text-red-400" role="alert">{form.message}</p>{/if}
			{#if form && 'done' in form && form.done}<p class="mt-2 text-sm text-emerald-600 dark:text-emerald-400" role="status">{form.done === 'retire' ? 'Montant retiré de l’enveloppe.' : 'Montant affecté.'}</p>{/if}
			<div class="mt-3 flex gap-2">
				<button class="btn-primary flex-1" name="sens" value="ajouter"><Plus class="size-4" /> Affecter</button>
				<button class="btn-ghost flex-1 border border-slate-300 dark:border-slate-700" name="sens" value="retirer" disabled={g.saved <= 0}><Minus class="size-4" /> Retirer</button>
			</div>
		</form>
	</div>

	<section class="card mt-4">
		<h2 class="border-b border-slate-100 px-4 py-3 font-semibold sm:px-5 dark:border-slate-800">Historique</h2>
		{#if data.history.length === 0}
			<p class="px-4 py-6 text-center text-sm text-slate-500 sm:px-5 dark:text-slate-400">Aucun mouvement pour l’instant.</p>
		{:else}
			<ul class="divide-y divide-slate-100 dark:divide-slate-800">
				{#each data.history as m (m.id)}
					<li class="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
						<span class="w-24 shrink-0 text-xs text-slate-500 dark:text-slate-400">{formatDate(m.date)}</span>
						<span class="flex min-w-0 flex-1 items-center gap-1.5 truncate">
							{#if m.autoMonth}<Repeat class="size-3.5 shrink-0 text-slate-400" />{/if}{m.note || (m.amount > 0 ? 'Affecté' : 'Retiré')}
						</span>
						<span class="shrink-0 font-medium tabular-nums {m.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}">{formatSigned(m.amount)}</span>
						<form method="POST" action="?/annulerMouvement" {@attach confirmed('Annuler ce mouvement ?')}>
							<input type="hidden" name="move" value={m.id} />
							<button class="btn-ghost px-2 py-1" title="Annuler ce mouvement" aria-label="Annuler le mouvement du {formatDate(m.date)}"><Undo2 class="size-4" /></button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<h2 class="mt-8 mb-3 px-1 font-semibold">Réglages de l’objectif</h2>
{/if}

<form method="POST" action="?/save" {@attach enhanced()} class="card space-y-5 p-5 sm:p-6">
	{#if data.accounts.length === 0}
		<p class="text-sm text-slate-600 dark:text-slate-300">Crée d’abord un compte (un livret, par exemple) dans Réglages › Comptes.</p>
	{/if}
	<div class="grid gap-5 sm:grid-cols-2">
		<div class="sm:col-span-2">
			<label class="label" for="name">Nom</label>
			<input class="input" id="name" name="name" value={g?.name ?? ''} placeholder="ex. Vacances d’été, Épargne de précaution" maxlength="80" required />
			<FieldError error={fieldError} field="name" />
		</div>
		<div>
			<label class="label" for="accountId">Compte</label>
			<select class="input" id="accountId" name="accountId" bind:value={accountId}>
				{#each data.accounts as a (a.id)}
					<option value={a.id}>{a.name} · {formatMoney(Math.max(0, a.free))} libres</option>
				{/each}
			</select>
			<FieldError error={fieldError} field="accountId" />
		</div>
		<div>
			<label class="label" for="target">Montant visé (€)</label>
			<input class="input" id="target" name="target" inputmode="decimal" value={toInput(g?.target)} placeholder="ex. 3000" required />
			<FieldError error={fieldError} field="target" />
		</div>
		<div>
			<label class="label" for="targetDate">Pour le (facultatif)</label>
			<input class="input" id="targetDate" name="targetDate" type="date" value={g?.targetDate ?? ''} />
			<FieldError error={fieldError} field="targetDate" />
		</div>
		<div>
			<label class="label" for="monthly">Versement automatique par mois (€)</label>
			<input class="input" id="monthly" name="monthly" inputmode="decimal" value={g?.monthly ? toInput(g.monthly) : ''} placeholder="0 : je l’affecte moi-même" />
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Affecté chaque 1er du mois, dans la limite du solde libre du compte{g ? '' : ', à commencer par ce mois-ci'}.</p>
			<FieldError error={fieldError} field="monthly" />
		</div>
		{#if !g}
			<div>
				<label class="label" for="initial">Déjà mis de côté (€)</label>
				<input class="input" id="initial" name="initial" inputmode="decimal" placeholder="0" />
				{#if account}<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Jusqu’à {formatMoney(Math.max(0, account.free))} sur {account.name}.</p>{/if}
				<FieldError error={fieldError} field="initial" />
			</div>
		{/if}
		<div class="sm:col-span-2">
			<span class="label">Icône</span>
			<input type="hidden" name="icon" value={icon} />
			<div class="flex flex-wrap gap-1.5">
				{#each GOAL_ICONS as key (key)}
					{@render iconButton(key)}
				{/each}
			</div>
		</div>
		<div class="sm:col-span-2">
			<span class="label">Couleur</span>
			<ColorPicker name="color" value={goalColor} colors={COLORS} onchange={(v) => (goalColor = v)} />
		</div>
	</div>
	<div class="flex justify-end border-t border-slate-200 pt-5 dark:border-slate-800">
		<button class="btn-primary" disabled={data.accounts.length === 0}><Save class="size-4" /> {g ? 'Enregistrer' : 'Créer l’objectif'}</button>
	</div>
</form>

{#if g}
	<div class="mt-6 flex flex-wrap gap-2">
		<form method="POST" action="?/archive" {@attach enhanced()}>
			<button class="btn-ghost">
				{#if g.archived}<ArchiveRestore class="size-4" /> Réactiver{:else}<Archive class="size-4" /> Terminer et libérer l’enveloppe{/if}
			</button>
		</form>
		<form method="POST" action="?/delete" {@attach confirmed(`Supprimer l’objectif « ${g.name} » et son historique ? L’argent reste sur le compte.`)}>
			<button class="btn-danger"><Trash class="size-4" /> Supprimer</button>
		</form>
	</div>
	<p class="mt-2 px-1 text-xs text-slate-500 dark:text-slate-400">Terminer un objectif (projet réalisé, argent dépensé) le range dans les objectifs terminés et libère son montant sur le compte.</p>
{/if}

{#snippet iconButton(key: string)}
	{@render iconInner(key, iconFor(key))}
{/snippet}

{#snippet iconInner(key: string, Icon: ReturnType<typeof iconFor>)}
	<button type="button" class="flex size-10 items-center justify-center rounded-xl border transition {icon === key ? 'border-transparent text-white' : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'}" style={icon === key ? `background:${goalColor}` : ''} onclick={() => (icon = key)} aria-label={key} aria-pressed={icon === key}>
		<Icon class="size-5" />
	</button>
{/snippet}
