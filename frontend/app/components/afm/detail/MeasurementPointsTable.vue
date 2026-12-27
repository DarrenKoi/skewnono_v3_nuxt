<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-(--sk-border-soft) px-4 py-2">
      <div class="flex items-center gap-1">
        <SkChip
          v-for="item in SCOPES"
          :key="item.value"
          tone="ink"
          :label="item.label"
          :active="scope === item.value"
          @click="scope = item.value"
        />
      </div>
      <span
        class="sk-value-num"
        :title="`유효 ${validCount}`"
      >{{ filteredRows.length }} / {{ scopeTotal }}행 · 유효 {{ validCount }}</span>
      <UInput
        v-model="search"
        type="search"
        icon="i-lucide-search"
        size="md"
        placeholder="행 검색 (보이는 컬럼)"
        aria-label="행 검색"
        class="w-52"
      />
      <div
        v-for="facet in facets"
        :key="facet.key"
        class="flex items-center gap-1"
      >
        <span class="mr-0.5 sk-meta">{{ facet.key === 'Lap' ? '회차' : facet.key }}</span>
        <SkChip
          label="전체"
          :active="!equals[facet.key]"
          @click="equals[facet.key] = ''"
        />
        <SkChip
          v-for="option in facet.options"
          :key="option.value"
          :label="option.label"
          :count="option.count"
          :active="equals[facet.key] === option.value"
          @click="equals[facet.key] = option.value"
        />
      </div>
      <UButton
        v-if="hasFilters"
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-rotate-ccw"
        label="필터 초기화"
        @click="resetFilters"
      />
      <!-- Labelled and counted rather than listing the picked names, which
           truncate to an unreadable "Point, X, Y, …" that hides what it is. -->
      <div class="ml-auto flex items-center gap-2">
        <span class="sk-meta">표시 컬럼</span>
        <USelectMenu
          v-model="visibleKeys"
          :items="columnItems"
          value-key="value"
          multiple
          size="md"
          icon="i-lucide-columns-3"
          aria-label="표시 컬럼 선택"
          class="w-48"
          :search-input="{ placeholder: '컬럼 검색' }"
        >
          <span class="truncate">
            컬럼 <b class="sk-value-num text-sm">{{ visibleKeys.filter(k => !STRUCTURAL_KEYS.includes(k)).length }}</b> / {{ columnItems.length }}
          </span>
        </USelectMenu>
      </div>
    </div>

    <p
      v-if="filteredRows.length === 0"
      class="px-4 py-10 text-center sk-body"
    >
      표시할 측정 포인트가 없습니다.
    </p>
    <template v-else>
      <div
        ref="scrollEl"
        class="min-h-0 flex-1 overflow-auto"
      >
        <table class="w-full">
          <thead class="sticky top-0 z-10 bg-(--sk-surface) shadow-[inset_0_-1px_0_var(--sk-border)]">
            <tr>
              <th
                v-for="col in visibleColumns"
                :key="col.key"
                class="whitespace-nowrap px-3 text-right first:text-left"
                :aria-sort="sort.key === col.key ? (sort.desc ? 'descending' : 'ascending') : 'none'"
              >
                <button
                  type="button"
                  class="inline-flex items-center gap-1 py-2 sk-label text-xs hover:text-(--sk-ink)"
                  :title="col.key === DELTA_KEY ? `${column} 의 블록 MEAN 과의 차이. 누르면 차이가 큰 순서로 놓습니다.` : col.key"
                  @click="toggleSort(col.key)"
                >
                  {{ col.label }}
                  <UIcon
                    :name="sort.key !== col.key ? 'i-lucide-arrow-up-down' : sort.desc ? 'i-lucide-arrow-down-wide-narrow' : 'i-lucide-arrow-up-narrow-wide'"
                    class="size-3"
                    :class="sort.key === col.key ? 'text-(--sk-ink)' : 'opacity-50'"
                  />
                </button>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-(--sk-border-soft)">
            <!-- A row is its point: clicking it, or Enter / Space on it, moves
                 the whole page there. -->
            <tr
              v-for="(row, i) in pagedRows"
              :key="i"
              tabindex="0"
              :data-selected="isRead(row) ? '' : undefined"
              class="cursor-pointer transition-colors duration-200 hover:bg-(--sk-muted-surface)"
              :class="[
                row.measurement_point === selected ? 'bg-(--sk-muted-surface)' : '',
                isRead(row) ? 'shadow-[inset_2px_0_0_var(--sk-ink)]' : ''
              ]"
              @click="emit('select', row)"
              @keydown.enter.space.prevent="emit('select', row)"
            >
              <td
                v-for="col in visibleColumns"
                :key="col.key"
                class="whitespace-nowrap px-3 py-1.5 text-right sk-value-num text-sm first:text-left"
                :class="[
                  isRead(row) ? 'font-semibold' : '',
                  row[col.key] === false ? 'text-(--sk-bad-ink)' : ''
                ]"
              >
                <!-- The bar grows from the middle: left of MEAN, right of it. -->
                <span
                  v-if="col.key === DELTA_KEY"
                  class="flex items-center justify-end gap-2"
                >
                  <span
                    aria-hidden="true"
                    class="relative h-2 w-24 border-x border-(--sk-border-soft)"
                  >
                    <span class="absolute inset-y-[-3px] left-1/2 w-px bg-(--sk-border)" />
                    <span
                      class="absolute inset-y-0 rounded-[2px]"
                      :style="deltaBar(row)"
                    />
                  </span>
                  <span class="w-14">{{ deltaOf(row) === null ? '–' : formatSignedNm(deltaOf(row)!, 2) }}</span>
                </span>
                <template v-else-if="col.key === 'measurement_point'">
                  {{ names.get(row.measurement_point)?.no }}
                </template>
                <template v-else>
                  {{ formatPointCell(row[col.key]) }}
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="filteredRows.length > PAGE_SIZE"
        class="flex shrink-0 justify-center border-t border-(--sk-border-soft) px-4 py-2"
      >
        <UPagination
          v-model:page="page"
          :total="filteredRows.length"
          :items-per-page="PAGE_SIZE"
          :sibling-count="1"
          size="sm"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { AfmDetailRow, AfmSummaryRow } from '~/composables/useAfmDetailApi'
