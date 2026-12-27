<template>
  <div
    class="relative min-h-0 w-full flex-1 cursor-pointer"
    @click="pickAt"
  >
    <div
      ref="chartEl"
      class="size-full"
    />
    <!-- The selected day, as one band down every lane. In the DOM, not in the
         option: picking a day must not rebuild the chart. -->
    <div
      v-if="band"
      class="pointer-events-none absolute rounded-(--sk-r-sidebar) bg-(--sk-ink) opacity-[0.09]"
      :style="band"
    />
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import type { HourGrid, UsageDay, UsageShare } from '~/utils/afmUsage'
import { SK_SEQ, SK_STATE } from '~/utils/chartPalette'

// Four readings of the same days on one x axis, so a day is read straight down:
// how many measurements, the share of them with not-completed and with invalid
// rows, and the hours they started. A click anywhere in a column picks its day.
const props = defineProps<{
  days: string[]
  daily: UsageDay[]
  hours: HourGrid
  selected: string | null
  exportName: string
}>()
const emit = defineEmits<{ select: [day: string] }>()

const sk = useChartPalette()
const { surface } = useEchartsTheme()

const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
// Pinned, so ECharts cannot move a lane out from under the band.
const SIDES = { left: 56, right: 8, outerBoundsMode: 'none' as const }
const BOTTOM = 28
const LANES = [
  { title: '측정 건수', at: 0, top: '5%', height: '27%' },
  { title: '미완료율 %', at: 35, top: '40%', height: '8%' },
  { title: '무효율 %', at: 51, top: '56%', height: '8%' },
  { title: '시작 시각', at: 67, top: '72%', bottom: BOTTOM }
]
const band = computed(() => dayBand(props.days, props.selected, { ...SIDES, top: 22, bottom: BOTTOM }))

const percent = ({ hit, known }: UsageShare) => known ? 100 * hit / known : null
const shareText = (name: string, { hit, known }: UsageShare) =>
  `${name} ${known ? `${hit} / ${known}건 (${(100 * hit / known).toFixed(1)}%)` : '기록 없음'}`

const tooltipOf = (i: number) => {
  const day = props.daily[i]
  if (!day) return ''
  const starts = props.hours.cells.filter(([at]) => at === i).sort((a, b) => a[1] - b[1])
  const noStart = day.count - starts.reduce((sum, [,, count]) => sum + count, 0)
  return [
    `<b>${dayLabel(props.days[i]!)}</b> · 측정 ${day.count}건`,
    ...(day.count
      ? [
          shareText('미완료 있는 측정', day.notCompleted),
          shareText('무효 있는 측정', day.invalid),
          `시작 ${[...starts.map(([, hour, count]) => `${HOURS[hour]}시 ${count}건`), ...(noStart ? [`시각 없음 ${noStart}건`] : [])].join(', ')}`
        ]
      : [])
  ].join('<br/>')
}

const chartOption = computed<EChartsOption>(() => {
  // Room for a number over each bar.
  const roomy = props.days.length <= 31
  const all = LANES.map((_, i) => i)
  const share = (key: 'notCompleted' | 'invalid', at: number, color: string) => ({
    type: 'bar' as const,
    xAxisIndex: at,
    yAxisIndex: at,
    itemStyle: { color, borderRadius: [2, 2, 0, 0] },
    data: props.daily.map((day) => {
      const value = percent(day[key])
      // A day that measured and recorded nothing here is not a day at 0%, and
      // says so in as much room as it has.
      return value === null && day.count
        ? { value: 0, label: { show: true, position: 'top' as const, formatter: roomy ? '미기록' : '–', color: sk.value.muted, fontSize: 12 } }
        : { value: value ?? '-' }
    })
  })
  return {
    animation: false,
    title: LANES.map(lane => ({ text: lane.title, left: 0, top: `${lane.at}%`, padding: 0, textStyle: { fontSize: 13, fontWeight: 600 as const, color: sk.value.ink } })),
    grid: LANES.map(({ top, height, bottom }) => ({ ...SIDES, top, height, bottom })),
    axisPointer: { link: [{ xAxisIndex: 'all' as const }] },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (list: unknown) => tooltipOf((list as { dataIndex: number, axisValue: string }[]).map(p => props.days.indexOf(p.axisValue))[0] ?? -1)
    },
    xAxis: all.map(i => ({
      type: 'category' as const,
      gridIndex: i,
      data: props.days,
      axisLabel: { ...CHART_AXIS_LABEL, show: i === all.length - 1, formatter: (day: string) => day.slice(5).replace('-', '/'), hideOverlap: true },
      axisTick: { show: false },
      axisLine: { show: i < all.length - 1 },
      splitLine: { show: false },
      splitArea: { show: false }
    })),
    yAxis: [
      { type: 'value', gridIndex: 0, minInterval: 1, splitNumber: 4, axisLabel: CHART_AXIS_LABEL },
      ...[1, 2].map(i => ({ type: 'value' as const, gridIndex: i, min: 0, max: 100, interval: 50, axisLabel: CHART_AXIS_LABEL })),
      // 00 at the top, so the day reads downwards.
      {
        type: 'category', gridIndex: 3, data: HOURS, inverse: true,
        axisLabel: { ...CHART_AXIS_LABEL, interval: (i: number) => i % 6 === 0 },
        axisTick: { show: false }, axisLine: { show: false }, splitArea: { show: false }, splitLine: { show: false }
      }
    ],
    visualMap: { show: false, seriesIndex: 3, min: 1, max: Math.max(props.hours.max, 2), inRange: { color: [...SK_SEQ] } },
    series: [
      {
        type: 'bar',
        itemStyle: { color: sk.value.series, borderRadius: [3, 3, 0, 0] },
        label: { show: roomy, position: 'top', formatter: ({ value }: { value: unknown }) => value ? String(value) : '', color: sk.value.ink, ...CHART_AXIS_LABEL },
        data: props.daily.map(day => day.count)
      },
      share('notCompleted', 1, SK_STATE.bad),
      share('invalid', 2, SK_STATE.warn),
      { type: 'heatmap', xAxisIndex: 3, yAxisIndex: 3, data: props.hours.cells, itemStyle: { borderColor: surface.value.surface, borderWidth: 1 } }
    ]
  } as EChartsOption
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, { exportName: props.exportName })

// From the pointer's place across the plot, not from a lane: between two lanes
// and down on the dates it is still the same day's column.
const pickAt = (event: MouseEvent) => {
  // The chart's own download button.
  if ((event.target as HTMLElement).closest('button')) return
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const share = (event.clientX - box.left - SIDES.left) / (box.width - SIDES.left - SIDES.right)
  const day = props.days[Math.floor(share * props.days.length)]
  if (day) emit('select', day)
}
</script>
