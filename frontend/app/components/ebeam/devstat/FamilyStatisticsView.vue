<template>
  <div class="space-y-3">
    <EbeamDevstatToolFamilyNav :current="toolType" />

    <EbeamMetaBar
      :eyebrow="label"
      title="디바이스 통계"
      subtitle="계측 Rule 없이 디바이스별 step, recipe, 파라미터 현황을 봅니다."
      :stats="metaStats"
    >
      <template #toggle>
        <EbeamDevstatFabSelect
          v-model="fab"
          :options="fabOptions"
        />
      </template>
    </EbeamMetaBar>

    <div
      v-if="loadError"
      class="dashboard-surface rounded-(--sk-r-card) px-4 py-6 text-center"
      role="alert"
    >
      <p class="sk-body text-(--sk-bad-ink)">
        디바이스 통계를 불러오지 못했습니다. ({{ loadError }})
      </p>
      <UButton
        class="mt-3"
        color="neutral"
        variant="outline"
        icon="i-lucide-refresh-cw"
        label="다시 불러오기"
        @click="reloadAll"
      />
    </div>

    <template v-else>
      <!-- Step 1 — CD-SEM 화면과 같은 필터 카드 -->
      <div class="dashboard-surface rounded-2xl px-4 py-3.5">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <EbeamDevstatStepHeading
            :step="1"
            title="빠른 필터"
            hint="한 그룹씩 읽고 고르기"
          />
          <div class="flex items-center gap-2">
            <span
              v-if="catalogError"
              class="sk-meta text-(--sk-warn-ink)"
              role="status"
            >디바이스 카탈로그를 읽지 못해 카테고리 · Tech · 설명이 비어 있습니다.</span>
            <span
              v-if="hasActiveFilters"
              class="inline-flex h-[30px] items-center rounded-md bg-(--sk-accent-tint) px-2.5 font-mono text-sm font-semibold tabular-nums text-(--sk-brand-ink)"
            >
              {{ filteredDevices.length.toLocaleString() }} / {{ devices.length.toLocaleString() }}
            </span>
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-rotate-ccw"
              class="h-[34px] px-3 text-sm font-semibold"
              label="초기화"
              :disabled="!hasActiveFilters"
              @click="resetFilters"
            />
          </div>
        </div>

        <div
          class="grid grid-cols-1 gap-3"
          :class="isR3
            ? 'xl:grid-cols-[minmax(220px,0.8fr)_minmax(220px,0.8fr)_2fr]'
            : 'xl:grid-cols-[minmax(220px,0.8fr)_3fr]'"
        >
          <EbeamDevstatTopNFilter v-model="topN" />
          <EbeamDevstatFilterCard
            v-if="isR3"
            title="카테고리"
            field="prod_catg_cd"
          >
            <button
              v-for="category in categoryOptions"
              :key="category"
              type="button"
              :class="[CHIP_BASE, chipClass(categories.includes(category))]"
              @click="categories = toggled(categories, category)"
            >
              {{ category }}
            </button>
          </EbeamDevstatFilterCard>
          <EbeamDevstatChipPicker
            v-if="isMFab"
            v-model:selected="techs"
            v-model:search="chipSearch"
            v-model:expanded="chipsExpanded"
            title="Tech"
            field="tech_nm"
            placeholder="Tech 검색"
            :options="techOptions"
          />
          <EbeamDevstatChipPicker
            v-else
            v-model:selected="lots"
            v-model:search="chipSearch"
            v-model:expanded="chipsExpanded"
            title="Lot"
            field="lot_cd"
            placeholder="Lot 검색 (예: R0A2)"
            mono
            :options="lotOptions"
          />
        </div>
      </div>

      <div class="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start gap-3">
        <!-- Step 2 — 표 A 와 표 D 를 lot_cd 로 합친 디바이스 목록 -->
        <section class="space-y-2">
          <EbeamDevstatStepHeading
            class="px-1"
            :step="2"
            title="디바이스 선택"
            hint="체크박스로 여러 개 선택"
          />
          <div class="dashboard-surface rounded-(--sk-r-card)">
            <div class="flex flex-wrap items-center gap-2 border-b border-(--sk-border-soft) px-4 py-3">
              <UInput
                v-model="search"
                class="min-w-40 flex-1"
                size="md"
                color="neutral"
                variant="subtle"
                icon="i-lucide-search"
                placeholder="테이블 검색"
              />
              <AppViewToggle
                v-model="view"
                aria-label="디바이스 목록 보기 방식"
              />
              <USelect
                v-model="pageSize"
                class="w-28"
                size="md"
                color="neutral"
                variant="subtle"
                :items="pageSizeOptions"
              />
              <UTooltip text="클립보드 복사">
                <UButton
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-clipboard"
                  class="h-[34px] px-3 text-sm font-semibold"
                  aria-label="표를 클립보드에 복사 (엑셀에 붙여넣기)"
                  :disabled="filteredDevices.length === 0"
                  @click="copyDevices"
                />
              </UTooltip>
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-download"
                class="h-[34px] px-3.5 text-sm font-semibold"
                label="Excel 다운로드"
                :disabled="filteredDevices.length === 0"
                @click="downloadDevices"
              />
            </div>

            <div
              v-if="view === 'cards'"
              class="max-h-[760px] overflow-y-auto"
            >
              <p
                v-if="pagedRows.length === 0"
                class="px-4 py-12 text-center sk-body text-(--sk-ink-muted)"
              >
                조건에 맞는 디바이스가 없습니다.
              </p>
              <div
                v-else
                class="border-b border-(--sk-border-soft) px-4 py-2 text-right sk-field-label"
              >
                90일 측정
              </div>
              <label
                v-for="row in pagedRows"
                :key="row.lot_cd"
                class="flex cursor-pointer items-start gap-3.5 border-b border-(--sk-border-soft) px-4 py-3.5 transition-colors last:border-b-0 hover:bg-(--sk-muted-surface) has-checked:bg-(--sk-accent-tint)"
              >
                <input
                  type="checkbox"
                  :checked="selectedLots.includes(row.lot_cd)"
                  class="mt-1 h-[18px] w-[18px] flex-none rounded accent-(--sk-accent)"
                  @change="toggleDevice(row.lot_cd)"
                >
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="sk-card-id">{{ row.lot_cd }}</span>
                    <span
                      v-if="categoryOrTech(row.lot_cd)"
                      class="sk-badge bg-(--sk-brand-soft) font-sans font-bold text-(--sk-brand-ink)"
                    >{{ categoryOrTech(row.lot_cd) }}</span>
                    <span
                      v-if="row.in_catalog === false"
                      class="sk-badge bg-(--sk-muted-surface) font-bold text-(--sk-ink-muted)"
                    >카탈로그 없음</span>
                  </div>
                  <p class="mt-1.5 sk-card-desc">
                    {{ catalog.get(row.lot_cd)?.desc || '—' }}
                  </p>
                  <div class="mt-1.5 flex flex-wrap gap-x-5 gap-y-0.5">
                    <span
                      v-for="field in cardMeta(row)"
                      :key="field.label"
                      class="sk-field-label"
                    >
                      {{ field.label }} <span class="sk-field-value">{{ field.value }}</span>
                    </span>
                  </div>
                </div>
                <div class="w-20 flex-none text-right font-mono text-[19px] font-semibold leading-tight tabular-nums text-(--sk-ink)">
                  {{ row.meas_count?.toLocaleString() ?? '—' }}
                </div>
              </label>
            </div>

            <UTable
              v-else
              :columns="deviceColumns"
              :data="pagedRows"
              sticky="header"
              class="max-h-[760px]"
              :meta="{ class: { tr: 'cursor-pointer' } }"
              @select="(_event: Event, row: TableRow<FamilyDeviceRow>) => toggleDevice(row.original.lot_cd)"
            >
              <template #select-cell="{ row }">
                <input
                  type="checkbox"
                  :checked="selectedLots.includes(row.original.lot_cd)"
                  :aria-label="`${row.original.lot_cd} 선택`"
                  class="h-4 w-4 rounded accent-(--sk-accent)"
                  @click.stop
                  @change="toggleDevice(row.original.lot_cd)"
                >
              </template>
              <template #lot_cd-cell="{ row }">
                <span class="font-mono font-semibold">{{ row.original.lot_cd }}</span>
                <span
                  v-if="row.original.in_catalog === false"
                  class="ml-2 sk-meta"
                >카탈로그 없음</span>
              </template>
              <template #fab_names-cell="{ row }">
                <span class="font-mono">{{ row.original.fab_names.join(', ') || '—' }}</span>
              </template>
              <template #steps-cell="{ row }">
                <span
                  v-if="row.original.has_steps"
                  class="sk-value-num"
                >{{ row.original.steps }}</span>
                <span
                  v-else
                  class="sk-meta"
                >스텝 원본 없음</span>
              </template>
              <template #recipes-cell="{ row }">
                <span class="sk-value-num">{{ row.original.recipes_ok }} / {{ row.original.recipes }}</span>
              </template>
              <template #meas_count-cell="{ row }">
                <span class="sk-value-num">{{ row.original.meas_count?.toLocaleString() ?? '—' }}</span>
              </template>
              <template #empty>
                <p class="py-6 text-center sk-meta">
                  조건에 맞는 디바이스가 없습니다.
                </p>
              </template>
            </UTable>

            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-(--sk-border-soft) px-4 py-3">
              <p class="text-sm tabular-nums text-(--sk-ink-muted)">
                {{ pageStart }}-{{ pageEnd }} / {{ filteredDevices.length }} · Page {{ page }} / {{ pageCount }}
              </p>
              <div class="flex gap-2">
                <UButton
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-chevron-left"
                  class="h-[34px] px-3.5 text-sm font-semibold"
                  label="이전"
                  :disabled="page <= 1"
                  @click="page -= 1"
                />
                <UButton
                  color="neutral"
                  variant="outline"
                  trailing-icon="i-lucide-chevron-right"
                  class="h-[34px] px-3.5 text-sm font-semibold"
                  label="다음"
                  :disabled="page >= pageCount"
                  @click="page += 1"
                />
              </div>
            </div>
          </div>
        </section>

        <!-- Step 3 — 고른 디바이스의 step (표 A) 과 recipe 파라미터 (표 B·C) -->
        <section class="flex min-h-0 flex-col gap-2">
          <EbeamDevstatStepHeading
            class="px-1"
            :step="3"
            title="Step · 파라미터"
            hint="step 을 누르면 그 recipe 의 파라미터 표시"
          />
          <div class="dashboard-surface flex min-h-0 flex-col rounded-(--sk-r-card)">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-(--sk-border-soft) px-4 py-3">
              <div class="flex max-h-24 min-w-0 flex-1 flex-wrap items-center gap-1.5 overflow-y-auto">
                <span
                  v-if="selectedLots.length === 0"
                  class="sk-panel-title"
                >step</span>
                <template v-else>
                  <button
                    v-for="lot in selectedLots"
                    :key="lot"
                    type="button"
                    :class="[CHIP_BASE_MONO, chipClass(true)]"
                    :aria-label="`${lot} 선택 해제`"
                    @click="toggleDevice(lot)"
                  >
                    {{ lot }}
                    <UIcon
                      name="i-lucide-x"
                      class="h-3.5 w-3.5"
                    />
                  </button>
                  <UButton
                    color="neutral"
                    variant="ghost"
                    class="h-[34px] px-3 text-sm font-semibold"
                    label="모두 해제"
                    @click="selectedLots = []"
                  />
                </template>
              </div>
              <div class="flex items-center gap-1">
                <SkChip
                  v-for="option in bucketOptions"
                  :key="option.value"
                  :active="bucket === option.value"
                  @click="bucket = option.value"
                >
                  {{ option.label }} {{ bucketCounts[option.value] }}
                </SkChip>
              </div>
            </div>
            <UTable
              :columns="stepColumns"
              :data="visibleSteps"
              sticky="header"
              class="max-h-[360px]"
              @select="(_event: Event, row: TableRow<FamilyStep>) => selectStep(row.original)"
            >
              <template #lot_cd-cell="{ row }">
                <span class="font-mono">{{ row.original.lot_cd }}</span>
              </template>
              <template #seq-cell="{ row }">
                <span class="sk-value-num">{{ row.original.oper_seq === null ? '—' : `${row.original.oper_seq}/${row.original.samp_seq}` }}</span>
              </template>
              <template #recipe_id-cell="{ row }">
                <span
                  class="font-mono"
                  :class="row.original.recipe_id === selectedRecipe && row.original.fab_name === stepFab ? 'font-semibold text-(--sk-brand-ink)' : ''"
                >{{ row.original.recipe_id }}</span>
              </template>
              <template #fab_name-cell="{ row }">
                <span class="font-mono">{{ row.original.fab_name }}</span>
              </template>
              <template #eqp_id-cell="{ row }">
                <span class="font-mono">{{ row.original.eqp_id }}</span>
              </template>
              <template #skip_yn-cell="{ row }">
                <span class="font-mono">{{ row.original.skip_yn || '—' }}</span>
              </template>
              <template #empty>
                <p class="py-6 text-center sk-meta">
                  {{ selectedLots.length ? '이 조건의 step 이 없습니다.' : '왼쪽에서 디바이스를 고르십시오.' }}
                </p>
              </template>
            </UTable>
            <p class="border-t border-(--sk-border-soft) px-4 py-2 sk-meta">
              M fab step 은 최근 90일 측정 이력에서 모은 것이라 공정 순서(seq)가 없고 공정 이름 순으로 놓았습니다.
            </p>
          </div>

          <div class="dashboard-surface rounded-(--sk-r-card)">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-(--sk-border-soft) px-4 py-3">
              <h2 class="sk-panel-title">
                <span v-if="selectedRecipe">파라미터 · <span class="font-mono">{{ selectedRecipe }} · {{ stepFab }}</span></span>
                <span v-else>파라미터</span>
              </h2>
              <span
                v-if="selectedStatus"
                class="sk-meta"
              >
                {{ STATUS_LABELS[selectedStatus.status] }}
                <!-- 출처는 이 fab 행의 문서입니다. 표 C 의 출처는 recipe 당 하나라 fab 마다 다를 수 있습니다. -->
                <template v-if="shownParams.length"> · {{ shownParams[0]!.source_ref }} · {{ shownParams[0]!.source_tm }}</template>
                <template v-if="selectedStatus.note"> · {{ selectedStatus.note }}</template>
              </span>
            </div>
            <AppLoadingState
              v-if="paramsPending"
              variant="inline"
              title="파라미터를 불러오는 중입니다."
              class="h-40"
            />
            <UTable
              v-else
              :columns="paramColumns"
              :data="shownParams"
              sticky="header"
              class="max-h-[320px]"
            >
              <template #param_seq-cell="{ row }">
                <span class="sk-value-num">{{ row.original.param_seq }}</span>
              </template>
              <template #param_name-cell="{ row }">
                <span class="font-mono">{{ row.original.param_name || '(이름 없음)' }}</span>
              </template>
              <template #fab_name-cell="{ row }">
                <span class="font-mono">{{ row.original.fab_name }}</span>
              </template>
              <template #point_count-cell="{ row }">
                <span
                  v-if="row.original.point_count === null"
                  class="sk-meta"
                >미확인</span>
                <span
                  v-else
                  class="sk-value-num"
                >{{ row.original.point_count }}</span>
              </template>
              <template #mother-cell="{ row }">
                <span>{{ row.original.mother === null ? '—' : row.original.mother ? 'mother' : 'son' }}</span>
              </template>
              <template #region-cell="{ row }">
                <span class="sk-value-num">{{ row.original.region ?? '—' }}</span>
              </template>
              <template #empty>
                <p class="py-6 text-center sk-meta">
                  {{ emptyParamsMessage }}
                </p>
              </template>
            </UTable>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { MetaBarStat } from '~/components/ebeam/MetaBar.vue'
