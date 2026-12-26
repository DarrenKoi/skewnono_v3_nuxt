<template>
  <!-- In a bounded flex column the rows scroll inside the card; anywhere else the
       card simply grows. -->
  <div class="dashboard-surface flex min-h-0 flex-col rounded-[var(--sk-r-card)]">
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 py-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="sk-panel-title">
          {{ title }}
        </h2>
        <span class="font-mono tabular-nums sk-meta">
          {{ filteredRows.length.toLocaleString() }} / {{ rows.length.toLocaleString() }}
        </span>
        <span
          v-if="pending"
          role="status"
          class="inline-flex items-center gap-1.5 sk-meta"
        >
          <UIcon
            name="i-lucide-loader-circle"
            class="size-3.5 animate-spin"
          />
          새 조건으로 불러오는 중입니다. 아래는 바꾸기 전 결과입니다.
        </span>
        <!-- Badges that only one panel needs (e.g. the TAT view's server-side
             row cap) go here rather than becoming another prop. -->
        <slot name="title-extra" />
      </div>
      <div class="flex items-center gap-2">
        <div
          v-if="$slots.chart"
          role="group"
          aria-label="표시 방식"
          class="flex gap-1"
        >
          <SkNavPill
            v-for="mode in DISPLAY_MODES"
            :key="mode.value"
            size="sm"
            :label="mode.label"
            :icon="mode.icon"
            :active="display === mode.value"
            @click="display = mode.value"
          />
        </div>
        <UInput
          v-model="search"
          type="search"
          size="xs"
          :placeholder="searchPlaceholder"
          icon="i-lucide-search"
          class="w-56"
        />
        <USelect
          v-if="!showsChart"
          v-model="pageSize"
          class="w-[6.5rem]"
          size="xs"
          :items="pageSizeOptions"
        />
        <UTooltip text="클립보드 복사">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-clipboard"
            aria-label="표를 클립보드에 복사"
            :disabled="pending || sortedRows.length === 0"
            @click="emitCopy"
          />
        </UTooltip>
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-download"
          :label="downloadLabel"
          :disabled="pending || sortedRows.length === 0"
          @click="emitDownload"
        />
      </div>
    </div>

    <!-- The chart draws the same rows in the same order. It hides the header
         that sorts them, so the sort buttons come along. -->
    <div
      v-if="showsChart"
      class="flex min-h-0 flex-1 flex-col border-t border-(--sk-border) px-4 py-2"
    >
      <div class="flex shrink-0 items-center gap-1">
        <span class="mr-2 sk-meta">정렬 기준</span>
        <UButton
          v-for="id in sortableIds"
          :key="id"
          size="xs"
          color="neutral"
          :variant="sorting[0]?.id === id ? 'subtle' : 'ghost'"
          :trailing-icon="getSortIcon(sorting[0]?.id === id && (sorting[0].desc ? 'desc' : 'asc'))"
          :aria-pressed="sorting[0]?.id === id"
          @click="toggleSort(id)"
        >
          {{ headerOf(id) }}
        </UButton>
      </div>
      <slot name="chart" />
    </div>

    <UTable
      v-else
      ref="table"
      v-model:sorting="sorting"
      class="min-h-0 flex-1 border-t border-(--sk-border)"
      :columns="tableColumns"
      :data="pagedRows"
      :sorting-options="{ enableMultiSort: false, enableSortingRemoval: false, manualSorting: true }"
      :meta="meta"
      :empty="rows.length ? '검색 조건에 맞는 항목이 없습니다.' : '이 기간에 집계된 항목이 없습니다.'"
      sticky="header"
      :ui="analyticsTableUi"
    >
      <template
        v-for="id in sortableIds"
        :key="id"
        #[`${id}-header`]="{ column }"
      >
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          class="-mx-2 -my-1 h-6 px-2 text-[11px] font-medium text-(--sk-ink-muted) hover:text-(--sk-ink)"
          :trailing-icon="getSortIcon(column.getIsSorted())"
          @click="column.toggleSorting(column.getIsSorted() === 'asc')"
        >
          {{ column.columnDef.header }}
        </UButton>
      </template>

      <!-- The sorted column carries its bar, so the ranking is read once. The
           scale is every row's maximum: a search never stretches the bars. -->
      <template
        v-for="id in sortableIds"
        :key="id"
        #[`${id}-cell`]="ctx"
      >
        <div
          v-if="sorting[0]?.id === id"
          class="flex items-center justify-end gap-3"
        >
          <span
            aria-hidden="true"
            class="h-2.5 flex-1"
          >
            <span
              class="block h-full rounded-r-[3px]"
              :style="{ width: barWidth(ctx.row.original as T, id), background: sk.series }"
            />
          </span>
          <span class="min-w-20 font-semibold">
            <slot
              :name="`${id}-cell`"
              v-bind="ctx"
            >{{ cellText(ctx) }}</slot>
          </span>
        </div>
        <slot
          v-else
          :name="`${id}-cell`"
          v-bind="ctx"
        >
          {{ cellText(ctx) }}
        </slot>
      </template>

      <!-- Forward parent-provided cell slots (e.g. #actions-cell) so panels
           can add per-row controls without widening this component's API. -->
      <template
        v-for="(_, name) in tableSlots"
        :key="name"
        #[name]="slotProps"
      >
        <slot
          :name="name"
          v-bind="slotProps"
        />
      </template>
    </UTable>

    <div
      v-if="!showsChart"
      class="flex shrink-0 items-center justify-between border-t border-(--sk-border-soft) px-4 py-1.5 sk-meta"
    >
      <span class="tabular-nums">
        {{ filteredRows.length.toLocaleString() }}개 중 {{ pageStart }}–{{ pageEnd }} · {{ page }} / {{ pageCount }} 페이지
      </span>
      <span v-if="rows.length">막대는 정렬한 열의 최댓값 기준입니다</span>
      <div class="flex gap-1">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-chevron-left"
          aria-label="이전 페이지"
          :disabled="page <= 1"
          @click="page -= 1"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-chevron-right"
          aria-label="다음 페이지"
          :disabled="page >= pageCount"
          @click="page += 1"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends object">
import type { TableColumn } from '@nuxt/ui'
import type { SortingState, TableMeta } from '@tanstack/vue-table'
import type { RankingTableState } from '~/utils/rankingTable'
import { analyticsTableUi } from '~/utils/tableUi'

// Generic ranking table — Align (by eqp_id) and Meas (by recipe) panels
// share the same pagination/sort/search/Excel machinery and only differ in
// columns and which row fields drive the filter. Pulling this out keeps
// FailIssueView focused on layout instead of repeating table boilerplate.
const props = defineProps<{
  title: string
  searchPlaceholder: string
  rows: readonly T[]
  columns: TableColumn<T>[]
  sortableIds: readonly string[]
  // Per sort column: rows that stay below the rest in BOTH directions (a rate
  // from too few runs must not lead an ascending sort either).
  pinLast?: Readonly<Record<string, (row: T) => boolean>>
  defaultSortId: string
  // Returned true if a row matches the lowercased search term. Owned by
  // the parent so the search columns can stay typed per panel.
  searchPredicate: (row: T, term: string) => boolean
  resetKey?: unknown
  // A new answer is on its way and `rows` are still the previous one: they stay
  // readable, and say so, but cannot leave the page as the new range's.
  pending?: boolean
  // UTable's own `meta`, passed through for per-row classes (a panel that
  // dims rows which carry no data).
  meta?: TableMeta<T>
  downloadLabel?: string
}>()

const emit = defineEmits<{
  'download': [rows: T[]]
  'copy': [rows: T[]]
  // See RankingTableState — panels that render beside the table need the view
  // it is showing, not just the rows they handed in.
  'update:state': [state: RankingTableState<T>]
}>()

const downloadLabel = computed(() => props.downloadLabel ?? 'Excel')

// `title-extra` and `chart` are ours, and the sortable cells are wrapped with
// their bar above, so none of them may also reach UTable by the passthrough.
const slots = useSlots()
const tableSlots = computed(() => {
  const own = new Set(['title-extra', 'chart', ...props.sortableIds.map(id => `${id}-cell`)])
  return Object.fromEntries(Object.entries(slots).filter(([name]) => !own.has(name)))
})

const DISPLAY_MODES = [
  { value: 'table', label: '표', icon: 'i-lucide-table-2' },
  { value: 'chart', label: '막대 차트', icon: 'i-lucide-bar-chart-horizontal' }
] as const
const display = ref<typeof DISPLAY_MODES[number]['value']>('table')

const sk = useChartPalette()

const pageSizeOptions = PAGE_SIZE_OPTIONS

const search = ref('')
const pageSize = ref('25')
const pageSizeNumber = computed(() => Number.parseInt(pageSize.value, 10))
const page = ref(1)
const sorting = ref<SortingState>([{ id: props.defaultSortId, desc: true }])

const columnId = (column: TableColumn<T>) => String(column.id ?? ('accessorKey' in column ? column.accessorKey : ''))
const headerOf = (id: string) => props.columns.find(column => columnId(column) === id)?.header

// Numbers right-aligned, and the sorted one wide enough to hold its bar.
const tableColumns = computed<TableColumn<T>[]>(() => props.columns.map((column) => {
  const id = columnId(column)
  if (!props.sortableIds.includes(id)) return column
  const width = sorting.value[0]?.id === id ? 'w-[32%]' : ''
  return {
    ...column,
    enableSorting: true,
    meta: { class: { th: `text-right ${width}`, td: 'text-right font-mono tabular-nums' } }
  } as TableColumn<T>
}))

const toggleSort = (id: string) => {
  const current = sorting.value[0]
  sorting.value = [{ id, desc: current?.id === id ? !current.desc : true }]
}

type CellContext = { row: { original: unknown }, column: { columnDef: { cell?: unknown } }, getValue: () => unknown }
const cellText = (ctx: CellContext) => {
  const { cell } = ctx.column.columnDef
  return typeof cell === 'function' ? cell(ctx) : ctx.getValue()
}

const getSortableNumber = (row: T, id: string) => {
  const value = (row as Record<string, unknown>)[id]
  return typeof value === 'number' ? value : 0
}

// A pinned row (a rate from too few runs) neither sets the scale nor draws a bar.
const barMax = computed(() => {
  const id = sorting.value[0]?.id
  if (!id) return 0
  const pinned = props.pinLast?.[id]
  return props.rows.reduce((max, row) => pinned?.(row) ? max : Math.max(max, getSortableNumber(row, id)), 0)
})
const barWidth = (row: T, id: string) =>
  barMax.value > 0 && !props.pinLast?.[id]?.(row)
    ? `${getSortableNumber(row, id) / barMax.value * 100}%`
    : '0'

const filteredRows = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return [...props.rows]
  return props.rows.filter(r => props.searchPredicate(r, q))
})

