<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3">
    <div class="flex shrink-0 flex-wrap items-center gap-2">
      <SkNavPill
        v-for="mode in VIEW_MODES"
        :key="mode.value"
        :label="mode.label"
        :icon="mode.icon"
        :active="viewMode === mode.value"
        @click="viewMode = mode.value"
      />
      <EbeamDateRangePopover
        v-model="dateRange"
        :anchor-date="summary?.anchor_date"
        trigger-class="ml-1 h-9 px-3.5 text-sm"
      />
      <span
        v-if="viewMode === 'by-device' && selectedLot"
        class="inline-flex h-7 items-center gap-1 rounded-md bg-(--sk-accent-tint) px-2.5 font-mono text-[12px] font-semibold text-(--sk-brand-ink)"
      >
        <UIcon
          name="i-lucide-target"
          class="h-3.5 w-3.5"
        />
        {{ selectedLot }}
      </span>
      <!-- 세 뷰 모드가 공유하는 표시 설정입니다. 뷰 모드·로딩·빈 상태와 무관하게
           항상 렌더합니다. -->
      <UTooltip text="집계가 끝나지 않은 기준일을 일별 차트에 함께 그립니다. 다른 숫자는 바뀌지 않습니다.">
        <USwitch
          v-model="includeToday"
          size="sm"
          label="오늘 데이터"
          class="ml-auto shrink-0"
        />
      </UTooltip>
    </div>

    <!-- Device picker (디바이스별 mode only) -->
    <AppEmptyState
      v-if="viewMode === 'by-device' && devicesError"
      icon="i-lucide-triangle-alert"
      title="디바이스 목록을 불러오지 못했습니다."
      description="잠시 뒤 다시 시도해 주세요."
    />
    <EbeamAnalyticsDevicePicker
      v-else-if="viewMode === 'by-device'"
      v-model:selected-lot="selectedLot"
      :devices="deviceList"
      :get-title="failDeviceTitle"
      :reset-key="devicesCacheKey"
    />

    <!-- 장비별: 별도 컴포넌트 트리. 기존 본문은 건드리지 않습니다. -->
    <EbeamFailIssueEquipmentView
      v-if="viewMode === 'by-equipment'"
      :fabs="fabs"
      :tool-type="toolType"
      :date-range="dateRange"
      :section="section"
      :anchor-date="summary?.anchor_date"
      :include-today="includeToday"
    />

    <!-- 디바이스별 mode without a selection: prompt -->
    <AppEmptyState
      v-else-if="viewMode === 'by-device' && !selectedLot && !devicesError"
      icon="i-lucide-mouse-pointer-click"
      title="디바이스를 선택해주세요"
      description="위에서 디바이스 칩을 클릭하면 해당 디바이스의 Fail 이슈 정보가 표시됩니다."
    />

    <template v-else-if="viewMode !== 'by-device' || selectedLot">
      <AppEmptyState
        v-if="error"
        icon="i-lucide-triangle-alert"
        title="Fail 이슈 데이터를 불러오지 못했습니다."
        description="잠시 뒤 다시 시도해 주세요."
      />
      <AppLoadingState
        v-else-if="status === 'pending' && !alignRows.length && !measRows.length"
        title="Fail 이슈 데이터를 불러오는 중입니다."
      />
      <AppEmptyState
        v-else-if="!summary?.total_executions"
        title="이 기간에 측정이 없습니다."
        description="기간을 넓히거나 다른 fab 을 골라 보세요."
      />

      <template v-else>
        <div class="grid shrink-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
          <EbeamRecipeStatusKpis
            :items="showAlign ? alignSummaryItems : measSummaryItems"
            :anchor-included="anchorIncluded"
          />
          <section class="dashboard-surface rounded-[var(--sk-r-card)] px-4 pt-2">
            <div class="flex items-center justify-between gap-3">
              <h2 class="sk-title">
                일별 {{ failLabel }}
              </h2>
              <div
                role="group"
                aria-label="차트 종류"
                class="flex gap-1"
              >
                <SkNavPill
                  v-for="chartOption in CHART_TYPES"
                  :key="chartOption.value"
                  size="sm"
                  :label="chartOption.label"
                  :icon="chartOption.icon"
                  :active="chartType === chartOption.value"
                  @click="chartType = chartOption.value"
                />
              </div>
            </div>
            <p
              v-if="!visibleTrendPoints.length"
              class="sk-meta"
            >
              집계가 끝나지 않은 기준일뿐입니다. 오늘 데이터를 켜면 보입니다.
            </p>
            <div
              ref="trendEl"
              class="h-40 w-full"
            />
          </section>
        </div>

        <!-- Ranking table for the active aspect -->
        <!-- @vue-generic {FailIssueAlignRow} -->
        <EbeamFailIssueRankingTable
          v-if="showAlign"
          class="min-h-104 flex-1"
          title="Recipe별 Align Fail"
          search-placeholder="recipe 이름, class 검색"
          download-label="Excel 다운로드"
          :rows="alignRows"
          :columns="alignColumns"
          :sortable-ids="alignSortableIds"
          default-sort-id="align_fail_count"
          :reset-key="cacheKey"
          :pending="status === 'pending'"
          :search-predicate="alignSearchPredicate"
          @download="downloadAlignExcel"
          @copy="copyAlignTable"
        >
          <template #actions-cell="{ row }">
            <EbeamRecipeRowActions
              :tool-type="toolType"
              :fab-segment="fabSegment"
              :fab-names="row.original.fab_names ?? []"
              :recipe-name="row.original.recipe_name"
              :full-name="row.original.full_name"
            />
          </template>
        </EbeamFailIssueRankingTable>
        <!-- @vue-generic {FailIssueMeasRow} -->
        <EbeamFailIssueRankingTable
          v-if="showMeas"
          class="min-h-104 flex-1"
          title="Recipe별 Meas Fail"
          search-placeholder="recipe 이름, class 검색"
          download-label="Excel 다운로드"
          :rows="measRows"
          :columns="measColumns"
          :sortable-ids="measSortableIds"
          default-sort-id="meas_fail_count"
          :reset-key="cacheKey"
          :pending="status === 'pending'"
          :search-predicate="measSearchPredicate"
          @download="downloadMeasExcel"
          @copy="copyMeasTable"
        >
          <template #actions-cell="{ row }">
            <EbeamRecipeRowActions
              :tool-type="toolType"
              :fab-segment="fabSegment"
              :fab-names="row.original.fab_names ?? []"
              :recipe-name="row.original.recipe_name"
              :full-name="row.original.full_name"
            />
          </template>
        </EbeamFailIssueRankingTable>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import type { TableColumn } from '@nuxt/ui'
