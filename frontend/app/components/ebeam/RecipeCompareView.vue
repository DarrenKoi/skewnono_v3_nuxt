<template>
  <div class="mx-auto w-full max-w-[1440px] space-y-4">
    <EbeamMetaBar
      :eyebrow="identity"
      title="Recipe 비교"
      subtitle="선택한 recipe들의 파라미터·측정 설정을 나란히/분포로 비교합니다."
      :stats="metaStats"
    />

    <div
      v-if="!compareAllowed"
      class="dashboard-surface rounded-2xl px-6 py-12 text-center"
    >
      <UIcon
        name="i-lucide-scale"
        class="mx-auto h-6 w-6 text-(--sk-ink-muted)"
      />
      <p
        v-if="containsFallback"
        class="mt-2 sk-body"
      >
        OpenSearch fallback Recipe는 아직 비교하기를 지원하지 않습니다.
      </p>
      <p
        v-else
        class="mt-2 sk-body"
      >
        비교하려면 recipe를 2개 이상 선택하세요.
      </p>
      <p
        v-if="containsFallback"
        class="mt-1 sk-meta"
      >
        횡전개 또는 측정 이력을 이용해주세요.
      </p>
      <UButton
        class="mt-3"
        size="sm"
        color="neutral"
        variant="outline"
        label="Recipe 검색으로"
        :to="backRoute"
      />
    </div>

    <template v-else>
      <EbeamRecipeCompareRecipeSetBar
        :entries="entries"
        :back-route="backRoute"
        :can-export="!!data && selectedParameters.length > 0"
        @remove="remove"
        @download="downloadExcel"
      />

      <div
        v-if="!pending && !error && missing.length"
        class="rounded-2xl border border-(--sk-warn-border) bg-(--sk-warn-soft) px-4 py-3"
        role="status"
      >
        <p class="flex items-center gap-1.5 sk-body text-(--sk-warn-ink)">
          <UIcon
            name="i-lucide-triangle-alert"
            class="h-4 w-4 shrink-0"
          />
          recipe {{ missing.length }}개를 찾지 못해 비교에서 뺐습니다.
        </p>
        <ul class="mt-1.5 flex flex-wrap gap-1.5">
          <li
            v-for="item in missing"
            :key="recipePairKey(item.fab_name, item.recipe_name)"
            :title="item.reason"
            class="inline-flex items-center gap-1 rounded-[var(--sk-r-chip)] bg-(--sk-muted-surface) px-2 py-1 font-mono text-xs text-(--sk-ink-muted)"
          >
            {{ item.recipe_name }}
            <span
              v-if="multiFab"
              class="sk-fab-badge"
            >
              {{ item.fab_name }}
            </span>
          </li>
        </ul>
      </div>

      <AppLoadingState
        v-if="pending"
        title="비교 데이터를 불러오는 중입니다."
        :description="isLargeCompare ? LARGE_COMPARE_NOTICE : undefined"
      />

      <div
        v-else-if="error"
        class="dashboard-surface rounded-2xl px-6 py-12 text-center"
      >
        <UIcon
          name="i-lucide-circle-alert"
          class="mx-auto h-6 w-6 text-rose-500"
        />
        <p class="mt-2 sk-body text-rose-600 dark:text-rose-300">
          비교 데이터를 불러오지 못했습니다.
        </p>
        <p
          v-if="isLargeCompare"
          class="mt-1 sk-meta"
        >
          recipe 수를 줄여 다시 시도해 주세요. {{ LARGE_COMPARE_NOTICE }}
        </p>
        <UButton
          class="mt-3"
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-refresh-cw"
          label="Retry"
          @click="refresh()"
        />
      </div>

      <template v-else-if="recipes.length">
        <div class="flex flex-wrap gap-1.5">
          <span
            v-for="recipe in recipes"
            :key="recipePairKey(recipe.fab_name, recipe.recipe_id)"
            class="inline-flex items-center gap-1 rounded-[var(--sk-r-chip)] bg-(--sk-muted-surface) px-2 py-1 font-mono text-xs text-(--sk-ink)"
          >
            {{ recipe.recipe_id }}
            <span
              v-if="multiFab"
              class="sk-fab-badge"
            >
              {{ recipe.fab_name }}
            </span>
          </span>
        </div>

        <EbeamRecipeCompareParameterSelector
          v-model="selectedParameters"
          :rows="overlapRows"
          :columns="compareColumns"
        />

        <section
          v-if="selectedParameters.length"
          class="dashboard-surface rounded-2xl p-4"
        >
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <div class="flex flex-wrap gap-1">
              <SkNavPill
                v-for="param in selectedParameters"
                :key="param"
                size="sm"
                :label="param"
                :active="activeParam === param"
                @click="activeParam = param"
              />
            </div>
            <div class="ml-auto flex items-center gap-2">
              <UCheckbox
                v-model="diffOnly"
                label="차이만 보기"
                class="text-xs text-(--sk-ink-muted)"
              />
              <div class="flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
                <button
                  type="button"
                  class="rounded-md px-3 py-1 text-xs font-semibold transition"
                  :class="viewMode === 'matrix' ? 'bg-white shadow-sm dark:bg-zinc-950' : 'text-(--sk-ink-muted)'"
                  @click="viewMode = 'matrix'"
                >
                  나란히
                </button>
                <button
                  type="button"
                  class="rounded-md px-3 py-1 text-xs font-semibold transition"
                  :class="viewMode === 'grouping' ? 'bg-white shadow-sm dark:bg-zinc-950' : 'text-(--sk-ink-muted)'"
                  @click="viewMode = 'grouping'"
                >
                  분포
                </button>
              </div>
            </div>
          </div>

          <div class="mb-3 flex flex-wrap gap-1.5">
            <SkNavPill
              v-for="s in IMAGE_SLOTS"
              :key="s.key"
              size="sm"
              :label="s.stage"
              :active="activeSlot === s.key"
              @click="activeSlot = s.key"
            />
          </div>

          <EbeamRecipeCompareMatrix
            v-if="viewMode === 'matrix'"
            :recipes="recipes"
            :parameter="activeParam"
            :slot-key="activeSlot"
            :diff-only="diffOnly"
            :details="cellDetails"
            :tool-slug="toolSlug"
          />
          <EbeamRecipeCompareGrouping
            v-else
            :recipes="recipes"
            :parameter="activeParam"
            :slot-key="activeSlot"
            :diff-only="diffOnly"
            :details="cellDetails"
          />
        </section>

        <div
          v-else
          class="dashboard-surface rounded-2xl px-6 py-10 text-center sk-body"
        >
          비교할 파라미터를 선택하세요. (공통 전체 선택을 눌러보세요.)
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { RecipeSearchToolType } from '~/composables/useRecipeSearchApi'
import type { RecipeCompareResponse } from '~/composables/useRecipeCompareApi'
import type { MetaBarStat } from '~/components/ebeam/MetaBar.vue'
import type { CompareColumn, CompareParamDetail } from '~/utils/recipeCompare'
import {
  COMPARE_SLOTS,
  GROUPING_DEFAULT_THRESHOLD,
  buildCompareWorkbook,
  buildOverlap,
  commonParameters,
  compareDetailKey,
  downloadCompareWorkbook,
  findParameter,
  imageFilenames,
  spansFabs
} from '~/utils/recipeCompare'
import { fetchParamDetailsChunked, slotsOf } from '~/composables/useRecipeParamDetail'
import { toolSlug as toBackendSlug } from '~/utils/toolType'
import { IMAGE_SLOTS, type ImageSlotKey } from '~/utils/recipeView'
import { recipesForCompare } from '~/utils/recipeSelection'
import { recipePairKey, recipePairSetKey } from '~/utils/recipePair'
import { buildFabSegment } from '~/utils/fab'