import { DEVICE_FAB_OPTIONS, type DeviceFab } from '~/composables/useDeviceStatisticsPreferences'
import { CHIP_BASE, CHIP_BASE_MONO, chipClass } from '~/utils/chipClass'
import { todayStamp } from '~/utils/dateTime'
import { copyTableToClipboard } from '~/utils/tableExport'
import {
  familyFac,
  filterFamilyDevices,
  missingParamsMessage,
  okRecipes,
  paramsForStep,
  STATUS_LABELS,
  summarizeFamilyDevices,
  type FamilyDeviceInfo,
  type FamilyDeviceRow,
  type FamilyParam,
  type FamilyStep,
  type FamilyToolType
} from '~/utils/familyStatistics'

const props = defineProps<{ toolType: FamilyToolType, label: string }>()

const api = useFamilyStatisticsApi(props.toolType)
const [stepsReq, statusReq, activityReq] = await Promise.all([
  useAsyncData(`family-steps-${props.toolType}`, api.fetchSteps, { default: () => [] }),
  useAsyncData(`family-recipe-status-${props.toolType}`, api.fetchRecipeStatus, { default: () => [] }),
  useAsyncData(`family-activity-${props.toolType}`, api.fetchActivity, { default: () => [] })
])

const steps = stepsReq.data
const statuses = statusReq.data
const activity = activityReq.data
// A failed request is not an empty table: never roll a failed fetch up into zeros.
const loadError = computed(() => {
  const failed = [stepsReq, statusReq, activityReq].find(r => r.error.value)
  return failed ? (failed.error.value?.statusMessage || failed.error.value?.message || '요청 실패') : ''
})
const reloadAll = () => Promise.all([stepsReq.refresh(), statusReq.refresh(), activityReq.refresh()])