import {
  formatPercent,
  formatRate,
  useFailIssueApi,
  type FailIssueAlignRow,
  type FailIssueDeviceRow,
  type FailIssueMeasRow,
  type FailIssueToolType
} from '~/composables/useFailIssueApi'
import { CHART_AXIS_LABEL, CHART_LEGEND_LABEL } from '~/utils/chartType'
import { copyTableToClipboard } from '~/utils/tableExport'
import {
  buildFailSummaryItems,
  resolveRecipeStatusSummaryValue
} from '~/utils/recipeStatusSummary'
import { failDeltaItems } from '~/utils/recipeStatusDelta'
import { filterRecipeStatusTrendPoints } from '~/utils/recipeStatusTrend'
import { buildFabSegment } from '~/utils/fab'
import { todayStamp } from '~/utils/dateTime'

const downloadTable = useTableDownload()

const props = defineProps<{
  fabs: string[]
  toolType: FailIssueToolType
  // Which failure aspect to render — the merged Recipe 현황 page shows each
  // as its own tab on one shared instance (data + filters survive flips).
  section: 'align' | 'meas'
}>()

const includeToday = defineModel<boolean>('includeToday', { required: true })

// The page title sits in the parent; it shows the date this view's data ends on.
const emit = defineEmits<{ asOf: [date: string | undefined] }>()

