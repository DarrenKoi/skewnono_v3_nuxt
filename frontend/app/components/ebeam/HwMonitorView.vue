<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import type { SemListRow } from '~/composables/useSemListApi'
import type { MetaBarStat } from '~/components/ebeam/MetaBar.vue'
import type { HwMonitorPayload, HwMonitorPoint, HwMonitorToolType } from '~/composables/useHardwareApi'
import { SK_STATE } from '~/utils/chartPalette'
import { CHART_AXIS_LABEL, CHART_LEGEND_LABEL } from '~/utils/chartType'
import { escapeHtml } from '~/utils/html'
import { buildHwMonitorSeries, hwMonitorWindow, kstToday, kstWallMs } from '~/utils/hwMonitorChart'

// AMAT H/W 관리: tool → family → param, one trend. One request per pick
// returns the catalog and the picked param's series together, so a page
// load is one call (the 50 req / 5 s budget) and never one per param.
const props = defineProps<{
  fabs: string[]
  toolLabel: string
  toolType: HwMonitorToolType
}>()

const { filterRows } = useSemListApi()
const { data: allRows } = await useSemList()
const { selectedToolId: storeSelectedToolId, setSelectedTool } = useNavigation()
const { fetchHwMonitor } = useHardwareApi()
const route = useRoute()

const deepLinkEqpId = typeof route.query.eqp_id === 'string' ? route.query.eqp_id : ''
const selectedToolId = ref(deepLinkEqpId || storeSelectedToolId.value)
if (storeSelectedToolId.value) setSelectedTool('')

// The mock roster repeats a few eqp_ids; the id is the chip key, so dedupe.
const rows = computed<SemListRow[]>(() => {
  const seen = new Set<string>()
  return filterRows(allRows.value ?? [], props.toolType, props.fabs)
    .filter(row => !seen.has(row.eqp_id) && seen.add(row.eqp_id))
    .sort((a, b) => a.eqp_id.localeCompare(b.eqp_id))
})

watch(rows, (next) => {
  if (!next.some(row => row.eqp_id === selectedToolId.value)) {
    selectedToolId.value = next[0]?.eqp_id ?? ''
  }
}, { immediate: true })

// The backend caps the window at 31 days of 10-minute docs.
const WINDOW_PRESETS = [
  { label: '1일', days: 1 },
  { label: '7일', days: 7 },
  { label: '14일', days: 14 },
  { label: '30일', days: 30 }
]
const windowDays = useState('hw-monitor-days', () => 7)

// What the reader asked for. The payload's family/param is what was SERVED
// (a stale pick falls back to the first), and the pickers show that, so the
// two never need syncing and no second request fires.
const requestedFamily = ref<string | null>(null)
const requestedParam = ref<string | null>(null)

const { data: payload, pending, error } = await useAsyncData<HwMonitorPayload | null>(
  `hw-monitor:${props.toolType}:${props.fabs.join(',')}`,
  () => {
    if (!selectedToolId.value) return Promise.resolve(null)
    // N calendar days ending today in Seoul, inclusive.
    return fetchHwMonitor({
      toolType: props.toolType,
      eqpId: selectedToolId.value,
      family: requestedFamily.value,
      param: requestedParam.value,
      ...hwMonitorWindow(windowDays.value, kstToday())
    })
  },
  { watch: [selectedToolId, requestedFamily, requestedParam, windowDays] }
)

const selectTool = (eqpId: string) => {
  selectedToolId.value = eqpId
}
const selectFamily = (family: string) => {
  requestedFamily.value = family
  requestedParam.value = null
}
const paramModel = computed({
  get: () => payload.value?.param ?? undefined,
  set: (value: string | undefined) => { requestedParam.value = value ?? null }
})

const activeFamily = computed(() =>
  payload.value?.families.find(f => f.family === payload.value?.family) ?? null
)
const paramItems = computed(() =>
  (activeFamily.value?.params ?? []).map(p => ({
    label: p.kind === 'state' ? `${p.name} (상태)` : p.name,
    value: p.name
  }))
)
const paramKind = computed(() =>
  activeFamily.value?.params.find(p => p.name === payload.value?.param)?.kind ?? 'numeric'
)

