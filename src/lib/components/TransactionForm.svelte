<script lang="ts" module>
	export type TxFormValues = {
		kind: 'depense' | 'revenu' | 'virement';
		amount: string;
		accountId: number | null;
		toAccountId: number | null;
		categoryId: number | null;
		date: string;
		label: string;
		note: string;
	};
</script>

<script lang="ts">
	import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, Save, StickyNote } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import FieldError from './FieldError.svelte';
	import { CATEGORY_GROUPS, type CategoryGroup } from '#lib/constants.ts';
	import { enhanced } from '#lib/forms.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';

	type Option = { id: number; name: string };
	type CategoryOption = Option & { group: CategoryGroup };

	let {
		values,
		accounts,
		categories,
		labels,
		error,
		autofocus = false,
		extraActions
	}: {
		values: TxFormValues;
		accounts: Option[];
		categories: CategoryOption[];
		labels: { label: string; categoryId: number | null }[];
		error?: { field?: string; message?: string } | null;
		autofocus?: boolean;
		/** Boutons supplémentaires à côté de « Enregistrer » */
		extraActions?: Snippet;
	} = $props();

	// Valeurs modifiables, réinitialisées quand les valeurs reçues changent
	let kind = $derived(values.kind);
	let categoryId = $derived(values.categoryId);
	let showNote = $derived(Boolean(values.note));
	let categoryTouched = false;

	const KINDS = [
		{ value: 'depense', label: 'Dépense', icon: ArrowUpRight, active: 'bg-white text-red-600 shadow-sm dark:bg-slate-700 dark:text-red-400' },
		{ value: 'revenu', label: 'Revenu', icon: ArrowDownLeft, active: 'bg-white text-emerald-600 shadow-sm dark:bg-slate-700 dark:text-emerald-400' },
		{ value: 'virement', label: 'Virement', icon: ArrowLeftRight, active: 'bg-white text-brand-600 shadow-sm dark:bg-slate-700 dark:text-brand-100' }
	] as const;

	// Ordre des groupes dans la liste des catégories, selon le type
	const ORDER: Record<'depense' | 'revenu', CategoryGroup[]> = {
		depense: ['depense', 'frais_fixe', 'credit', 'epargne', 'revenu'],
		revenu: ['revenu', 'epargne', 'depense', 'frais_fixe', 'credit']
	};
	const groupedCategories = $derived(
		(kind === 'virement' ? [...CATEGORY_GROUPS] : ORDER[kind])
			.map((g) => ({ group: g, items: categories.filter((c) => c.group === g) }))
			.filter((g) => g.items.length)
	);

	const labelMap = $derived(new Map(labels.map((l) => [l.label.toLowerCase(), l.categoryId])));

	/** Libellé déjà connu : on propose la dernière catégorie utilisée. */
	function onLabelInput(value: string) {
		if (categoryTouched) return;
		const known = labelMap.get(value.trim().toLowerCase());
		if (known) categoryId = known;
	}
</script>

<form method="POST" action="?/save" {@attach enhanced()} class="space-y-5">
	<input type="hidden" name="kind" value={kind} />

	<div class="card space-y-5 p-5 sm:p-6">
		<!-- Type -->
		<div class="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="radiogroup" aria-label="Type">
			{#each KINDS as k (k.value)}
				<button
					type="button"
					role="radio"
					aria-checked={kind === k.value}
					class="flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition {kind === k.value ? k.active : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}"
					onclick={() => (kind = k.value)}
				>
					<k.icon class="size-4" />{k.label}
				</button>
			{/each}
		</div>

		<!-- Montant -->
		<div>
			<label for="amount" class="sr-only">Montant</label>
			<div class="relative">
				<!-- svelte-ignore a11y_autofocus -->
				<input
					id="amount"
					name="amount"
					inputmode="decimal"
					autocomplete="off"
					placeholder="0,00"
					value={values.amount}
					{autofocus}
					required
					class="input py-4 pr-12 text-center text-3xl font-semibold tracking-tight tabular-nums
						{kind === 'depense' ? 'text-red-600 dark:text-red-400' : kind === 'revenu' ? 'text-emerald-600 dark:text-emerald-400' : ''}"
				/>
				<span class="pointer-events-none absolute inset-y-0 right-4 flex items-center text-xl text-slate-400">€</span>
			</div>
			<FieldError {error} field="amount" />
		</div>

		<div class="grid gap-5 sm:grid-cols-2">
			<!-- Comptes -->
			<div class={kind === 'virement' ? '' : 'sm:col-span-1'}>
				<label class="label" for="accountId">{kind === 'virement' ? 'Depuis le compte' : 'Compte'}</label>
				<select class="input" id="accountId" name="accountId" value={values.accountId ?? ''} required>
					<option value="" disabled>Choisir…</option>
					{#each accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
				</select>
				<FieldError {error} field="accountId" />
			</div>

			{#if kind === 'virement'}
				<div>
					<label class="label" for="toAccountId">Vers le compte</label>
					<select class="input" id="toAccountId" name="toAccountId" value={values.toAccountId ?? ''} required>
						<option value="" disabled>Choisir…</option>
						{#each accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
					</select>
					<FieldError {error} field="toAccountId" />
				</div>
			{:else}
				<div>
					<label class="label" for="categoryId">Catégorie</label>
					<select
						class="input"
						id="categoryId"
						name="categoryId"
						value={categoryId ?? ''}
						onchange={(e) => {
							categoryId = Number(e.currentTarget.value) || null;
							categoryTouched = true;
						}}
					>
						<option value="">Sans catégorie</option>
						{#each groupedCategories as g (g.group)}
							<optgroup label={CATEGORY_GROUP_LABELS[g.group]}>
								{#each g.items as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
							</optgroup>
						{/each}
					</select>
					<FieldError {error} field="categoryId" />
				</div>
			{/if}

			<div>
				<label class="label" for="date"><CalendarDays class="mr-1 inline size-4 align-[-3px]" />Date</label>
				<input class="input" id="date" name="date" type="date" value={values.date} required />
				<FieldError {error} field="date" />
			</div>

			<div>
				<label class="label" for="label">Libellé</label>
				<input
					class="input"
					id="label"
					name="label"
					list="known-labels"
					autocomplete="off"
					placeholder={kind === 'virement' ? 'ex. Épargne du mois' : 'ex. E.Leclerc'}
					value={values.label}
					oninput={(e) => onLabelInput(e.currentTarget.value)}
				/>
				<datalist id="known-labels">
					{#each labels as l (l.label)}<option value={l.label}></option>{/each}
				</datalist>
			</div>

			<div class="sm:col-span-2">
				{#if showNote}
					<label class="label" for="note">Note</label>
					<textarea class="input" id="note" name="note" rows="2" placeholder="Détails, référence…">{values.note}</textarea>
				{:else}
					<button type="button" class="btn-ghost -ml-2 px-2 py-1 text-slate-500" onclick={() => (showNote = true)}>
						<StickyNote class="size-4" /> Ajouter une note
					</button>
				{/if}
			</div>
		</div>
	</div>

	{#if error && !['amount', 'accountId', 'toAccountId', 'categoryId', 'date'].includes(error.field ?? '')}
		<p class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300" role="alert">{error.message}</p>
	{/if}

	<div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
		{@render extraActions?.()}
		<button class="btn-primary py-3 sm:py-2.5" name="intent" value="save"><Save class="size-4" /> Enregistrer</button>
	</div>
</form>