const sk = useChartPalette()

const fabSegment = computed(() => buildFabSegment(props.fabs))
const showAlign = computed(() => props.section === 'align')
const showMeas = computed(() => props.section === 'meas')
const failLabel = computed(() => props.section === 'align' ? 'Align Fail' : 'Meas Fail')

// Empty means "let the server resolve its default window". Computing
// wall-clock today locally would drift past the mock's ANCHOR_TIME for
// long-running Flask processes — same convention as recipe-tat.
const userDateRange = ref({ start: '', end: '' })

const VIEW_MODES = [
  { value: 'summary', label: '전체 요약', icon: 'i-lucide-layers' },
  { value: 'by-device', label: '디바이스별', icon: 'i-lucide-cpu' },
  { value: 'by-equipment', label: '장비별', icon: 'i-lucide-microscope' }
] as const
type ViewMode = typeof VIEW_MODES[number]['value']

const CHART_TYPES = [
  { value: 'bar', label: '막대', icon: 'i-lucide-chart-column' },
  { value: 'line', label: '선', icon: 'i-lucide-chart-no-axes-combined' },
  { value: 'ratio', label: '비율', icon: 'i-lucide-percent' }
] as const
type ChartType = typeof CHART_TYPES[number]['value']

const viewMode = ref<ViewMode>('summary')
const chartType = ref<ChartType>('bar')
const selectedLot = ref<string | null>(null)

const {
  fetchSummary,
  fetchDailyTrend,
  fetchAlignRanking,
  fetchMeasRanking,
  fetchDevices
} = useFailIssueApi()

const queryParams = computed(() => ({
  toolType: props.toolType,
  fabNames: props.fabs.length > 0 ? props.fabs : undefined,
  startDate: userDateRange.value.start || undefined,
  endDate: userDateRange.value.end || undefined,
  // No limit: the backend treats an omitted/0 limit as "all rows in range".
  lotCd: viewMode.value === 'by-device' ? (selectedLot.value ?? undefined) : undefined
}))

const cacheKey = computed(
  () => `fail-issue:${queryParams.value.toolType}:${queryParams.value.fabNames?.join(',') ?? 'ALL'}`
    + `:${queryParams.value.startDate ?? 'auto'}:${queryParams.value.endDate ?? 'auto'}`
    + `:${queryParams.value.lotCd ?? '*'}`
)

const { data, status, error } = await useAsyncData(
  () => cacheKey.value,
  async () => {
    const [summary, daily, align, meas] = await Promise.all([
      fetchSummary(queryParams.value),
      fetchDailyTrend(queryParams.value),
      fetchAlignRanking(queryParams.value),
      fetchMeasRanking(queryParams.value)
    ])
    return { summary, daily, align, meas }
  },
  { watch: [cacheKey] }
)

// Devices fetch excludes lot_cd from its cache key — this endpoint is the
// source of truth for which lot_cds exist in scope, so a current selection
// must not filter the picker itself.
const devicesCacheKey = computed(
  () => `fail-issue-devices:${queryParams.value.toolType}:${queryParams.value.fabNames?.join(',') ?? 'ALL'}`
    + `:${queryParams.value.startDate ?? 'auto'}:${queryParams.value.endDate ?? 'auto'}`
)
const { data: devicesData, error: devicesError } = await useAsyncData(
  () => devicesCacheKey.value,
  () => fetchDevices(queryParams.value),
  { watch: [devicesCacheKey] }
)