const props = defineProps<{
  fabs: string[]
  toolLabel: string
  toolType: RecipeSearchToolType
}>()

const fabSegment = computed(() => buildFabSegment(props.fabs))
const { entries, selected, remove } = useRecipeSelectionSet(props.toolType)
const { fetchCompare } = useRecipeCompareApi()

// The office opens each recipe's .idp off its tool one after another, so a
// large compare can outlast the server's request timeout.
// ponytail: count-based hint; drop it once compare batches per tool.
const LARGE_COMPARE_THRESHOLD = 10
const LARGE_COMPARE_NOTICE
  = `recipe가 ${LARGE_COMPARE_THRESHOLD}개를 넘으면 장비에서 파일을 하나씩 받아 오느라 오래 걸리고, 서버 응답 시간이 초과되어 연결이 끊길 수 있습니다.`
const isLargeCompare = computed(() => selected.value.length > LARGE_COMPARE_THRESHOLD)

const backRoute = computed(() => `/ebeam/${props.toolType}/${fabSegment.value}/recipe-search`)
const containsFallback = computed(() =>
  entries.value.some(entry => entry.source === 'opensearch')
)
const compareRecipes = computed(() => recipesForCompare(entries.value))
const compareAllowed = computed(() => compareRecipes.value !== null)
const cacheKey = computed(() => {
  const refs = compareRecipes.value
  return refs
    ? `recipe-compare:${props.toolType}:${recipePairSetKey(refs)}`
    : `recipe-compare:unsupported:${props.toolType}`
})