// Fab 은 CD-SEM 화면과 같은 저장값을 씁니다 — 모델을 바꿔도 보던 fab 이 유지됩니다.
// '전체' 는 이 세 모델에만 있는 선택이라 저장값과 따로 둡니다.
const { selectedFab, showAllFabs } = useDeviceStatisticsPreferences()
const { clearDeviceSelection } = useDeviceCart()
const fabOptions: { label: string, value: DeviceFab | 'all' }[] = [{ label: '전체', value: 'all' }, ...DEVICE_FAB_OPTIONS]
const fab = computed<DeviceFab | 'all'>({
  get: () => showAllFabs.value ? 'all' : selectedFab.value,
  set: (value) => {
    showAllFabs.value = value === 'all'
    if (value === 'all' || value === selectedFab.value) return
    selectedFab.value = value
    // CD-SEM 의 비교 카트는 한 fab 의 lot 만 담습니다. 그 화면의 fab watcher 는
    // 여기서 바꾼 fab 을 보지 못하므로 같은 규칙을 여기서 지킵니다.
    clearDeviceSelection()
  }
})
const isR3 = computed(() => fab.value === 'R3')
const isMFab = computed(() => fab.value.startsWith('M'))

const inFab = (name: string) => fab.value === 'all' || familyFac(name) === fab.value
const fabSteps = computed(() => steps.value.filter(s => inFab(s.fab_name)))
const fabActivity = computed(() => activity.value.filter(a => inFab(a.fac_id)))
const devices = computed(() => summarizeFamilyDevices(fabSteps.value, statuses.value, fabActivity.value))
const statusByRecipe = computed(() => new Map(statuses.value.map(s => [s.recipe_id, s])))