const summary = computed(() => data.value?.summary)
// Held while the next range loads; dropped when it fails.
watch([status, () => summary.value?.anchor_date] as const, ([state, date]) => {
  if (state !== 'pending') emit('asOf', state === 'success' ? date : undefined)
}, { immediate: true })
const trendPoints = computed(() => data.value?.daily.points ?? [])
const visibleTrendPoints = computed(() => filterRecipeStatusTrendPoints(
  trendPoints.value,
  summary.value?.anchor_date,
  includeToday.value
))
const alignRows = computed<FailIssueAlignRow[]>(() => data.value?.align.rows ?? [])
const measRows = computed<FailIssueMeasRow[]>(() => data.value?.meas.rows ?? [])
const deviceList = computed(() => devicesData.value?.devices ?? [])
const failDeviceTitle = (device: FailIssueDeviceRow) =>
  `전체 측정 장수 ${device.exec_count.toLocaleString()} · Align Fail ${device.align_fail_count} · Meas Fail ${device.meas_fail_count}`

// Echo the server-resolved window only inside the getter (vs. mirroring
// into a ref) so first-load values don't trigger a redundant refetch.
const dateRange = computed({
  get: () => {
    if (userDateRange.value.start && userDateRange.value.end) {
      return userDateRange.value
    }
    return {
      start: summary.value?.start_date ?? '',
      end: summary.value?.end_date ?? ''
    }
  },
  set: (next) => {
    userDateRange.value = next
  }
})

// 이전 동일 기간 대비 -------------------------------------------------------
// Align and Meas share this instance, so one answer serves both tabs.
const { state: prevState, anchorIncluded } = usePreviousWindowSummary<FailIssueSummary>({
  keyPrefix: 'fail-issue',
  dateRange,
  queryParams,
  mainStatus: status,
  mainReady: () => summary.value != null,
  anchorDate: () => summary.value?.anchor_date,
  fetch: win => fetchSummary({ ...queryParams.value, startDate: win.start, endDate: win.end })
})

const failDelta = (section: 'align' | 'meas') => {
  const p = prevState.value
  if (p === 'pending' || p === undefined) return p
  return summary.value ? failDeltaItems(summary.value, p, section) : undefined
}

const alignSummaryItems = computed(() => buildFailSummaryItems({
  failLabel: 'Align Fail',
  failCount: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value?.align_fail_count.toLocaleString()
  ),
  totalMeasurements: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value?.total_executions.toLocaleString()
  ),
  failRatio: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value ? formatRate(summary.value.align_fail_rate) : undefined
  )
}, failDelta('align')))

const measSummaryItems = computed(() => buildFailSummaryItems({
  failLabel: 'Meas Fail',
  failCount: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value?.meas_fail_count.toLocaleString()
  ),
  totalMeasurements: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value?.total_executions.toLocaleString()
  ),
  failRatio: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value ? formatRate(summary.value.meas_fail_rate) : undefined
  )
}, failDelta('meas')))

// Trend charts --------------------------------------------------------------
// One aspect at a time instead of stacking Align and Meas together. A single
// row can be both an align-fail and a meas-fail, so stacking would
// mis-represent totals.

const trendEl = ref<HTMLDivElement | null>(null)

const xAxisDates = computed(() => visibleTrendPoints.value.map(p => p.date.slice(5).replace('-', '/')))

const axisLabel = { ...CHART_AXIS_LABEL, fontSize: 12 }