const metaStats = computed<MetaBarStat[]>(() => [
  { key: 'online', label: '장비 ON', value: rows.value.filter(row => row.available === 'On').length, tone: 'ok' },
  { key: 'total', label: '전체', value: rows.value.length, tone: 'neutral' }
])

// ── chart ── helpers sit above the option computed (useEchart reads it at
// setup). The option depends on data only, never on the cursor.
const sk = useChartPalette()
const chartEl = ref<HTMLDivElement | null>(null)

const formatValue = (value: number) => {
  const abs = Math.abs(value)
  if (abs !== 0 && (abs < 1e-3 || abs >= 1e6)) return value.toExponential(2)
  return Number(value.toPrecision(6)).toLocaleString()
}

const pointsByTime = computed(() => {
  const map = new Map<number, HwMonitorPoint>()
  for (const p of payload.value?.points ?? []) map.set(kstWallMs(p.ts), p)
  return map
})

const tooltip = (params: unknown) => {
  const first = (Array.isArray(params) ? params[0] : params) as { value?: [number, unknown] } | undefined
  const point = first?.value ? pointsByTime.value.get(first.value[0]) : undefined
  if (!point) return ''
  // `last` and `ts` are index text going into HTML: escape them.
  const lines = [`<b>${escapeHtml(point.ts.replace('T', ' ').slice(0, 16))}</b>`]
  if (point.avg !== null) lines.push(`평균: ${formatValue(point.avg)}`)
  if (point.min !== null && point.max !== null) lines.push(`최소 / 최대: ${formatValue(point.min)} / ${formatValue(point.max)}`)
  if (point.last !== null) lines.push(`마지막 값: ${escapeHtml(point.last)}`)
  if (point.changes !== null) lines.push(`변경 횟수: ${point.changes}`)
  lines.push(`로그 줄 수: ${point.n_lines ?? '—'} · 오류 줄 수: ${point.n_bad ?? '—'}`)
  return lines.join('<br/>')
}

const option = computed<EChartsOption>(() => {
  const series = buildHwMonitorSeries(payload.value?.points ?? [])
  const numeric = paramKind.value === 'numeric'
  return {
    // x values are KST wall clocks read as UTC (kstWallMs), so UTC rendering
    // shows them back as KST in any browser timezone.
    useUTC: true,
    tooltip: { trigger: 'axis', formatter: tooltip },
    // `최소` is the invisible band base, so it stays out of the legend.
    legend: { top: 0, textStyle: CHART_LEGEND_LABEL, data: numeric ? ['평균', '최소~최대', '오류 줄 수'] : ['변경 횟수', '오류 줄 수'] },
    grid: { left: 8, right: 8, top: 36, bottom: 40, containLabel: true },
    xAxis: { type: 'time', axisLabel: CHART_AXIS_LABEL },
    yAxis: [
      { type: 'value', scale: true, axisLabel: { ...CHART_AXIS_LABEL, formatter: formatValue } },
      // Counts stay in the bottom quarter so they never cover the trend.
      { type: 'value', minInterval: 1, max: ({ max }) => Math.max(4, max * 4), splitLine: { show: false }, axisLabel: CHART_AXIS_LABEL }
    ],
    dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8 }],
    series: numeric
      ? [
          // min/max band: an invisible `low` plus a filled `width` stacked on
          // it. 'all' so negative rails (e.g. -1500 V) still draw the band.
          { name: '최소', type: 'line', stack: 'band', stackStrategy: 'all', symbol: 'none', lineStyle: { opacity: 0 }, tooltip: { show: false }, legendHoverLink: false, data: series.low, silent: true },
          { name: '최소~최대', type: 'line', stack: 'band', stackStrategy: 'all', symbol: 'none', lineStyle: { opacity: 0 }, areaStyle: { color: sk.value.series, opacity: 0.18 }, itemStyle: { color: sk.value.series }, data: series.width, silent: true },
          { name: '평균', type: 'line', symbol: 'none', itemStyle: { color: sk.value.series }, lineStyle: { color: sk.value.series, width: 1.5 }, data: series.avg },
          { name: '오류 줄 수', type: 'bar', yAxisIndex: 1, barMaxWidth: 4, itemStyle: { color: SK_STATE.bad }, data: series.nBad }
        ]
      : [
          { name: '변경 횟수', type: 'bar', barMaxWidth: 6, itemStyle: { color: sk.value.series }, data: series.changes },
          { name: '오류 줄 수', type: 'bar', yAxisIndex: 1, barMaxWidth: 4, itemStyle: { color: SK_STATE.bad }, data: series.nBad }
        ]
  }
})

