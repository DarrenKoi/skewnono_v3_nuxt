<template>
  <div class="flex flex-col gap-3 h-full min-h-0">
    <EbeamMetaBar
      flat
      :eyebrow="eyebrow"
      :title="title"
      :cadence="cadence"
    >
      <!-- 갈 곳이 하나뿐이면 토글이 아닙니다. 하위 탭이 없는 계열에서는 슬롯을
           아예 넘기지 않습니다 — 내용만 비우면 MetaBar 의 $slots.toggle 은
           그대로 참이라 구분선만 남습니다. -->
      <template
        v-if="EQUIPMENT_STATUS_SUBTABS.some(tab => featureSupportsToolType(tab, toolType))"
        #toggle
      >
        <EbeamEquipmentStatusSubTabs :tool-type="toolType" />
      </template>
      <!-- One stamp for the whole host-key run of this family. -->
      <template
        v-if="dataCheckedAt"
        #actions
      >
        <span class="whitespace-nowrap sk-meta">Data 점검 {{ formatKstDateTime(dataCheckedAt) }} KST</span>
      </template>
    </EbeamMetaBar>

    <AppStatusMessage
      v-if="error"
      icon="i-lucide-triangle-alert"
      icon-class="text-(--sk-bad-ink)"
      title="장비 리스트를 불러오지 못했습니다."
      description="잠시 뒤 페이지를 새로 고쳐 주세요."
    />

    <template v-else>
      <div class="flex shrink-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <!-- Each count applies the other filters, so it is what a click shows. -->
        <div class="flex min-w-0 flex-[1_1_32rem] flex-wrap items-center gap-x-5 gap-y-2">
          <div
            role="group"
            aria-label="상태"
            class="flex flex-wrap items-center gap-1.5"
          >
            <span class="mr-1 sk-label">상태</span>
            <UTooltip
              v-for="status in statuses"
              :key="status.value"
              :text="status.hint"
              :disabled="!status.hint"
            >
              <SkChip
                size="sm"
                :label="status.label"
                :count="count(status.value, modelFilter)"
                :active="statusFilter === status.value"
                @click="statusFilter = statusFilter === status.value ? 'all' : status.value"
              />
            </UTooltip>
          </div>
          <div
            role="group"
            aria-label="모델"
            class="flex flex-wrap items-center gap-1.5"
          >
            <span class="mr-1 sk-label">모델</span>
            <SkChip
              size="sm"
              label="전체"
              :count="count(statusFilter, 'all')"
              :active="modelFilter === 'all'"
              @click="modelFilter = 'all'"
            />
            <SkChip
              v-for="model in models"
              :key="model"
              size="sm"
              :label="model"
              :count="count(statusFilter, model)"
              :active="modelFilter === model"
              @click="modelFilter = modelFilter === model ? 'all' : model"
            />
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span
            v-if="filteredRows.length !== rows.length"
            class="mr-1 sk-meta"
          >{{ rows.length }}대 중 <b class="font-mono font-semibold text-(--sk-ink)">{{ filteredRows.length }}</b>대</span>
          <UInput
            v-model="globalFilter"
            class="w-64"
            icon="i-lucide-search"
            color="neutral"
            placeholder="장비 ID, 모델, IP 검색"
            aria-label="장비 검색"
          />
          <UTooltip text="클립보드 복사">
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-clipboard"
              aria-label="표를 클립보드에 복사"
              :disabled="filteredRows.length === 0"
              @click="copyTable"
            />
          </UTooltip>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            label="Excel 다운로드"
            :disabled="filteredRows.length === 0"
            @click="downloadTableExcel"
          />
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-rotate-ccw"
            label="초기화"
            :disabled="!hasActiveTableControls"
            @click="resetTableControls"
          />
        </div>
      </div>

      <UCard
        class="dashboard-surface flex min-h-0 flex-1 flex-col"
        :ui="{ body: 'p-0 sm:p-0 flex flex-1 flex-col min-h-0' }"
      >
        <UTable
          v-model:sorting="sorting"
          class="flex-1 min-h-0"
          :columns="columns"
          :data="filteredRows"
          :empty="rows.length ? '검색·필터 조건에 맞는 장비가 없습니다.' : '선택한 fab 의 장비 리스트에 표시할 장비가 없습니다.'"
          :meta="tableMeta"
          :ui="toolTableUi"
          :sorting-options="{ enableMultiSort: false, enableSortingRemoval: false, manualSorting: true }"
          sticky="header"
        >
          <template
            v-for="head in sortableHeaders"
            :key="head.id"
            #[`${head.id}-header`]="{ column }"
          >
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              class="-mx-2 -my-1 h-6 px-2 text-[11px] font-medium text-(--sk-ink-muted) hover:text-(--sk-ink)"
              :trailing-icon="getSortIcon(column.getIsSorted())"
              @click="column.toggleSorting(column.getIsSorted() === 'asc')"
            >
              {{ head.label }}
            </UButton>
          </template>

          <!-- 행 번호는 데이터가 아니라 "지금 몇 번째 줄인가" 입니다 — 정렬이나
               필터가 바뀌면 화면 순서를 따라 1 부터 다시 매겨집니다. -->
          <template #row_no-cell="{ row }">
            <span class="sk-value-num text-(--sk-ink-muted)">{{ row.index + 1 }}</span>
          </template>

          <!-- A tool that is up stays quiet; only a failed check gets a badge.
               Provision / VeritySEM show both probes as stored, and '' means the
               tool was not checked: neither state. -->
          <template
            v-for="probe in PROBE_CELLS"
            :key="probe"
            #[`${probe}-cell`]="{ row }"
          >
            <UBadge
              v-if="row.original[probe] === 'Off'"
              color="error"
              variant="subtle"
              label="Offline"
            />
            <span
              v-else-if="row.original[probe] === 'On'"
              class="inline-flex items-center gap-2 sk-value"
            ><span class="size-2 rounded-full bg-(--sk-ok)" />Available</span>
            <span
              v-else
              class="text-(--sk-ink-subtle)"
            >—</span>
          </template>

          <template #eqp_id-cell="{ row }">
            <span class="sk-value-num text-sm font-semibold">{{ row.original.eqp_id }}</span>
          </template>

          <template #links-header>
            <span class="sr-only">바로가기</span>
          </template>
          <template #links-cell="{ row }">
            <div class="flex justify-end gap-1">
              <UButton
                v-if="featureSupportsToolType('hardware', props.toolType)"
                size="xs"
                color="neutral"
                variant="ghost"
                trailing-icon="i-lucide-chevron-right"
                label="H/W 상태"
                :aria-label="`${row.original.eqp_id} H/W 상태 열기`"
                @click="goToHardware(row.original.eqp_id)"
              />
              <UButton
                v-if="hasSkewvoir(props.toolType)"
                size="xs"
                color="neutral"
                variant="ghost"
                trailing-icon="i-lucide-chevron-right"
                label="스큐보아"
                :aria-label="`${row.original.eqp_id} 스큐보아 검색 열기`"
                :to="skewvoirSearchRoute(props.toolType, { eq: row.original.eqp_id, fab: row.original.fab_name })"
              />
            </div>
          </template>

          <!-- Every cell below is a data value, so all of them take full ink and
               the td's text size — no muted ink, no per-cell sizes. -->
          <template #fab_name-cell="{ row }">
            <span class="sk-value">{{ row.original.fab_name }}</span>
          </template>
          <template #eqp_model_cd-cell="{ row }">
            <span class="sk-value">{{ row.original.eqp_model_cd }}</span>
          </template>
          <template #vendor_nm-cell="{ row }">
            <span class="sk-value capitalize">{{ row.original.vendor_nm.toLowerCase() }}</span>
          </template>
          <!-- data_ip is Provision-only: its data host is a separate IP. -->
          <template
            v-for="ipField in IP_CELLS"
            :key="ipField"
            #[`${ipField}-cell`]="{ row }"
          >
            <div
              v-if="row.original[ipField]"
              class="flex items-center gap-1"
            >
              <span class="sk-value-num">{{ row.original[ipField] }}</span>
              <UTooltip text="IP 복사">
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-copy"
                  :aria-label="`${row.original[ipField]} 복사`"
                  @click="copyIp(row.original[ipField] ?? '')"
                />
              </UTooltip>
            </div>
          </template>
          <template #version-cell="{ row }">
            <span class="sk-value-num">{{ row.original.version }}</span>
          </template>
        </UTable>
      </UCard>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { SortingState } from '@tanstack/vue-table'
