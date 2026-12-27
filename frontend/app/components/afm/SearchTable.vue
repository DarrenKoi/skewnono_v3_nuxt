<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3">
    <form
      class="flex shrink-0 flex-wrap items-center gap-2"
      role="search"
      @submit.prevent="cart.recordRecentSearch(state.query)"
    >
      <UInput
        v-model="state.query"
        type="search"
        icon="i-lucide-search"
        autocomplete="off"
        placeholder="Lot, Recipe, 날짜 (예: CMP T7HQR 12-25)"
        aria-label="AFM 측정 검색"
        class="w-[360px]"
        @change="cart.recordRecentSearch(state.query)"
      />
      <USelectMenu
        v-model="state.recipes"
        multiple
        :items="recipeNames"
        :search-input="recipeNames.length > 8 ? { placeholder: 'Recipe 검색' } : false"
        :content="{ align: 'start' }"
        :ui="{ content: scopeMenuUi.content, itemTrailingIcon: 'hidden' }"
        aria-label="Recipe 필터"
        color="neutral"
        variant="outline"
        trailing-icon="i-lucide-chevron-down"
        class="max-w-64"
        :class="state.recipes.length ? 'bg-(--sk-brand) text-(--sk-brand-fg) ring-(--sk-brand) hover:bg-(--sk-brand) [&_svg]:text-(--sk-brand-fg) [&_.sk-eyebrow]:text-(--sk-brand-fg)' : ''"
      >
        <template #default>
          <span class="sk-eyebrow">Recipe</span>
          <span class="truncate font-medium">{{ recipeLabel }}</span>
        </template>
        <template #item-leading="{ item }">
          <AppSelectCheck :checked="state.recipes.includes(item)" />
        </template>
        <template #item-trailing="{ item }">
          <span class="ml-auto pl-3 sk-value-num">{{ recipeCounts.get(item) ?? 0 }}</span>
        </template>
      </USelectMenu>

      <span class="mx-1 h-5 w-px bg-(--sk-border)" />
      <div
        class="flex items-center gap-1"
        role="group"
        aria-label="기간"
      >
        <span class="mr-1 sk-label">기간</span>
        <SkChip
          v-for="preset in PRESETS"
          :key="preset.label"
          size="sm"
          :label="preset.label"
          :active="state.days === preset.days"
          :title="preset.days === state.days && range ? `${range[0]} ~ ${range[1]}` : undefined"
          @click="state.days = preset.days"
        />
      </div>
      <span class="mx-1 h-5 w-px bg-(--sk-border)" />
      <div
        class="flex flex-wrap items-center gap-1"
        role="group"
        aria-label="상태"
      >
        <span class="mr-1 sk-label">상태</span>
        <SkChip
          v-for="item in chips"
          :key="item.value"
          size="sm"
          :label="item.label"
          :count="item.count"
          :active="state.only === item.value"
          @click="state.only = item.value"
        />
      </div>
      <UButton
        v-if="hasFilters"
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-rotate-ccw"
        label="초기화"
        @click="reset"
      />

      <div class="ml-auto flex items-center gap-1">
        <UPopover
          v-if="recentTerms.length"
          :content="{ align: 'end' }"
        >
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-lucide-search"
            label="최근 검색어"
          />
          <template #content="{ close }">
            <div class="w-64 p-2">
              <UButton
                v-for="term in recentTerms"
                :key="term"
                block
                size="sm"
                color="neutral"
                variant="ghost"
                :label="term"
                class="justify-start"
                @click="state.query = term; close()"
              />
              <UButton
                block
                size="sm"
                color="neutral"
                variant="ghost"
                icon="i-lucide-trash-2"
                label="최근 검색어 지우기"
                class="mt-1 justify-start"
                @click="cart.clearRecentSearches(); close()"
              />
            </div>
          </template>
        </UPopover>
        <AfmHistoryMenu :tool-id="toolId" />
      </div>
    </form>

    <section
      class="dashboard-surface flex min-h-0 flex-1 flex-col overflow-hidden rounded-(--sk-r-card)"
      aria-label="측정 목록"
    >
      <AppLoadingState
        v-if="pending"
        variant="inline"
        class="flex-1"
        title="측정 목록을 불러오는 중입니다."
      />
      <div
        v-else-if="error"
        class="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-(--sk-bad-ink)"
      >
        측정 목록을 불러오지 못했습니다.
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-rotate-ccw"
          label="다시 시도"
          @click="refresh()"
        />
      </div>
      <div
        v-else-if="!sorted.length"
        class="flex flex-1 flex-col items-center justify-center gap-1.5 text-center"
      >
        <p class="sk-body font-semibold">
          {{ rows.length ? '조건에 맞는 측정이 없습니다.' : '이 장비의 목록에 측정이 없습니다.' }}
        </p>
        <template v-if="rows.length">
          <p class="sk-meta">
            기간이나 상태를 넓혀 보세요. 담아 둔 그룹은 그대로 있습니다.
          </p>
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-rotate-ccw"
            label="조건 초기화"
            class="mt-1"
            @click="reset"
          />
        </template>
      </div>
      <template v-else>
        <div
          ref="scrollEl"
          class="min-h-0 flex-1 overflow-auto"
        >
          <table class="w-full border-collapse">
            <thead class="sticky top-0 z-10 bg-(--sk-surface) shadow-[inset_0_-1px_0_var(--sk-border)]">
              <tr>
                <th class="w-12" />
                <th
                  v-for="col in COLUMNS"
                  :key="col.label"
                  class="whitespace-nowrap px-3"
                  :class="col.num ? 'text-right' : 'text-left'"
                  :title="col.hint"
                  :aria-sort="col.key ? (state.sort === col.key ? (state.desc ? 'descending' : 'ascending') : 'none') : undefined"
                >
                  <button
                    v-if="col.key"
                    type="button"
                    class="inline-flex items-center gap-1 py-2.5 sk-label hover:text-(--sk-ink)"
                    @click="sortBy(col.key)"
                  >
                    {{ col.label }}
                    <UIcon
                      :name="state.sort !== col.key ? 'i-lucide-arrow-up-down' : state.desc ? 'i-lucide-arrow-down' : 'i-lucide-arrow-up'"
                      class="size-3"
                      :class="state.sort === col.key ? 'text-(--sk-ink)' : 'opacity-50'"
                    />
                  </button>
                  <span
                    v-else
                    class="sk-label"
                  >{{ col.label }}</span>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-(--sk-border-soft)">
              <tr
                v-for="row in pagedRows"
                :key="row.filename"
                class="cursor-pointer transition-colors duration-200 hover:bg-(--sk-muted-surface)"
                :class="cart.isInGroup(row.filename) ? 'bg-(--sk-muted-surface)' : ''"
                @click="openRow(row)"
              >
                <td
                  class="cursor-default pl-4"
                  @click.stop
                >
                  <AfmGroupCheck
                    class="my-0!"
                    :checked="cart.isInGroup(row.filename)"
                    :label="`${row.lotId} Slot ${row.slotNumber || '–'} ${recipeNameOf(row)} ${row.formattedDate} 그룹에 담기`"
                    :disabled="!groupRoom && !cart.isInGroup(row.filename)"
                    @toggle="cart.toggleGroup(row)"
                  />
                </td>
                <td class="whitespace-nowrap px-3 font-mono text-[13px] tabular-nums text-(--sk-ink-muted)">
                  {{ row.formattedDate || '기록 없음' }}
                </td>
                <td class="px-3">
                  <span class="flex items-center gap-2">
                    <NuxtLink
                      :to="hrefOf(row)"
                      class="truncate text-sm font-semibold text-(--sk-ink) hover:underline"
                      :title="row.filename"
                      @click.stop="visit(row)"
                    >{{ recipeNameOf(row) }}</NuxtLink>
                    <UBadge
                      v-if="row.measuredInfo"
                      :label="row.measuredInfo"
                      color="neutral"
                      variant="outline"
                      class="shrink-0"
                    />
                  </span>
                </td>
                <td class="whitespace-nowrap px-3 sk-value-num">
                  {{ row.lotId || '–' }}
                  <UBadge
                    v-if="repeatsOf(row) > 1"
                    :label="`${repeatsOf(row)}건`"
                    color="neutral"
                    variant="subtle"
                    class="ml-1"
                    :title="`같은 Lot·Slot 의 측정이 ${repeatsOf(row)}건 있습니다. 같은 웨이퍼인지는 측정 상세의 Sample ID 로 확인합니다.`"
                  />
                </td>
                <td class="px-3 text-right sk-value-num">
                  {{ row.slotNumber === '' ? '–' : row.slotNumber }}
                </td>
                <td class="px-3 text-right sk-value-num">
                  {{ row.points ?? '–' }}
                </td>
                <td class="px-3 text-right sk-value-num">
                  <UBadge
                    v-if="row.notCompleted"
                    :label="String(row.notCompleted)"
                    color="error"
                    variant="subtle"
                    class="font-mono"
                  />
                  <span
                    v-else
                    :class="row.notCompleted == null ? 'text-(--sk-ink-muted)' : ''"
                  >{{ row.notCompleted ?? '–' }}</span>
                </td>
                <td
                  class="px-3 text-right sk-value-num"
                  :class="row.invalid ? 'font-semibold text-(--sk-warn-ink)' : ''"
                >
                  {{ row.invalid ?? '–' }}
                </td>
                <td class="whitespace-nowrap px-3 font-mono text-xs text-(--sk-ink-muted)">
                  {{ row.tip || '기록 없음' }}
                </td>
                <!-- Fixed slots, so a missing kind reads as a gap in its own column. -->
                <td class="whitespace-nowrap px-3 sk-meta">
                  <span
                    v-for="kind in KINDS"
                    :key="kind.key"
                    class="inline-block"
                    :class="kind.width"
                  >{{ row[kind.key] ? kind.label : '' }}</span>
                </td>
                <td class="w-16 whitespace-nowrap pr-4 text-right sk-meta">
                  {{ viewed.has(row.filename) ? '조회함' : '' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-3 border-t border-(--sk-border) px-4 py-2">
          <span class="sk-meta"><b class="sk-value-num">{{ total.toLocaleString() }}</b>건 가운데 <b class="sk-value-num">{{ pageStart }}–{{ pageEnd }}</b> · 행을 누르면 측정 상세가 열립니다</span>
          <UButton
            v-if="hasFilters && gathered.length"
            class="ml-auto"
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-lucide-minus"
            :label="`이 결과에서 담은 ${gathered.length}건 빼기`"
            @click="cart.removeFromGroup(...gathered.map(row => row.filename))"
          />
          <UButton
            :class="hasFilters && gathered.length ? '' : 'ml-auto'"
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-lucide-plus"
            :label="latest.length ? `이 결과에서 최근 ${latest.length}건 ${cart.groupedData.value.length ? '더 ' : ''}담기` : groupRoom ? '더 담을 측정이 없습니다' : `그룹이 가득 찼습니다 (최대 ${AFM_GROUP_MAX}건)`"
            :disabled="!latest.length"
            @click="cart.addToGroup(...latest)"
          />
          <UPagination
            v-if="pageCount > 1"
            v-model:page="state.page"
            :total="total"
            :items-per-page="PAGE_SIZE"
            :sibling-count="1"
            size="sm"
          />
        </div>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { AfmMeasurement } from '~/composables/useAfmCart'
import type { AfmSortKey } from '~/utils/afmSearch'

const props = defineProps<{
  toolId: string
}>()

const PAGE_SIZE = 50

const cart = useAfmCart(props.toolId)
const recentTerms = cart.recentSearches
const groupRoom = cart.groupRoom
const { data: files, pending, error, refresh } = useAfmDetailApi().useAfmFiles(props.toolId.toUpperCase())
const rows = computed(() => files.value ?? [])

// The conditions outlive the page, so coming back from a measurement finds the
// list as it was left.
type Only = 'all' | 'open' | 'invalid' | 'repeat' | 'viewed'
const fresh = () => ({
  query: '',
  recipes: [] as string[],
  days: null as number | null,
  only: 'all' as Only,
  sort: 'time' as AfmSortKey,
  desc: true,
  page: 1
})
const state = useState(`afm-search:${props.toolId}`, fresh)
const reset = () => {
  const { sort, desc } = state.value
  state.value = { ...fresh(), sort, desc }
}
const hasFilters = computed(() =>
  !!state.value.query.trim() || state.value.recipes.length > 0 || state.value.days !== null || state.value.only !== 'all')

// 기간 counts back from today, in the viewer's own time zone. The list itself
// holds three months.
const today = ref(todayStamp())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  // A tab left open past midnight counts from the new day.
  clock = setInterval(() => {
    today.value = todayStamp()
  }, 60_000)
})
onBeforeUnmount(() => clearInterval(clock))
const PRESETS = [
  { label: '오늘', days: 1 },
  { label: '7일', days: 7 },
  { label: '30일', days: 30 },
  { label: '전체', days: null }
]
const range = computed(() => dateWindow(rows.value, state.value.days, today.value))