// 카테고리 · Tech · 설명은 계열 표에 없어 CD-SEM 과 같은 디바이스 카탈로그에서
// lot_cd 로 붙입니다. 없어도 목록은 살아야 하므로 기다리지도, 실패를 loadError 로
// 올리지도 않습니다. Nuxt 는 새 요청이 끝날 때까지 이전 key 의 값을 보여 주므로,
// 응답에 fab 을 함께 담아 지금 fab 의 것일 때만 씁니다.
const { fetchR3DeviceGrp, fetchDeviceDesc } = useDeviceStatisticsApi()
const { data: catalogData, error: catalogError } = useAsyncData(
  () => `family-device-catalog-${fab.value}`,
  async (): Promise<{ fab: string, rows: [string, FamilyDeviceInfo][] }> => {
    const requested = fab.value
    const [r3, desc] = await Promise.all([
      isMFab.value ? [] : fetchR3DeviceGrp(),
      isR3.value ? [] : fetchDeviceDesc(fab.value === 'all' ? [] : [fab.value])
    ])
    const rows = [
      ...desc.map((row): [string, FamilyDeviceInfo] => [row.lot_cd, { category: '', tech: row.tech_nm, desc: row.ctn_desc }]),
      ...r3.map((row): [string, FamilyDeviceInfo] => [row.lot_cd, { category: row.prod_catg_cd, tech: row.tech_cd, desc: row.ctn_desc }])
    ]
    return { fab: requested, rows }
  }
)
const catalog = computed(() =>
  new Map(catalogData.value?.fab === fab.value ? catalogData.value.rows : []))
