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
      :get-title="recipeDeviceTitle"
      :reset-key="devicesCacheKey"
    />

    <!-- 장비별: 별도 컴포넌트 트리. 기존 본문은 건드리지 않습니다. -->
    <EbeamRecipeTatEquipmentView
      v-if="viewMode === 'by-equipment'"
      :fabs="fabs"
      :tool-type="toolType"
      :date-range="dateRange"
      :anchor-date="summary?.anchor_date"
      :include-today="includeToday"
    />

    <!-- 디바이스별 mode without a selection: prompt instead of dashboard -->
    <AppEmptyState
      v-else-if="viewMode === 'by-device' && !selectedLot && !devicesError"
      icon="i-lucide-mouse-pointer-click"
      title="디바이스를 선택해주세요"
      description="위에서 디바이스 칩을 클릭하면 해당 디바이스의 Recipe TAT 정보가 표시됩니다."
    />

    <template v-else-if="viewMode !== 'by-device' || selectedLot">
      <!-- Empty / loading state -->
      <AppEmptyState
        v-if="error"
        icon="i-lucide-triangle-alert"
        title="Recipe TAT 데이터를 불러오지 못했습니다."
        description="잠시 뒤 다시 시도해 주세요."
      />
      <AppLoadingState
        v-else-if="status === 'pending' && !rankingRows.length"
        title="Recipe TAT 데이터를 불러오는 중입니다."
      />
      <AppEmptyState
        v-else-if="!rankingRows.length"
        title="이 기간에 측정이 없습니다."
        description="기간을 넓히거나 다른 fab 을 골라 보세요."
      />

      <template v-else>
        <div class="grid shrink-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
          <EbeamRecipeStatusKpis
            :items="tatSummaryItems"
            :anchor-included="anchorIncluded"
          />
          <section class="dashboard-surface rounded-[var(--sk-r-card)] px-4 pt-2.5">
            <h2 class="sk-title">
              일별 총 TAT
            </h2>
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

        <!-- The bar chart reads this table's sort and its sorted rows, so that
             view comes back out via update:state rather than being recomputed
             here. -->
        <!-- @vue-generic {RecipeTatRow} -->
        <EbeamFailIssueRankingTable
          class="min-h-104 flex-1"
          title="Recipe 순위"
          search-placeholder="recipe 이름, class 검색"
          download-label="Excel 다운로드"
          :rows="rankingRows"
          :columns="columns"
          :sortable-ids="sortableColumnIds"
          :default-sort-id="DEFAULT_SORT_ID"
          :reset-key="cacheKey"
          :pending="status === 'pending'"
          :search-predicate="rankingSearchPredicate"
          @update:state="onTableState"
          @download="downloadRankingExcel"
          @copy="copyRankingTable"
        >
          <template #chart>
            <div class="mt-1 flex shrink-0 items-center gap-2">
              <h3 class="sk-title">
                {{ barChartTitle }}
              </h3>
              <USelect
                v-model="topNLimitText"
                size="xs"
                :items="topNOptions"
                aria-label="표시할 recipe 수"
                class="w-24"
              />
            </div>
            <div class="min-h-0 flex-1 overflow-y-auto">
              <div
                ref="barEl"
                class="w-full"
                :style="{ height: `${barRows.length * 22 + 48}px` }"
              />
            </div>
          </template>
          <template #title-extra>
            <span
              v-if="rankingLimit && rankingRows.length >= rankingLimit"
              class="font-mono text-xs text-(--sk-warn-ink)"
            >상위 {{ rankingLimit.toLocaleString() }}개까지만 받았습니다</span>
          </template>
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
import type { SortingState } from '@tanstack/vue-table'
import {
  formatSecondsAsDuration,
  formatSecondsCompact,
  useRecipeTatApi,
  type RecipeTatDeviceRow,
  type RecipeTatRow,
  type RecipeTatToolType
} from '~/composables/useRecipeTatApi'
import { formatRate } from '~/composables/useFailIssueApi'
import { CHART_AXIS_LABEL } from '~/utils/chartType'
import { NUMBER_COLUMN } from '~/utils/tableUi'
import { copyTableToClipboard } from '~/utils/tableExport'
import {
  buildTatSummaryItems,
  resolveRecipeStatusSummaryValue
} from '~/utils/recipeStatusSummary'
import { tatDeltaItems, type RecipeStatusDeltaItem, type TatDeltaKey } from '~/utils/recipeStatusDelta'
import { filterRecipeStatusTrendPoints } from '~/utils/recipeStatusTrend'
import { buildFabSegment } from '~/utils/fab'
import { todayStamp } from '~/utils/dateTime'
import type { RankingTableState } from '~/utils/rankingTable'

