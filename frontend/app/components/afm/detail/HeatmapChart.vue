<template>
  <div class="relative">
    <div
      ref="chartEl"
      class="size-full"
    />
    <!-- Drawn over the chart, not in it: moving the line must not repaint a
         512 × 64 map. -->
    <span
      v-if="cutTop"
      aria-hidden="true"
      class="pointer-events-none absolute border-t-2 border-dashed border-(--sk-ink)"
      :style="{ left: `${MAP_GRID.left}px`, right: `${MAP_GRID.right}px`, top: cutTop }"
    />
  </div>
</template>

<script setup lang="ts">
// The scan of ONE point: the height the tip read over that point's own X/Y
// window. Not a map of the wafer — that layout is detail/SiteGrid.vue.
import type { EChartsOption } from 'echarts'
import type { AfmMeasuredPoint, AfmProfileMeta } from '~/composables/useAfmDetailApi'
import type { ProfileGrid } from '~/utils/afmHeatmap'

const props = defineProps<{
  // The samples to draw, outliers already left out.
  kept: AfmMeasuredPoint[]
  // The lattice of the unfiltered scan, so removing outliers leaves holes rather
  // than reshaping the map; null where the samples form none.
  grid: ProfileGrid | null
  isLine: boolean
  meta?: AfmProfileMeta | null
  // The Y the section below is read at.
  cut?: number | null
  exportName?: string
}>()
const emit = defineEmits<{ cut: [y: number] }>()

const stats = computed(() => heatmapStats(props.kept))

// Tight, for a 450px card. The right margin holds the colour bar and its handle
// labels, which sit beside it.
const MAP_GRID = { left: 56, right: 74, top: 8, bottom: 38 }

const axisName = (name: string, gap: number) => ({
  name,
  nameLocation: 'middle' as const,
  nameGap: gap,
  nameTextStyle: CHART_LEGEND_LABEL
})
// A file in nm or pm labels its lateral axis in five- and six-digit numbers.
const tickLabel = { ...CHART_AXIS_LABEL, hideOverlap: true }
const xName = computed(() => axisTitle('X', props.meta?.x_unit))
const yName = computed(() => axisTitle('Y', props.meta?.y_unit))
const zName = computed(() => axisTitle('Z', props.meta?.z_unit))

// The line's axis trigger hands over one entry per series, the map's item trigger a single one.
const formatTooltip = (params: unknown) => {
  const value = ((Array.isArray(params) ? params[0] : params) as { value?: unknown } | undefined)?.value
  if (!Array.isArray(value) || !value.every(v => typeof v === 'number')) return ''
  const names = value.length === 2 ? [xName.value, zName.value] : [xName.value, yName.value, zName.value]
  // Z is the last entry; X and Y are positions and keep two decimals.
  return value.map((v, i) => `${names[i]}: ${i === value.length - 1 ? formatZ(v, props.meta?.z_unit) : v.toFixed(2)}`).join('<br/>')
}

const lineOption = computed<EChartsOption>(() => ({
  grid: { ...MAP_GRID, right: 12 },
  // Axis-triggered: with no symbols drawn there is no item under the cursor to hit.
  tooltip: { trigger: 'axis', formatter: formatTooltip },
  xAxis: { type: 'value', scale: true, axisLabel: tickLabel, ...axisName(xName.value, 22) },
  yAxis: { type: 'value', scale: true, axisLabel: CHART_AXIS_LABEL, ...axisName(zName.value, 40) },
  series: [{
    type: 'line',
    // A single sample has no segment to draw, so it alone gets a symbol.
    showSymbol: props.kept.length === 1,
    // A line can hold 16384 samples; lttb keeps its shape at the canvas's width.
    sampling: 'lttb',
    data: props.kept.map(p => [p.x, p.z])
  }]
}))

const visualMap = computed(() => {
  const min = stats.value.count ? stats.value.min : 0
  const max = stats.value.count ? stats.value.max : 1
  const label = scaleFormatter(min, max)
  return {
    min,
    max,
    calculable: true,
    itemWidth: 12,
    itemHeight: 90,
    // ECharts' own handle label is an integer: a ±0.3 range printed "-0" / "0".
    formatter: (v: unknown) => label(Number(v)),
    orient: 'vertical' as const,
    right: 0,
    top: 'center',
    inRange: { color: [...SK_SCALE] },
    textStyle: CHART_LEGEND_LABEL
  }
})
// A category tick is a sample's own position, not a round number, so it is trimmed to read.
const cellLabel = { ...tickLabel, formatter: (value: string) => String(Number(Number(value).toFixed(2))) }

// A grid of any density fills the plot: category bands are sized by the chart, so a
// 512 x 64 scan and a 16 x 16 one both come out as touching cells, at any card width.
const cellOption = (xs: number[], ys: number[]): EChartsOption => {
  const xIndex = new Map(xs.map((x, i) => [x, i]))
  const yIndex = new Map(ys.map((y, i) => [y, i]))
  return {
    grid: MAP_GRID,
    tooltip: {
      formatter: (params: unknown) => {
        const value = (params as { value?: number[] }).value
        if (!value) return ''
        const [ix, iy, z] = value as [number, number, number]
        return [`${xName.value}: ${xs[ix]!.toFixed(2)}`, `${yName.value}: ${ys[iy]!.toFixed(2)}`, `${zName.value}: ${formatZ(z, props.meta?.z_unit)}`]
          .join('<br/>')
      }
    },
    xAxis: { type: 'category', data: xs.map(String), axisLabel: cellLabel, ...axisName(xName.value, 22) },
    yAxis: { type: 'category', data: ys.map(String), axisLabel: cellLabel, ...axisName(yName.value, 40) },
    visualMap: visualMap.value,
    series: [{
      type: 'heatmap',
      animation: false,
      // Painted in one go: left progressive, a dense scan fills in over a second or two
      // and a screenshot or export taken meanwhile catches half a map.
      progressive: 0,
      data: props.kept.map(p => [xIndex.get(p.x)!, yIndex.get(p.y)!, p.z])
    }]
  }
}

// Samples that form no lattice have no cell to fill, so they stay dots at their positions.
const dotOption = computed<EChartsOption>(() => ({
  grid: MAP_GRID,
  tooltip: {
    formatter: formatTooltip
  },
  xAxis: { type: 'value', scale: true, axisLabel: tickLabel, ...axisName(xName.value, 22) },
  yAxis: { type: 'value', scale: true, axisLabel: CHART_AXIS_LABEL, ...axisName(yName.value, 40) },
  visualMap: visualMap.value,
  series: [{
    type: 'scatter',
    symbolSize: 8,
    data: props.kept.map(p => [p.x, p.y, p.z])
  }]
}))

const mapOption = computed<EChartsOption>(() =>
  props.grid ? cellOption(props.grid.xs, props.grid.ys) : dotOption.value
)

const chartOption = computed(() => props.isLine ? lineOption.value : mapOption.value)

// The middle of the cut's row, from the plot's top: the chart's own category bands.
const cutTop = computed(() => {
  const ys = props.grid?.ys
  if (props.isLine || !ys || props.cut == null) return ''
  const row = ys.indexOf(props.cut)
  if (row < 0) return ''
  const down = 1 - (row + 0.5) / ys.length
  return `calc(${MAP_GRID.top}px + (100% - ${MAP_GRID.top + MAP_GRID.bottom}px) * ${down})`
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, {
  exportName: props.exportName,
  onGridClick: ({ y }) => {
    const at = !props.isLine && props.grid?.ys[Math.round(y)]
    if (typeof at === 'number') emit('cut', at)
  }
})
</script>
