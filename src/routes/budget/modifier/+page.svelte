<script lang="ts">
	import { Save } from '@lucide/svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { CATEGORY_GROUPS } from '#lib/constants.ts';
	import { enhanced } from '#lib/forms.ts';
	import { formatMoney, formatMonth, parseAmount, toInput } from '#lib/format.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Valeurs saisies, pour les totaux en direct
	let values = $derived(Object.fromEntries(data.categories.map((c) => [c.id, toInput(c.amount)])));
	const groupTotal = (group: string) =>
		data.categories.filter((c) => c.group === group).reduce((s, c) => s + Math.abs(parseAmount(values[c.id]) ?? 0), 0);
</script>

<PageHeader title="Modifier les budgets" subtitle={`Prévu pour ${formatMonth(data.month)}`} back="/budget?mois={data.month}" />

<form method="POST" action="?/save" {@attach enhanced()} class="space-y-6">
	<fieldset class="card grid gap-2 p-4 sm:grid-cols-2 sm:p-5">
		<legend class="sr-only">Portée des modifications</legend>
		<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 has-checked:border-brand-500 has-checked:bg-brand-50 dark:border-slate-700 dark:has-checked:bg-brand-500/10">
			<input type="radio" name="scope" value="suivants" checked class="mt-0.5 text-brand-600" />
			<span><span class="block text-sm font-medium">Ce mois-ci et les suivants</span><span class="text-xs text-slate-500 dark:text-slate-400">Devient le budget par défaut. Les mois passés gardent leur prévu.</span></span>
		</label>
		<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 has-checked:border-brand-500 has-checked:bg-brand-50 dark:border-slate-700 dark:has-checked:bg-brand-500/10">
			<input type="radio" name="scope" value="mois" class="mt-0.5 text-brand-600" />
			<span><span class="block text-sm font-medium">Seulement {formatMonth(data.month)}</span><span class="text-xs text-slate-500 dark:text-slate-400">Pour un mois exceptionnel (vacances, cadeaux de Noël…).</span></span>
		</label>
	</fieldset>

	{#if form?.error}<div class="card p-4"><FieldError error={form.error} field={form.error.field} /></div>{/if}

	{#each CATEGORY_GROUPS as g (g)}
		<section>
			<div class="mb-2 flex items-baseline justify-between px-1">
				<h2 class="font-semibold">{CATEGORY_GROUP_LABELS[g]}</h2>
				<span class="text-sm tabular-nums text-slate-500 dark:text-slate-400">{formatMoney(groupTotal(g))}</span>
			</div>
			<div class="card divide-y divide-slate-100 dark:divide-slate-800">
				{#each data.categories.filter((c) => c.group === g) as c (c.id)}
					<div class="flex items-center gap-3 px-3 py-2.5 sm:px-4">
						<CategoryIcon icon={c.icon} color={c.color} size="sm" />
						<label for="b{c.id}" class="min-w-0 flex-1">
							<span class="block truncate text-sm font-medium">{c.name}</span>
							{#if c.custom}<span class="block text-xs text-amber-600 dark:text-amber-400">Propre à ce mois · défaut {formatMoney(c.defaultBudget)}</span>{/if}
						</label>
						<div class="relative w-32 shrink-0">
							<input id="b{c.id}" name="b{c.id}" class="input pr-7 text-right tabular-nums" inputmode="decimal" bind:value={values[c.id]} placeholder="0,00" />
							<span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-400">€</span>
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/each}

	<div class="sticky bottom-24 z-10 flex justify-end lg:bottom-6">
		<button class="btn-primary shadow-lg"><Save class="size-4" /> Enregistrer</button>
	</div>
</form>