const downloadTable = useTableDownload()

const props = defineProps<{
  fabs: string[]
  toolType: RecipeTatToolType
}>()

const includeToday = defineModel<boolean>('includeToday', { required: true })

// The page title sits in the parent; it shows the date this view's data ends on.
const emit = defineEmits<{ asOf: [date: string | undefined] }>()

const fabSegment = computed(() => buildFabSegment(props.fabs))

// Empty means "let the server resolve its default window"; computing
// "today" locally drifts past the mock's ANCHOR_TIME for long-running
// Flask processes.
const userDateRange = ref({ start: '', end: '' })

const topNOptions = [
  { label: '10개', value: '10' },
  { label: '20개', value: '20' },
  { label: '30개', value: '30' },
  { label: '50개', value: '50' }
]
const topNLimitText = ref('20')
const topNLimit = computed(() => Number.parseInt(topNLimitText.value, 10))

// Selection state is intentionally local — not shared with `useDeviceCart`.
// Recipe-tat asks "which recipes consume my time on this one device?",
// independent of the device-statistics compare cart.
const VIEW_MODES = [
  { value: 'summary', label: '전체 요약', icon: 'i-lucide-layers' },
  { value: 'by-device', label: '디바이스별', icon: 'i-lucide-cpu' },
  { value: 'by-equipment', label: '장비별', icon: 'i-lucide-microscope' }
] as const
type ViewMode = typeof VIEW_MODES[number]['value']

const viewMode = ref<ViewMode>('summary')
const selectedLot = ref<string | null>(null)

const {
  fetchRecipeTatRanking,
  fetchRecipeTatSummary,
  fetchRecipeTatDailyTrend,
  fetchRecipeTatDevices
} = useRecipeTatApi()

const queryParams = computed(() => ({
  toolType: props.toolType,
  fabNames: props.fabs.length > 0 ? props.fabs : undefined,
  startDate: userDateRange.value.start || undefined,
  endDate: userDateRange.value.end || undefined,
  // No limit: the backend treats an omitted/0 limit as "every recipe in the
  // date range" — a fixed cap silently truncated fleet-wide rankings.
  lotCd: viewMode.value === 'by-device' ? (selectedLot.value ?? undefined) : undefined
}))

// `auto` placeholder keeps the cache key stable while the server resolves
// the default window on first fetch.
const cacheKey = computed(
  () => `recipe-tat:${queryParams.value.toolType}:${queryParams.value.fabNames?.join(',') ?? 'ALL'}`
    + `:${queryParams.value.startDate ?? 'auto'}:${queryParams.value.endDate ?? 'auto'}`
    + `:${queryParams.value.lotCd ?? '*'}`
)

const { data, status, error } = await useAsyncData(
  () => cacheKey.value,
  async () => {
    const [ranking, summary, daily] = await Promise.all([
      fetchRecipeTatRanking(queryParams.value),
      fetchRecipeTatSummary(queryParams.value),
      fetchRecipeTatDailyTrend(queryParams.value)
    ])
    return { ranking, summary, daily }
  },
  { watch: [cacheKey] }
)