// Each recipe option carries how many measurements it has in the whole list.
const recipeCounts = computed(() => {
  const counts = new Map<string, number>()
  for (const row of rows.value) counts.set(recipeNameOf(row), (counts.get(recipeNameOf(row)) ?? 0) + 1)
  return counts
})
// A picked recipe the list no longer has stays, at 0, or nothing could unpick it.
const recipeNames = computed(() => [...new Set([...recipeCounts.value.keys(), ...state.value.recipes])].sort())
const recipeLabel = computed(() => {
  const picked = state.value.recipes
  return picked.length > 1 ? `${picked.length}개 선택` : picked[0] ?? `전체 ${recipeNames.value.length}종`
})

const repeats = computed(() => repeatCounts(rows.value))
const repeatsOf = (row: AfmMeasurement) => repeats.value.get(waferKey(row)) ?? 0
const viewed = computed(() => new Set(cart.viewHistory.value.map(item => item.filename)))

// What the chips count: the result of every other condition.
const scoped = computed(() => {
  const { query, recipes, days } = state.value
  return filterMeasurements(rows.value, { query, recipes, days, today: today.value })
})
const STATES: { value: Only, label: string, test: (row: AfmMeasurement) => boolean }[] = [
  { value: 'all', label: '전체', test: () => true },
  { value: 'open', label: '미완료 있음', test: row => (row.notCompleted ?? 0) > 0 },
  { value: 'invalid', label: '무효 있음', test: row => (row.invalid ?? 0) > 0 },
  { value: 'repeat', label: '같은 Lot·Slot 2건 이상', test: row => repeatsOf(row) > 1 },
  { value: 'viewed', label: '조회함', test: row => viewed.value.has(row.filename) }
]
const shown = computed(() => scoped.value.filter(STATES.find(item => item.value === state.value.only)!.test))
const chips = computed(() => STATES.map(item => ({ ...item, count: scoped.value.filter(item.test).length.toLocaleString() })))
const newest = computed(() => sortMeasurements(shown.value, 'time', true))
const sorted = computed(() => state.value.sort === 'time' && state.value.desc
  ? newest.value
  : sortMeasurements(shown.value, state.value.sort, state.value.desc))
