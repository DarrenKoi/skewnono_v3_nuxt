<template>
  <div
    ref="chartEl"
    class="min-h-0 w-full flex-1 cursor-pointer"
  />
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import { TIP_PARAM_LABEL, TIP_RECENT, tipValue, type TipParam, type TipUnit } from '~/utils/afmTips'
import { SK_SCALE } from '~/utils/chartPalette'

// One value over one tip's measurements, in the order they were made. The band
// is what it is judged against; the dashed box holds the measurements its state
// was read from.
const props = defineProps<{
  unit: TipUnit
  param: TipParam
  // Where the seat was given a new tip (tipReseats).
  reseats: number[]
  selected: string | null
  exportName: string
}>()
const emit = defineEmits<{ select: [key: string] }>()

const sk = useChartPalette()
const OUT = SK_SCALE[4]

const points = computed(() => props.unit.points)
const bars = computed(() => props.param === 'notCompleted')
const isOut = (key: string) => props.unit.outside.get(key)?.includes(props.param) ?? false

const tooltipOf = (i: number) => {
  const point = points.value[i]
  if (!point) return ''
  return [
    `<b>${shortTime(point.time)}</b> · ${escapeHtml(point.recipe)} · ${escapeHtml(point.lot)}`,
    `${TIP_PARAM_LABEL[props.param]} ${tipValue(props.param, point[props.param])}${isOut(point.key) ? ' · 기준 범위 밖' : ''}`
  ].join('<br/>')
}

const chartOption = computed<EChartsOption>(() => {
  const n = points.value.length
  const limits = props.unit.limits[props.param]
  const at = points.value.findIndex(point => point.key === props.selected)
  // A tip in use for a day or two repeats its dates; the time tells them apart.
  const brief = points.value[n - 1]!.time - points.value[0]!.time < 3 * 86_400_000
  // Room for a reading at the very edge of the band to be drawn whole.
  const pad = limits ? (limits.ucl - limits.lcl) * 0.06 || 0.5 : 0
  const fromZero = bars.value || props.param === 'mileage'
  return {
    animation: false,
    grid: { left: 64, right: 20, top: 14, bottom: n > 20 ? 62 : 30 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line' },
      formatter: (p: unknown) => tooltipOf(Math.round(Number((p as { axisValue: number }[])[0]?.axisValue)))
    },
    // A value axis over the order, so the boxes can end between two measurements.
    xAxis: {
      type: 'value',
      min: -0.5,
      max: n - 0.5,
      minInterval: 1,
      axisLabel: {
        ...CHART_AXIS_LABEL,
        hideOverlap: true,
        formatter: (v: number) => points.value[v] ? shortTime(points.value[v].time).slice(0, brief ? undefined : 5) : ''
      },
      axisLine: { onZero: false },
      axisTick: { show: false },
      splitLine: { show: false }
    },
    yAxis: {
      type: 'value',
      scale: !fromZero,
      splitNumber: 4,
      minInterval: bars.value ? 1 : undefined,
      axisLine: { show: false },
      axisTick: { show: false },
      // The ends are the band's, or a reading's, with every decimal they have.
      axisLabel: { ...CHART_AXIS_LABEL, showMinLabel: fromZero, showMaxLabel: !limits, formatter: (v: number) => props.param === 'mileage' && v >= 1000 ? `${v / 1000}k` : String(v) },
      // The band is always whole on screen.
      ...(limits && {
        min: ({ min }: { min: number }) => fromZero ? 0 : Math.min(min, limits.lcl) - pad,
        max: ({ max }: { max: number }) => Math.max(max, limits.ucl) + pad
      })
    },
    dataZoom: n > 20
      ? [{ type: 'inside', filterMode: 'none' }, { type: 'slider', filterMode: 'none', height: 18, bottom: 8, showDetail: false }]
      : [],
    series: [{
      type: bars.value ? 'bar' : 'line',
      data: points.value.map((point, i) => ({
        value: [i, point[props.param]],
        symbolSize: isOut(point.key) || point.key === props.selected ? 11 : 7,
        itemStyle: {
          color: isOut(point.key) ? OUT : sk.value.series,
          ...(point.key === props.selected && { borderColor: sk.value.ink, borderWidth: 2.5 })
        }
      })),
      barMaxWidth: 14,
      symbol: 'circle',
      showAllSymbol: true,
      lineStyle: { color: sk.value.series, width: 1.5, opacity: 0.6 },
      // The pick (a bar of 0 has nothing to outline), a range with no width, and
      // where the seat was given a new tip.
      markLine: {
        silent: true,
        symbol: 'none',
        label: { show: false },
        data: [
          ...(at >= 0 ? [{ xAxis: at, lineStyle: { type: 'solid', color: sk.value.ink, width: 1, opacity: 0.55 } }] : []),
          ...(limits && limits.ucl === limits.lcl ? [{ yAxis: limits.ucl, lineStyle: { type: 'dashed', color: sk.value.ink, width: 1, opacity: 0.6 } }] : []),
          ...props.reseats.map(from => ({ xAxis: from - 0.5, lineStyle: { type: 'solid', color: sk.value.muted, width: 2 } }))
        ]
      },
      markArea: {
        silent: true,
        data: [
          ...(limits ? [[{ yAxis: limits.lcl, itemStyle: { color: sk.value.ink, opacity: 0.07 } }, { yAxis: limits.ucl }]] : []),
          [
            { xAxis: Math.max(n - TIP_RECENT, 0) - 0.5, itemStyle: { color: 'transparent', borderColor: sk.value.ink, borderWidth: 1, borderType: 'dashed', opacity: 0.6 } },
            { xAxis: n - 0.5 }
          ]
        ]
      }
    }]
  } as EChartsOption
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, {
  exportName: props.exportName,
  onGridClick: ({ x }) => {
    const key = points.value[Math.round(x)]?.key
    if (key) emit('select', key)
  }
})
</script>
