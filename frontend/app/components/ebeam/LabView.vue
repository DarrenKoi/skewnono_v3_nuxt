<template>
  <div class="flex h-full min-h-0 flex-col gap-3">
    <EbeamMetaBar
      flat
      :eyebrow="`${toolLabel} · ${fab}`"
      title="장비간 스큐 관리"
      :cadence="answered ? cadence : ''"
      :as-of="answered ? asOf : ''"
    >
      <template
        v-if="answered"
        #toggle
      >
        <SkNavPillGroup
          v-model="tab"
          :items="TABS"
          label="스큐 분석"
        />
      </template>
    </EbeamMetaBar>

    <!-- 조건 — 결과가 오면 한 줄로 접힙니다. 접힌 줄은 화면의 조건이 아니라 받은
         답의 값을 적으므로, 둘이 다를 때는 접히지 않습니다 (`editing`). -->
    <section
      ref="scopeEl"
      class="dashboard-surface shrink-0 rounded-[var(--sk-r-card)]"
      aria-label="비교 조건"
    >
      <template v-if="editing">
        <div class="grid grid-cols-[340px_minmax(0,1fr)_auto] gap-x-8 px-4 pb-3.5 pt-2.5">
          <EbeamScopeRecipe
            :recipe-id="recipeId"
            :recipe-names="recipeNames"
            :recipes-pending="recipesPending"
            :recipes-without-a-pair="recipesWithoutAPair"
            @update:recipe-id="onRecipe"
          />
          <!-- roster 는 sem-list 에서 오므로 요청 전에도 고를 수 있고, 여기서 고른
               장비만 서버에 요청합니다(2026-08-28). -->
          <EbeamToolGroupBar
            :tools="roster"
            :selected="pickedTools"
            :deviations="visibleDeviations"
            :window-label="cadence"
            :answered="answeredTools"
            :pending="rosterPending"
            @update:selected="onSelectedTools"
          />
          <EbeamRequestBar
            :window-weeks="windowWeeks"
            :disabled="missing.length > 0"
            :pending="tttmPending"
            @update:window-weeks="onWindow"
            @request="request"
          />
        </div>
        <div
          class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-b-[var(--sk-r-card)] border-t border-(--sk-border-soft) px-4 py-2"
          :class="{ 'bg-(--sk-warn-soft)': answered && stale && !tttmPending }"
        >
          <p
            role="status"
            class="sk-body"
          >
            <template v-if="tttmPending">
              측정 데이터를 모으는 중입니다. 지금 바꾸는 조건은 다음 요청부터 반영됩니다.
            </template>
            <template v-else>
              <template v-if="answered && stale">
                <b class="text-(--sk-ink)">조건이 바뀌었습니다.</b>
                아래는 <span class="font-mono">{{ payload?.recipe_id }}</span> · 장비 {{ basis.length }}대 · 최근 {{ payload?.window_weeks }}주 · 파라미터 {{ answeredParameters.join(', ') || '전체' }} 조건의 이전 결과이며, 데이터 요청을 누르면 새로 계산합니다.
              </template>
              <b
                v-if="missing.length"
                class="text-(--sk-bad-ink)"
              >{{ missing.join(' ') }}</b>
              <template v-else-if="!answered">
                장비 {{ pickedTools.length }}대 · 최근 {{ windowWeeks }}주{{ parameters.length ? ` · 파라미터 ${parameters.join(', ')}` : '' }}의 측정 데이터를 요청할 수 있습니다.
              </template>
              <template v-else-if="!stale">
                지금 결과의 조건입니다. 바꾸고 데이터 요청을 누르면 새로 계산합니다.
              </template>
            </template>
          </p>
          <EbeamScopeParameter
            v-if="parameterNames.length"
            class="ml-auto"
            :parameters="parameters"
            :parameter-names="parameterNames"
            @update:parameters="onParameters"
          />
          <UButton
            v-if="answered && !stale && !tttmPending"
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-chevron-up"
            :class="{ 'ml-auto': !parameterNames.length }"
            @click="open = false"
          >
            접기
          </UButton>
        </div>
      </template>
      <div
        v-else
        class="flex items-center gap-x-4 px-4 py-2"
      >
        <span
          class="min-w-0 truncate font-mono text-[15px] font-semibold text-(--sk-ink)"
          :title="payload?.recipe_id ?? ''"
        >{{ payload?.recipe_id }}</span>
        <span class="shrink-0 sk-field-label">장비 {{ basis.length }}대 · {{ cadence }}</span>
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-sliders-horizontal"
          class="shrink-0"
          @click="open = true"
        >
          조건 바꾸기
        </UButton>
        <EbeamScopeParameter
          v-if="parameterNames.length"
          class="ml-auto max-w-[60%] shrink-0 justify-end"
          :parameters="parameters"
          :parameter-names="parameterNames"
          @update:parameters="onParameters"
        />
      </div>
    </section>

    <!-- The gate is the RECIPE alone. The server does answer without one (it
         folds every measured recipe together), but that answer is a fleet-wide
         average nobody asked for, and it renders identically to a deliberately
         scoped one — so the page would be quoting a comparison the user never
         chose. -->
    <AppEmptyState
      v-if="!scopeReady"
      title="비교할 레시피를 고르세요."
      description="레시피와 장비를 정하고 데이터를 요청하면 추천 그룹, 배치도, 장비쌍 행렬, 추세를 한 번에 계산합니다."
      icon="i-lucide-mouse-pointer-click"
    />

    <AppLoadingState
      v-else-if="tttmPending"
      title="측정 데이터를 불러오는 중입니다."
    />

    <AppEmptyState
      v-else-if="tttmError"
      title="측정 데이터를 불러오지 못했습니다."
      description="조건은 그대로입니다. 데이터 요청을 다시 눌러 주세요."
      icon="i-lucide-triangle-alert"
    />

    <!-- Nothing asked yet: this page waits for the button. -->
    <AppEmptyState
      v-else-if="!payload"
      title="데이터를 요청하면 결과가 여기에 나타납니다."
      description="추천 그룹, 배치도, 장비쌍 행렬, 추세를 한 번의 요청으로 계산합니다."
      icon="i-lucide-database"
    />

    <AppEmptyState
      v-else-if="!payload.available"
      title="계산할 결과가 없습니다."
      :description="payload.summary"
      hint="레시피나 장비를 바꾸어 다시 요청할 수 있습니다."
      icon="i-lucide-scale"
    />

    <!-- min-h keeps the map readable while the condition card is open above it;
         the page scrolls then. -->
    <div
      v-else-if="tab === 'map'"
      class="grid min-h-[600px] flex-1 grid-cols-[minmax(0,1fr)_580px] gap-3"
    >
      <EbeamTttmFleetMap
        v-model:picked-tool="picked"
        :fleet="visibleFleet"
        :tools="visibleTools"
        :tolerance-index="toleranceIndex"
        :group-tools="primary?.tools"
        :blocked-pair="blockedPair"
        :pca="pca"
      >
        <EbeamToleranceKnob
          v-model="tolerance"
          :range="payload.tolerance_range"
          :tolerance-index="toleranceIndex"
          @commit="onTolerance"
        />
      </EbeamTttmFleetMap>
      <div class="flex min-h-0 flex-col gap-3">
        <EbeamTttmRecommendationCard
          v-model:picked-tool="picked"
          class="max-h-[65%] shrink-0 overflow-y-auto"
          :primary="primary"
          :others="others"
          :excluded="excluded"
          :subject="excludedSubject"
          :tools="visibleTools"
          :deviations="visibleDeviations"
          :action-limit="fleetActionLimit"
          :markers="visibleMarkers"
        />
        <EbeamPmPlanningTargets
          class="min-h-48 flex-1 overflow-y-auto"
          :target="tuning"
          :picked-tool="picked"
          :tools="visibleTools"
        />
      </div>
    </div>

    <EbeamTttmPairMatrix
      v-else-if="tab === 'matrix'"
      :cells="rankedCells"
      :tools="visibleTools"
      :group-size="primary?.n ?? 0"
    >
      <EbeamToleranceKnob
        v-model="tolerance"
        :range="payload.tolerance_range"
        :tolerance-index="toleranceIndex"
        @commit="onTolerance"
      />
    </EbeamTttmPairMatrix>

    <template v-else>
      <div class="grid grid-cols-[minmax(0,1fr)_420px] gap-3">
        <EbeamTttmTrendChart
          :trend="visibleTrend"
          :markers="visibleMarkers"
        />
        <EbeamTttmFleetStatus
          :deviations="windowDeviations"
          :tools="visibleTools"
          :cd="fleetCd"
          :window-label="cadence"
        />
      </div>
      <EbeamTttmMdcTimeline :history="visibleMdcHistory" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { preferredMatrix } from '~/composables/useTttmApi'
