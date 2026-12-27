<template>
  <div class="px-3 pb-2.5 pt-3">
    <div
      ref="chartEl"
      class="h-[clamp(170px,28vh,290px)] w-full"
    />
    <p class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 whitespace-nowrap sk-value-num">
      <template v-if="grid.min !== null">
        {{ scaleLabel(domain[0]) }}
        <span
          class="h-2 w-20 rounded-(--sk-r-sidebar)"
          :style="{ background: `linear-gradient(90deg, ${SK_SCALE.join(', ')})` }"
        />
        {{ scaleLabel(domain[1]) }} nm
      </template>
      <template v-else>
        유효한 값이 없습니다
      </template>
      <span
        v-for="mark in marks"
        :key="mark.label"
        class="flex items-center gap-0.5 sk-meta"
      >
        <span :style="{ color: mark.color }">▲</span>{{ mark.label }}
      </span>
    </p>
    <p class="mt-1 sk-meta">
      Site X · Y 인덱스의 배열이며 웨이퍼 형상이 아닙니다. Site Y 가 큰 쪽이 위입니다.
      <template v-if="shared">
        한 Site 에 포인트가 여럿이면 유효한 값의 평균으로 칠합니다.
      </template>
    </p>
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import type { AfmDetailRow } from '~/composables/useAfmDetailApi'
import type { SiteCell } from '~/utils/afmSiteGrid'
import type { PointName } from '~/utils/afmDetail'
import { SK_SCALE, SK_SCALE_INK } from '~/utils/chartPalette'

const props = defineProps<{
  // One row per point: the picked block and lap.
  rows: AfmDetailRow[]
  column: string
  names: Map<string, PointName>
  selected: string
  // The rows hold a change from another measurement: signed, and coloured from 0.
  delta?: boolean
  exportName: string
}>()
const emit = defineEmits<{ select: [point: string] }>()

const sk = useChartPalette()

const grid = computed(() => siteGrid(props.rows, props.column))
// One formatter for both ends, so a narrow range never prints the same text twice.
// A change is coloured from 0, the same reach on both sides.
const domain = computed((): [number, number] => {
  const { min, max } = grid.value
  if (min === null || max === null) return [0, 1]
  const reach = Math.max(Math.abs(min), Math.abs(max)) || 1
  return props.delta ? [-reach, reach] : [min, max]
})
const scaleLabel = computed(() => scaleFormatter(...domain.value))
const cellText = (value: number) => props.delta ? formatSignedNm(value, 1) : value.toFixed(1)
const shared = computed(() => grid.value.cells.some(cell => cell.points.length > 1))
// Seven to a side is what a 40px cell can print a number and a value in.
const labelled = computed(() => grid.value.xs.length <= 7 && grid.value.ys.length <= 7)

// A reading that is not a value is marked, never drawn as a low one. The
// colour repeats the state, which the tooltip and the points table spell out.
// Only the marks the grid has are explained.
const marks = computed(() => [
  { label: 'FAILED', color: SK_STATE.bad },
  { label: 'STOPPED', color: SK_STATE.warn },
  { label: '무효 · 값 없음', color: sk.value.muted }
].filter(mark => marked.value.some(cell => markColor(cell) === mark.color)))
const markColor = (cell: SiteCell) =>
  cell.state === 'FAILED' ? SK_STATE.bad : cell.state === 'STOPPED' ? SK_STATE.warn : sk.value.muted

// Series 0 holds the cells with a value, series 1 the ones with a marked point.
// The open Site is drawn last, or its neighbours paint over its ring.
const ordered = computed(() => [...grid.value.cells].sort((a, b) =>
  Number(a.points.includes(props.selected)) - Number(b.points.includes(props.selected))))
const valued = computed(() => ordered.value.filter(cell => cell.value !== null))
const marked = computed(() => ordered.value.filter(cell => cell.invalid > 0))
const cellAt = (seriesIndex: number, dataIndex: number) =>
  (seriesIndex === 0 ? valued.value : marked.value)[dataIndex]