const buildTrendOption = (
  seriesName: string,
  values: number[],
  color: string,
  baseline: number[]
): EChartsOption => {
  const totalLabel = '전체 측정 장수'
  const isRatio = chartType.value === 'ratio'
  const ratioSeriesName = `${seriesName} 비율`
  const ratioValues = values.map((value, index) => {
    const total = baseline[index] ?? 0
    return total > 0 ? value / total * 100 : 0
  })

  return {
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown) => {
        const arr = Array.isArray(params) ? params : [params]
        const first = arr[0] as { dataIndex?: number }
        const idx = typeof first.dataIndex === 'number' ? first.dataIndex : 0
        const point = visibleTrendPoints.value[idx]
        if (!point) return ''
        const failCount = values[idx] ?? 0
        const totalCount = baseline[idx] ?? 0
        return [
          `<b>${point.date}</b>`,
          isRatio
            ? `${ratioSeriesName}: <b>${formatRate(totalCount > 0 ? failCount / totalCount : 0)}</b>`
            : `${seriesName}: <b>${failCount.toLocaleString()}</b>`,
          `${totalLabel}: ${totalCount.toLocaleString()}`
        ].join('<br/>')
      }
    },
    legend: {
      data: isRatio ? [ratioSeriesName] : [seriesName, totalLabel],
      top: 0,
      itemHeight: 10,
      textStyle: { ...CHART_LEGEND_LABEL, fontSize: 12 }
    },
    grid: { left: 0, right: 0, top: 30, bottom: 4, containLabel: true },
    xAxis: {
      type: 'category',
      data: xAxisDates.value,
      axisTick: { show: false },
      axisLabel: { ...axisLabel, hideOverlap: true }
    },
    yAxis: isRatio
      ? { type: 'value', splitNumber: 3, axisLabel: { ...axisLabel, formatter: '{value}%' } }
      : [
          { type: 'value', splitNumber: 3, minInterval: 1, name: 'Fail', nameTextStyle: { fontSize: 12 }, axisLabel },
          { type: 'value', splitNumber: 3, name: '측정 장수', nameTextStyle: { fontSize: 12 }, axisLabel, splitLine: { show: false } }
        ],
    series: isRatio
      ? [{
          name: ratioSeriesName,
          type: 'line',
          data: ratioValues,
          smooth: true,
          showSymbol: false,
          lineStyle: { color, width: 2 },
          itemStyle: { color },
          areaStyle: { color, opacity: 0.08 }
        }]
      : [
          chartType.value === 'bar'
            ? {
                name: seriesName,
                type: 'bar',
                data: values,
                itemStyle: { color, borderRadius: [4, 4, 0, 0] },
                barMaxWidth: 24,
                yAxisIndex: 0
              }
            : {
                name: seriesName,
                type: 'line',
                data: values,
                smooth: true,
                showSymbol: false,
                lineStyle: { color, width: 2 },
                itemStyle: { color },
                areaStyle: { color, opacity: 0.08 },
                yAxisIndex: 0
              },
          {
            name: totalLabel,
            type: 'line',
            smooth: true,
            symbol: 'none',
            data: baseline,
            lineStyle: { color: sk.value.muted, type: 'dashed', width: 1 },
            yAxisIndex: 1
          }
        ]
  }
}

const trendOption = computed<EChartsOption>(() => buildTrendOption(
  failLabel.value,
  visibleTrendPoints.value.map(p => showAlign.value ? p.align_fail_count : p.meas_fail_count),
  showAlign.value ? sk.value.series : sk.value.brand,
  visibleTrendPoints.value.map(p => p.exec_count)
))

useEchart(trendEl, trendOption)

// Ranking table configs -----------------------------------------------------

const alignSortableIds = ['exec_count', 'align_fail_count', 'align_fail_rate'] as const
const measSortableIds = ['exec_count', 'meas_fail_count', 'meas_fail_rate', 'avg_fail_ratio'] as const

const alignSearchPredicate = (row: FailIssueAlignRow, q: string) =>
  row.recipe_name.toLowerCase().includes(q)
  || row.class_name.toLowerCase().includes(q)
  || row.full_name.toLowerCase().includes(q)

const measSearchPredicate = (row: FailIssueMeasRow, q: string) =>
  row.recipe_name.toLowerCase().includes(q)
  || row.class_name.toLowerCase().includes(q)
  || row.full_name.toLowerCase().includes(q)