import {
  alignSkewMatrix,
  groupFromCells,
  pickPrimary,
  type GroupCell,
  type NbaGroup
} from '~/utils/tttmGrouping'
import {
  actionLimitNm,
  fractionOfLimit,
  resolveNominalCd,
  MONITOR_WAFER_CD_NM
} from '~/utils/tttmLimits'
import {
  applyTolerance,
  excludedTools,
  scoreCells,
  type CellInput
} from '~/utils/tttmCells'
import { subsetSkewMatrix, rebaseDeviations, windowResiduals } from '~/utils/tttmFleetSubset'
import { parameterPca } from '~/utils/parameterPca'
import { tuningTarget } from '~/utils/pmTuningTarget'

const props = defineProps<{
  fab: string
  toolLabel: string
  toolType: string
}>()

type Tab = 'map' | 'matrix' | 'trend'
const TABS: { value: Tab, label: string }[] = [
  { value: 'map', label: '추천 그룹 · 배치도' },
  { value: 'matrix', label: '장비쌍 행렬' },
  { value: 'trend', label: '추세' }
]
const tab = useState<Tab>('tttm-tab', () => 'map')

// The comparison scope, its recipe catalogue and the skew payload it selects.
//
// `manual`: the payload is asked for with a button and the request is narrowed
// to the picked tools — see utils/tttmRequest for why.
const {
  recipeId,
  parameters,
  windowWeeks,
  storedTolerance,
  recipeNames,
  recipesPending,
  recipesWithoutAPair,
  roster,
  rosterPending,
  pickedTools,
  payload,
  pending: tttmPending,
  error: tttmError,
  stale,
  requestCheck,
  parameterNames,
  scopeReady,
  onSelectedTools,
  onRecipe,
  onParameters,
  onWindow,
  onTolerance
} = useTttmScope(props.toolType, props.fab, { manual: true })

