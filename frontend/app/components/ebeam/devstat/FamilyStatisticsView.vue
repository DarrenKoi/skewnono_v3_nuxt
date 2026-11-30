<template>
  <div class="space-y-3">
    <EbeamMetaBar
      :eyebrow="label"
      title="디바이스 통계"
      subtitle="계측 Rule 없이 디바이스별 step, recipe, 파라미터 현황을 봅니다."
      :stats="metaStats"
    >
      <template #toggle>
        <EbeamDevstatToolFamilyNav :current="toolType" />
      </template>
    </EbeamMetaBar>

    <div
      v-if="loadError"
      class="dashboard-surface rounded-(--sk-r-card) px-4 py-6 text-center"
      role="alert"
    >
      <p class="sk-body text-rose-600 dark:text-rose-400">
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

    <div
      v-else
      class="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-3"
    >
      <!-- 디바이스 목록 — 표 A 와 표 D 를 lot_cd 로 합친 행 -->
      <section class="dashboard-surface flex min-h-0 flex-col rounded-(--sk-r-card)">
        <div class="flex items-center justify-between gap-3 border-b border-(--sk-border-soft) px-4 py-3">
          <h2 class="sk-panel-title">
            디바이스
          </h2>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="lot_cd 검색"
            size="sm"
            class="w-48"
          />
        </div>
        <UTable
          :columns="deviceColumns"
          :data="filteredDevices"
          sticky="header"
          class="max-h-[640px]"
          @select="(_event: Event, row: TableRow<FamilyDeviceRow>) => selectDevice(row.original.lot_cd)"
        >
          <template #lot_cd-cell="{ row }">
            <span
              class="font-mono font-semibold"
              :class="row.original.lot_cd === selectedLot ? 'text-(--sk-brand-ink)' : ''"
            >{{ row.original.lot_cd }}</span>
            <span
              v-if="!row.original.in_catalog"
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
              표시할 디바이스가 없습니다.
            </p>
          </template>
        </UTable>
      </section>

      <!-- 선택한 디바이스의 step (표 A) 과 recipe 파라미터 (표 B·C) -->
      <section class="flex min-h-0 flex-col gap-3">
        <div class="dashboard-surface flex min-h-0 flex-col rounded-(--sk-r-card)">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-(--sk-border-soft) px-4 py-3">
            <h2 class="sk-panel-title">
              <span v-if="selectedLot"><span class="font-mono">{{ selectedLot }}</span> step</span>
              <span
                v-if="selectedDevice && !selectedDevice.in_catalog"
                class="ml-2 sk-meta"
              >카탈로그 없음</span>
              <span v-else>step</span>
            </h2>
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
            <template #seq-cell="{ row }">
              <span class="sk-value-num">{{ row.original.oper_seq === null ? '—' : `${row.original.oper_seq}/${row.original.samp_seq}` }}</span>
            </template>
            <template #recipe_id-cell="{ row }">
              <span
                class="font-mono"
                :class="row.original.recipe_id === selectedRecipe && row.original.fab_name === selectedFab ? 'font-semibold text-(--sk-brand-ink)' : ''"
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
                {{ selectedLot ? '이 조건의 step 이 없습니다.' : '왼쪽에서 디바이스를 고르십시오.' }}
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
              <span v-if="selectedRecipe">파라미터 · <span class="font-mono">{{ selectedRecipe }} · {{ selectedFab }}</span></span>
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
  </div>
</template>

<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { MetaBarStat } from '~/components/ebeam/MetaBar.vue'
import {
  otherFabs,
  paramsForStep,
  summarizeFamilyDevices,
  type FamilyDeviceRow,
  type FamilyParam,
  type FamilyRecipeStatusValue,
  type FamilyStep,
  type FamilyToolType
} from '~/utils/familyStatistics'

const props = defineProps<{ toolType: FamilyToolType, label: string }>()

