<template>
  <div class="space-y-4">
    <AdminPageBar
      :loading="pending"
      @refresh="reload"
    >
      요청 한 건씩의 기록입니다. 행을 누르면 예외와 원본 문서가 펼쳐집니다. 추이와 순위는 분석 탭에서 봅니다.
      <span
        v-if="logs?.filters?.index_alias"
        class="ml-1 font-mono"
      >{{ logs.filters.index_alias }}</span>
      <UBadge
        v-if="isDemoMode"
        class="ml-1"
        color="warning"
        variant="subtle"
        size="sm"
      >
        demo
      </UBadge>
    </AdminPageBar>

    <section class="dashboard-surface rounded-(--sk-r-card) p-3">
      <div class="mb-2 flex flex-wrap items-center gap-1.5">
        <span class="sk-label mr-1">상태</span>
        <SkChip
          v-for="preset in statusPresets"
          :key="preset.value"
          size="sm"
          :label="preset.label"
          :active="statusPreset === preset.value"
          @click="applyStatusPreset(preset.value)"
        />
      </div>
      <div class="grid grid-cols-1 gap-2 md:grid-cols-4 xl:grid-cols-[1.4fr_1.4fr_repeat(5,1fr)]">
        <UInput
          v-model="draft.from"
          type="datetime-local"
          size="xs"
          color="neutral"
          variant="subtle"
          aria-label="시작 시각"
        />
        <!-- Left empty it means 지금, and 새로고침 moves it forward. A time
             filled in on load would hide every request made after it. -->
        <UTooltip text="종료 시각입니다. 비워 두면 지금까지 조회합니다.">
          <UInput
            v-model="draft.to"
            type="datetime-local"
            size="xs"
            color="neutral"
            variant="subtle"
            aria-label="종료 시각 (비우면 지금)"
          />
        </UTooltip>
        <USelect
          v-model="draft.level"
          size="xs"
          color="neutral"
          variant="subtle"
          aria-label="Level"
          :items="levelOptions"
        />
        <USelect
          v-model="draft.event"
          size="xs"
          color="neutral"
          variant="subtle"
          aria-label="Event"
          :items="eventOptions"
        />
        <USelect
          v-model="draft.method"
          size="xs"
          color="neutral"
          variant="subtle"
          aria-label="Method"
          :items="methodOptions"
        />
        <USelect
          v-model="draft.activity_kind"
          size="xs"
          color="neutral"
          variant="subtle"
          aria-label="활동 종류"
          :items="activityKindOptions"
        />
        <USelect
          v-model="draft.identity_source"
          size="xs"
          color="neutral"
          variant="subtle"
          aria-label="인증 방식"
          :items="identitySourceOptions"
        />
      </div>

      <div class="mt-2 grid grid-cols-1 gap-2 md:grid-cols-4 xl:grid-cols-7">
        <UInput
          v-model="draft.user_id"
          size="xs"
          icon="i-lucide-user"
          color="neutral"
          variant="subtle"
          placeholder="사번"
        />
        <UInput
          v-model="draft.feature"
          size="xs"
          icon="i-lucide-box"
          color="neutral"
          variant="subtle"
          placeholder="기능 키"
        />
        <UInput
          v-model="draft.fab_name"
          size="xs"
          icon="i-lucide-factory"
          color="neutral"
          variant="subtle"
          placeholder="FAB"
        />
        <UInput
          v-model="draft.status_min"
          size="xs"
          color="neutral"
          variant="subtle"
          placeholder="Status 최소"
        />
        <UInput
          v-model="draft.status_max"
          size="xs"
          color="neutral"
          variant="subtle"
          placeholder="Status 최대"
        />
        <UInput
          v-model="draft.path"
          size="xs"
          icon="i-lucide-route"
          color="neutral"
          variant="subtle"
          placeholder="Path"
        />
        <UInput
          v-model="draft.q"
          size="xs"
          icon="i-lucide-search"
          color="neutral"
          variant="subtle"
          placeholder="메시지·stack 검색"
        />
      </div>

      <div class="mt-3 flex items-center justify-end gap-1.5">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-rotate-ccw"
          label="조건 초기화"
          @click="resetFilters"
        />
        <UButton
          size="xs"
          color="primary"
          icon="i-lucide-search"
          label="조회"
          @click="applyFilters"
        />
      </div>
    </section>

    <UAlert
      v-if="loadError"
      color="error"
      variant="soft"
      icon="i-lucide-triangle-alert"
      :title="loadError"
    />

    <section class="dashboard-surface overflow-hidden rounded-(--sk-r-card)">
      <AppLoadingState
        v-if="pending"
        variant="inline"
        title="로그를 불러오는 중입니다."
      />

      <!-- On error, logs still holds the previous page's rows; rendering them
           under the newly requested page number would mislabel stale data. -->
      <div
        v-else-if="loadError"
        class="px-4 py-12 text-center sk-body"
      >
        로그를 조회하지 못해 결과를 표시하지 않습니다.
      </div>

      <div
        v-else-if="logs?.items?.length === 0"
        class="px-4 py-12 text-center sk-body"
      >
        일치하는 로그가 없습니다.
      </div>

      <div
        v-else
        class="overflow-x-auto"
      >
        <table class="w-full min-w-[72rem] text-left text-xs">
          <thead class="border-b border-(--sk-border) sk-label">
            <tr>
              <th class="px-3 py-2">
                시각
              </th>
              <th class="px-3 py-2">
                Level
              </th>
              <th class="px-3 py-2">
                Event
              </th>
              <th class="px-3 py-2">
                사용자
              </th>
              <th class="px-3 py-2">
                Method
              </th>
              <th class="px-3 py-2">
                Path
              </th>
              <th class="px-3 py-2 text-right">
                Status
              </th>
              <th class="px-3 py-2 text-right">
                ms
              </th>
              <th class="px-3 py-2">
                기능
              </th>
              <th class="px-3 py-2">
                메시지
              </th>
            </tr>
          </thead>
          <tbody>
            <template
              v-for="row in rows"
              :key="row.id"
            >
              <tr
                class="cursor-pointer border-b border-(--sk-border) hover:bg-(--sk-muted-surface)"
                tabindex="0"
                :aria-expanded="expandedId === row.id"
                @click="toggleRow(row.id)"
                @keydown.enter="toggleRow(row.id)"
                @keydown.space.prevent="toggleRow(row.id)"
              >
                <td class="whitespace-nowrap px-3 py-2 font-mono tabular-nums text-(--sk-ink)">
                  {{ formatTime(row.timestamp) }}
                </td>
                <td class="px-3 py-2">
                  <UBadge
                    :color="levelColor(row.level)"
                    variant="subtle"
                    size="sm"
                  >
                    {{ row.level || '-' }}
                  </UBadge>
                </td>
                <td class="whitespace-nowrap px-3 py-2 font-mono text-xs text-(--sk-ink)">
                  {{ row.event || '-' }}
                </td>
                <td class="whitespace-nowrap px-3 py-2">
                  <div class="flex items-center gap-1.5 text-xs">
                    {{ userCell(row.user_id).name }}
                    <UTooltip
                      v-if="row.identity_source === 'token'"
                      :text="row.api_token_id ? `API token ${row.api_token_id}` : 'API token'"
                    >
                      <UBadge
                        color="warning"
                        variant="subtle"
                        size="sm"
                        tabindex="0"
                      >
                        token
                      </UBadge>
                    </UTooltip>
                  </div>
                  <div
                    v-if="userCell(row.user_id).empno"
                    class="font-mono text-xs text-(--sk-ink-muted)"
                  >
                    {{ userCell(row.user_id).empno }}
                  </div>
                </td>
                <td class="px-3 py-2 font-mono text-xs">
                  {{ row.method || '-' }}
                </td>
                <td class="max-w-[22rem] truncate px-3 py-2 font-mono text-xs text-(--sk-ink)">
                  {{ row.path || '-' }}
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums">
                  {{ row.status ?? '-' }}
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums">
                  {{ row.latency_ms ?? '-' }}
                </td>
                <td class="whitespace-nowrap px-3 py-2 font-mono text-xs">
                  {{ row.feature || '-' }}
                </td>
                <td class="max-w-[28rem] truncate px-3 py-2 text-(--sk-ink)">
                  {{ row.message || '-' }}
                </td>
              </tr>
              <tr
                v-if="expandedId === row.id"
                class="border-b border-(--sk-border) bg-(--sk-muted-surface)"
              >
                <td
                  colspan="10"
                  class="px-3 py-3"
                >
                  <div class="grid gap-3 lg:grid-cols-2">
                    <div>
                      <h3 class="mb-1 text-xs font-semibold text-(--sk-ink-muted)">
                        예외
                      </h3>
                      <pre class="max-h-80 overflow-auto rounded-(--sk-r-chip) border border-(--sk-border) bg-(--sk-surface) p-3 text-xs text-(--sk-ink)">{{ exceptionText(row) }}</pre>
                    </div>
                    <div>
                      <h3 class="mb-1 text-xs font-semibold text-(--sk-ink-muted)">
                        원본 문서
                      </h3>
                      <pre class="max-h-80 overflow-auto rounded-(--sk-r-chip) border border-(--sk-border) bg-(--sk-surface) p-3 text-xs text-(--sk-ink)">{{ rawText(row) }}</pre>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex items-center justify-between border-t border-(--sk-border) px-3 py-2 sk-meta">
        <!-- Blank until this page's answer is here: the numbers of the last
             one, or of none, would contradict the rows above. -->
        <span class="tabular-nums">
          {{ answered ? rangeLabel : '' }}
        </span>
        <div class="flex items-center gap-2">
          <USelect
            :model-value="pageSize"
            size="xs"
            color="neutral"
            variant="subtle"
            aria-label="페이지당 행 수"
            :items="pageSizeOptions"
            @update:model-value="setPageSize"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-chevron-left"
            label="이전"
            :disabled="currentPage <= 1 || pending"
            @click="currentPage -= 1"
          />
          <span class="tabular-nums">페이지 {{ currentPage }}{{ answered ? `/${pageCount}` : '' }}</span>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            trailing-icon="i-lucide-chevron-right"
            label="다음"
            :disabled="currentPage >= pageCount || pending"
            @click="currentPage += 1"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import {
  useAdminLogsApi,
  type AdminLogItem,
  type AdminLogQuery
} from '~/composables/useAdminLogsApi'
import { operationalDataErrorMessage } from '~/utils/operationalDataError'
import { formatDateTimeInput, formatKoreanDateTime } from '~/utils/dateTime'