const answered = computed(() => payload.value?.available === true)
const missing = computed(() => [
  recipeId.value === null && '레시피를 고르세요.',
  pickedTools.value.length < 2 && '장비를 2대 이상 고르세요.'
].filter(text => text !== false))

// The conditions stay open until an answer to exactly them is on screen. A
// parameter pick asks again on its own, so it is not stale while it loads.
const open = ref(false)
const editing = computed(() =>
  open.value || !answered.value || !!tttmError.value || (stale.value && !tttmPending.value))

const request = async () => {
  open.value = true
  await requestCheck()
  // Edited while it was loading: this answer is already to an older question.
  open.value = stale.value
}

// The button that was pressed goes away with its half of the card.
const scopeEl = useTemplateRef('scopeEl')
watch(editing, async () => {
  const active = document.activeElement
  if (active !== document.body && !scopeEl.value?.contains(active)) return
  await nextTick()
  scopeEl.value?.querySelector('button')?.focus({ preventScroll: true })
})

const picked = ref<string | null>(null)

// Everything below is drawn from the ANSWER: its tools and its parameters,
// never the conditions being edited above it. The two were mixed once, and
// swapping a tool drew the old answer minus one under the new question.
const answeredTools = computed(() => (payload.value?.tools ?? []).map(t => t.eqp_id))
const answeredParameters = computed(() => payload.value?.selected_parameters ?? [])
const basis = answeredTools
watch(basis, (tools) => {
  if (picked.value && !tools.includes(picked.value)) picked.value = null
})

