<template>
  <div class="flex min-h-[760px] flex-col gap-3 lg:h-full">
    <EbeamMetaBar
      flat
      :eyebrow="`AFM · ${toolName}`"
      title="AFM 시계열 비교"
      :subtitle="`선택한 측정 ${groupedItems.length}건`"
    >
      <template #leading>
        <AppBackButton
          :to="`/afm/${toolId}`"
          label="검색으로"
        />
      </template>
      <template
        v-if="groupedItems.length"
        #actions
      >
        <UDropdownMenu
          :items="exportItems"
          :content="{ align: 'end' }"
          :ui="{ content: 'w-64' }"
        >
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            trailing-icon="i-lucide-chevron-down"
            label="Excel 다운로드"
          />
        </UDropdownMenu>
        <AfmTrendBundleModal
          v-model:open="bundleOpen"
          :tool="toolName"
          :block="block"
          :column="column"
          :stat="stat"
          :rows="rows"
          :centres="centres"
          :show-limits="showLimits"
          :not-loaded="failedCount"
          :points-valid-only="pointsValidOnly"
          :ready="bundleReady"
        />
      </template>
    </EbeamMetaBar>

    <AppEmptyState
      v-if="groupedItems.length === 0"
      icon="i-lucide-layers-2"
      title="그룹에 담긴 측정이 없습니다."
      description="검색 화면에서 측정을 데이터 그룹에 추가한 뒤 다시 여세요."
    />

    <AppLoadingState
      v-else-if="pending"
      title="측정 상세 데이터를 불러오는 중입니다."
    />

    <template v-else>
      <UAlert
        v-if="failedCount > 0"
        class="shrink-0"
        color="warning"
        variant="soft"
        icon="i-lucide-triangle-alert"
        :title="`측정 ${failedCount}건을 불러오지 못했습니다. 아래는 불러온 측정만 사용합니다.`"
      />
      <UAlert
        v-if="mixed"
        class="shrink-0"
        color="warning"
        variant="soft"
        icon="i-lucide-triangle-alert"
        :title="`Recipe ${recipes.length}종이 섞인 그룹입니다. 이름이 같아도 같은 측정량이라는 보장이 없어, 추세는 Recipe 별로 나누고 포인트·대조·관계·단면은 고른 측정의 Recipe 만 봅니다.`"
      />
      <!-- What is compared, always in sight · one question about it at a time. -->
      <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[344px_minmax(0,1fr)]">
        <div class="flex min-h-0 flex-col gap-3">
          <AfmTrendScopeCard
            v-model:block="block"
            v-model:column="column"
            v-model:stat="stat"
            :recipes="recipes"
            :blocks="blockItems"
            :columns="columnItems"
            :facts="facts"
          />
          <AfmTrendMeasurementList
            :rows="rows"
            :stat="stat"
            :selected="selected"
            :not-completed="notCompleted"
            :repeat-keys="repeatKeys"
            :pairing="tab === 'pair'"
            :base="base"
            @select="select"
            @toggle-baseline="toggleBaseline"
            @pick-base="pickedBase = $event"
          />
        </div>

        <section
          class="dashboard-surface flex min-h-0 min-w-0 flex-col overflow-hidden rounded-(--sk-r-card)"
          aria-label="비교 결과"
        >
          <div class="shrink-0 overflow-x-auto border-b border-(--sk-border) px-4">
            <SkNavPillGroup
              v-model="tab"
              :items="TABS"
              label="질문"
              class="gap-x-5! whitespace-nowrap"
            />
          </div>
          <AfmTrendChart
            v-if="tab === 'when'"
            v-model:show-limits="showLimits"
            :rows="rows"
            :health="health"
            :recipes="recipes"
            :centres="centres"
            :column="column"
            :stat="stat"
            :selected="selected"
            :export-name="`${toolId}-trend`"
            @select="select"
          />
          <AfmTrendPointMatrix
            v-else-if="tab === 'point'"
            v-model:valid-only="pointsValidOnly"
            :rows="pointScoped.rows"
            :block="block"
            :column="column"
            :invalid="pointScoped.invalid"
            :recipe="pointRecipe"
            :selected="selected"
            :point="point"
            :export-name="`${toolId}-points`"
            @select="select"
            @select-point="point = $event"
          />
          <AfmTrendPairCompare
            v-else-if="tab === 'pair'"
            :tool-id="toolId"
            :rows="rows"
            :health="health"
            :block="block"
            :column="column"
            :base="base"
            :target="selected"
            :point="point"
            :no-profile="noProfile"
            :export-name="`${toolId}-pair`"
            @select-point="point = $event"
          />
          <AfmTrendSpread
            v-else-if="tab === 'spread'"
            :rows="rows"
            :block="block"
            :column="column"
            :stat="stat"
            :split="split"
            :pairs="pairs"
            :selected="selected"
            :mixed="mixed"
            :pinned="pinned"
            @select="select"
          />
          <AfmTrendRelationChart
            v-else-if="tab === 'relation'"
            v-model:x="relationX"
            v-model:y="relationY"
            :entries="relationEntries"
            :block="block"
            :column="column"
            :recipe="pointRecipe"
            :selected="selected"
            :export-name="`${toolId}-relation`"
            @select="select"
          />
          <AfmTrendProfileOverlay
            v-else-if="tab === 'profile'"
            v-model:point="point"
            v-model:opened="profilesOpened"
            :tool="toolName"
            :entries="relationEntries"
            :recipe="pointRecipe"
            :selected="selected"
            :no-profile="noProfile"
            :export-name="`${toolId}-profile-overlay`"
          />
          <AfmTrendDuration
            v-else
            :rows="durations"
            :recipes="durationSummary"
            :selected="selected"
            @select="select"
          />
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { AfmSummaryItem } from '~/composables/useAfmDetailApi'
import type { ScopeFact } from '~/components/afm/trend/ScopeCard.vue'
import { mean } from '~/utils/stats'