const tooltipOf = (cell: SiteCell) => [
  `Site X ${cell.x} · Site Y ${cell.y}`,
  `포인트 ${escapeHtml(cell.points.map(point => props.names.get(point)?.no ?? point).join(', '))}`,
  `${props.delta ? 'Δ ' : ''}${escapeHtml(props.column)}: ${cell.value === null ? '유효한 값 없음' : props.delta ? formatSignedNm(cell.value, 2) : fmt2(cell.value)}${cell.valued > 1 ? ` (${cell.valued}개 평균)` : ''}`,
  ...(cell.invalid ? [`값으로 쓰지 않은 포인트 ${cell.invalid}개 · ${escapeHtml(cell.state ?? 'State 없음')}`] : [])
].join('<br/>')

// The Site number the tool writes; `×n` where it holds several points.
const siteNo = (cell: SiteCell) => {
  const no = (props.names.get(cell.points[0]!)?.no ?? '').split('-')[0]!
  return cell.points.length > 1 ? `${no}×${cell.points.length}` : no
}

const chartOption = computed<EChartsOption>(() => {
  const { xs, ys } = grid.value
  const at = (cell: SiteCell) => [cell.x - xs[0]!, cell.y - ys[0]!]
  const ring = (cell: SiteCell) => cell.points.includes(props.selected)
    ? { borderColor: sk.value.ink, borderWidth: 3 }
    : { borderColor: sk.value.sand, borderWidth: 1 }
  const axis = (values: number[]) => ({
    type: 'category' as const,
    data: values.map(String),
    axisLabel: CHART_AXIS_LABEL,
    axisTick: { show: false },
    axisLine: { show: false },
    splitLine: { show: true }
  })
  const cellOf = (list: SiteCell[], p: unknown) => list[(p as { dataIndex: number }).dataIndex]!
  return {
    grid: { left: 26, right: 4, top: 4, bottom: 24 },
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (p: unknown) => {
        const { seriesIndex, dataIndex } = p as { seriesIndex: number, dataIndex: number }
        const cell = cellAt(seriesIndex, dataIndex)
        return cell ? tooltipOf(cell) : ''
      }
    },
    xAxis: axis(xs),
    yAxis: axis(ys),
    visualMap: {
      show: false,
      seriesIndex: 0,
      dimension: 2,
      min: domain.value[0],
      max: domain.value[1],
      inRange: { color: [...SK_SCALE] }
    },
    series: [
      {
        type: 'heatmap',
        animation: false,
        emphasis: { disabled: true },
        label: {
          show: labelled.value,
          ...CHART_AXIS_LABEL,
          color: SK_SCALE_INK,
          fontSize: 12,
          lineHeight: 15,
          rich: { v: { fontWeight: 700, fontSize: 12, lineHeight: 15 } },
          formatter: (p: unknown) => {
            const cell = cellOf(valued.value, p)
            return `${siteNo(cell)}\n{v|${cellText(cell.value!)}}`
          }
        },
        data: valued.value.map(cell => ({
          value: [...at(cell), cell.value!],
          itemStyle: ring(cell)
        }))
      },
      {
        type: 'scatter',
        animation: false,
        symbol: 'triangle',
        emphasis: { disabled: true },
        data: marked.value.map(cell => ({
          value: at(cell),
          // Small on a coloured cell, where it marks only some of the Site's points.
          symbolSize: cell.value === null ? 12 : 8,
          // Under the two printed lines, or beside nothing.
          symbolOffset: [0, !labelled.value ? 0 : cell.value === null ? 6 : 19],
          itemStyle: { color: markColor(cell), ...(cell.points.includes(props.selected) ? { borderColor: sk.value.ink, borderWidth: 2 } : {}) },
          label: {
            show: labelled.value && cell.value === null,
            ...CHART_AXIS_LABEL,
            position: 'top',
            distance: 3,
            fontSize: 12,
            fontWeight: cell.points.includes(props.selected) ? 700 : 500,
            formatter: siteNo(cell)
          }
        }))
      }
    ]
  }
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, {
  exportName: props.exportName,
  // A click picks the Site's next point, so every point of a shared Site is reachable.
  onDataIndex: (dataIndex, seriesIndex) => {
    const points = cellAt(seriesIndex, dataIndex)?.points
    if (points) emit('select', points[(points.indexOf(props.selected) + 1) % points.length]!)
  }
})
</script>