const { data, pending, error, refresh } = await useAsyncData<RecipeCompareResponse | null>(
  () => cacheKey.value,
  () => {
    const refs = compareRecipes.value
    return refs
      ? fetchCompare({
          toolType: props.toolType,
          recipes: refs
        })
      : Promise.resolve(null)
  },
  {
    watch: [cacheKey],
    default: () => null,
    getCachedData: payloadCache
  }
)

const recipes = computed(() => data.value?.recipes ?? [])
const missing = computed(() => data.value?.missing ?? [])
// recipe_id alone collides when the same recipe name is compared across two
// fabs, so every compare surface is keyed on the pair.
const compareColumns = computed<CompareColumn[]>(
  () => recipes.value.map(r => ({ recipe_id: r.recipe_id, fab_name: r.fab_name })))
// Asked of the compared recipes, not of the response's echoed `fab_names`:
// one predicate, one input, so the chip cannot appear on this row and not in
// the matrix beside it.
const multiFab = computed(() => spansFabs(recipes.value))
const overlapRows = computed(() => buildOverlap(recipes.value))

const selectedParameters = ref<string[]>([])
const activeParam = ref('')
const activeSlot = ref<ImageSlotKey>('img_meas1')
const diffOnly = ref(false)
const viewMode = ref<'matrix' | 'grouping'>('matrix')

// On first load, default the parameter selection to common params and the view
// mode to grouping for large sets. On later dataset changes (user adds/removes a
// recipe) keep their picks — only drop parameters that no longer exist, and leave
// the view mode alone.
const initialized = ref(false)
watch(overlapRows, (rows) => {
  if (rows.length === 0) return
  const common = commonParameters(rows)

  if (!initialized.value) {
    initialized.value = true
    selectedParameters.value = common.length ? common : [rows[0]!.parameter]
    viewMode.value = recipes.value.length > GROUPING_DEFAULT_THRESHOLD ? 'grouping' : 'matrix'
    return
  }

  const available = new Set(rows.map(r => r.parameter))
  const stillValid = selectedParameters.value.filter(p => available.has(p))
  if (stillValid.length !== selectedParameters.value.length) {
    selectedParameters.value = stillValid.length
      ? stillValid
      : (common.length ? common : [rows[0]!.parameter])
  }
}, { immediate: true })

// Keep activeParam valid as the selection changes.
watch(selectedParameters, (params) => {
  if (!params.includes(activeParam.value)) {
    activeParam.value = params[0] ?? ''
  }
}, { immediate: true })