// Devices fetch deliberately excludes lot_cd from its cache key — this
// endpoint is the source of truth for which lot_cds exist in scope, so it
// must not be filtered by the current selection.
const devicesCacheKey = computed(
  () => `recipe-tat-devices:${queryParams.value.toolType}:${queryParams.value.fabNames?.join(',') ?? 'ALL'}`
    + `:${queryParams.value.startDate ?? 'auto'}:${queryParams.value.endDate ?? 'auto'}`
)
const { data: devicesData, error: devicesError } = await useAsyncData(
  () => devicesCacheKey.value,
  () => fetchRecipeTatDevices(queryParams.value),
  { watch: [devicesCacheKey] }
)

const deviceList = computed(() => devicesData.value?.devices ?? [])
const recipeDeviceTitle = (device: RecipeTatDeviceRow) =>
  `측정 ${device.exec_count.toLocaleString()}회 · ${formatSecondsCompact(device.total_meastime)}`

const rankingRows = computed<RecipeTatRow[]>(() => data.value?.ranking.rows ?? [])
const rankingLimit = computed(() => data.value?.ranking.limit ?? 0)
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

// Falling back to the server-resolved window only inside the getter (vs.
// mirroring it into a ref) keeps echoed dates out of `userDateRange` and
// therefore out of `cacheKey`, avoiding a redundant refetch on first load.
const dateRange = computed({
  get: () => {
    if (userDateRange.value.start && userDateRange.value.end) {
      return userDateRange.value
    }
    return {
      start: data.value?.summary.start_date ?? '',
      end: data.value?.summary.end_date ?? ''
    }
  },
  set: (next) => {
    userDateRange.value = next
  }
})

// 이전 동일 기간 대비 -------------------------------------------------------
const { state: prevState, anchorIncluded } = usePreviousWindowSummary<RecipeTatSummary>({
  keyPrefix: 'recipe-tat',
  dateRange,
  queryParams,
  mainStatus: status,
  mainReady: () => summary.value != null,
  anchorDate: () => summary.value?.anchor_date,
  fetch: win => fetchRecipeTatSummary({ ...queryParams.value, startDate: win.start, endDate: win.end })
})

const tatDelta = computed<'pending' | RecipeStatusDeltaItem<TatDeltaKey>[] | undefined>(() => {
  const p = prevState.value
  if (p === 'pending' || p === undefined) return p
  return summary.value ? tatDeltaItems(summary.value, p, formatSecondsAsDuration) : undefined
})

const tatSummaryItems = computed(() => buildTatSummaryItems({
  totalTat: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value ? formatSecondsAsDuration(summary.value.total_tat_seconds) : undefined
  ),
  distinctRecipes: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value?.total_recipes.toLocaleString()
  ),
  totalExecutions: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value?.total_executions.toLocaleString()
  ),
  avgMeastime: resolveRecipeStatusSummaryValue(
    status.value === 'pending',
    summary.value
      ? formatSecondsAsDuration(Math.round(summary.value.avg_meastime))
      : undefined
  )
}, tatDelta.value))

// Daily totals. Bars, not a curve: nothing was measured between two days.

const sk = useChartPalette()

const trendEl = ref<HTMLDivElement | null>(null)

const trendOption = computed<EChartsOption>(() => ({
  tooltip: {
    trigger: 'axis',
    formatter: (params: unknown) => {
      const arr = Array.isArray(params) ? params : [params]
      const first = arr[0] as { name?: string, dataIndex?: number }
      const idx = typeof first.dataIndex === 'number' ? first.dataIndex : 0
      const point = visibleTrendPoints.value[idx]
      if (!point) return ''
      return [
        `<b>${point.date}</b>`,
        `총 TAT: ${formatSecondsAsDuration(point.total_meastime)}`,
        `측정 수: ${point.exec_count.toLocaleString()}`
      ].join('<br/>')
    }
  },
  grid: { left: 0, right: 0, top: 12, bottom: 4, containLabel: true },
  xAxis: {
    type: 'category',
    data: visibleTrendPoints.value.map(p => p.date.slice(5).replace('-', '/')),
    axisTick: { show: false },
    axisLabel: { ...CHART_AXIS_LABEL, fontSize: 12, hideOverlap: true }
  },
  yAxis: {
    type: 'value',
    splitNumber: 3,
    axisLabel: { ...CHART_AXIS_LABEL, fontSize: 12, formatter: (v: number) => formatSecondsCompact(v) }
  },
  series: [{
    type: 'bar',
    barMaxWidth: 48,
    itemStyle: { color: sk.value.series, borderRadius: [4, 4, 0, 0] },
    data: visibleTrendPoints.value.map(p => p.total_meastime)
  }]
}))

