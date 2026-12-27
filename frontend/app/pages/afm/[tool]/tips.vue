<template>
  <div class="flex min-h-[820px] flex-col gap-3 lg:h-full">
    <EbeamMetaBar
      flat
      :eyebrow="`AFM · ${toolName}`"
      title="AFM 팁 모니터링"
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
            :to="`/afm/${tool.id}/tips`"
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
      v-else-if="allPoints.length === 0"
      icon="i-lucide-pen-tool"
      title="팁 값이 있는 측정이 없습니다."
      description="이 장비의 측정 목록에 팁 열(tip_id 등)이 아직 적재되지 않았습니다."
    />

    <template v-else>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <div
          class="flex items-center gap-1"
          role="group"
          aria-label="상태"
        >
          <span class="mr-1 sk-label">상태</span>
          <SkChip
            size="sm"
            label="전체"
            :count="units.length"
            :active="!state.onlyIssues"
            @click="state.onlyIssues = false"
          />
          <SkChip
            size="sm"
            label="이상 · 주의만"
            :count="issues.length"
            :active="state.onlyIssues"
            @click="state.onlyIssues = true"
          />
        </div>
        <UButton
          size="sm"
          color="neutral"
          variant="ghost"
          icon="i-lucide-locate"
          label="마지막으로 쓴 팁 보기"
          :disabled="!units.some(unit => unit.tip === last)"
          :title="last === null ? '마지막 측정에 팁이 기록되지 않았습니다' : units.some(unit => unit.tip === last) ? undefined : '이 Recipe 를 잰 적이 없는 팁입니다'"
          @click="showLast"
        />
        <span class="mx-1 h-5 w-px bg-(--sk-border)" />
        <USelectMenu
          :model-value="state.recipe ?? ALL"
          :items="recipeOptions"
          value-key="value"
          :search-input="recipeOptions.length > 8 ? { placeholder: 'Recipe 검색' } : false"
          :content="{ align: 'start' }"
          :ui="{ content: scopeMenuUi.content }"
          aria-label="Recipe"
          color="neutral"
          variant="outline"
          trailing-icon="i-lucide-chevron-down"
          class="max-w-80"
          :class="state.recipe === null ? '' : 'bg-(--sk-brand) text-(--sk-brand-fg) ring-(--sk-brand) hover:bg-(--sk-brand) [&_svg]:text-(--sk-brand-fg) [&_.sk-eyebrow]:text-(--sk-brand-fg)'"
          @update:model-value="state.recipe = $event === ALL ? null : $event"
        >
          <template #default>
            <span class="sk-eyebrow">Recipe</span>
            <span class="truncate font-medium">{{ state.recipe === null ? `전체 ${recipeOptions.length - 1}종` : state.recipe }}</span>
          </template>
          <template #item-trailing="{ item }">
            <span class="ml-auto pl-3 sk-value-num">{{ item.count }}</span>
          </template>
        </USelectMenu>
        <span class="sk-meta">{{ state.recipe === null ? '고르면 그 Recipe 의 측정만으로 다시 판정합니다' : `이 Recipe 의 측정 ${points.length}건만으로 기준 범위와 상태를 계산했습니다` }}</span>
        <p class="ml-auto sk-meta">
          기준 범위 = 같은 종류 팁의 중앙값 ± 3σ (MCNT 의 Tip Width 는 팁마다). 관리 한계나 규격이 아닌 참고 범위입니다.
        </p>
      </div>

      <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[430px_minmax(0,1fr)]">
        <AfmTipsList
          :units="listed"
          :counts="counts"
          :empty="units.length ? '이상 · 주의인 팁이 없습니다.' : '이 Recipe 를 잰 팁이 없습니다.'"
          :picked="picked?.tip ?? null"
          :last="last"
          @pick="pick"
        />

        <div
          v-if="picked"
          class="flex min-h-0 min-w-0 flex-col gap-3"
        >
          <section
            class="dashboard-surface flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 rounded-(--sk-r-card) px-4 py-3"
            aria-label="고른 팁의 판정"
          >
            <AfmTipsState :state="picked.state" />
            <div class="min-w-0">
              <p class="font-mono text-base font-bold text-(--sk-ink)">
                {{ picked.tip }}
              </p>
              <p class="sk-meta">
                {{ shortTime(picked.points[0]!.time) }} – {{ shortTime(picked.points.at(-1)!.time) }} · 측정 <b class="sk-value-num">{{ picked.points.length }}</b>건 · 마지막 Mileage <b class="sk-value-num">{{ tipValue('mileage', picked.points.findLast(point => point.mileage !== null)?.mileage ?? null) }}</b>
              </p>
            </div>
            <span class="h-9 w-px bg-(--sk-border)" />
            <p class="text-base text-(--sk-ink)">
              <b class="font-semibold">{{ verdict.head }}</b>
              <template v-if="verdict.values">
                · 벗어난 값 <b class="font-semibold text-(--sk-bad-ink)">{{ verdict.values }}</b>
              </template>
              <span
                v-if="verdict.rest"
                class="ml-2 sk-meta"
              >{{ verdict.rest }}</span>
            </p>
          </section>

          <AfmTipsEvidence
            v-model:all="state.all"
            :unit="picked"
            :tool-id="toolId"
            :selected="selected?.key ?? null"
            @select="selectRow"
          />

          <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,1fr)_400px]">
            <section
              class="dashboard-surface flex min-h-0 min-w-0 flex-col overflow-hidden rounded-(--sk-r-card)"
              aria-label="값의 추이"
            >
              <div class="flex shrink-0 flex-wrap items-center justify-between gap-x-4 border-b border-(--sk-border) px-4">
                <SkNavPillGroup
                  :model-value="param"
                  :items="paramTabs"
                  label="값"
                  @update:model-value="state.param = $event"
                />
                <span class="sk-meta">{{ caption }}</span>
              </div>
              <AfmTipsParamChart
                :key="`${picked.tip}|${state.recipe}|${round}`"
                :unit="picked"
                :param="param"
                :reseats="reseats"
                :selected="selected?.key ?? null"
                :export-name="`${toolId}-tip-${picked.tip}`"
                @select="selectPoint"
              />
              <p class="shrink-0 border-t border-(--sk-border-soft) px-4 py-1.5 sk-meta">
                <template v-if="selected">
                  고른 측정 <b class="sk-value-num">{{ shortTime(selected.time) }}</b> · {{ selected.recipe }} · {{ selected.lot }} ·
                  <NuxtLink
                    :to="`/afm/${toolId}/${encodeURIComponent(selected.key)}`"
                    class="font-semibold text-(--sk-ink) underline"
                  >측정 상세</NuxtLink>
                </template>
                <template v-else>
                  차트나 표에서 측정을 누르면 두 곳에 함께 표시합니다
                </template>
              </p>
            </section>
            <AfmTipsRecipeSpread
              v-model:recipe="state.recipe"
              :unit="picked"
            />
          </div>
        </div>
        <AppEmptyState
          v-else
          icon="i-lucide-pen-tool"
          title="목록에서 팁을 고르세요."
          :description="state.released || '조건에 맞는 팁이 없습니다.'"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  TIP_MIN_SAMPLES,
  TIP_PARAM_LABEL,
  TIP_RECENT,
  TIP_STATE_LABEL,
  lastTip,
  leadParam,
  tipPoints,
  tipRecipes,
  tipReseats,
  tipUnits,
  tipValue,
  type TipParam,
  type TipState
} from '~/utils/afmTips'

