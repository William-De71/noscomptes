<script lang="ts" module>
	export type ColumnSeries = { name: string; color: string; values: (number | null)[] };

	/** Graduations « rondes » de 0 au maximum (1, 2, 2,5 ou 5 × 10ⁿ). */
	export function niceTicks(max: number, count = 4) {
		if (max <= 0) return [0, 1];
		const raw = max / count;
		const pow = 10 ** Math.floor(Math.log10(raw));
		const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
		const ticks = [];
		for (let v = 0; v < max + step * 0.999; v += step) ticks.push(Math.round(v));
		return ticks;
	}
</script>

<script lang="ts">
	// Histogramme groupé en SVG : une bande par catégorie (mois), une barre par série.
	// Survol d'une bande : infobulle avec toutes les séries. Chaque bande a un nom
	// accessible qui donne ses valeurs ; le tableau de la page reste la vue complète.
	import { formatCompact, formatMoney } from '#lib/format.ts';

	let {
		labels,
		tooltipLabels = labels,
		series,
		height = 240,
		label
	}: {
		labels: string[];
		tooltipLabels?: string[];
		series: ColumnSeries[];
		height?: number;
		/** Nom accessible du graphique */
		label: string;
	} = $props();

	let width = $state(640);
	let active = $state<number | null>(null);

	const pad = { top: 12, right: 8, bottom: 26, left: 52 };
	const max = $derived(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
	const ticks = $derived(niceTicks(max));
	const top = $derived(ticks.at(-1) || 1);
	const plotW = $derived(Math.max(10, width - pad.left - pad.right));
	const plotH = $derived(height - pad.top - pad.bottom);
	const band = $derived(plotW / Math.max(1, labels.length));
	const gap = 2;
	const barW = $derived(Math.max(2, Math.min(24, (band * 0.7 - gap * (series.length - 1)) / series.length)));
	const groupW = $derived(barW * series.length + gap * (series.length - 1));
	const y = (v: number) => pad.top + plotH - (v / top) * plotH;
	// Une étiquette d'axe sur deux (ou plus) quand la place manque
	const every = $derived(Math.max(1, Math.ceil(28 / band)));

	const groupX = (i: number) => pad.left + i * band + (band - groupW) / 2;

	/** Barre arrondie (4 px) en haut, carrée sur la ligne de base. */
	function barPath(x: number, v: number) {
		const h = Math.max(0, (v / top) * plotH);
		if (h < 0.5) return '';
		const r = Math.min(4, barW / 2, h);
		const y0 = pad.top + plotH;
		return `M${x},${y0} V${y0 - h + r} Q${x},${y0 - h} ${x + r},${y0 - h} H${x + barW - r} Q${x + barW},${y0 - h} ${x + barW},${y0 - h + r} V${y0} Z`;
	}
</script>

<div class="relative" bind:clientWidth={width}>
	{#if series.length > 1}
		<ul class="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
			{#each series as s (s.name)}
				<li class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm" style="background:{s.color}"></span>{s.name}</li>
			{/each}
		</ul>
	{/if}

	<svg {width} {height} role="group" aria-label={label} class="block overflow-visible">
		<!-- Grille et axe des valeurs -->
		{#each ticks as t (t)}
			<line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" stroke-width="1" />
			<text x={pad.left - 8} y={y(t)} dy="0.32em" text-anchor="end" class="fill-slate-500 text-[11px] tabular-nums dark:fill-slate-400">{formatCompact(t)}</text>
		{/each}

		{#each labels as l, i (i)}
			<!-- Zone de survol : toute la bande, plus large que les barres -->
			<g
				role="img"
				aria-label="{tooltipLabels[i]} : {series.map((s) => `${s.name} ${s.values[i] === null ? 'sans donnée' : formatMoney(s.values[i]!)}`).join(', ')}"
				onpointerenter={() => (active = i)}
				onpointerleave={() => (active = null)}
			>
				<rect x={pad.left + i * band} y={pad.top} width={band} height={plotH} fill={active === i ? 'var(--chart-grid)' : 'transparent'} opacity="0.5" rx="4" />
				{#each series as s, k (s.name)}
					{#if s.values[i]}
						<path d={barPath(groupX(i) + k * (barW + gap), s.values[i]!)} fill={s.color} />
					{/if}
				{/each}
			</g>
			{#if i % every === 0}
				<text x={pad.left + i * band + band / 2} y={height - 8} text-anchor="middle" class="fill-slate-500 text-[11px] dark:fill-slate-400">{l}</text>
			{/if}
		{/each}
	</svg>

	{#if active !== null}
		<div
			class="pointer-events-none absolute z-10 min-w-36 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900"
			style="left:{Math.min(Math.max(pad.left + active * band + band / 2, 80), width - 80)}px; top:{series.length > 1 ? 28 : 4}px; transform:translateX(-50%)"
		>
			<p class="mb-1 font-medium text-slate-500 capitalize dark:text-slate-400">{tooltipLabels[active]}</p>
			{#each series as s (s.name)}
				<p class="flex items-center gap-2">
					<span class="h-0.5 w-3 rounded" style="background:{s.color}"></span>
					<span class="font-semibold tabular-nums">{s.values[active] === null ? '—' : formatMoney(s.values[active]!)}</span>
					<span class="text-slate-500 dark:text-slate-400">{s.name}</span>
				</p>
			{/each}
		</div>
	{/if}
</div>