const identity = computed(() => `${props.toolLabel} · ${props.fabs.join(' + ')}`)
const metaStats = computed<MetaBarStat[]>(() => [
  // Recipes actually compared — skipped ones are listed in `missing`. Until the
  // response lands, the selection count is the best answer.
  { key: 'recipes', label: 'Recipes', value: (data.value ? recipes.value.length : selected.value.length).toLocaleString(), tone: 'accent' },
  { key: 'params', label: 'Params', value: selectedParameters.value.length.toLocaleString(), tone: 'neutral' }
])

const toolSlug = computed(() => toBackendSlug(props.toolType))

/**
 * Settings for the VISIBLE cell only — one item per recipe, one request.
 *
 * CompareMatrix and CompareGrouping both scope to a single (parameter, slot)
 * pair, so a cell needs N files rather than the N x M cross-product. As N
 * separate GETs this could exhaust the shared 50 req / 5 s per-user budget on
 * /api/*; as one POST it is one request.
 */
const cellDetails = ref<(CompareParamDetail | null)[]>([])
const detailCache = new Map<string, CompareParamDetail>()

/** The (recipe, parameter) pairs still worth asking the tool for.
 *
 * Built once and reused for both the request and the re-keying of its results,
 * so the "results come back in request order" coupling exists in one place
 * instead of being re-derived by two loops kept in step by a cursor.
 */
function missingPairs(parameters: string[]) {
  return recipes.value.flatMap(recipe =>
    parameters
      .filter(parameter =>
        findParameter(recipe, parameter)
        && !detailCache.has(compareDetailKey(recipe.fab_name, recipe.recipe_id, parameter)))
      .map(parameter => ({ recipe, parameter }))
  )
}

async function fetchInto(pairs: ReturnType<typeof missingPairs>) {
  if (!pairs.length) return
  const details = await fetchParamDetailsChunked(toolSlug.value, pairs.map(
    ({ recipe, parameter }) => ({
      locator: recipe.locator,
      parameter,
      slots: slotsOf(findParameter(recipe, parameter)!.images)
    })
  ))
  pairs.forEach(({ recipe, parameter }, index) => {
    const detail = details[index]
    if (detail) detailCache.set(compareDetailKey(recipe.fab_name, recipe.recipe_id, parameter), detail)
  })
}

// The cell currently being fetched; a later selection must win even if its
// response lands first.
const inFlight = ref('')

async function loadCellDetails() {
  const parameter = activeParam.value
  if (!parameter || !recipes.value.length) {
    cellDetails.value = []
    return
  }
  inFlight.value = parameter
  try {
    await fetchInto(missingPairs([parameter]))
  } catch (err) {
    console.error('param-detail fetch failed', err)
  }
  if (inFlight.value !== parameter) return
  cellDetails.value = recipes.value.map(
    r => detailCache.get(compareDetailKey(r.fab_name, r.recipe_id, parameter)) ?? null
  )
}

watch([activeParam, recipes], () => {
  void loadCellDetails()
}, { immediate: true })

const downloadExcel = async () => {
  if (!recipes.value.length || !selectedParameters.value.length) return
  try {
    // The workbook covers EVERY selected parameter, not just the visible cell,
    // so it bulk-fetches first — only the pairs browsing has not already
    // cached, and chunked, because the server caps one request at 200 items.
    const parameters = selectedParameters.value
    await fetchInto(missingPairs(parameters))
    const workbook = buildCompareWorkbook(recipes.value, parameters, detailCache)
    const slot = COMPARE_SLOTS.find(s => s.key === activeSlot.value)
    const imageBlock = (slot && activeParam.value)
      ? {
          sheetName: slot.stage,
          parameter: activeParam.value,
          images: imageFilenames(recipes.value, activeParam.value, activeSlot.value)
        }
      : undefined
    await downloadCompareWorkbook(
      workbook,
      `recipe-compare_${props.toolType}_${props.fabs.join('+').toLowerCase()}.xlsx`,
      imageBlock
    )
  } catch (err) {
    console.error('Excel export failed', err)
  }
}
</script>