// `key` remounts the page per tool, so the route params are read once.
definePageMeta({
  key: route => route.path
})

const toolId = String(useRoute().params.tool ?? '')
const toolName = toolId.toUpperCase()
const { fabs } = useAfmToolData()

const { data: rows, pending, error, refresh } = useAfmDetailApi().useAfmTipRows(toolName)

const allPoints = computed(() => tipPoints(rows.value ?? []))
const stats = computed(() => {
  if (!rows.value) return []
  const missing = rows.value.length - allPoints.value.length
  return [
    { key: 'count', label: '팁 값이 있는 측정', value: `${allPoints.value.length.toLocaleString()}건` },
    ...(missing ? [{ key: 'missing', label: '없는 측정', value: `${missing.toLocaleString()}건` }] : [])
  ]
})

// What was chosen outlives the page, so coming back from a measurement finds the
// tip as it was left.
const state = useState(`afm-tips:${toolId}`, () => ({
  // The scope everything is judged in: one recipe's measurements, or all.
  recipe: null as string | null,
  onlyIssues: false,
  tip: '',
  // Why the tip picked before is no longer; '' while there is one.
  released: '',
  // Follows the picked tip's own trouble until a value is picked by hand.
  param: null as TipParam | null,
  all: false,
  selected: null as string | null
}))

// Stands for every recipe in the menu; no recipe is called this.
const ALL = '\u0000'
const recipeOptions = computed(() => [
  { label: '전체', value: ALL, count: allPoints.value.length },
  ...tipRecipes(allPoints.value).map(r => ({ label: r.recipe, value: r.recipe, count: r.count }))
])

const points = computed(() => state.value.recipe === null ? allPoints.value : allPoints.value.filter(p => p.recipe === state.value.recipe))
const units = computed(() => tipUnits(points.value))
const issues = computed(() => units.value.filter(unit => unit.state === 'bad' || unit.state === 'warn'))
const counts = computed(() => Object.fromEntries(Object.keys(TIP_STATE_LABEL).map(state =>
  [state, units.value.filter(unit => unit.state === state).length])) as Record<TipState, number>)