import type { ToolType } from '~/stores/navigation'
import type { SemListRow } from '~/composables/useSemListApi'
import { copyTableToClipboard, copyTextToClipboard } from '~/utils/tableExport'
import { EQUIPMENT_STATUS_SUBTABS, featureSupportsToolType } from '~/utils/features'
import { hasSkewvoir, skewvoirSearchRoute } from '~/utils/skewvoirLinks'
import { buildFabSegment } from '~/utils/fab'
import { formatKstDateTime, todayStamp } from '~/utils/dateTime'
import { toolTableUi } from '~/utils/tableUi'
import { isToolDown, toolProbes, toolStatusRank } from '~/utils/toolStatus'

const downloadTable = useTableDownload()

const props = defineProps<{
  fabs: string[]
  eyebrow?: string
  cadence?: string
  title: string
  toolType: ToolType
}>()

const { filterRows } = useSemListApi()
const { setSelectedTool } = useNavigation()

const { data: allRows, error } = await useSemList()
const rows = computed<SemListRow[]>(() => filterRows(allRows.value ?? [], props.toolType, props.fabs))

// Provision and VeritySEM are judged by their own host keys, so their rows
// carry a tool probe and a data probe, both read as stored (utils/toolStatus).
// Only a Provision has a separate data host (data_ip). VeritySEM's Veridity
// probe is not shown or exported (not useful to users).
const isProvision = props.toolType === 'provision'
const isVeritySem = props.toolType === 'veritysem'
const hasHostProbes = isProvision || isVeritySem
const PROBE_CELLS = ['available', 'data_available', 'tool_available'] as const
const IP_CELLS = ['eqp_ip', 'data_ip'] as const
const dataCheckedAt = computed(() => rows.value.find(row => row.checked_at)?.checked_at)