useHead({ title: '운영 로그 | SKEWNONO' })

type DraftFilters = {
  from: string
  to: string
  level: string
  event: string
  method: string
  activity_kind: string
  identity_source: string
  user_id: string
  feature: string
  fab_name: string
  status_min: string
  status_max: string
  path: string
  q: string
}

const toIso = (value: string) => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toISOString()
}

const ALL_SENTINEL = '__all__'

const makeDefaultFilters = (): DraftFilters => {
  const from = new Date(Date.now() - 24 * 60 * 60 * 1000)
  return {
    from: formatDateTimeInput(from),
    to: '',
    level: ALL_SENTINEL,
    event: ALL_SENTINEL,
    method: ALL_SENTINEL,
    activity_kind: ALL_SENTINEL,
    identity_source: ALL_SENTINEL,
    user_id: '',
    feature: '',
    fab_name: '',
    status_min: '',
    status_max: '',
    path: '',
    q: ''
  }
}

const { fetchLogs } = useAdminLogsApi()
const draft = reactive<DraftFilters>(makeDefaultFilters())
const applied = ref<DraftFilters>({ ...draft })
// What an empty 종료 stands for. Pinned rather than left to the backend's own
// "now", so that rows logged while someone pages through do not shift the pages.
const asOf = ref(new Date().toISOString())
const currentPage = ref(1)
const pageSize = ref(50)
const expandedId = ref<string | null>(null)