const sortedRows = computed(() => {
  const current = sorting.value[0]
  if (!current) return filteredRows.value
  const id = current.id
  const dir = current.desc ? -1 : 1
  const pinned = props.pinLast?.[id]
  return [...filteredRows.value].sort((a, b) => {
    if (pinned && pinned(a) !== pinned(b)) return pinned(a) ? 1 : -1
    const av = getSortableNumber(a, id)
    const bv = getSortableNumber(b, id)
    return (av - bv) * dir
  })
})

// With nothing to draw, the table is what says so.
const showsChart = computed(() => Boolean(slots.chart) && display.value === 'chart' && sortedRows.value.length > 0)

const { pageCount, pageStart, pageEnd, pagedRows } = usePagedRows(
  sortedRows, pageSizeNumber, page
)

// Reset to page 1 on any user filter/sort change or when the parent
// signals scope change via resetKey.
watch([search, pageSize, sorting, () => props.resetKey], () => {
  page.value = 1
})

// The card scrolls inside itself, so a new order or page starts at its top.
const table = useTemplateRef<{ $el: HTMLElement }>('table')
watch([page, search, pageSize, sorting, () => props.resetKey], () => table.value?.$el.scrollTo(0, 0), { flush: 'post' })

// `immediate` so a listening parent is populated on first render rather than
// staying empty until the user touches a sort header.
watch(
  [search, sorting, sortedRows],
  ([term, sort, rows]) => emit('update:state', {
    search: term,
    sorting: sort,
    sortedRows: rows
  }),
  { immediate: true }
)

const emitDownload = () => {
  emit('download', sortedRows.value)
}

const emitCopy = () => {
  emit('copy', sortedRows.value)
}
</script>