import type { PointName } from '~/utils/afmDetail'
import type { PointColumn } from '~/utils/afmPointsTable'
import { SK_SCALE } from '~/utils/chartPalette'

// The 포인트 표 view: every row of the measurement, all blocks and laps.
const props = defineProps<{
  // Rows as the page tags them: with a `Block` column where a file has several.
  data: AfmDetailRow[]
  summary: AfmSummaryRow[]
  // The column picked above; its Δ gets a column of its own.
  column: string
  names: Map<string, PointName>
  selected: string
  // The block and lap the cards beside the table read; 0 is each point's last.
  block: string
  lap: number
}>()
// A row is a point in one block and lap, so all three are what a click picks.
const emit = defineEmits<{ select: [row: AfmDetailRow] }>()

const PAGE_SIZE = 100

const SCOPES = [{ value: 'all', label: '전체' }, { value: 'point', label: '선택 포인트' }] as const
const scope = ref<'all' | 'point'>('all')
const scopedPoint = computed(() => scope.value === 'point' ? props.selected : '')
const scopeTotal = computed(() => filterPointRows(props.data, { point: scopedPoint.value }).length)

const search = ref('')
const page = ref(1)

const allColumns = computed(() => derivePointColumns(props.data))
const columnItems = computed(() => allColumns.value
  .filter(c => !STRUCTURAL_KEYS.includes(c.key))
  .map(c => ({ label: c.label, value: c.key })))

// The column pick is shared by every measurement; resolvePointColumnKeys says
// what it means for a file whose columns differ.
const storedKeys = usePersistedState<string[]>(
  'afm-point-columns',
  'skewnono:afm.pointColumns',
  { default: () => [], normalize: normalizeStringArray }
)
const visibleKeys = computed({
  get: () => resolvePointColumnKeys(storedKeys.value, allColumns.value),
  set: (keys: string[]) => {
    storedKeys.value = mergePointColumnKeys(storedKeys.value, keys, allColumns.value)
  }
})

// Δ of the picked column, right after it: against the MEAN the tool wrote for
// the row's own block, so rows of two blocks stay comparable.
const DELTA_KEY = '\u0394'
const visibleColumns = computed<PointColumn[]>(() => allColumns.value
  .filter(c => visibleKeys.value.includes(c.key) || c.key === props.column)
  .flatMap(c => c.key === props.column ? [c, { key: DELTA_KEY, label: `Δ ${c.label}` }] : [c]))
const fallback = computed(() => fallbackBlock(props.summary))
const meanByBlock = computed(() => new Map(props.summary
  .filter(row => row.ITEM === 'MEAN')
  .map(row => [row.Site, summaryNumber(row[props.column])])))
