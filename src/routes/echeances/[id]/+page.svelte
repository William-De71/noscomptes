<script lang="ts">
	import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Pause, Play, Save, Trash } from '@lucide/svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import MonthInput from '#lib/components/MonthInput.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { CategoryGroup } from '#lib/constants.ts';
	import { confirmed, enhanced } from '#lib/forms.ts';
	import { toInput } from '#lib/format.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.recurring);
	const v = $derived(data.values);
	const err = $derived(form?.error);

	let kind = $derived(data.values.kind);

	const KINDS = [
		{ value: 'depense', label: 'Dépense', icon: ArrowUpRight, active: 'bg-white text-red-600 shadow-sm dark:bg-slate-700 dark:text-red-400' },
		{ value: 'revenu', label: 'Revenu', icon: ArrowDownLeft, active: 'bg-white text-emerald-600 shadow-sm dark:bg-slate-700 dark:text-emerald-400' },
		{ value: 'virement', label: 'Virement', icon: ArrowLeftRight, active: 'bg-white text-brand-600 shadow-sm dark:bg-slate-700 dark:text-brand-100' }
	] as const;

	const ORDER: Record<'depense' | 'revenu', CategoryGroup[]> = {
		depense: ['frais_fixe', 'credit', 'depense', 'epargne', 'revenu'],
		revenu: ['revenu', 'epargne', 'depense', 'frais_fixe', 'credit']
	};
	const groups = $derived(
		(kind === 'virement' ? [] : ORDER[kind]).map((g) => ({ group: g, items: data.categories.filter((c) => c.group === g) })).filter((g) => g.items.length)
	);
</script>

<PageHeader title={r ? r.name : 'Nouvelle échéance'} back="/echeances" />

<form method="POST" action="?/save" {@attach enhanced()} class="card space-y-5 p-5 sm:p-6">
	<input type="hidden" name="kind" value={kind} />
	<div class="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="radiogroup" aria-label="Type">
		{#each KINDS as k (k.value)}
			<button type="button" role="radio" aria-checked={kind === k.value} onclick={() => (kind = k.value)}
				class="flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition {kind === k.value ? k.active : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}">
				<k.icon class="size-4" />{k.label}
			</button>
		{/each}
	</div>
	{#if kind === 'virement'}
		<p class="-mt-2 text-sm text-slate-500 dark:text-slate-400">Un virement régulier vers un livret ou un PEE compte comme épargne prévue dans le budget.</p>
	{/if}

	<div class="grid gap-5 sm:grid-cols-2">
		<div class="sm:col-span-2">
			<label class="label" for="name">Nom</label>
			<input class="input" id="name" name="name" value={v.name} required maxlength="100" placeholder={kind === 'virement' ? 'Versement Livret A' : 'Internet'} />
			<FieldError error={err} field="name" />
		</div>

		<div>
			<label class="label" for="amount">Montant (€)</label>
			<input class="input tabular-nums" id="amount" name="amount" inputmode="decimal" value={toInput(v.amount)} required placeholder="0,00" />
			<FieldError error={err} field="amount" />
		</div>
		<div>
			<label class="label" for="dayOfMonth">Jour du mois</label>
			<input class="input" id="dayOfMonth" name="dayOfMonth" type="number" min="1" max="31" value={v.dayOfMonth} required />
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Le 31 devient le dernier jour des mois plus courts.</p>
			<FieldError error={err} field="dayOfMonth" />
		</div>

		<div>
			<label class="label" for="accountId">{kind === 'virement' ? 'Depuis le compte' : 'Compte'}</label>
			<select class="input" id="accountId" name="accountId" value={v.accountId ?? ''}>
				{#each data.accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
			</select>
			<FieldError error={err} field="accountId" />
		</div>
		{#if kind === 'virement'}
			<div>
				<label class="label" for="toAccountId">Vers le compte</label>
				<select class="input" id="toAccountId" name="toAccountId" value={v.toAccountId ?? ''}>
					<option value="" disabled>Choisir…</option>
					{#each data.accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
				</select>
				<FieldError error={err} field="toAccountId" />
			</div>
		{:else}
			<div>
				<label class="label" for="categoryId">Catégorie</label>
				<select class="input" id="categoryId" name="categoryId" value={v.categoryId ?? ''}>
					<option value="" disabled>Choisir…</option>
					{#each groups as g (g.group)}
						<optgroup label={CATEGORY_GROUP_LABELS[g.group]}>
							{#each g.items as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
						</optgroup>
					{/each}
				</select>
				<FieldError error={err} field="categoryId" />
			</div>
		{/if}

		<div class="sm:col-span-2">
			<label class="label" for="frequency">Fréquence</label>
			<select class="input" id="frequency" name="frequency" value={v.frequency}>
				<option value="mensuel">Tous les mois</option>
				<option value="trimestriel">Tous les 3 mois</option>
				<option value="semestriel">Tous les 6 mois</option>
				<option value="annuel">Une fois par an</option>
			</select>
		</div>
		<div>
			<label class="label" for="startMonth">Première échéance</label>
			<MonthInput id="startMonth" name="startMonth" value={v.startMonth} />
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Pour une fréquence trimestrielle ou annuelle, elle fixe aussi les mois suivants.</p>
			<FieldError error={err} field="startMonth" />
		</div>
		<div>
			<label class="label" for="endMonth">Dernière échéance <span class="font-normal text-slate-400">(facultatif)</span></label>
			<MonthInput id="endMonth" name="endMonth" value={v.endMonth ?? ''} optional />
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Fin d’un crédit, par exemple.</p>
			<FieldError error={err} field="endMonth" />
		</div>
	</div>

	<div class="flex justify-end border-t border-slate-200 pt-5 dark:border-slate-800">
		<button class="btn-primary"><Save class="size-4" /> Enregistrer</button>
	</div>
</form>

{#if r}
	<div class="card mt-6 flex flex-wrap items-center gap-3 p-5 sm:p-6">
		<div class="mr-auto text-sm text-slate-500 dark:text-slate-400">
			{#if !r.active}<span class="font-medium text-amber-600 dark:text-amber-400">En pause.</span>{/if}
			Payée {data.usage} fois.
		</div>
		<form method="POST" action="?/toggle" {@attach enhanced()}>
			<button class="btn-ghost">{#if r.active}<Pause class="size-4" /> Mettre en pause{:else}<Play class="size-4" /> Réactiver{/if}</button>
		</form>
		<form method="POST" action="?/delete" {@attach confirmed('Supprimer cette échéance ? Les transactions déjà payées sont conservées.')}>
			<button class="btn-danger"><Trash class="size-4" /> Supprimer</button>
		</form>
	</div>
{/if}
