<script lang="ts">
	import { Check } from '@lucide/svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { enhanced } from '#lib/forms.ts';
	import { toInput } from '#lib/format.ts';
	import { CATEGORY_GROUP_LABELS } from '#lib/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let selected = $derived(Object.fromEntries(data.rows.map((r) => [r.id, r.selected])));
	const count = $derived(Object.values(selected).filter(Boolean).length);
</script>

<PageHeader title="Créer les échéances" subtitle="À partir de tes frais fixes et crédits" back="/echeances" />

{#if data.rows.length === 0}
	<div class="card p-6 text-sm text-slate-500 dark:text-slate-400">Tous tes frais fixes et crédits ont déjà une échéance.</div>
{:else}
	<form method="POST" {@attach enhanced()} class="space-y-6">
		<div class="card p-4 sm:p-5">
			<label class="label" for="accountId">Compte qui paie</label>
			<select class="input" id="accountId" name="accountId" value={data.defaultAccountId ?? ''}>
				{#each data.accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
			</select>
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Indique le jour de prélèvement de chaque ligne. Tu pourras changer le compte de chaque échéance ensuite.</p>
			<FieldError error={form?.error} field="accountId" />
		</div>

		{#if form?.error && form.error.field !== 'accountId'}
			<p class="card p-4 text-sm text-red-600 dark:text-red-400">{form.error.message}</p>
		{/if}

		{#each ['frais_fixe', 'credit'] as const as g (g)}
			{#if data.rows.some((r) => r.group === g)}
				<section>
					<h2 class="mb-2 px-1 font-semibold">{CATEGORY_GROUP_LABELS[g]}</h2>
					<div class="card divide-y divide-slate-100 dark:divide-slate-800">
						{#each data.rows.filter((r) => r.group === g) as r (r.id)}
							<div class="flex flex-wrap items-center gap-3 px-3 py-3 sm:flex-nowrap sm:px-4 {selected[r.id] ? '' : 'opacity-60'}">
								<label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
									<input type="checkbox" name="on{r.id}" bind:checked={selected[r.id]} class="size-5 rounded text-brand-600" />
									<CategoryIcon icon={r.icon} color={r.color} size="sm" />
									<span class="truncate text-sm font-medium">{r.name}</span>
								</label>
								<div class="flex w-full items-center gap-2 pl-8 sm:w-auto sm:pl-0">
									<label class="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
										le <input name="day{r.id}" type="number" min="1" max="31" value={r.day} class="input w-16 px-2 text-center" aria-label="Jour pour {r.name}" />
									</label>
									<div class="relative flex-1 sm:w-32 sm:flex-none">
										<input name="amount{r.id}" inputmode="decimal" value={toInput(r.amount)} class="input pr-7 text-right tabular-nums" aria-label="Montant pour {r.name}" placeholder="0,00" />
										<span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-400">€</span>
									</div>
								</div>
							</div>
						{/each}
					</div>
				</section>
			{/if}
		{/each}

		<div class="sticky bottom-24 z-10 flex justify-end lg:bottom-6">
			<button class="btn-primary shadow-lg" disabled={count === 0}><Check class="size-4" /> Créer {count} échéance{count > 1 ? 's' : ''}</button>
		</div>
	</form>
{/if}