useEchart(trendEl, trendOption, { exportName: 'daily-tat-trend' })

// Table
//
// Search, sort, pagination and Excel export live in EbeamFailIssueRankingTable. What
// stays here is only what the bar chart below also needs: the active sort and
// the rows in the order the table shows them, both mirrored back out of the
// component. Recomputing either locally would let the chart and the table
// disagree, which is exactly what the shared-sort design prevents.

const sortableColumnIds = ['meas_counts', 'avg_meastime', 'total_meastime'] as const
type SortableColumnId = typeof sortableColumnIds[number]

// Stated once. The table owns the sort, but the bar chart labels itself from it
// before the first `update:state` lands, so a second literal here would let the
// chart caption disagree with the table for one tick after the default changed.
const DEFAULT_SORT_ID: SortableColumnId = 'total_meastime'

const sorting = ref<SortingState>([
  { id: DEFAULT_SORT_ID, desc: true }
])
const sortedRankingRows = ref<RecipeTatRow[]>([])
const tableSearch = ref('')

const onTableState = (state: RankingTableState<RecipeTatRow>) => {
  tableSearch.value = state.search
  sorting.value = state.sorting
  sortedRankingRows.value = state.sortedRows
}

const rankingSearchPredicate = (row: RecipeTatRow, term: string) =>
  row.recipe_name.toLowerCase().includes(term)
  || row.class_name.toLowerCase().includes(term)
  || row.full_name.toLowerCase().includes(term)

// Bar chart — the table's leading rows, drawn (horizontal)
//
// Reads `sortedRankingRows` rather than the raw server ranking so the chart
// and the table can never disagree: the same search filter and the same sort
// column drive both, and the bars are literally the table's first N rows.
// The plotted measure follows the sorted column too — charting total TAT
// while the table is sorted by meas count would render non-monotonic bars
// that look broken.

const BAR_METRICS: Record<SortableColumnId, { label: string, format: (v: number) => string }> = {
  total_meastime: { label: '총 TAT', format: v => formatSecondsCompact(v) },
  avg_meastime: { label: '평균 측정 시간', format: v => formatSecondsCompact(v) },
  meas_counts: { label: '측정 수', format: v => v.toLocaleString() }
}

const barMetric = computed(() => {
  const id = (sorting.value[0]?.id ?? DEFAULT_SORT_ID) as SortableColumnId
  return { id, ...BAR_METRICS[id] }
})

const barRows = computed(() => sortedRankingRows.value.slice(0, topNLimit.value))

const barChartTitle = computed(() => {
  const descending = sorting.value[0]?.desc ?? true
  const edge = descending ? '상위' : '하위'
  return `${barMetric.value.label} ${edge} ${barRows.value.length}개`
})

const barEl = ref<HTMLDivElement | null>(null)

const barOption = computed<EChartsOption>(() => {
  const metric = barMetric.value
  // ECharts renders the first category at the bottom of a horizontal bar,
  // so reverse to make the table's first row sit at the top of the chart.
  const reversed = [...barRows.value].reverse()

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const arr = Array.isArray(params) ? params : [params]
        const first = arr[0] as { name?: string, value?: number, dataIndex?: number }
        const idx = typeof first.dataIndex === 'number' ? first.dataIndex : 0
        const row = reversed[idx]
        if (!row) return ''
        return [
          `<b>${row.full_name}</b>`,
          `총 TAT: ${formatSecondsAsDuration(row.total_meastime)}`,
          `측정 수: ${row.meas_counts.toLocaleString()}`,
          `평균: ${formatSecondsAsDuration(Math.round(row.avg_meastime))}`
        ].join('<br/>')
      }
    },
    grid: { left: 8, right: 24, top: 8, bottom: 8, containLabel: true },
    xAxis: {
      type: 'value',
      axisLabel: {
        ...CHART_AXIS_LABEL,
        fontSize: 12,
        formatter: (v: number) => metric.format(v)
      }
    },
    yAxis: {
      type: 'category',
      data: reversed.map(r => r.full_name),
      axisLabel: { ...CHART_AXIS_LABEL, fontSize: 12 }
    },
    series: [{
      type: 'bar',
      data: reversed.map(r => r[metric.id]),
      barMaxWidth: 18,
      itemStyle: { color: sk.value.series, borderRadius: [0, 4, 4, 0] }
    }]
  }
})

