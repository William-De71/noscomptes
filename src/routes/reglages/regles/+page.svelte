<script lang="ts">
	import { Plus, Trash, Wand2 } from '@lucide/svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { CATEGORY_GROUPS } from '#lib/constants.ts';
	import { enhanced } from '#lib/forms.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const err = $derived(form && 'error' in form ? form.error : null);
	const applied = $derived(form && 'applied' in form ? (form.applied ?? null) : null);
</script>

<PageHeader title="Règles d’import" subtitle="Catégorie proposée automatiquement d’après le libellé" back="/reglages" />

<form method="POST" action="?/ajouter" {@attach enhanced()} class="card mb-6 grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start sm:p-5">
	<div>
		<label class="label" for="pattern">Si le libellé contient</label>
		<input id="pattern" name="pattern" class="input" placeholder="leclerc" maxlength="100" />
		<FieldError error={err} field="pattern" />
	</div>
	<div>
		<label class="label" for="categoryId">Alors la catégorie est</label>
		<select id="categoryId" name="categoryId" class="input">
			<option value="">Choisir…</option>
			{#each CATEGORY_GROUPS as g (g)}
				<optgroup label={CATEGORY_GROUP_LABELS[g]}>
					{#each data.categories.filter((c) => c.group === g) as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
				</optgroup>
			{/each}
		</select>
		<FieldError error={err} field="categoryId" />
	</div>
	<button class="btn-primary sm:mt-6"><Plus class="size-4" /> Ajouter</button>
	<p class="text-xs text-slate-500 sm:col-span-3 dark:text-slate-400">Majuscules et accents sont ignorés. Le motif le plus long l’emporte : « leclerc drive » passe avant « leclerc ». Tu peux aussi créer une règle directement depuis l’aperçu d’un import.</p>
</form>

{#if data.pending > 0 || applied !== null}
	<div class="card mb-6 flex flex-wrap items-center gap-3 p-4 text-sm">
		<Wand2 class="size-5 text-brand-600 dark:text-brand-100" />
		<p class="flex-1">
			{#if applied !== null}{applied} transaction{applied > 1 ? 's' : ''} rangée{applied > 1 ? 's' : ''}.{/if}
			{#if data.pending > 0}{data.pending} transaction{data.pending > 1 ? 's' : ''} sans catégorie correspond{data.pending > 1 ? 'ent' : ''} à une règle.{/if}
		</p>
		{#if data.pending > 0}
			<form method="POST" action="?/appliquer" {@attach enhanced()}><button class="btn-ghost border border-slate-300 dark:border-slate-700">Les ranger</button></form>
		{/if}
	</div>
{/if}

{#if data.rules.length === 0}
	<p class="card p-6 text-center text-sm text-slate-500 dark:text-slate-400">Aucune règle pour l’instant. Sans règle, l’import propose déjà la dernière catégorie utilisée pour un même libellé.</p>
{:else}
	<div class="card divide-y divide-slate-100 dark:divide-slate-800">
		{#each data.rules as r (r.id)}
			<div class="flex items-center gap-3 px-3 py-2.5 sm:px-4">
				<CategoryIcon icon={r.category.icon} color={r.category.color} size="sm" />
				<p class="min-w-0 flex-1 truncate text-sm"><span class="font-medium">« {r.pattern} »</span> <span class="text-slate-500 dark:text-slate-400">→ {r.category.name}</span></p>
				<form method="POST" action="?/supprimer" {@attach enhanced()}>
					<input type="hidden" name="id" value={r.id} />
					<button class="btn-ghost px-2 text-slate-500" aria-label="Supprimer la règle {r.pattern}"><Trash class="size-4" /></button>
				</form>
			</div>
		{/each}
	</div>
{/if}