// `key` remounts the page per tool, so the route params are read once.
definePageMeta({
  key: route => route.path
})

const toolId = String(useRoute().params.tool ?? '')
const toolName = toolId.toUpperCase()
const { groupedData: groupedItems, baselineKeys, toggleBaseline } = useAfmCart(toolId)
const { fetchDetail } = useAfmDetailApi()

const groupKey = computed(() => groupedItems.value.map(item => item.filename).sort().join('|'))

// One request per grouped measurement. A failed one resolves to a null payload,
// so the rest still chart and the alert above the cards counts what is missing.
const { data: results, pending } = useAsyncData(
  `afm-see-together:${toolName}`,
  () => Promise.all(groupedItems.value.map(async measurement => ({
    measurement,
    payload: await fetchDetail(toolName, measurement.filename)
      .then(res => res.success ? res.data : null, () => null)
  }))),
  { watch: [groupKey], default: () => [] }
)

const entries = computed(() => prepareEntries(
  results.value.flatMap(({ measurement, payload }) => payload ? [{ source: measurement, payload }] : [])
))
const failedCount = computed(() => results.value.length - entries.value.length)
const recipes = computed(() => [...new Set(entries.value.map(entry => entry.recipe))])
const mixed = computed(() => recipes.value.length > 1)

const block = ref('')
const column = ref('')
const stat = ref<AfmSummaryItem>('MEAN')
const showLimits = ref(true)
// The one selected measurement every card highlights, by filename.
const selected = ref<string | null>(null)
const select = (key: string) => {
  selected.value = key
}

// One question per tab; the rail beside them is what they are asked about.
const TABS = [
  { value: 'when', label: '언제 달라졌나' },
  { value: 'point', label: '어느 포인트인가' },
  { value: 'pair', label: '두 건은 무엇이 다른가' },
  { value: 'spread', label: '얼마나 흔들렸나' },
  { value: 'relation', label: '항목끼리 같이 움직이나' },
  { value: 'profile', label: '단면이 달라졌나' },
  { value: 'duration', label: '얼마나 걸렸나' }
] as const
const tab = ref<typeof TABS[number]['value']>('when')
// The point the matrix, the pair and the profiles are on.
const point = ref('')

// Blocks in payload order; columns as today — the union, natural order.
const blockItems = computed(() => [...new Set(entries.value.flatMap(entry => entry.blocks))])
const columnItems = computed(() =>
  [...new Set(entries.value.flatMap(({ payload }) => [
    ...summaryColumns(payload.summary),
    ...payload.data.flatMap(row => Object.keys(row))
  ]))]
    .filter(isMeasurementKey)
    .sort(naturalOrder.compare)
)

// Keep each pick valid as the loaded set changes; default to the first option.
watch(blockItems, (next) => {
  if (!next.includes(block.value)) block.value = next[0] ?? ''
}, { immediate: true })
watch(columnItems, (next) => {
  if (!next.includes(column.value)) column.value = next[0] ?? ''
}, { immediate: true })

const trend = computed(() => trendRows(entries.value, block.value, column.value, stat.value, showLimits.value, baselineKeys.value))
const rows = computed(() => trend.value.rows)
const centres = computed(() => trend.value.centres)
const valued = computed(() => rows.value.filter(row => row.value !== null))
// 고정 기준선: some loaded measurement is pinned, so μ and the band are its.
const pinned = computed(() => rows.value.some(row => row.role === 'baseline'))

// 두 건 대조: the selected measurement is the 대상; its 기준 is apart from the
// pinned baseline of the trend, and until picked is the measurement before it.
const pickedBase = ref('')
const base = computed(() => pairBase(entries.value, selected.value, pickedBase.value))

// Start on the newest measurement that has a value; keep a pick that still exists.
watch(rows, (next) => {
  if (!next.some(row => row.entry.key === selected.value)) {
    selected.value = next.findLast(row => row.value !== null)?.entry.key ?? null
  }
}, { immediate: true })