const globalFilter = ref('')
type StatusFilter = 'all' | ReturnType<typeof toolStatusRank>
const statusFilter = ref<StatusFilter>('all')
const modelFilter = ref<string>('all')

// Empty = the default order: available tools first (utils/toolStatus). Clicking a
// header sorts by that column alone; 초기화 brings the default back.
const sorting = ref<SortingState>([])

const goToHardware = (eqpId: string) => {
  setSelectedTool(eqpId)
  return navigateTo(`/ebeam/${props.toolType}/${buildFabSegment(props.fabs)}/hardware`)
}

const models = computed(() =>
  Array.from(new Set(rows.value.map(row => row.eqp_model_cd))).sort((left, right) => left.localeCompare(right))
)
// A fab change can drop the picked model, and its chip with it.
watch(models, (list) => {
  if (modelFilter.value !== 'all' && !list.includes(modelFilter.value)) modelFilter.value = 'all'
})

const sortCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

// One source of truth per filter rule, reused by the table and the chip counts
// so the two can never drift apart.
const searchableFields = (row: SemListRow) => [
  row.fac_id, row.fab_name, row.eqp_id, row.eqp_model_cd,
  row.vendor_nm, row.eqp_ip, String(row.version), ...toolProbes(row), row.data_ip ?? ''
]

const matchesSearch = (row: SemListRow) => {
  const term = globalFilter.value.trim().toLowerCase()
  return term.length === 0 || searchableFields(row).some(value => value.toLowerCase().includes(term))
}

const matchesModel = (row: SemListRow, model: string) => model === 'all' || row.eqp_model_cd === model

const matchesStatus = (row: SemListRow, status: StatusFilter) => status === 'all' || toolStatusRank(row) === status

const count = (status: StatusFilter, model: string) =>
  rows.value.filter(row => matchesSearch(row) && matchesModel(row, model) && matchesStatus(row, status)).length

// 미확인 exists only for Provision / VeritySEM, and only while a probe is missing.
const statuses = computed(() => [
  { value: 'all' as const, label: '전체', hint: undefined },
  { value: 0 as const, label: 'Available', hint: hasHostProbes ? 'Data 와 Tool 이 모두 Available 인 장비' : undefined },
  ...(rows.value.some(row => toolStatusRank(row) === 1) || statusFilter.value === 1
    ? [{ value: 1 as const, label: '미확인', hint: 'Offline 은 없지만 Data 나 Tool 점검이 남은 장비' }]
    : []),
  { value: 2 as const, label: 'Offline', hint: hasHostProbes ? 'Data 와 Tool 가운데 하나라도 Offline 인 장비' : undefined }
])

const compareRows = (left: SemListRow, right: SemListRow, key: keyof SemListRow) => {
  const leftValue = left[key] ?? ''
  const rightValue = right[key] ?? ''

  if (typeof leftValue === 'number' && typeof rightValue === 'number') {
    return leftValue - rightValue
  }

  return sortCollator.compare(String(leftValue), String(rightValue))
}

const filteredRows = computed(() => {
  const matched = rows.value.filter(row => matchesSearch(row) && matchesModel(row, modelFilter.value) && matchesStatus(row, statusFilter.value))
  const currentSort = sorting.value[0]
  const direction = currentSort?.desc ? -1 : 1

  return matched.sort((a, b) => {
    const result = currentSort
      ? compareRows(a, b, currentSort.id as keyof SemListRow) * direction
      : toolStatusRank(a) - toolStatusRank(b)
    // Stable secondary order so rows within a status (or model) stay readable.
    return result || sortCollator.compare(a.eqp_id, b.eqp_id) || sortCollator.compare(a.fab_name, b.fab_name)
  })
})

