<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <AfmTrendAnswer
      :text="answer"
      :note="`측정 ${drawn.length}건의 값으로 낸 STDEV${rows.length > drawn.length ? ` · 포인트별 행이 없는 ${rows.length - drawn.length}건은 뺐습니다` : ''}`"
    >
      <AfmTrendPointPick
        v-if="matrix.points.length"
        :points="matrix.points"
        :point="point"
        @pick="emit('selectPoint', $event)"
      />
    </AfmTrendAnswer>
    <div class="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 px-4 pt-2.5">
      <span class="sk-label">Δ 기준</span>
      <SkChip
        v-for="b in BASELINES"
        :key="b.value"
        size="sm"
        tone="ink"
        :label="b.label"
        :active="baseline === b.value"
        @click="baseline = b.value"
      />
      <span class="mx-1.5 h-4.5 w-px bg-(--sk-border)" />
      <span class="sk-label">미완료 · 무효 행</span>
      <SkChip
        size="sm"
        tone="ink"
        label="포함"
        :active="!validOnly"
        @click="validOnly = false"
      />
      <SkChip
        size="sm"
        tone="ink"
        label="제외"
        :active="validOnly"
        @click="validOnly = true"
      />
      <span class="sk-meta">{{ invalid ? `값이 있는 해당 행 ${invalid}개를 ${validOnly ? '뺐습니다' : '포함했습니다'}` : '해당하는 행이 없습니다' }}</span>
      <span class="ml-auto sk-label">행 순서</span>
      <SkSegmentedToggle
        v-model="order"
        :items="ORDERS"
        label="행 순서"
      />
    </div>
    <p
      v-if="!matrix.points.length"
      class="flex min-h-72 flex-1 items-center justify-center sk-body"
    >
      포인트별 행이 있는 측정이 없습니다.
    </p>
    <div
      v-else
      class="min-h-0 flex-1 overflow-y-auto px-3 pt-1"
    >
      <!-- A row needs 12px to print its number: past what fits, the card scrolls. -->
      <div
        ref="chartEl"
        class="h-full w-full"
        :style="{ minHeight: `${HEAD + FOOT + matrix.points.length * 12}px` }"
      />
    </div>
    <p class="flex shrink-0 flex-wrap items-center gap-x-3.5 gap-y-0.5 px-4 pb-2.5 pt-1 sk-meta">
      <span class="flex items-center gap-2 sk-value-num">
        −{{ fmt2(reach) }}
        <span
          class="h-2 w-28 rounded-(--sk-r-sidebar)"
          :style="{ background: `linear-gradient(90deg, ${SK_SCALE.join(', ')})` }"
        />
        +{{ fmt2(reach) }} nm
      </span>
      <span v-if="recipe">{{ recipe }}만</span>
      <span
        v-if="!matrix.baseline.some(value => value !== null)"
        class="text-(--sk-warn-ink)"
      >{{ baselineLabel }}에 포인트 값이 없어 색을 비웠습니다</span>
      <span>색 = {{ baselineLabel }}과의 차 · 빈칸 = 값이나 기준이 없음</span>
      <span><span :style="{ color: SK_STATE.bad }">▲</span> FAILED · STOPPED</span>
      <span><span :style="{ color: SK_STATE.warn }">▲</span> Valid FALSE</span>
      <span v-if="bySd.some(s => s.unstable)"><span :style="{ color: SK_SCALE[4] }">▬</span> 다른 포인트보다 유독 큰 σ (σ 들의 평균 + 1.5 STDEV 초과)</span>
      <span>가로 한 줄이 진하면 그 포인트만, 세로 한 줄이 진하면 그 측정 전체가 움직인 것입니다</span>
    </p>
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption, SeriesOption } from 'echarts'
import type { PointBaseline, TrendRow } from '~/utils/afmTrend'
import { SK_SCALE, SK_STATE } from '~/utils/chartPalette'

const props = defineProps<{
  // Rows in time order; only those with point values take a column.
  rows: TrendRow[]
  block: string
  column: string
  // Rows with a number that the 포함 · 제외 choice is about.
  invalid: number
  // Set in a mixed group: the one recipe whose points are compared.
  recipe?: string
  selected: string | null
  point: string
  exportName: string
}>()
const emit = defineEmits<{ select: [key: string], selectPoint: [point: string] }>()
const validOnly = defineModel<boolean>('validOnly', { required: true })

const BASELINES: { value: PointBaseline, label: string }[] = [
  { value: 'mean', label: '포인트의 그룹 평균' },
  { value: 'first', label: '첫 측정' },
  { value: 'selected', label: '고른 측정' }
]
const ORDERS = [{ value: 'no', label: '포인트 번호' }, { value: 'sd', label: 'σ 큰 순' }]
const baseline = useState<PointBaseline>('afm-trend:baseline', () => 'mean')
const order = useState<string>('afm-trend:order', () => 'no')