// NuxtUI USelect rejects items with value=''; use ALL_SENTINEL for "no filter"
// and strip it before sending to the backend.
const levelOptions = [
  { label: '모든 level', value: ALL_SENTINEL },
  { label: 'Error', value: 'ERROR' },
  { label: 'Warning', value: 'WARNING' },
  { label: 'Info', value: 'INFO' }
]

const eventOptions = [
  { label: '모든 event', value: ALL_SENTINEL },
  { label: 'Request', value: 'request' },
  { label: 'Exception', value: 'request_exception' }
]

const methodOptions = [
  { label: '모든 method', value: ALL_SENTINEL },
  { label: 'GET', value: 'GET' },
  { label: 'POST', value: 'POST' },
  { label: 'PUT', value: 'PUT' },
  { label: 'PATCH', value: 'PATCH' },
  { label: 'DELETE', value: 'DELETE' }
]

const activityKindOptions = [
  { label: '모든 활동', value: ALL_SENTINEL },
  { label: 'Entry', value: 'entry' },
  { label: 'Feature', value: 'feature' },
  { label: 'Page view', value: 'page_view' },
  { label: 'Background', value: 'background' },
  { label: 'Operation', value: 'operation' }
]

const identitySourceOptions = [
  { label: '모든 인증', value: ALL_SENTINEL },
  { label: 'Token', value: 'token' },
  { label: 'Cookie', value: 'cookie' },
  { label: 'Declared', value: 'declared' },
  { label: 'Local', value: 'local' },
  { label: 'Anonymous', value: 'anonymous' }
]