const exportFileName = computed(() => {
  const today = todayStamp()
  return `${props.toolType}-${props.fabs.join('+').toLowerCase()}-tool-inventory-${today}.xlsx`
})

const hasActiveTableControls = computed(() =>
  globalFilter.value.length > 0 || statusFilter.value !== 'all' || modelFilter.value !== 'all' || sorting.value.length > 0
)

// Table hover is one of the two sanctioned direct uses of the zinc scale. A row
// with a failed check keeps its red wash on hover, one step stronger.
const tableMeta = {
  class: {
    tr: (row: { original: SemListRow }) => isToolDown(row.original)
      ? 'transition-colors bg-(--sk-bad-tint) hover:bg-(--sk-bad-soft)'
      : 'transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
  }
}

type ColumnConfig = { id: keyof SemListRow, header: string, size: number }

const columnConfigs: ColumnConfig[] = [
  { id: 'eqp_id', header: '장비 ID', size: 120 },
  ...(hasHostProbes
    ? [{ id: 'data_available', header: 'Data', size: 110 }, { id: 'tool_available', header: 'Tool', size: 110 }] satisfies ColumnConfig[]
    : [{ id: 'available', header: '상태', size: 110 }] satisfies ColumnConfig[]),
  { id: 'fab_name', header: 'Fab', size: 64 },
  { id: 'eqp_model_cd', header: '모델', size: 140 },
  { id: 'vendor_nm', header: 'Vendor', size: 110 },
  { id: 'eqp_ip', header: isProvision ? 'Tool IP' : 'IP', size: 176 },
  ...(isProvision ? [{ id: 'data_ip', header: 'Data IP', size: 176 }] satisfies ColumnConfig[] : []),
  // Ver_<maj>_<min>_<pat>_<build>_Win7 is longer than a Hitachi "1A".
  { id: 'version', header: 'Version', size: isVeritySem ? 200 : 90 }
]

const columns: TableColumn<SemListRow>[] = [
  { id: 'row_no', header: '#', size: 48 },
  ...columnConfigs.map(({ id, ...column }) => ({ accessorKey: id, enableSorting: true, ...column })),
  { id: 'links', header: '', size: 200 }
]

const sortableHeaders = columnConfigs.map(column => ({
  id: column.id,
  label: column.header
}))

const resetTableControls = () => {
  globalFilter.value = ''
  statusFilter.value = 'all'
  modelFilter.value = 'all'
  sorting.value = []
}

// Export columns — keep all 8 fields even though several have been dropped from the UI.
// Analysts pull this into Excel and want the full record.
type ExportColumn = { id: keyof SemListRow, header: string }
const exportColumns: ExportColumn[] = [
  { id: 'fac_id', header: 'Fac' },
  { id: 'fab_name', header: 'Fab' },
  { id: 'eqp_id', header: 'Equipment ID' },
  { id: 'eqp_model_cd', header: 'Model' },
  { id: 'vendor_nm', header: 'Vendor' },
  { id: 'eqp_ip', header: 'IP Address' },
  { id: 'version', header: 'Version' },
  { id: 'available', header: 'Available' },
  ...([
    { id: 'tool_available', header: 'Tool Available', on: hasHostProbes },
    { id: 'data_ip', header: 'Data IP', on: isProvision },
    { id: 'checked_at', header: 'Data 점검 (UTC)', on: hasHostProbes }
  ] satisfies Array<ExportColumn & { on: boolean }>)
    .filter(column => column.on)
    .map(({ id, header }) => ({ id, header }))
]

const toast = useToast()

const tableData = () => ({
  headers: exportColumns.map(column => column.header),
  rows: filteredRows.value.map(row => exportColumns.map(column => row[column.id] ?? ''))
})

const downloadTableExcel = async () => {
  const { headers, rows } = tableData()
  await downloadTable(exportFileName.value, headers, rows)
}

const copyTable = async () => {
  const { headers, rows } = tableData()
  const ok = await copyTableToClipboard(headers, rows)
  toast.add(
    ok
      ? { title: '클립보드에 복사됨', icon: 'i-lucide-check', color: 'success' }
      : { title: '복사에 실패했습니다', icon: 'i-lucide-x', color: 'error' }
  )
}

const copyIp = async (ip: string) => {
  const ok = await copyTextToClipboard(ip)
  toast.add(
    ok
      ? { title: 'IP가 복사되었습니다', description: ip, icon: 'i-lucide-check', color: 'success' }
      : { title: 'IP 복사에 실패했습니다', icon: 'i-lucide-x', color: 'error' }
  )
}
</script>