useEchart(barEl, barOption, { exportName: 'top-recipe-by-tat' })

const totalForShare = computed(
  () => rankingRows.value.reduce((sum, row) => sum + row.total_meastime, 0)
)

// Share of the whole, and the running share down the total-TAT ranking: how few
// recipes hold most of the time.
const cumulativeShare = computed(() => {
  let sum = 0
  return new Map([...rankingRows.value]
    .sort((a, b) => b.total_meastime - a.total_meastime)
    .map(row => [row.full_name, (sum += row.total_meastime) / totalForShare.value]))
})
// It only reads as a running total in that order, with nothing filtered out.
const inTatOrder = computed(() =>
  sorting.value[0]?.id === 'total_meastime' && sorting.value[0].desc && !tableSearch.value.trim())

const columns: TableColumn<RecipeTatRow>[] = [
  { accessorKey: 'rank', header: '#', size: 48 },
  { accessorKey: 'full_name', header: 'Recipe', size: 240 },
  {
    accessorKey: 'total_meastime',
    header: '총 TAT',
    cell: ({ row }) => formatSecondsAsDuration(row.original.total_meastime)
  },
  {
    id: 'share',
    header: '비중',
    meta: NUMBER_COLUMN,
    cell: ({ row }) => formatRate(totalForShare.value ? row.original.total_meastime / totalForShare.value : 0)
  },
  {
    id: 'cumulative',
    header: '누적',
    meta: NUMBER_COLUMN,
    cell: ({ row }) => inTatOrder.value ? formatRate(cumulativeShare.value.get(row.original.full_name) ?? 0, 0) : '–'
  },
  {
    accessorKey: 'meas_counts',
    header: '측정 수',
    cell: ({ row }) => row.original.meas_counts.toLocaleString()
  },
  {
    accessorKey: 'avg_meastime',
    header: '평균 측정 시간',
    cell: ({ row }) => formatSecondsAsDuration(Math.round(row.original.avg_meastime))
  },
  { id: 'actions', header: '', size: 160 }
]

const exportFileName = computed(() => {
  const today = todayStamp()
  const fab = (props.fabs.join('+') || 'all').toLowerCase()
  return `${props.toolType}-${fab}-recipe-tat-${today}.xlsx`
})

const toast = useToast()

const rankingTable = () => {
  const headers = [
    'rank', 'full_name', 'class',
    'meas_count', 'avg_meastime_sec', 'total_meastime_sec',
    'share_pct'
  ]
  const total = totalForShare.value
  const rows = sortedRankingRows.value.map(r => [
    r.rank,
    r.full_name,
    r.class_name,
    r.meas_counts,
    r.avg_meastime,
    r.total_meastime,
    total ? (r.total_meastime / total * 100).toFixed(2) : '0.00'
  ])
  return { headers, rows }
}

const downloadRankingExcel = async () => {
  const { headers, rows } = rankingTable()
  await downloadTable(exportFileName.value, headers, rows)
}

const copyRankingTable = async () => {
  const { headers, rows } = rankingTable()
  const ok = await copyTableToClipboard(headers, rows)
  toast.add(
    ok
      ? { title: '클립보드에 복사됨', icon: 'i-lucide-check', color: 'success' }
      : { title: '복사에 실패했습니다', icon: 'i-lucide-x', color: 'error' }
  )
}
</script>