const sk = useChartPalette()
const { surface } = useEchartsTheme()

// The reference is looked up among every measurement, so 첫 측정 is the first one
// even where it has no point values; the columns are those that do.
const matrix = computed(() => pointMatrix(
  props.rows.map(row => ({ key: row.entry.key, points: row.stats?.points ?? new Map<string, number>() })),
  baseline.value,
  props.selected
))
const drawn = computed(() => props.rows.filter(row => row.stats?.points.size))
const columnsOf = computed(() => matrix.value.rows.filter((_, i) => props.rows[i]!.stats?.points.size))
const names = computed(() => pointNames(matrix.value.points))
const nameOf = (point: string) => names.value.get(point)?.no ?? point
const baselineLabel = computed(() => BASELINES.find(b => b.value === matrix.value.baselineUsed)!.label)

const stability = computed(() => pointStability(matrix.value))
const bySd = computed(() => stability.value.flatMap(s => s.sd === null ? [] : [{ ...s, sd: s.sd }]).sort((a, b) => b.sd - a.sd))
const answer = computed(() => {
  const [first, second] = bySd.value
  if (!first) {
    return drawn.value.length > 1
      ? '두 번 이상 잰 포인트가 없어 측정 간 편차를 내지 못합니다'
      : '포인트 값이 있는 측정이 2건 이상이어야 측정 간 편차를 냅니다'
  }
  return `측정마다 가장 많이 흔들린 포인트는 ${nameOf(first.point)} (σ ${fmt2(first.sd)})${second ? `, 다음은 ${nameOf(second.point)} (σ ${fmt2(second.sd)})` : ''}`
})

// Row r of the picture is point `rowsAt[r]` of the matrix.
const rowsAt = computed(() => {
  const index = matrix.value.points.map((_, i) => i)
  return order.value === 'sd' ? index.sort((a, b) => (stability.value[b]!.sd ?? -1) - (stability.value[a]!.sd ?? -1)) : index
})
const issues = computed(() => drawn.value.map(row => pointIssues(row.entry, props.block, props.column, validOnly.value)))
const cells = computed(() => rowsAt.value.flatMap((p, r) => columnsOf.value.map(({ values }, c) => {
  const value = values[p] ?? null
  const base = matrix.value.baseline[p] ?? null
  return { r, c, p, value, delta: value === null || base === null ? null : value - base, issue: issues.value[c]!.get(matrix.value.points[p]!) }
})))
const valued = computed(() => cells.value.filter(cell => cell.delta !== null))
const flagged = computed(() => cells.value.filter(cell => cell.issue))
// The farthest cell ends the scale on both sides, so no colour is clipped.
const reach = computed(() => valued.value.reduce((max, cell) => Math.max(max, Math.abs(cell.delta!)), 0) || 1)

const label = ({ entry }: TrendRow) => `${entry.lot}·${entry.slot}`

// The block above the rows (the measurements' MEAN) and the labels under them.
const HEAD = 92
const FOOT = 40
const LEFT = 76
const RIGHT = 150

