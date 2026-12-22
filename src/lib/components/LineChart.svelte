<script lang="ts">
	// Courbes en SVG sur un axe de mois. Un repère vertical suit le pointeur (ou
	// les flèches du clavier) et l'infobulle donne toutes les séries à ce mois.
	import { niceTicks, type ColumnSeries } from './ColumnChart.svelte';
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
		label: string;
	} = $props();

	let width = $state(640);
	let active = $state<number | null>(null);

	const pad = { top: 12, right: 12, bottom: 26, left: 56 };
	const max = $derived(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
	const ticks = $derived(niceTicks(max));
	const top = $derived(ticks.at(-1) || 1);
	const plotW = $derived(Math.max(10, width - pad.left - pad.right));
	const plotH = $derived(height - pad.top - pad.bottom);
	const step = $derived(labels.length > 1 ? plotW / (labels.length - 1) : 0);
	const x = (i: number) => pad.left + (labels.length > 1 ? i * step : plotW / 2);
	const y = (v: number) => pad.top + plotH - (v / top) * plotH;
	const every = $derived(Math.max(1, Math.ceil(72 / Math.max(step, 1))));

	/** Tracé d'une série ; une valeur manquante coupe la ligne. */
	function linePath(values: (number | null)[]) {
		let d = '';
		let pen = false;
		values.forEach((v, i) => {
			if (v === null) return void (pen = false);
			d += `${pen ? 'L' : 'M'}${x(i)},${y(v)} `;
			pen = true;
		});
		return d;
	}
	/** Aplat léger (10 %) sous la première série. */
	function areaPath(values: (number | null)[]) {
		const pts = values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean) as number[][];
		if (pts.length < 2) return '';
		const base = pad.top + plotH;
		return `M${pts[0][0]},${base} ${pts.map((p) => `L${p[0]},${p[1]}`).join(' ')} L${pts.at(-1)![0]},${base} Z`;
	}
	/** Étiquettes espacées régulièrement ; la dernière (le mois le plus récent) toujours visible. */
	const showLabel = (i: number) => i === labels.length - 1 || (i % every === 0 && labels.length - 1 - i >= every);
	const lastIndex = (values: (number | null)[]) => values.findLastIndex((v) => v !== null);

	function onMove(e: PointerEvent) {
		const rect = (e.currentTarget as SVGRectElement).getBoundingClientRect();
		const i = Math.round((e.clientX - rect.left) / Math.max(step, 1));
		active = Math.min(labels.length - 1, Math.max(0, labels.length > 1 ? i : 0));
	}
	function onKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		const cur = active ?? labels.length - 1;
		active = Math.min(labels.length - 1, Math.max(0, cur + (e.key === 'ArrowRight' ? 1 : -1)));
	}
</script>

<div class="relative" bind:clientWidth={width}>
	{#if series.length > 1}
		<ul class="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
			{#each series as s (s.name)}
				<li class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded" style="background:{s.color}"></span>{s.name}</li>
			{/each}
		</ul>
	{/if}

	<svg {width} {height} role="img" aria-label={label} class="block overflow-visible">
		{#each ticks as t (t)}
			<line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" stroke-width="1" />
			<text x={pad.left - 8} y={y(t)} dy="0.32em" text-anchor="end" class="fill-slate-500 text-[11px] tabular-nums dark:fill-slate-400">{formatCompact(t)}</text>
		{/each}
		{#each labels as l, i (i)}
			{#if showLabel(i)}
				<text x={x(i)} y={height - 8} text-anchor={i === 0 && labels.length > 1 ? 'start' : i === labels.length - 1 && labels.length > 1 ? 'end' : 'middle'} class="fill-slate-500 text-[11px] dark:fill-slate-400">{l}</text>
			{/if}
		{/each}

		{#if series[0]}<path d={areaPath(series[0].values)} fill={series[0].color} opacity="0.1" />{/if}
		{#each series as s (s.name)}
			<path d={linePath(s.values)} fill="none" stroke={s.color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
			{#if lastIndex(s.values) >= 0}
				<circle cx={x(lastIndex(s.values))} cy={y(s.values[lastIndex(s.values)]!)} r="4" fill={s.color} stroke-width="2" class="stroke-white dark:stroke-slate-900" />
			{/if}
		{/each}

		{#if active !== null}
			<line x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + plotH} stroke="currentColor" stroke-width="1" class="text-slate-400" />
			{#each series as s (s.name)}
				{#if s.values[active] !== null}
					<circle cx={x(active)} cy={y(s.values[active]!)} r="4" fill={s.color} stroke-width="2" class="stroke-white dark:stroke-slate-900" />
				{/if}
			{/each}
		{/if}

		<!-- Zone de survol : tout le graphique ; le repère se cale sur le mois le plus proche -->
		<rect
			x={pad.left - step / 2}
			y={pad.top}
			width={plotW + step}
			height={plotH}
			fill="transparent"
			role="slider"
			tabindex="0"
			aria-label="{label} : flèches gauche et droite pour parcourir les mois"
			aria-valuemin={0}
			aria-valuemax={labels.length - 1}
			aria-valuenow={active ?? labels.length - 1}
			aria-valuetext={active === null ? undefined : `${tooltipLabels[active]} : ${series.map((s) => `${s.name} ${s.values[active!] === null ? 'sans donnée' : formatMoney(s.values[active!]!)}`).join(', ')}`}
			onpointermove={onMove}
			onpointerleave={() => (active = null)}
			onkeydown={onKey}
			onblur={() => (active = null)}
			class="outline-none"
		/>
	</svg>

	{#if active !== null}
		<div
			class="pointer-events-none absolute z-10 min-w-36 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900"
			style="left:{Math.min(Math.max(x(active), 80), width - 80)}px; top:{series.length > 1 ? 28 : 4}px; transform:translateX(-50%)"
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
