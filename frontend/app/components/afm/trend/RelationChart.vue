<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <AfmTrendAnswer
      :text="answer"
      note="직접 고른 그룹에서 본 관계이며 원인을 뜻하지 않습니다"
    >
      <template v-if="state !== 'empty'">
        <label class="flex items-center gap-1.5">
          <span class="sk-label">X</span>
          <USelect
            v-model="x"
            :items="xItems"
            size="xs"
            class="w-52"
            aria-label="X 항목"
          />
        </label>
        <label class="flex items-center gap-1.5">
          <span class="sk-label">Y</span>
          <USelect
            v-model="y"
            :items="columns.measured"
            size="xs"
            class="w-52"
            aria-label="Y 항목"
          />
        </label>
      </template>
    </AfmTrendAnswer>
    <p
      v-if="state !== 'chart'"
      class="flex min-h-72 flex-1 items-center justify-center sk-body"
    >
      {{ state === 'few' ? `두 값이 모두 있는 행이 ${summary.n}개입니다. ${RELATION_MIN_SAMPLES}개부터 그립니다.` : '이 블록에는 짝지을 숫자 항목이 없습니다.' }}
    </p>
    <div
      v-else
      class="min-h-72 flex-1 px-3 pt-3"
    >
      <div
        ref="chartEl"
        class="h-full w-full"
      />
    </div>
    <p
      v-if="state !== 'empty'"
      class="flex shrink-0 flex-wrap gap-x-3.5 gap-y-0.5 px-4 pb-2.5 pt-1 sk-meta"
    >
      <span>{{ [block, recipe && `${recipe}만`].filter(Boolean).join(' · ') }}</span>
      <!-- The legend names only what is drawn: no chart, or no selected
           measurement among the samples, and its entry is left out. -->
      <template v-if="state === 'chart'">
        <span v-if="relation.samples.some(s => s.key !== selected)">● {{ relation.samples.some(s => s.key === selected) ? '다른 측정' : '측정' }}</span>
        <span
          v-if="relation.samples.some(s => s.key === selected)"
          class="text-(--sk-ink)"
        >● 고른 측정</span>
      </template>
      <span>제외 {{ relation.excluded }}행 (COMPLETED가 아니거나 Valid FALSE)</span>
      <span v-if="relation.unpaired">값 없음 {{ relation.unpaired }}행</span>
      <span v-if="relation.unknownValid">Valid 미상 {{ relation.unknownValid }}행 포함</span>
    </p>
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import { RELATION_MIN_SAMPLES } from '~/utils/afmRelation'
import type { TrendEntry } from '~/utils/afmTrend'

const props = defineProps<{
  // One recipe's measurements: a mixed group is narrowed before it gets here.
  entries: TrendEntry[]
  block: string
  // The page's 측정 항목: what Y starts on and follows.
  column: string
  // Set in a mixed group: the one recipe whose rows are paired.
  recipe?: string
  selected: string | null
  exportName: string
}>()
const emit = defineEmits<{ select: [key: string] }>()

const sk = useChartPalette()

const columns = computed(() => relationColumns(props.entries, props.block))
// What was picked by hand; '' follows the page's 측정 항목. Kept by the page, which
// lets go of it when the group or the 측정 항목 changes.
const pickedX = defineModel<string>('x', { required: true })
const pickedY = defineModel<string>('y', { required: true })
const y = computed({
  get: () => {
    const { measured } = columns.value
    return [pickedY.value, props.column].find(c => measured.includes(c)) ?? measured[0] ?? ''
  },
  set: (value) => {
    pickedY.value = value
  }
})
// Never the column on Y: a column against itself is always r = 1.
const xItems = computed(() => [...columns.value.measured.filter(c => c !== y.value), ...columns.value.usage])
const x = computed({
  get: () => xItems.value.includes(pickedX.value) ? pickedX.value : xItems.value[0] ?? '',
  set: (value) => {
    pickedX.value = value
  }
})

const relation = computed(() => relationSamples(props.entries, props.block, x.value, y.value))
const summary = computed(() => relationSummary(relation.value.samples))
const state = computed(() => relationState(x.value, y.value, summary.value.n))
const answer = computed(() => {
  if (state.value === 'empty') return '이 블록에서는 두 항목을 짝지을 수 없습니다'
  const pair = `${columnLabel(x.value)} 와 ${columnLabel(y.value)}`
  if (state.value === 'few') return `${pair} 를 함께 가진 행이 ${summary.value.n}개뿐입니다`
  return summary.value.r === null
    ? `${pair}: 한 축의 값이 모두 같아 상관계수를 낼 수 없습니다 (n = ${summary.value.n})`
    : `${pair} 의 상관계수 r = ${summary.value.r.toFixed(2)} (n = ${summary.value.n})`
})
// The selected measurement's samples last, so they are drawn over the rest.
const drawn = computed(() => {
  const { samples } = relation.value
  return [...samples.filter(s => s.key !== props.selected), ...samples.filter(s => s.key === props.selected)]
})
const entryOf = computed(() => new Map(props.entries.map(entry => [entry.key, entry])))

const chartOption = computed<EChartsOption>(() => {
  const axis = (name: string) => ({
    type: 'value' as const,
    scale: true,
    name,
    nameLocation: 'middle' as const,
    nameTextStyle: CHART_LEGEND_LABEL,
    axisLabel: CHART_AXIS_LABEL
  })
  return {
    grid: { left: 72, right: 24, top: 16, bottom: 48 },
    tooltip: {
      trigger: 'item',
      formatter: (p: unknown) => {
        const sample = drawn.value[(p as { dataIndex: number }).dataIndex]
        const entry = sample && entryOf.value.get(sample.key)
        if (!sample || !entry) return ''
        return [
          `<b>${escapeHtml(`${entry.lot}·${entry.slot}`)}</b> ${shortTime(entry.time)}`,
          `포인트 ${escapeHtml(sample.point)}`,
          `${escapeHtml(x.value)}: ${fmt2(sample.x)}`,
          `${escapeHtml(y.value)}: ${fmt2(sample.y)}`
        ].join('<br/>')
      }
    },
    // Raw column names: Mileage's unit is not confirmed, so none is added.
    xAxis: { ...axis(x.value), nameGap: 30 },
    yAxis: { ...axis(y.value), nameGap: 52 },
    series: [{
      type: 'scatter',
      symbolSize: 7,
      emphasis: { focus: 'none' },
      data: drawn.value.map((s) => {
        const on = s.key === props.selected
        return { value: [s.x, s.y], itemStyle: { color: on ? sk.value.ink : sk.value.muted, opacity: on ? 1 : 0.55 } }
      })
    }]
  }
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, {
  exportName: props.exportName,
  onDataIndex: (dataIndex) => {
    const key = drawn.value[dataIndex]?.key
    if (key) emit('select', key)
  }
})
</script>