// The API Token 호출 tab links here as ?identity_source=token. Watched,
// not read once: a query-only navigation (Back, a link) reuses this instance.
// Only the route param is watched, so 초기화 clears the filter by dropping it.
const route = useRoute()
const router = useRouter()
watch(() => route.query.identity_source, (source) => {
  const value = identitySourceOptions.some(option => option.value === source)
    ? source as string
    : ALL_SENTINEL
  // Our own syncIdentityQuery, not a navigation: nothing left to apply.
  if (value === applied.value.identity_source) return
  draft.identity_source = value
  applied.value = { ...applied.value, identity_source: value }
  currentPage.value = 1
  expandedId.value = null
}, { immediate: true })

const fromAll = (value: string) => (value === ALL_SENTINEL ? '' : value)

const pageSizeOptions = [
  { label: '25행씩', value: 25 },
  { label: '50행씩', value: 50 },
  { label: '100행씩', value: 100 },
  { label: '200행씩', value: 200 }
]

const query = computed<AdminLogQuery>(() => ({
  from: toIso(applied.value.from),
  to: toIso(applied.value.to) || asOf.value,
  level: fromAll(applied.value.level),
  event: fromAll(applied.value.event),
  method: fromAll(applied.value.method),
  activity_kind: fromAll(applied.value.activity_kind),
  identity_source: fromAll(applied.value.identity_source),
  user_id: applied.value.user_id,
  feature: applied.value.feature,
  fab_name: applied.value.fab_name,
  status_min: applied.value.status_min,
  status_max: applied.value.status_max,
  path: applied.value.path,
  q: applied.value.q,
  page: currentPage.value,
  page_size: pageSize.value
}))

const {
  data: logs,
  pending,
  error,
  refresh
} = useAsyncData(
  'admin-logs',
  () => fetchLogs(query.value),
  {
    watch: [query]
  }
)

// Moving `asOf` changes the query, which refetches by itself.
const reload = () => {
  if (applied.value.to) return refresh()
  asOf.value = new Date().toISOString()
  // The newer rows are on the first page, and they push the rest down.
  currentPage.value = 1
  expandedId.value = null
}

const rows = computed<AdminLogItem[]>(() => logs.value?.items ?? [])
const isDemoMode = computed(() => logs.value?.filters?.demo_mode === true)
const pageCount = computed(() => logs.value?.page_count ?? 1)

const loadError = computed(() => {
  if (!error.value) return ''
  return operationalDataErrorMessage(
    error.value,
    '로그를 불러오지 못했습니다.'
  )
})