const split = computed(() => mixed.value ? null : varianceSplit(rows.value.flatMap(row => row.stats ?? [])))
// Each recipe's wafer σ̄ (mean STDEV): a repeat is judged against its own recipe.
const waferSd = computed(() => new Map(recipes.value.map((recipe) => {
  const sds = rows.value.flatMap(row => row.entry.recipe === recipe ? row.stats?.STDEV ?? [] : [])
  return [recipe, sds.length ? mean(sds) : null]
})))
const pairs = computed(() => repeatPairs(
  rows.value.map(({ entry, stats }) => ({ key: entry.key, sample: entry.sample, recipe: entry.recipe, time: entry.time, mean: stats?.MEAN ?? null })),
  recipe => waferSd.value.get(recipe) ?? null
))
// Point keys belong to a recipe, so a mixed group compares points within the
// selected measurement's recipe only.
const pointRecipe = computed(() => mixed.value ? rows.value.find(row => row.entry.key === selected.value)?.entry.recipe ?? recipes.value[0] ?? '' : '')
const pointRows = computed(() => pointRecipe.value ? rows.value.filter(row => row.entry.recipe === pointRecipe.value) : rows.value)
// 어느 포인트인가's FAILED · Valid FALSE toggle: a per-viewer preference, off (rows kept) by default.
const pointsValidOnly = usePersistedState<boolean>(
  'afm-trend-points-valid-only',
  'skewnono:afm.trendPointsValidOnly',
  { default: () => false, normalize: parsed => parsed === true, isEmpty: value => !value }
)
const pointScoped = computed(() => pointScope(pointRows.value, block.value, column.value, pointsValidOnly.value))
// 항목 관계 and 단면 follow the matrix: one recipe's rows, never a pooled relation.
const relationEntries = computed(() => pointRecipe.value ? entries.value.filter(entry => entry.recipe === pointRecipe.value) : entries.value)
// Neither 단면 nor 두 건 대조 asks for a profile the list says does not exist.
const noProfile = computed(() => new Set(groupedItems.value.filter(item => item.hasProfile === false).map(item => item.filename)))
// What the relation tab holds by hand, and whether this group's profiles were
// asked for: neither is carried over to another group.
const relationX = ref('')
const relationY = ref('')
const profilesOpened = ref(false)
watch(column, () => {
  relationY.value = ''
})
watch(groupKey, () => {
  relationX.value = ''
  relationY.value = ''
  profilesOpened.value = false
})
const repeatKeys = computed(() => new Set(pairs.value.flatMap(pair => pair.keys)))
const health = computed(() => healthSeries(entries.value))
const durations = computed(() => durationRows(entries.value))
const durationSummary = computed(() => durationByRecipe(durations.value))

const notCompleted = computed(() => new Map(health.value.map(h => [h.key, h.notCompleted])))
const facts = computed<ScopeFact[]>(() => {
  const only = centres.value.get(pointRecipe.value || recipes.value[0] || '')
  const limits = only?.limits
  const outCount = valued.value.filter(row => row.out).length
  const troubled = health.value.filter(h => h.notCompleted > 0).length
  return [
    {
      label: pinned.value ? `기준 μ · ${only?.n ?? 0}건` : mixed.value ? '고른 Recipe μ' : '그룹 μ',
      value: fmt2(only?.mu),
      hint: [pointRecipe.value, `${column.value} · ${stat.value} 의 평균`].filter(Boolean).join(' · ')
    },
    {
      label: mixed.value ? '범위 밖 (전체)' : '기준 범위 밖',
      value: showLimits.value ? `${outCount}건` : '꺼짐',
      hint: [
        mixed.value ? `Recipe 마다 자기 범위로 판정한 건수 · ${pointRecipe.value}` : '',
        limits ? `μ ± 3σ · ${fmt2(limits.lcl)} ~ ${fmt2(limits.ucl)}` : only?.reason || '값이 2건 이상이어야 범위를 냅니다'
      ].filter(Boolean).join(' · '),
      alert: outCount > 0
    },
    {
      label: '미완료 있음',
      value: `${troubled}건`,
      hint: `FAILED · STOPPED 행이 있는 측정 · 전체 ${entries.value.length}건 중`,
      alert: troubled > 0
    }
  ]
})

const downloadTable = useTableDownload()
const exportItems = computed<DropdownMenuItem[][]>(() => [[{
  label: `측정별 요약 (${rows.value.length}건)`,
  icon: 'i-lucide-table',
  disabled: rows.value.length === 0,
  onSelect: () => {
    const table = trendTable(rows.value)
    downloadTable(`${toolId}-trend-${safeFilePart(block.value)}-${safeFilePart(column.value)}.xlsx`, table.headers, table.rows)
  }
}, {
  label: `이상 측정 조사 묶음 (${suspectCount.value}건)`,
  description: pending.value ? '측정 상세를 불러오는 중입니다' : suspectCount.value ? undefined : '범위 밖·FAILED·STOPPED 측정이 없습니다',
  icon: 'i-lucide-file-search',
  disabled: !bundleReady.value,
  onSelect: () => {
    bundleOpen.value = true
  }
}]])

// 이상 측정 조사 묶음: the suspects are what the cards above already mark.
const bundleOpen = ref(false)
const suspectCount = computed(() => bundleSuspects(rows.value, health.value).length)
const bundleReady = computed(() => !pending.value && suspectCount.value > 0)
</script>