const latest = computed(() => groupRoom.value ? latestToAdd(newest.value, cart.isInGroup, groupRoom.value) : [])
const gathered = computed(() => shown.value.filter(row => cart.isInGroup(row.filename)))

const COLUMNS: { label: string, key?: AfmSortKey, num?: boolean, hint?: string }[] = [
  { label: '측정 시각', key: 'time' },
  { label: 'Recipe', key: 'recipe' },
  { label: 'Lot', key: 'lot' },
  { label: 'Slot', num: true },
  { label: 'Point', key: 'points', num: true, hint: '스캔한 위치 수' },
  { label: '미완료 행', key: 'notCompleted', num: true, hint: 'State 가 COMPLETED 가 아닌 행 수입니다. Point 는 위치 수라 분모가 아닙니다.' },
  { label: '무효', key: 'invalid', num: true, hint: 'Valid 가 FALSE 인 행 수' },
  { label: '팁', hint: 'Tip ID · 카세트/포트/슬롯' },
  { label: '볼 수 있는 자료' },
  { label: '' }
]
const KINDS = [
  { key: 'hasData', label: 'Data', width: 'w-10' },
  { key: 'hasProfile', label: '프로파일', width: 'w-15' },
  { key: 'hasImage', label: 'Result', width: 'w-12' },
  { key: 'hasAlign', label: 'Align', width: 'w-10' },
  { key: 'hasTip', label: 'Tip', width: 'w-7' }
] as const