const visibleTools = computed(() =>
  (payload.value?.tools ?? []).filter(t => basis.value.includes(t.eqp_id))
)

// Pairwise data narrows exactly; consensus has to be RE-BASED on the kept
// subset, because the server computed it against the whole fleet's median.
// Pick the tier FIRST, then subset only the survivor.
//
// Equivalent because `preferredMatrix` is `direct ?? predicted` and subsetting
// never turns a matrix into null: pick-then-subset and subset-then-pick reach
// the same matrix.
const cellInputs = computed<CellInput[]>(() =>
  (payload.value?.occupied_cells ?? []).flatMap((c) => {
    const matrix = preferredMatrix(c)
    if (!matrix) return []
    return [{
      cell_id: c.cell_id,
      beam_condition: c.beam_condition,
      axis: c.axis,
      median_cd_nm: c.median_cd_nm,
      tier: c.tier,
      confidence: c.confidence,
      labels: c.labels,
      // ALIGNED, not merely subsetted. `groupFromCells` folds cells by positional index and throws unless every
      // cell carries the same tool list in the same order — which nothing
      // upstream promises. The throw would land inside this computed, blanking
      // the page rather than a card. One shared basis makes the invariant true
      // by construction, and a tool missing from a cell arrives as nulls,
      // which is what it is.
      matrix: alignSkewMatrix(matrix, basis.value)
    }]
  })
)

const visibleFleet = computed(() => ({
  matrix: subsetSkewMatrix(
    payload.value?.fleet_today.matrix ?? { tools: [], values: [] },
    basis.value
  ),
  // Unchanged by subsetting: the CD is a property of what was measured, not of
  // which tools the user chose to look at. Deselecting tools re-bases the
  // deviations but must not move the limit they are judged against.
  median_cd_nm: payload.value?.fleet_today.median_cd_nm ?? null
}))

// Median of each tool's daily residuals in the answered window, then
// re-centred on the visible basis. The picker uses the full answered basis.
const residuals = computed(() => windowResiduals(payload.value?.trend ?? []))
const windowDeviations = computed(() => rebaseDeviations(residuals.value, basis.value))
const visibleDeviations = computed<Record<string, number>>(() =>
  Object.fromEntries(windowDeviations.value.map(d => [d.eqp_id, d.deviation]))
)
// Resolved ONCE, for both cards that draw the PM/BM limit. `FleetStatus` used
// to re-resolve it from the same `fleet` prop while `ExcludedTools` took it as
// a prop from here — one number reached the screen by two mechanisms, so a
// change to the fallback would have moved the limit on one card and not the
// other, and the two sit two rows apart quoting each other's ±.
const fleetCd = computed(() => resolveNominalCd(visibleFleet.value.median_cd_nm))
const fleetActionLimit = computed(() => actionLimitNm(fleetCd.value.nm))

const inBasis = (eqp: string) => basis.value.includes(eqp)
const visibleTrend = computed(() => (payload.value?.trend ?? []).filter(p => inBasis(p.eqp_id)))
const visibleMarkers = computed(() =>
  (payload.value?.epoch_markers ?? []).filter(m => inBasis(m.eqp_id))
)
const visibleMdcHistory = computed(() =>
  (payload.value?.mdc_history ?? []).filter(m => inBasis(m.eqp_id))
)

// The map's placement: PCA over the picked parameters (every parameter when
// none is picked) of the tools in the basis. Null when the payload carries no
// usable profile column, and the map falls back to today's fleet matrix.
const pca = computed(() =>
  payload.value ? parameterPca(payload.value.parameter_profile, answeredParameters.value, basis.value) : null
)

