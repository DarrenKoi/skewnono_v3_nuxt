<template>
  <div class="flex min-h-[820px] flex-col gap-3 lg:h-full">
    <EbeamMetaBar
      flat
      :eyebrow="`AFM · ${toolName}`"
      title="AFM Recipe 현황"
      :stats="stats"
      cadence="목록은 30분마다 갱신 · 3개월 보존"
    >
      <template #toggle>
        <nav
          class="flex flex-wrap gap-1"
          aria-label="AFM 장비"
        >
          <SkNavPill
            v-for="tool in fabs.flatMap(group => group.tools)"
            :key="tool.id"
            size="sm"
            :to="`/afm/${tool.id}/recipes`"
            :active="tool.id === toolId"
            :label="tool.label"
          />
        </nav>
      </template>
    </EbeamMetaBar>

    <AppLoadingState
      v-if="pending"
      title="측정 목록을 불러오는 중입니다."
    />

    <div
      v-else-if="error"
      class="dashboard-surface flex flex-1 flex-col items-center justify-center gap-2 rounded-(--sk-r-card) text-sm text-(--sk-bad-ink)"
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

    <AppEmptyState
      v-else-if="board.recipes.length === 0"
      icon="i-lucide-list-tree"
      title="Recipe 이름이 있는 측정이 없습니다."
      :description="board.unnamed ? `측정 ${board.unnamed}건 모두 Recipe 이름이 비어 있습니다.` : '이 장비의 측정 목록이 비어 있습니다.'"
    />

    <template v-else>
      <div
        class="flex shrink-0 flex-wrap items-center gap-2"
        role="search"
      >
        <UInput
          v-model="state.query"
          type="search"
          icon="i-lucide-search"
          autocomplete="off"
          placeholder="Recipe 이름"
          aria-label="Recipe 이름 검색"
          class="w-[300px]"
        />
        <span class="mx-1 h-5 w-px bg-(--sk-border)" />
        <div
          class="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="사용 시기"
        >
          <SkChip
            v-for="chip in chips"
            :key="chip.label"
            size="sm"
            :label="chip.label"
            :count="chip.count"
            :active="state.tile === chip.value"
            @click="state.tile = chip.value"
          />
        </div>
        <span class="sk-meta"><b class="sk-value-num">{{ shown.length }}</b> / {{ board.recipes.length }}종</span>
        <span class="ml-auto sk-meta">처음 · 마지막 측정과 건수는 목록에 남아 있는 최근 3개월 자료 기준입니다</span>
      </div>

      <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_540px]">
        <AfmRecipesTable
          v-model:sort="state.sort"
          :recipes="shown"
          :most="most"
          :peak="peak"
          :picked="picked?.recipe ?? null"
          @pick="state.recipe = $event"
          @reset="Object.assign(state, { query: '', tile: null })"
        />
        <AfmRecipesDetail
          v-if="picked"
          v-model:only-open="state.onlyOpen"
          :tool-id="toolId"
          :recipe="picked"
        />
        <AppEmptyState
          v-else
          icon="i-lucide-list-tree"
          title="Recipe 를 고르세요."
          :description="state.recipe ? `고른 ${state.recipe} 은(는) 지금 조건의 목록에 없습니다.` : '왼쪽 표에서 행을 누르면 일별 건수와 측정이 나옵니다.'"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  DEFAULT_RECIPE_SORT,
  RECENT_DAYS,
  STALE_DAYS,
  filterRecipes,
  recipeBoard,
  sortRecipes,
  tileCounts,
  usePeak,
  type RecipeTile
} from '~/utils/afmRecipes'

// `key` remounts the page per tool, so the route params are read once.
definePageMeta({
  key: route => route.path
})

const toolId = String(useRoute().params.tool ?? '')
const toolName = toolId.toUpperCase()
const { fabs } = useAfmToolData()

const { data: rows, pending, error, refresh } = useAfmDetailApi().useAfmTipRows(toolName)

// Days count back from today in the viewer's own time zone, as 측정 검색 does.
const today = useToday()
watch(rows, () => {
  today.value = todayStamp()
})
const board = computed(() => recipeBoard(rows.value ?? [], today.value))
const peak = computed(() => usePeak(board.value.recipes))
const most = computed(() => Math.max(...board.value.recipes.map(r => r.count)))

const stats = computed(() => {
  if (!rows.value) return []
  const { recipes, measured, unnamed, undated } = board.value
  return [
    { key: 'recipes', label: 'Recipe', value: `${recipes.length}종` },
    { key: 'measured', label: '측정', value: `${measured.toLocaleString()}건` },
    ...(unnamed ? [{ key: 'unnamed', label: '이름 없는 측정', value: `${unnamed}건 제외` }] : []),
    ...(undated ? [{ key: 'undated', label: '날짜 없는 측정', value: `${undated}건` }] : [])
  ]
})

// What was chosen outlives the page, so coming back from a measurement finds the
// list as it was left.
const state = useState(`afm-recipes:${toolId}`, () => ({
  query: '',
  tile: null as RecipeTile | null,
  sort: { ...DEFAULT_RECIPE_SORT },
  recipe: '',
  onlyOpen: false
}))

const chips = computed(() => {
  const counts = tileCounts(board.value.recipes)
  return [
    { value: null, label: '전체', count: board.value.recipes.length },
    { value: 'recent' as const, label: `최근 ${RECENT_DAYS}일 안에 측정`, count: counts.recent },
    { value: 'stale' as const, label: `${STALE_DAYS}일 넘게 측정 없음`, count: counts.stale },
    { value: 'once' as const, label: '1회만 측정', count: counts.once }
  ]
})

const shown = computed(() => sortRecipes(filterRecipes(board.value.recipes, state.value.query, state.value.tile), state.value.sort))
// A picked recipe the conditions hide is not swapped for another; it is back when
// they are.
const picked = computed(() => shown.value.find(r => r.recipe === state.value.recipe) ?? null)
// The first of the list opens by itself, and is then a pick like any other.
watch(board, ({ recipes }) => {
  // Not before the list is in: a pick coming back from a measurement is not lost
  // to an empty one.
  if (rows.value && !recipes.some(r => r.recipe === state.value.recipe)) state.value.recipe = shown.value[0]?.recipe ?? ''
}, { immediate: true })
</script>