const categoryOrTech = (lot: string) => catalog.value.get(lot)?.category || catalog.value.get(lot)?.tech || ''

const metaStats = computed<MetaBarStat[]>(() => {
  if (loadError.value) return []
  const recipes = new Set(fabSteps.value.map(s => s.recipe_id).filter(Boolean))
  const ok = okRecipes(fabSteps.value, statuses.value).size
  return [
    { key: 'devices', value: devices.value.filter(d => d.has_steps).length.toLocaleString(), label: '디바이스' },
    { key: 'steps', value: fabSteps.value.length.toLocaleString(), label: 'step' },
    { key: 'recipes', value: `${ok.toLocaleString()} / ${recipes.size.toLocaleString()}`, label: '파라미터 확보 recipe' },
    { key: 'active', value: new Set(fabActivity.value.map(a => a.lot_cd)).size.toLocaleString(), label: '90일 측정 디바이스' }
  ]
})

const topN = ref<number | null>(null)
const categories = ref<string[]>([])
const techs = ref<string[]>([])
const lots = ref<string[]>([])
const chipSearch = ref('')
const chipsExpanded = ref(false)
const search = ref('')

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const distinct = (values: (string | undefined)[]) =>
  [...new Set(values.filter((v): v is string => Boolean(v)))].sort(collator.compare)