// The knob's live value. A local ref for the DRAG and the persisted scope for
// the RESULT: the slider fires on every frame, and writing the scope on each
// one would re-render every control that reads it (see setTolerance). The
// stored value wins where there is one, and the payload's own default seeds it
// otherwise — clamped here rather than at the storage layer, because the range
// is a property of the answer and only exists once one has landed.
const tolerance = ref(0.05)
watch([storedTolerance, payload], ([stored, p]) => {
  const next = stored ?? p?.current_tolerance ?? tolerance.value
  tolerance.value = p
    ? Math.min(Math.max(next, p.tolerance_range.min), p.tolerance_range.max)
    : next
}, { immediate: true })

// The knob is nanometres because the server's tolerance_range is; grouping is
// CD-relative. This is the one place that conversion happens, so every surface
// below argues in the same units.
//
// Read at the monitor-wafer CD, because that is the CD every figure in this
// feature was quoted at: the default 0.05 nm becomes "a third of the action
// limit", and means that at every pattern size rather than only at 15 nm.
const toleranceIndex = computed(() =>
  fractionOfLimit(tolerance.value, MONITOR_WAFER_CD_NM)
)

// Scored once for the surfaces that read cells — the matrix tabs, the severity
// bars and the exclusion card. Ranking inside each
// component instead is how two of them end up disagreeing about which cell is
// worst.
//
// Split in two on purpose: `scoreCells` does the matrix walks and the sort and
// depends on the BASIS, while `applyTolerance` is the thin part that moves
// with the knob. A drag therefore re-runs only the second half.
const scoredCells = computed(() => scoreCells(cellInputs.value))
const rankedCells = computed(() => applyTolerance(scoredCells.value, toleranceIndex.value))

// The grouping engine needs each cell's CD already resolved: a cell whose median
// CD is null falls back to the monitor wafer here rather than inside the engine.
// Reads the SCORED list, not the ranked one — nothing here depends on the knob,
// so hanging it off the per-frame half would rebuild it on every drag frame.
const groupCells = computed<GroupCell[]>(() =>
  scoredCells.value.map(c => ({
    tier: c.cell.tier,
    confidence: c.cell.confidence,
    matrix: c.matrix,
    cdNm: c.cd.nm
  }))
)

const groups = computed<NbaGroup[]>(() =>
  groupFromCells(groupCells.value, toleranceIndex.value).filter(g => g.n >= 2)
)
const primary = computed(() => pickPrimary(groups.value))
const others = computed(() =>
  groups.value.filter(g => g !== primary.value).sort((a, b) => b.n - a.n)
)
const excluded = computed(() =>
  excludedTools(basis.value, primary.value?.tools ?? [], rankedCells.value)
)

// Same parameter space as the map. The basis goes along so that, when the
// knob leaves no group, the card can fall back to the COMPARED tools rather
// than to everything the profile knows about (a deselected tool must not
// quietly rejoin as a reference).
const tuning = computed(() =>
  payload.value
    ? tuningTarget(
        payload.value.parameter_profile,
        answeredParameters.value,
        primary.value?.tools ?? [],
        basis.value,
        picked.value,
        toleranceIndex.value
      )
    : null
)

// The excluded tool the card explains and the map draws a link for: the picked
// one, or the worst when the pick is in the group or there is none.
const excludedSubject = computed(() =>
  excluded.value.find(t => t.eqp_id === picked.value) ?? excluded.value[0] ?? null)
const blockedPair = computed(() =>
  excludedSubject.value?.exceeds ? excludedSubject.value.blocker : null)

const asOf = computed(() => (payload.value?.fetched_at ?? '').replace('T', ' ').slice(0, 16))
// From the payload's echo where there is one, so the readout names the span
// the server actually gathered; the stored choice stands in while in flight.
const cadence = computed(() => `최근 ${payload.value?.window_weeks ?? windowWeeks.value}주`)
</script>
