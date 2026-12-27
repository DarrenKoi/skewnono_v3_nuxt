<template>
  <AfmCard
    icon="i-lucide-scatter-chart"
    title="전체 포인트 값"
    fill
    flush
  >
    <template #actions>
      <div class="flex items-center gap-2">
        <SkSegmentedToggle
          v-if="summary.length"
          v-model="mode"
          :items="MODES"
          label="값 보기"
        />
        <UButton
          v-if="data.length"
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-table"
          label="표로 보기"
          @click="emit('table')"
        />
      </div>
    </template>
    <AfmDetailSummaryScatterChart
      v-if="mode === 'blocks' && summary.length"
      class="min-h-0 flex-1 overflow-y-auto p-3"
      :summary="summary"
      :point="names.get(selected)?.no ?? selected"
      :blocks="pointBlocks"
      :export-name="`${exportName}-summary-scatter`"
    />
    <p
      v-else-if="!values.length"
      class="flex flex-1 items-center justify-center px-4 py-6 sk-body"
    >
      표시할 측정값이 없습니다.
    </p>
    <template v-else>
      <div
        ref="chartEl"
        class="min-h-[130px] w-full flex-1"
      />
      <p class="flex shrink-0 flex-wrap gap-x-3 px-4 pb-2 sk-meta">
        <span><b class="sk-value">{{ columnLabel(column) }}</b> (nm)</span>
        <span
          v-for="mark in marks"
          :key="mark.label"
        ><span :style="{ color: mark.color }">▲</span> {{ mark.label }}</span>
        <span v-if="stats.MEAN !== null && stats.STDEV !== null">띠 = MEAN ± 1 STDEV</span>
        <span v-if="unread">값이 없는 포인트 {{ unread }}개는 맨 아래 줄에 놓았습니다</span>
      </p>
    </template>
  </AfmCard>
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import type { AfmDetailRow, AfmSummaryItem, AfmSummaryRow } from '~/composables/useAfmDetailApi'
import type { PointName, PointReading } from '~/utils/afmDetail'

// Every point's value of the picked column in point order, so the open point is
// read against the rest. A reading that is not valid is a mark, never a dot.
const props = defineProps<{
  readings: PointReading[]
  names: Map<string, PointName>
  column: string
  stats: Record<AfmSummaryItem, number | null>
  data: AfmDetailRow[]
  summary: AfmSummaryRow[]
  // 0 is each point's last lap.
  lap: number
  selected: string
  exportName: string
}>()
const emit = defineEmits<{ select: [point: string], table: [] }>()

const MODES = [{ value: 'points', label: '포인트별' }, { value: 'blocks', label: '블록별 요약' }]
const mode = ref('points')
// The point's reading in every block, at the lap that is being read.
const pointBlocks = computed(() => [...blockRows(props.data, props.summary)].flatMap(([name, rows]) =>
  lapRows(rows.filter(row => row.measurement_point === props.selected), props.lap).map(row => ({ name, row }))))

const sk = useChartPalette()
const values = computed(() => props.readings.flatMap(({ value }) => value === null ? [] : [value]))
const unread = computed(() => props.readings.length - values.value.length)

const colorOf = ({ issue }: PointReading) =>
  !issue ? sk.value.series : issue === 'FAILED' ? SK_STATE.bad : SK_STATE.warn
const marks = computed(() => [...new Set(props.readings.flatMap(({ issue }) => issue ? [issue] : []))]
  .map(label => ({ label, color: label === 'FAILED' ? SK_STATE.bad : SK_STATE.warn })))

const chartOption = computed<EChartsOption>(() => {
  const { MEAN, STDEV } = props.stats
  const band = MEAN !== null && STDEV !== null ? [MEAN - STDEV, MEAN + STDEV] : []
  const lo = Math.min(...values.value, ...band)
  const hi = Math.max(...values.value, ...band)
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.08
  // Points without a value sit on a lane under the scale, not at a low value.
  const lane = lo - pad * 3
  const label = scaleFormatter(lo, hi)
  const names = props.readings.map(({ point }) => props.names.get(point)?.no ?? point)
  return {
    grid: { left: 52, right: 12, top: 10, bottom: 24 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const i = (params as { dataIndex: number }[])[0]?.dataIndex
        const reading = i === undefined ? undefined : props.readings[i]
        if (!reading) return ''
        return [
          `<b>${escapeHtml(names[i!]!)}</b> ${escapeHtml(props.names.get(reading.point)?.site ?? '')}`,
          reading.value === null ? '값 없음' : `${escapeHtml(columnLabel(props.column))}: ${fmt2(reading.value)} nm`,
          reading.delta === null ? '' : `Δ ${formatSignedNm(reading.delta, 2)}`,
          reading.issue ? escapeHtml(reading.issue) : ''
        ].filter(Boolean).join('<br/>')
      }
    },
    xAxis: { type: 'category', data: names, axisLabel: { ...CHART_AXIS_LABEL, hideOverlap: true }, axisTick: { show: false } },
    yAxis: {
      type: 'value',
      min: unread.value ? lane - pad : lo - pad,
      max: hi + pad,
      splitNumber: 4,
      axisLabel: {
        ...CHART_AXIS_LABEL,
        showMinLabel: false,
        showMaxLabel: false,
        formatter: (value: number) => value < lo - pad ? '' : label(value)
      }
    },
    series: [{
      type: 'scatter',
      animation: false,
      data: props.readings.map((reading, i) => {
        const on = reading.point === props.selected
        return {
          value: [i, reading.value ?? lane],
          symbol: reading.issue ? 'triangle' : reading.value === null ? 'emptyCircle' : 'circle',
          symbolSize: on ? 13 : reading.issue ? 10 : 7,
          itemStyle: { color: on && !reading.issue ? sk.value.ink : colorOf(reading), ...(on ? { borderColor: sk.value.ink, borderWidth: 2 } : {}) }
        }
      }),
      markArea: band.length
        ? { silent: true, itemStyle: { color: sk.value.sand, opacity: 0.6 }, data: [[{ yAxis: band[0] }, { yAxis: band[1] }]] }
        : undefined,
      markLine: MEAN !== null
        ? { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: sk.value.muted, type: 'solid' }, data: [{ yAxis: MEAN }] }
        : undefined
    }]
  }
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, {
  exportName: `${props.exportName}-points`,
  // Anywhere in a point's column picks it: the dots are too small to aim at.
  onGridClick: ({ x }) => {
    const i = nearestIndex(x, props.readings.length)
    if (i !== null) emit('select', props.readings[i]!.point)
  }
})
</script>