// 이 모델에 실제로 있는 디바이스의 값만 냅니다 — 눌러도 0건인 칩을 두지 않습니다.
const categoryOptions = computed(() => distinct(devices.value.map(d => catalog.value.get(d.lot_cd)?.category)))
const techOptions = computed(() => distinct(devices.value.map(d => catalog.value.get(d.lot_cd)?.tech)))
const lotOptions = computed(() => distinct(devices.value
  .filter(d => categories.value.length === 0 || categories.value.includes(catalog.value.get(d.lot_cd)?.category ?? ''))
  .map(d => d.lot_cd)))
const toggled = (values: string[], value: string) =>
  values.includes(value) ? values.filter(v => v !== value) : [...values, value]

const filteredDevices = computed(() => filterFamilyDevices(devices.value, catalog.value, {
  topN: topN.value, categories: categories.value, techs: techs.value, lots: lots.value, search: search.value
}))
const hasActiveFilters = computed(() =>
  topN.value !== null || categories.value.length + techs.value.length + lots.value.length > 0
  || chipSearch.value !== '' || search.value !== '')
const resetFilters = () => {
  topN.value = null
  categories.value = []
  techs.value = []
  lots.value = []
  chipSearch.value = ''
  chipsExpanded.value = false
  search.value = ''
}