const answered = computed(() => logs.value != null && !pending.value && !error.value)

const rangeLabel = computed(() => {
  const total = logs.value?.total ?? 0
  if (!total) return '0건'
  const size = logs.value?.page_size ?? pageSize.value
  const start = (currentPage.value - 1) * size + 1
  const end = Math.min(total, currentPage.value * size)
  return `전체 ${total.toLocaleString()}건 중 ${start.toLocaleString()}–${end.toLocaleString()}`
})

const setPageSize = (value: string | number) => {
  const next = typeof value === 'number' ? value : Number.parseInt(value, 10)
  if (Number.isNaN(next) || next === pageSize.value) return
  currentPage.value = 1
  pageSize.value = next
}

// Status presets. This page exists to find what broke, and status_min/max
// already express that as a range — so a preset WRITES those two fields
// instead of holding a state of its own. The active preset is read back out of
// them, which is why editing the numbers by hand deselects every chip without
// any extra wiring.
const statusPresets = [
  { label: '전체', value: 'all', min: '', max: '' },
  { label: '4XX', value: '4xx', min: '400', max: '499' },
  { label: '5XX', value: '5xx', min: '500', max: '599' },
  { label: '오류 전체', value: 'error', min: '400', max: '599' }
] as const

// '' when the range matches no preset — chips render unselected, which is the
// honest display for a hand-typed range.
const statusPreset = computed(() =>
  statusPresets.find(
    preset => preset.min === draft.status_min && preset.max === draft.status_max
  )?.value ?? ''
)

// Applies immediately, unlike every other control in this card. A one-click
// "show me the errors" that needs a second click on 조회 is not one click.
// The cost is that it carries along whatever else is sitting unapplied in the
// draft — accepted, because a second apply path would be a second place for
// the two to drift.
const applyStatusPreset = (value: string) => {
  const preset = statusPresets.find(item => item.value === value)
  if (!preset) return
  draft.status_min = preset.min
  draft.status_max = preset.max
  applyFilters()
}

// Keeps the address in step with what is applied, so a reload or a copied link
// does not bring back a Token filter that was since changed.
const syncIdentityQuery = () => {
  const value = fromAll(applied.value.identity_source) || undefined
  if (value === route.query.identity_source) return
  void router.replace({ query: { ...route.query, identity_source: value } })
}

const applyFilters = () => {
  asOf.value = new Date().toISOString()
  currentPage.value = 1
  expandedId.value = null
  applied.value = { ...draft }
  syncIdentityQuery()
}

const resetFilters = () => {
  asOf.value = new Date().toISOString()
  const defaults = makeDefaultFilters()
  Object.assign(draft, defaults)
  applied.value = { ...defaults }
  syncIdentityQuery()
  currentPage.value = 1
  expandedId.value = null
}

const toggleRow = (id: string) => {
  expandedId.value = expandedId.value === id ? null : id
}

const formatTime = (value: string | null) => formatKoreanDateTime(value, '-')

// Name leads, employee number underneath rather than instead of — the same
// rule the /activity user table uses, and for the same reason: the log filters
// and every other screen key on the empno, so it has to stay readable. No
// second line when there is no name; the id is already the first one.
const userCell = (userId: string | null) => {
  if (!userId) return { name: '-', empno: null }
  const name = logs.value?.members?.[userId]
  return name ? { name, empno: userId } : { name: userId, empno: null }
}

const levelColor = (level: string | null): 'neutral' | 'info' | 'warning' | 'error' => {
  if (level === 'ERROR' || level === 'CRITICAL') return 'error'
  if (level === 'WARNING') return 'warning'
  if (level === 'INFO') return 'info'
  return 'neutral'
}

const exceptionText = (row: AdminLogItem) => {
  if (!row.exception) return '예외 정보가 없습니다.'
  return row.exception.stack || row.exception.message || JSON.stringify(row.exception, null, 2)
}

const rawText = (row: AdminLogItem) => JSON.stringify(row.raw, null, 2)
</script>