const listed = computed(() => state.value.onlyIssues ? issues.value : units.value)

// A fact about the tool, so it does not move with the recipe.
const last = computed(() => lastTip(rows.value ?? []))
const showLast = () => {
  if (!issues.value.some(unit => unit.tip === last.value)) state.value.onlyIssues = false
  pick(last.value!)
}

const pick = (tip: string) => {
  if (tip !== state.value.tip) Object.assign(state.value, { param: null, selected: null })
  state.value.tip = tip
  state.value.released = ''
}
const picked = computed(() => listed.value.find(unit => unit.tip === state.value.tip) ?? null)
// The first of the list opens by itself. A tip that a filter or a newer list took
// away is let go of, with the reason, not swapped for another; the next change of
// the conditions starts from the first again.
watch(() => [state.value.onlyIssues, state.value.recipe], () => {
  state.value.released = ''
}, { flush: 'sync' })
watch([listed, pending], () => {
  if (pending.value || error.value || !rows.value) return
  const { recipe, tip, released } = state.value
  if (recipe !== null && !recipeOptions.value.some(item => item.value === recipe)) {
    state.value.recipe = null
    return
  }
  if (picked.value) return
  if (tip) {
    state.value.released = !allPoints.value.some(point => point.tip === tip)
      ? `${tip} (으)로 잰 측정이 이제 목록에 없습니다. 목록은 3개월을 보존합니다.`
      : units.value.some(unit => unit.tip === tip)
        ? `${tip} 은(는) 이상 · 주의가 아니라 목록에서 빠졌습니다.`
        : `${tip} (으)로 이 Recipe 를 잰 측정이 없습니다.`
    state.value.tip = ''
  } else if (!released && listed.value[0]) {
    pick(listed.value[0].tip)
  }
}, { immediate: true })
const selected = computed(() => picked.value?.points.find(point => point.key === state.value.selected) ?? null)

const verdict = computed(() => {
  const unit = picked.value!
  const recent = Math.min(TIP_RECENT, unit.points.length)
  const earlier = unit.outside.size - unit.recentOut
  const rest = earlier ? `그 전 측정에도 밖이 ${earlier}건 있습니다` : ''
  if (unit.state === 'hold') {
    return {
      head: '판정을 보류합니다',
      values: '',
      rest: Object.values(unit.limits).some(Boolean)
        ? `최근 ${recent}건에 기준 범위와 비교할 값이 없습니다`
        : `기준 범위를 낼 측정이 ${TIP_MIN_SAMPLES}건이 안 됩니다`
    }
  }
  const judged = unit.recentJudged < recent ? `최근 ${recent}건 중 비교할 값이 있는 ${unit.recentJudged}건` : `최근 ${recent}건`
  return {
    head: unit.recentOut ? `${judged} 중 ${unit.recentOut}건이 기준 범위 밖입니다` : `${judged}이 모두 기준 범위 안입니다`,
    values: unit.recentParams.map(value => TIP_PARAM_LABEL[value]).join(', '),
    rest
  }
})

const param = computed<TipParam>(() => state.value.param ?? (picked.value ? leadParam(picked.value) : 'approach'))
const paramTabs = computed(() => (['approach', 'tipWidth', 'notCompleted', 'mileage'] as const).map((value) => {
  const out = picked.value ? [...picked.value.outside.values()].filter(params => params.includes(value)).length : 0
  return { value, label: TIP_PARAM_LABEL[value], count: out || undefined }
}))
const reseats = computed(() => picked.value ? tipReseats(picked.value, allPoints.value) : [])
const caption = computed(() => {
  const unit = picked.value!
  const limits = unit.limits[param.value]
  return [
    param.value === 'mileage'
      ? '누적값이라 판정에 쓰지 않습니다'
      : !limits ? '기준 범위 없음' : `${limits.ucl === limits.lcl ? '점선' : '띠'} = 기준 범위 · 붉은 점 = 밖`,
    `점선 상자 = 최근 ${Math.min(TIP_RECENT, unit.points.length)}건`,
    ...(reseats.value.length ? ['굵은 세로선 = 같은 자리의 팁이 바뀐 지점(Mileage 감소 + Pick Up 갱신)'] : []),
    '가로 = 측정 순서'
  ].join(' · ')
})

// A row picked in the table may lie outside the chart's zoom window: drawing the
// chart anew opens the whole of it.
const round = ref(0)
// And a point of the chart may be older than the table's latest few.
const selectPoint = (key: string) => {
  state.value.selected = key
  if (!picked.value!.points.slice(-TIP_RECENT).some(point => point.key === key)) state.value.all = true
}
const selectRow = (key: string) => {
  state.value.selected = key
  round.value++
}
</script>