const alignColumns: TableColumn<FailIssueAlignRow>[] = [
  { accessorKey: 'rank', header: '#', size: 48 },
  { accessorKey: 'full_name', header: 'Recipe', size: 240 },
  { accessorKey: 'align_fail_count', header: 'Fail', cell: ({ row }) => row.original.align_fail_count.toLocaleString() },
  { accessorKey: 'align_fail_rate', header: 'Fail 비율', cell: ({ row }) => formatRate(row.original.align_fail_rate) },
  { accessorKey: 'exec_count', header: '측정 장수', cell: ({ row }) => row.original.exec_count.toLocaleString() },
  { id: 'actions', header: '', size: 160 }
]

const measColumns: TableColumn<FailIssueMeasRow>[] = [
  { accessorKey: 'rank', header: '#', size: 48 },
  { accessorKey: 'full_name', header: 'Recipe', size: 240 },
  { accessorKey: 'meas_fail_count', header: 'Fail', cell: ({ row }) => row.original.meas_fail_count.toLocaleString() },
  { accessorKey: 'meas_fail_rate', header: 'Fail 비율', cell: ({ row }) => formatRate(row.original.meas_fail_rate) },
  { accessorKey: 'avg_fail_ratio', header: '평균 실패 비율', cell: ({ row }) => formatPercent(row.original.avg_fail_ratio) },
  { accessorKey: 'exec_count', header: '측정 장수', cell: ({ row }) => row.original.exec_count.toLocaleString() },
  { id: 'actions', header: '', size: 160 }
]

// Excel downloads -----------------------------------------------------------

const exportFileBase = computed(() => {
  const today = todayStamp()
  const fab = (props.fabs.join('+') || 'all').toLowerCase()
  return `${props.toolType}-${fab}-fail-issue-${today}`
})

const toast = useToast()

const notifyCopy = (ok: boolean) => {
  toast.add(
    ok
      ? { title: '클립보드에 복사됨', icon: 'i-lucide-check', color: 'success' }
      : { title: '복사에 실패했습니다', icon: 'i-lucide-x', color: 'error' }
  )
}

const alignTable = (rows: FailIssueAlignRow[]) => ({
  headers: ['rank', 'full_name', 'class', 'exec_count', 'align_fail_count', 'align_fail_rate_pct'],
  data: rows.map(r => [
    r.rank,
    r.full_name,
    r.class_name,
    r.exec_count,
    r.align_fail_count,
    (r.align_fail_rate * 100).toFixed(2)
  ])
})

const measTable = (rows: FailIssueMeasRow[]) => ({
  headers: ['rank', 'full_name', 'class', 'exec_count', 'meas_fail_count', 'meas_fail_rate_pct', 'avg_fail_ratio_pct'],
  data: rows.map(r => [
    r.rank,
    r.full_name,
    r.class_name,
    r.exec_count,
    r.meas_fail_count,
    (r.meas_fail_rate * 100).toFixed(2),
    // Already a percentage from OpenSearch — see useFailIssueApi's formatters.
    r.avg_fail_ratio.toFixed(2)
  ])
})

const downloadAlignExcel = async (rows: FailIssueAlignRow[]) => {
  const { headers, data } = alignTable(rows)
  await downloadTable(`${exportFileBase.value}-align.xlsx`, headers, data)
}

const downloadMeasExcel = async (rows: FailIssueMeasRow[]) => {
  const { headers, data } = measTable(rows)
  await downloadTable(`${exportFileBase.value}-meas.xlsx`, headers, data)
}

const copyAlignTable = async (rows: FailIssueAlignRow[]) => {
  const { headers, data } = alignTable(rows)
  notifyCopy(await copyTableToClipboard(headers, data))
}

const copyMeasTable = async (rows: FailIssueMeasRow[]) => {
  const { headers, data } = measTable(rows)
  notifyCopy(await copyTableToClipboard(headers, data))
}
</script>
