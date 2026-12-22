<script lang="ts">
	import { confirmed, enhanced } from '#lib/forms.ts';
	import { Archive, ArchiveRestore, Save, Trash } from '@lucide/svelte';
	import ColorPicker from '#lib/components/ColorPicker.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { ACCOUNT_TYPES, BUDGET_ACCOUNT_TYPES, type AccountType } from '#lib/constants.ts';
	import { todayISO, toInput } from '#lib/format.ts';
	import { ACCOUNT_TYPE_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const a = $derived(data.account);
	// Valeurs initiales du formulaire (le formulaire est recréé à chaque compte)
	// Valeurs modifiables, réinitialisées quand on change de compte
	let type = $derived<AccountType>(data.account?.type ?? 'courant');
	let inBudget = $derived(data.account?.inBudget ?? true);
	let budgetTouched = false;

	const HINTS: Record<AccountType, string> = {
		courant: 'Compte du quotidien, compté dans le budget mensuel.',
		joint: 'Compte commun du foyer, compté dans le budget mensuel.',
		livret: 'Livret A, LDDS, LEP, PEL… Les versements depuis un compte courant sont des virements.',
		epargne_salariale: 'PEE, PER collectif, PERCO… Tu pourras saisir sa valorisation régulièrement.',
		especes: 'Argent liquide (retraits, petites dépenses).',
		autre: 'Tout autre compte.'
	};

	function selectType(t: AccountType) {
		type = t;
		if (!budgetTouched) inBudget = BUDGET_ACCOUNT_TYPES.includes(t);
	}
</script>

<PageHeader title={a ? a.name : 'Nouveau compte'} back="/reglages/comptes" />

<form method="POST" action="?/save" {@attach enhanced()} class="card space-y-6 p-5 sm:p-6">
	<div class="grid gap-5 sm:grid-cols-2">
		<div class="sm:col-span-2">
			<label class="label" for="name">Nom</label>
			<input class="input" id="name" name="name" value={a?.name ?? ''} placeholder="ex. Compte joint CA" required />
			<FieldError error={form?.error} field="name" />
		</div>

		<div class="sm:col-span-2">
			<span class="label">Type de compte</span>
			<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
				{#each ACCOUNT_TYPES as t (t)}
					<label class="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition {type === t ? 'border-brand-500 bg-brand-50 font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-100' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'}">
						<input type="radio" name="type" value={t} checked={type === t} onchange={() => selectType(t)} class="sr-only" />
						{ACCOUNT_TYPE_LABELS[t]}
					</label>
				{/each}
			</div>
			<p class="mt-2 text-sm text-slate-500 dark:text-slate-400">{HINTS[type]}</p>
		</div>

		<div>
			<label class="label" for="owner">Titulaire</label>
			<input class="input" id="owner" name="owner" value={a?.owner ?? ''} list="owners" placeholder="ex. Alex, Sam, Commun" />
			<datalist id="owners">
				{#each data.owners as o (o)}<option value={o}></option>{/each}
			</datalist>
		</div>
		<div>
			<label class="label" for="institution">Banque / gestionnaire</label>
			<input class="input" id="institution" name="institution" value={a?.institution ?? ''} placeholder="ex. nom de la banque, gestionnaire du PEE" />
		</div>

		<div>
			<label class="label" for="initialBalance">Solde de départ (€)</label>
			<input class="input" id="initialBalance" name="initialBalance" inputmode="decimal" value={toInput(a?.initialBalance ?? 0)} />
			<FieldError error={form?.error} field="initialBalance" />
		</div>
		<div>
			<label class="label" for="initialDate">À la date du</label>
			<input class="input" id="initialDate" name="initialDate" type="date" value={a?.initialDate ?? todayISO()} />
			<FieldError error={form?.error} field="initialDate" />
		</div>

		{#if type === 'livret'}
			<div>
				<label class="label" for="interestRate">Taux (%)</label>
				<input class="input" id="interestRate" name="interestRate" inputmode="decimal" value={a?.interestRate != null ? (a.interestRate / 100).toString().replace('.', ',') : ''} placeholder="ex. 2,4" />
				<FieldError error={form?.error} field="interestRate" />
			</div>
			<div>
				<label class="label" for="ceiling">Plafond (€)</label>
				<input class="input" id="ceiling" name="ceiling" inputmode="decimal" value={toInput(a?.ceiling)} placeholder="ex. 22950" />
				<FieldError error={form?.error} field="ceiling" />
			</div>
		{/if}

		{#if type === 'epargne_salariale'}
			<div>
				<label class="label" for="unlockDate">Disponible à partir du</label>
				<input class="input" id="unlockDate" name="unlockDate" type="date" value={a?.unlockDate ?? ''} />
				<p class="mt-1 text-xs text-slate-500">Facultatif (PEE : 5 ans ; PER : départ en retraite).</p>
			</div>
		{/if}

		<div>
			<label class="label" for="lowBalance">Alerte si le solde passe sous (€)</label>
			<input class="input" id="lowBalance" name="lowBalance" inputmode="decimal" value={toInput(a?.lowBalance)} placeholder="vide : seulement en cas de découvert" />
			<p class="mt-1 text-xs text-slate-500">Prévient aussi quand les échéances du mois feront passer le compte sous ce seuil.</p>
			<FieldError error={form?.error} field="lowBalance" />
		</div>

		<div class="sm:col-span-2">
			<span class="label">Couleur</span>
			<ColorPicker name="color" value={a?.color ?? '#6366f1'} />
		</div>

		<label class="flex items-start gap-3 sm:col-span-2">
			<input type="checkbox" name="inBudget" checked={inBudget} onchange={(e) => { inBudget = e.currentTarget.checked; budgetTouched = true; }} class="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-slate-600 dark:bg-slate-800" />
			<span class="text-sm">
				<span class="font-medium">Compter dans le budget mensuel</span>
				<span class="block text-slate-500 dark:text-slate-400">Ses dépenses et revenus entrent dans le suivi du mois. Les virements vers l’épargne y apparaissent comme « Épargne ».</span>
			</span>
		</label>
		<!-- Case décochée : le navigateur n'envoie rien, on le signale explicitement -->
		{#if !inBudget}<input type="hidden" name="inBudget" value="false" />{/if}
	</div>

	<div class="flex justify-end border-t border-slate-200 pt-5 dark:border-slate-800">
		<button class="btn-primary"><Save class="size-4" /> Enregistrer</button>
	</div>
</form>

{#if a}
	<div class="card mt-6 flex flex-wrap items-center gap-3 p-5 sm:p-6">
		<div class="mr-auto text-sm text-slate-500 dark:text-slate-400">
			{data.transactionCount} transaction{data.transactionCount > 1 ? 's' : ''} sur ce compte.
		</div>
		<form method="POST" action="?/archive" {@attach enhanced()}>
			<button class="btn-ghost">
				{#if a.archived}<ArchiveRestore class="size-4" /> Désarchiver{:else}<Archive class="size-4" /> Archiver{/if}
			</button>
		</form>
		<form method="POST" action="?/delete" {@attach confirmed('Supprimer définitivement ce compte ?')}>
			<button class="btn-danger" disabled={data.transactionCount > 0} title={data.transactionCount > 0 ? 'Archive-le plutôt' : ''}>
				<Trash class="size-4" /> Supprimer
			</button>
		</form>
		<div class="w-full"><FieldError error={form?.error} field="delete" /></div>
	</div>
{/if}