const chartOption = computed<EChartsOption>(() => {
  const { points } = matrix.value
  const columns = drawn.value
  const chosen = columns.findIndex(row => row.entry.key === props.selected)
  const row = rowsAt.value.findIndex(p => points[p] === props.point)
  const xData = columns.map((_, i) => String(i))
  const category = { type: 'category' as const, axisTick: { show: false }, axisLine: { show: false } }
  const cellOf = (seriesIndex: number, dataIndex: number) => (seriesIndex === 0 ? valued : flagged).value[dataIndex]
  // A frame around the picked column and row. Drawn over the cells, hit by nothing.
  const frame = {
    type: 'custom',
    silent: true,
    z: 6,
    clip: false,
    tooltip: { show: false },
    data: [...(chosen >= 0 ? [[chosen, 0, 0]] : []), ...(row >= 0 ? [[0, row, 1]] : [])],
    renderItem: (params: { coordSys: { x: number, y: number, width: number, height: number } }, api: { value: (d: number) => number, coord: (v: number[]) => number[], size: (v: number[]) => number[] }) => {
      const { x, y, width, height } = params.coordSys
      const [cx, cy] = api.coord([api.value(0), api.value(1)]) as [number, number]
      const [w, h] = api.size([1, 1]) as [number, number]
      const shape = api.value(2) ? { x, y: cy - h / 2, width, height: h } : { x: cx - w / 2, y, width: w, height }
      return { type: 'rect', shape: { ...shape, r: 3 }, style: { fill: 'none', stroke: sk.value.ink, lineWidth: 2 } }
    }
  } as unknown as SeriesOption
  return {
    grid: [
      { left: LEFT, right: RIGHT, top: HEAD, bottom: FOOT },
      { left: LEFT, right: RIGHT, top: 26, height: HEAD - 38 },
      { right: 52, width: RIGHT - 66, top: HEAD, bottom: FOOT }
    ],
    title: [
      { left: 0, top: 26, padding: 0, text: 'MEAN\n(nm)', textStyle: { ...CHART_LEGEND_LABEL, color: sk.value.ink, fontWeight: 600, lineHeight: 16 } },
      { right: 0, top: HEAD - 22, padding: 0, text: '측정 간 σ (nm)', textStyle: { ...CHART_LEGEND_LABEL, color: sk.value.ink, fontWeight: 600 } }
    ],
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (p: unknown) => {
        const { seriesIndex, dataIndex } = p as { seriesIndex: number, dataIndex: number }
        if (seriesIndex > 1) return ''
        const cell = cellOf(seriesIndex, dataIndex)
        const at = cell && columns[cell.c]
        if (!cell || !at) return ''
        const name = names.value.get(points[cell.p]!)
        return [
          `<b>${escapeHtml(name?.no ?? '')}</b> ${escapeHtml(name?.site ?? '')}`,
          `${shortTime(at.entry.time)} · ${escapeHtml(label(at))}`,
          cell.value === null ? '값 없음' : `${fmt2(cell.value)} nm · Δ ${cell.delta === null ? '– (기준 측정에 값이 없습니다)' : formatSignedNm(cell.delta, 2)}`,
          ...(cell.issue ? [escapeHtml(cell.issue)] : [])
        ].join('<br/>')
      }
    },
    xAxis: [
      {
        ...category,
        data: xData,
        axisLabel: {
          ...CHART_AXIS_LABEL,
          interval: 0,
          hideOverlap: true,
          lineHeight: 15,
          formatter: (_: string, i: number) => columns[i] ? `${columns[i]!.entry.lot}\n${shortTime(columns[i]!.entry.time).slice(0, 5)}` : ''
        }
      },
      { ...category, gridIndex: 1, data: xData, axisLabel: { show: false } },
      { type: 'value', gridIndex: 2, axisLabel: { show: false }, splitLine: { show: false } }
    ],
    yAxis: [
      { ...category, inverse: true, data: rowsAt.value.map(p => nameOf(points[p]!)), axisLabel: { ...CHART_AXIS_LABEL, interval: 0, hideOverlap: true, fontSize: 12 } },
      { type: 'value', gridIndex: 1, scale: true, show: false },
      { ...category, gridIndex: 2, inverse: true, data: rowsAt.value.map(String), axisLabel: { show: false } }
    ],
    visualMap: { show: false, seriesIndex: 0, dimension: 2, min: -reach.value, max: reach.value, inRange: { color: [...SK_SCALE] } },
    series: [
      {
        type: 'heatmap',
        animation: false,
        emphasis: { disabled: true },
        itemStyle: { borderColor: surface.value.surface, borderWidth: 1 },
        data: valued.value.map(cell => [cell.c, cell.r, cell.delta!])
      },
      {
        type: 'scatter',
        animation: false,
        symbol: 'triangle',
        symbolSize: 9,
        emphasis: { disabled: true },
        data: flagged.value.map(cell => ({
          value: [cell.c, cell.r],
          itemStyle: { color: cell.issue === 'Valid FALSE' ? SK_STATE.warn : SK_STATE.bad, borderColor: surface.value.surface, borderWidth: 1 }
        }))
      },
      frame,
      {
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        animation: false,
        silent: true,
        symbol: 'circle',
        lineStyle: { color: sk.value.series, width: 2 },
        label: { show: true, position: 'top', ...CHART_AXIS_LABEL, fontSize: 12, formatter: (p: unknown) => fmt2((p as { value: number | null }).value) },
        labelLayout: { hideOverlap: true },
        data: columns.map((r, i) => ({
          value: r.stats!.MEAN,
          symbolSize: i === chosen ? 11 : 8,
          itemStyle: { color: i === chosen ? sk.value.ink : sk.value.series }
        }))
      },
      {
        type: 'bar',
        xAxisIndex: 2,
        yAxisIndex: 2,
        animation: false,
        silent: true,
        barCategoryGap: '30%',
        label: { show: true, position: 'right', ...CHART_AXIS_LABEL, fontSize: 12, formatter: (p: unknown) => fmt2((p as { value: number | null }).value) },
        data: rowsAt.value.map((p, r) => ({
          value: stability.value[p]!.sd,
          itemStyle: { color: r === row ? sk.value.ink : stability.value[p]!.unstable ? SK_SCALE[4] : sk.value.seriesSoft }
        }))
      }
    ]
  }
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, {
  exportName: props.exportName,
  // Also a click on an empty cell: it is a point and a measurement all the same.
  onGridClick: ({ x, y, gridIndex }) => {
    const key = gridIndex < 2 ? drawn.value[Math.round(x)]?.entry.key : undefined
    const point = gridIndex === 1 ? undefined : matrix.value.points[rowsAt.value[Math.round(y)] ?? -1]
    if (key) emit('select', key)
    if (point) emit('selectPoint', point)
  }
})
</script>