// Names read upward first; numbers and times start from the largest.
const sortBy = (key: AfmSortKey) => {
  state.value.desc = state.value.sort === key ? !state.value.desc : key !== 'recipe' && key !== 'lot'
  state.value.sort = key
}

const page = computed({
  get: () => state.value.page,
  set: (value) => {
    state.value.page = value
  }
})
const { total, pageCount, pageStart, pageEnd, pagedRows } = usePagedRows(sorted, PAGE_SIZE, page)
// A new result or order starts from its first page; a stored page that the list
// no longer reaches falls back to the last.
const scrollEl = ref<HTMLDivElement | null>(null)
watch(() => [state.value.query, state.value.recipes, state.value.days, state.value.only, state.value.sort, state.value.desc], () => {
  state.value.page = 1
  scrollEl.value?.scrollTo({ top: 0 })
})
watch([pageCount, () => pending.value], ([count, loading]) => {
  // A failed read says nothing about how many pages there are.
  if (!loading && !error.value && state.value.page > count) state.value.page = count
}, { immediate: true })
watch(() => state.value.page, () => scrollEl.value?.scrollTo({ top: 0 }))

const hrefOf = (row: AfmMeasurement) => `/afm/${props.toolId}/${encodeURIComponent(row.filename)}`
const visit = (row: AfmMeasurement) => {
  cart.recordRecentSearch(state.value.query)
  cart.addToHistory(row)
}
const openRow = (row: AfmMeasurement) => {
  // A drag that selected a Lot to copy also ends in a click.
  if (window.getSelection()?.toString()) return
  visit(row)
  navigateTo(hrefOf(row))
}
</script>