// 카테고리를 바꾸면 목록에서 사라진 lot 선택도 걷습니다. 남겨 두면 보이지 않는
// 조건이 표를 비웁니다.
watch(categories, () => {
  const kept = lots.value.filter(lot => lotOptions.value.includes(lot))
  if (kept.length !== lots.value.length) lots.value = kept
})

const view = useRowCardView('device-stats:listView', 'skewnono:deviceStatistics.listView')
const pageSize = ref('50')
const pageSizeOptions = ['12', '25', '50', '100'].map(value => ({ label: `${value}개`, value }))
const page = ref(1)
const { pageCount, pageStart, pageEnd, pagedRows } = usePagedRows(filteredDevices, () => Number(pageSize.value), page)
watch([filteredDevices, pageSize], () => {
  page.value = 1
})

const cardMeta = (row: FamilyDeviceRow) => [
  { label: 'Fab', value: row.fab_names.join(', ') || '—' },
  { label: 'Step', value: row.has_steps ? `${row.steps}` : '스텝 원본 없음' },
  { label: 'Normal', value: `${row.normal}` },
  { label: 'Sample', value: `${row.sample}` },
  { label: '확보 / recipe', value: `${row.recipes_ok} / ${row.recipes}` }
]

const downloadTable = useTableDownload()
const toast = useToast()
const EXPORT_HEADERS = ['Lot', 'Fab', 'Category', 'Tech', 'Step', 'Normal', 'Sample', '확보 recipe', 'recipe', '90일 측정', 'Description']
// 측정 기록이 없는 디바이스는 0 이 아니라 빈 칸입니다 (CD-SEM 화면과 같은 규칙).
const exportRows = () => filteredDevices.value.map((d) => {
  const about = catalog.value.get(d.lot_cd)
  return [
    d.lot_cd, d.fab_names.join(', '), about?.category ?? '', about?.tech ?? '', d.has_steps ? d.steps : '',
    d.normal, d.sample, d.recipes_ok, d.recipes, d.meas_count ?? '', about?.desc ?? ''
  ]
})
const downloadDevices = () => downloadTable(
  `${props.toolType}-${fab.value.toLowerCase()}-device-statistics-${todayStamp()}.xlsx`, EXPORT_HEADERS, exportRows()
)
const copyDevices = async () => {
  const ok = await copyTableToClipboard(EXPORT_HEADERS, exportRows())
  toast.add(ok
    ? { title: '클립보드에 복사됨', icon: 'i-lucide-check', color: 'success' }
    : { title: '복사에 실패했습니다', icon: 'i-lucide-x', color: 'error' })
}

const selectedLots = ref<string[]>([])
const toggleDevice = (lot: string) => {
  selectedLots.value = toggled(selectedLots.value, lot)
}
const stepLot = ref('')
const selectedRecipe = ref('')
const stepFab = ref('')

watch(fab, () => {
  resetFilters()
  selectedLots.value = []
})