const deltaOf = (row: AfmDetailRow): number | null => {
  const value = summaryNumber(row[props.column])
  const mean = meanByBlock.value.get(blockOf(row, fallback.value)) ?? null
  return value !== null && mean !== null ? value - mean : null
}
// The one row the cards show: of the point's rows in the block, the picked lap's
// or the last. The point's other rows are only tinted.
const readRow = computed(() => lapRows(props.data.filter(row =>
  row.measurement_point === props.selected && blockOf(row, fallback.value) === props.block), props.lap)[0])
const isRead = (row: AfmDetailRow) => row === readRow.value

// One scale for the whole measurement, so a filter never stretches a bar.
const deltaMax = computed(() => Math.max(0, ...props.data.map(row => Math.abs(deltaOf(row) ?? 0))))
const deltaBar = (row: AfmDetailRow) => {
  const delta = deltaOf(row)
  if (!delta || !deltaMax.value) return { display: 'none' }
  const width = Math.abs(delta) / deltaMax.value * 50
  return {
    width: `${width}%`,
    left: `${delta < 0 ? 50 - width : 50}%`,
    background: isValidRow(row) ? SK_SCALE[delta < 0 ? 0 : 3] : 'var(--sk-border)'
  }
}

// Exact-match filters per column; '' = not filtered. Block is offered only on a
// file that has more than one.
const equals = reactive<Record<string, string>>({})
const FACET_KEYS = ['State', 'Valid', 'Block', 'Lap']

const filters = computed(() => ({
  point: scopedPoint.value,
  search: search.value,
  // What is on screen, so the picked column is searched even when it is only
  // there because it was picked. Δ is computed, so no row has it to search.
  visibleKeys: visibleColumns.value.map(c => c.key).filter(key => key !== DELTA_KEY),
  equals
}))

// A header click sorts by it, a second turns it round, a third puts the point
// order back. Δ starts from the largest distance, whichever way it points.
const sort = reactive({ key: '', desc: false })
const toggleSort = (key: string) => {
  const first = key === DELTA_KEY
  if (sort.key !== key) Object.assign(sort, { key, desc: first })
  else if (sort.desc === first) sort.desc = !first
  else Object.assign(sort, { key: '', desc: false })
}
const sortValue = (row: AfmDetailRow): string | number | null => {
  if (sort.key === DELTA_KEY) {
    const delta = deltaOf(row)
    return delta === null ? null : Math.abs(delta)
  }
  const value = row[sort.key]
  return value === null || value === undefined || value === '' ? null : typeof value === 'boolean' ? Number(value) : value
}
const filteredRows = computed(() => {
  const rows = filterPointRows(props.data, filters.value)
  if (!sort.key) return rows
  const sign = sort.desc ? -1 : 1
  return rows
    .map(row => ({ row, value: sortValue(row) }))
    // An unmeasured cell goes last either way.
    .sort((a, b) => a.value === null || b.value === null
      ? Number(a.value === null) - Number(b.value === null)
      : sign * (typeof a.value === 'number' && typeof b.value === 'number' ? a.value - b.value : comparePoints(String(a.value), String(b.value))))
    .map(({ row }) => row)
})

// Options are the values the file actually has; each count is what picking it
// would show with the other filters left as they are.
const facets = computed(() => FACET_KEYS
  .map((key) => {
    const values = [...new Set(props.data.filter(row => key in row).map(row => String(row[key])))]
    const counts = facetCounts(props.data, filters.value, key)
    return {
      key,
      options: values.map(value => ({
        value,
        label: key === 'Valid' ? value.toUpperCase() : value,
        count: counts.get(value) ?? 0
      }))
    }
  })
  .filter(facet => facet.options.length > 1))

const hasFilters = computed(() => !!search.value.trim() || FACET_KEYS.some(key => equals[key]))
const resetFilters = () => {
  search.value = ''
  for (const key of FACET_KEYS) equals[key] = ''
}

const { pagedRows } = usePagedRows(filteredRows, PAGE_SIZE, page)
const validCount = computed(() => filteredRows.value.filter(row => row.Valid === true).length)

// A row read elsewhere (← →, an image, another lap) brings its page and then
// itself into view; a new filter or order starts from the top.
const scrollEl = ref<HTMLDivElement | null>(null)
watch([filteredRows, readRow], async ([rows, read], [before, wasRead]) => {
  // The row comes first: one of another block also changes the columns, and with
  // them the row list.
  if (read && read !== wasRead && rows.includes(read)) page.value = Math.floor(rows.indexOf(read) / PAGE_SIZE) + 1
  else if (rows !== before) page.value = 1
  await nextTick()
  scrollEl.value?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
})
</script>