useEchart(chartEl, option, { exportName: `hw-monitor-${props.toolType}` })
</script>

<template>
  <div class="min-w-0 w-full space-y-4">
    <EbeamMetaBar
      :eyebrow="`${toolLabel} · ${fabs.join(' + ') || '—'}`"
      title="H/W 관리"
      subtitle="장비의 하드웨어 로그를 10분 단위로 집계한 추세를 확인합니다."
      cadence="10분 주기"
      :stats="metaStats"
    />

    <section class="dashboard-surface rounded-[var(--sk-r-card)] p-4">
      <p class="sk-panel-title">
        장비 선택
      </p>
      <div
        v-if="rows.length"
        role="group"
        aria-label="장비 선택"
        class="mt-3 flex max-h-[9.5rem] flex-wrap gap-1.5 overflow-y-auto"
      >
        <SkChip
          v-for="row in rows"
          :key="row.eqp_id"
          size="sm"
          tone="ink"
          :active="row.eqp_id === selectedToolId"
          :title="`${row.eqp_model_cd} · ${row.fab_name} · ${row.eqp_ip}`"
          @click="selectTool(row.eqp_id)"
        >
          <span class="font-mono">{{ row.eqp_id }}</span>
        </SkChip>
      </div>
      <p
        v-else
        class="mt-2 sk-body"
      >
        이 fab 에 등록된 {{ toolLabel }} 장비가 없습니다.
      </p>
    </section>

    <AppEmptyState
      v-if="!selectedToolId"
      title="장비를 선택하세요."
      description="장비를 고르면 그 장비의 H/W 모니터 항목과 추세가 표시됩니다."
    />
    <section
      v-else
      class="dashboard-surface rounded-[var(--sk-r-card)] p-4"
    >
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div
          role="group"
          aria-label="family 선택"
          class="flex flex-wrap items-center gap-1.5"
        >
          <SkChip
            v-for="fam in payload?.families ?? []"
            :key="fam.family"
            size="sm"
            :active="fam.family === payload?.family"
            :count="fam.params.length"
            @click="selectFamily(fam.family)"
          >
            {{ fam.family }}
          </SkChip>
        </div>
        <USelectMenu
          v-if="paramItems.length"
          v-model="paramModel"
          :items="paramItems"
          value-key="value"
          size="sm"
          class="w-64"
          aria-label="항목 선택"
        />
        <div class="ml-auto flex overflow-hidden rounded-[var(--sk-r-nav)] border border-(--sk-border)">
          <SkNavPill
            v-for="preset in WINDOW_PRESETS"
            :key="preset.days"
            :label="preset.label"
            :active="windowDays === preset.days"
            size="sm"
            class="!rounded-none !border-0 !px-3"
            @click="windowDays = preset.days"
          />
        </div>
      </div>

      <p
        v-if="payload?.truncated"
        class="mt-3 sk-meta"
      >
        기간 안의 기록이 많아 앞부분만 표시합니다. 기간을 줄이면 전체를 볼 수 있습니다.
      </p>

      <div class="relative mt-4">
        <div
          v-if="pending"
          class="absolute inset-0 z-10 flex items-center justify-center"
        >
          <UIcon
            name="i-lucide-loader-circle"
            class="h-5 w-5 animate-spin text-(--sk-ink-muted)"
          />
        </div>
        <!-- The error sits inside the trend area so the period presets
             above stay usable: a shorter window is often the way out. -->
        <AppEmptyState
          v-if="error"
          icon="i-lucide-triangle-alert"
          title="H/W 모니터 데이터를 불러오지 못했습니다."
          :description="error.message"
          hint="기간을 줄여 다시 시도해 보세요."
        />
        <p
          v-else-if="payload && !payload.available"
          class="flex h-[480px] items-center justify-center sk-body"
        >
          {{ payload.summary }}
        </p>
        <div
          v-show="!error && payload?.available"
          ref="chartEl"
          class="h-[480px] w-full"
        />
      </div>
    </section>
  </div>
</template>
