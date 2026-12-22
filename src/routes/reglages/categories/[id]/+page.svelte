<script lang="ts">
	import { confirmed, enhanced } from '#lib/forms.ts';
	import { Archive, ArchiveRestore, Save, Trash } from '@lucide/svelte';
	import ColorPicker from '#lib/components/ColorPicker.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { CATEGORY_GROUPS } from '#lib/constants.ts';
	import { toInput } from '#lib/format.ts';
	import { ICONS } from '#lib/icons.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const c = $derived(data.category);

	const COLORS = ['#ef4444', '#f97316', '#eab308', '#84cc16', '#10b981', '#14b8a6', '#0ea5e9', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#64748b'];
	let icon = $derived(data.category?.icon ?? 'tag');
	let catColor = $derived(data.category?.color ?? '#6366f1');
</script>

<PageHeader title={c ? c.name : 'Nouvelle catégorie'} back="/reglages/categories" />

<form method="POST" action="?/save" {@attach enhanced()} class="card space-y-5 p-5 sm:p-6">
	<div class="grid gap-5 sm:grid-cols-2">
		<div class="sm:col-span-2">
			<label class="label" for="name">Nom</label>
			<input class="input" id="name" name="name" value={c?.name ?? ''} required />
			<FieldError error={form?.error} field="name" />
		</div>
		<div>
			<label class="label" for="group">Groupe</label>
			<select class="input" id="group" name="group" value={data.group}>
				{#each CATEGORY_GROUPS as g (g)}<option value={g}>{CATEGORY_GROUP_LABELS[g]}</option>{/each}
			</select>
		</div>
		<div>
			<label class="label" for="defaultBudget">Budget mensuel prévu (€)</label>
			<input class="input" id="defaultBudget" name="defaultBudget" inputmode="decimal" value={toInput(c?.defaultBudget ?? 0)} />
			<FieldError error={form?.error} field="defaultBudget" />
		</div>
		<div class="sm:col-span-2">
			<span class="label">Icône</span>
			<input type="hidden" name="icon" value={icon} />
			<div class="flex flex-wrap gap-1.5">
				{#each Object.entries(ICONS) as [key, Icon] (key)}
					<button type="button" class="flex size-10 items-center justify-center rounded-xl border transition {icon === key ? 'border-transparent text-white' : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'}" style={icon === key ? `background:${catColor}` : ''} onclick={() => (icon = key)} aria-label={key} aria-pressed={icon === key}>
						<Icon class="size-5" />
					</button>
				{/each}
			</div>
		</div>
		<div class="sm:col-span-2">
			<span class="label">Couleur</span>
			<ColorPicker name="color" value={catColor} colors={COLORS} onchange={(v) => (catColor = v)} />
		</div>
	</div>
	<div class="flex justify-end border-t border-slate-200 pt-5 dark:border-slate-800">
		<button class="btn-primary"><Save class="size-4" /> Enregistrer</button>
	</div>
</form>

{#if c}
	<div class="card mt-6 flex flex-wrap items-center gap-3 p-5 sm:p-6">
		<div class="mr-auto text-sm text-slate-500 dark:text-slate-400">Utilisée {data.usage} fois.</div>
		<form method="POST" action="?/archive" {@attach enhanced()}>
			<button class="btn-ghost">{#if c.archived}<ArchiveRestore class="size-4" /> Désarchiver{:else}<Archive class="size-4" /> Archiver{/if}</button>
		</form>
		<form method="POST" action="?/delete" {@attach confirmed('Supprimer cette catégorie ?')}>
			<button class="btn-danger" disabled={data.usage > 0}><Trash class="size-4" /> Supprimer</button>
		</form>
		<div class="w-full"><FieldError error={form?.error} field="delete" /></div>
	</div>
{/if}