const STATUS_LABELS: Record<FamilyRecipeStatusValue, string> = {
  ok: '파라미터 확보',
  empty: '파라미터 0개',
  not_found: '파라미터 원천 없음',
  failed: '읽기 실패'
}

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

const devices = computed(() => summarizeFamilyDevices(steps.value, statuses.value, activity.value))
const statusByRecipe = computed(() => new Map(statuses.value.map(s => [s.recipe_id, s])))

const metaStats = computed<MetaBarStat[]>(() => {
  if (loadError.value) return []
  const ok = statuses.value.filter(s => s.status === 'ok').length
  return [
    { key: 'devices', value: devices.value.filter(d => d.has_steps).length.toLocaleString(), label: '디바이스' },
    { key: 'steps', value: steps.value.length.toLocaleString(), label: 'step' },
    { key: 'recipes', value: `${ok.toLocaleString()} / ${statuses.value.length.toLocaleString()}`, label: '파라미터 확보 recipe' },
    { key: 'active', value: new Set(activity.value.map(a => a.lot_cd)).size.toLocaleString(), label: '90일 측정 디바이스' }
  ]
})

const search = ref('')
const filteredDevices = computed(() => {
  const term = search.value.trim().toUpperCase()
  return term ? devices.value.filter(d => d.lot_cd.toUpperCase().includes(term)) : devices.value
})

const selectedLot = ref('')
const selectedRecipe = ref('')
const selectedFab = ref('')
const selectedDevice = computed(() => devices.value.find(d => d.lot_cd === selectedLot.value) ?? null)

type Bucket = 'all' | 'normal' | 'sample'
const bucket = ref<Bucket>('all')
const bucketOptions: { label: string, value: Bucket }[] = [
  { label: '전체', value: 'all' },
  { label: 'Normal', value: 'normal' },
  { label: 'Sample', value: 'sample' }
]
const deviceSteps = computed(() => steps.value.filter(s => s.lot_cd === selectedLot.value))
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
const shownParams = computed(() => paramsForStep(recipeParams.value, selectedFab.value))
const selectedStatus = computed(() => statusByRecipe.value.get(selectedRecipe.value) ?? null)
const emptyParamsMessage = computed(() => {
  if (paramsError.value) return `파라미터를 불러오지 못했습니다. (${paramsError.value})`
  if (!selectedRecipe.value) return 'step 을 고르면 그 recipe 의 파라미터를 보여 줍니다.'
  const status = selectedStatus.value?.status
  if (status && status !== 'ok') return `${STATUS_LABELS[status]} — 표시할 파라미터가 없습니다.`
  const others = otherFabs(recipeParams.value, selectedFab.value)
  if (others.length) return `${selectedFab.value} 의 원천 문서가 없습니다. 문서가 있는 fab: ${others.join(', ')}`
  return '표시할 파라미터가 없습니다.'
})

// Only the latest request may write results or clear the spinner: A → B must
// not let A's finally hide B's loading, and A → B → A must not let the first A
// overwrite the second.
let paramsRequest = 0
const selectDevice = (lotCd: string) => {
  paramsRequest += 1
  selectedLot.value = lotCd
  selectedRecipe.value = ''
  selectedFab.value = ''
  recipeParams.value = []
  paramsPending.value = false
  paramsError.value = ''
}
const selectStep = async (step: FamilyStep) => {
  const request = ++paramsRequest
  selectedRecipe.value = step.recipe_id
  selectedFab.value = step.fab_name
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
  { accessorKey: 'lot_cd', header: 'lot_cd' },
  { accessorKey: 'fab_names', header: 'fab' },
  { accessorKey: 'steps', header: 'step' },
  { accessorKey: 'normal', header: 'Normal' },
  { accessorKey: 'recipes', header: '확보 / recipe' },
  { accessorKey: 'meas_count', header: '90일 측정' }
]
const stepColumns: TableColumn<FamilyStep>[] = [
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
