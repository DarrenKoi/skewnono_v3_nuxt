<template>
  <div
    ref="chartEl"
    class="h-[136px] w-full"
  />
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import type { AfmProfileMeta } from '~/composables/useAfmDetailApi'
import type { ProfileSection } from '~/utils/afmDetail'

// Height along the dashed line of the map above.
const props = defineProps<{
  section: ProfileSection
  meta?: AfmProfileMeta | null
  exportName?: string
}>()

const chartOption = computed<EChartsOption>(() => {
  const xName = axisTitle('X', props.meta?.x_unit)
  const zName = axisTitle('Z', props.meta?.z_unit)
  return {
    grid: { left: 56, right: 12, top: 8, bottom: 38 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (params: unknown) => {
        const value = (params as { value: [number, number] }[])[0]?.value
        return value ? `${xName}: ${value[0].toFixed(2)}<br/>${zName}: ${formatZ(value[1], props.meta?.z_unit)}` : ''
      }
    },
    xAxis: { type: 'value', min: 'dataMin', max: 'dataMax', axisLabel: { ...CHART_AXIS_LABEL, hideOverlap: true, showMaxLabel: false }, name: xName, nameLocation: 'middle', nameGap: 22, nameTextStyle: CHART_LEGEND_LABEL },
    yAxis: { type: 'value', scale: true, splitNumber: 3, axisLabel: CHART_AXIS_LABEL, name: zName, nameLocation: 'middle', nameGap: 40, nameTextStyle: CHART_LEGEND_LABEL },
    series: [{ type: 'line', showSymbol: false, sampling: 'lttb', data: props.section.data }]
  }
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, { exportName: props.exportName })
</script>