type Bucket = 'all' | 'normal' | 'sample'
const bucket = ref<Bucket>('all')
const bucketOptions: { label: string, value: Bucket }[] = [
  { label: '전체', value: 'all' },
  { label: 'Normal', value: 'normal' },
  { label: 'Sample', value: 'sample' }
]
const deviceSteps = computed(() => fabSteps.value.filter(s => selectedLots.value.includes(s.lot_cd)))
const bucketCounts = computed<Record<Bucket, number>>(() => ({
  all: deviceSteps.value.length,
  normal: deviceSteps.value.filter(s => s.normal).length,
  sample: deviceSteps.value.filter(s => s.sample).length
}))
const visibleSteps = computed(() => {
  const key = bucket.value
  return key === 'all' ? deviceSteps.value : deviceSteps.value.filter(s => s[key])
})

const recipeParams = ref<FamilyParam[]>([])
const paramsPending = ref(false)
const paramsError = ref('')
const shownParams = computed(() => paramsForStep(recipeParams.value, stepFab.value))
const selectedStatus = computed(() => statusByRecipe.value.get(selectedRecipe.value) ?? null)
const emptyParamsMessage = computed(() => {
  if (paramsError.value) return `파라미터를 불러오지 못했습니다. (${paramsError.value})`
  if (!selectedRecipe.value) return 'step 을 고르면 그 recipe 의 파라미터를 보여 줍니다.'
  return missingParamsMessage(selectedStatus.value, stepFab.value)
})

// Only the latest request may write results or clear the spinner: A → B must
// not let A's finally hide B's loading, and A → B → A must not let the first A
// overwrite the second.
let paramsRequest = 0
const clearStep = () => {
  paramsRequest += 1
  stepLot.value = ''
  selectedRecipe.value = ''
  stepFab.value = ''
  recipeParams.value = []
  paramsPending.value = false
  paramsError.value = ''
}
// 고른 step 의 디바이스를 빼면 파라미터도 비웁니다.
watch(selectedLots, (next) => {
  if (stepLot.value && !next.includes(stepLot.value)) clearStep()
})
const selectStep = async (step: FamilyStep) => {
  const request = ++paramsRequest
  stepLot.value = step.lot_cd
  selectedRecipe.value = step.recipe_id
  stepFab.value = step.fab_name
  recipeParams.value = []
  paramsError.value = ''
  paramsPending.value = false
  if (!step.recipe_id || statusByRecipe.value.get(step.recipe_id)?.status !== 'ok') return
  paramsPending.value = true
  try {
    const rows = await api.fetchParams(step.recipe_id)
    if (request === paramsRequest) recipeParams.value = rows
  } catch (error) {
    if (request === paramsRequest) paramsError.value = error instanceof Error ? error.message : '요청 실패'
  } finally {
    if (request === paramsRequest) paramsPending.value = false
  }
}

const deviceColumns: TableColumn<FamilyDeviceRow>[] = [
  { id: 'select', header: '' },
  { accessorKey: 'lot_cd', header: 'lot_cd' },
  { accessorKey: 'fab_names', header: 'fab' },
  { accessorKey: 'steps', header: 'step' },
  { accessorKey: 'normal', header: 'Normal' },
  { accessorKey: 'recipes', header: '확보 / recipe' },
  { accessorKey: 'meas_count', header: '90일 측정' }
]
const stepColumns: TableColumn<FamilyStep>[] = [
  { accessorKey: 'lot_cd', header: 'lot_cd' },
  { id: 'seq', header: 'seq' },
  { accessorKey: 'oper_desc', header: 'step' },
  { accessorKey: 'recipe_id', header: 'recipe' },
  { accessorKey: 'fab_name', header: 'fab' },
  { accessorKey: 'eqp_id', header: '장비' },
  { accessorKey: 'skip_yn', header: 'skip' }
]
const paramColumns: TableColumn<FamilyParam>[] = [
  { accessorKey: 'param_seq', header: '#' },
  { accessorKey: 'param_name', header: '파라미터' },
  { accessorKey: 'param_type', header: '종류' },
  { accessorKey: 'fab_name', header: 'fab' },
  { accessorKey: 'point_count', header: 'point' },
  { accessorKey: 'mother', header: 'mother' },
  { accessorKey: 'region', header: 'region' }
]
</script>
