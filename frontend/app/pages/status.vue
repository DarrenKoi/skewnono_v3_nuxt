<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { formatKstDateTime } from '~/utils/dateTime'
import { STORE_INFO } from '~/utils/systemStatus'
import { NUMBER_COLUMN, toolTableUi } from '~/utils/tableUi'
import { classifyToolType } from '~/utils/toolType'

// 시스템 상태: the stores, the tool connections and the tools not connected yet, which
// used to be a card, a strip and a page of their own. The landing's status card is the
// summary of this page; both read useSystemStatus.

type Tab = 'summary' | 'off' | 'pending'

const route = useRoute()
const router = useRouter()

const { checkedAt, stores, summary, families, counts, toolsPending, ebeam, emptied, offline, afm, refresh } = useSystemStatus()

// The roster tab shows no count: knowing it would mean loading the whole company roster.
const tabs = computed<{ value: Tab, label: string, count?: number }[]>(() => [
  { value: 'summary', label: '요약' },
  { value: 'off', label: '지금 조회할 수 없는 장비', count: counts.value ? offline.value.length : undefined },
  { value: 'pending', label: '연결 준비 중인 장비' }
])
const tab = computed<Tab>({
  // The first of a repeated ?tab=, as the page-view beacon reads it.
  get: () => tabs.value.find(({ value }) => value === [route.query.tab].flat()[0])?.value ?? 'summary',
  set: value => router.replace({ query: value === 'summary' ? {} : { tab: value } })
})

const refreshing = ref(false)
const refreshAll = async () => {
  refreshing.value = true
  await refresh()
  refreshing.value = false
}

type StoreRow = { id: string, label: string, name: string, up: boolean, latency: string, detail: string, pages: string }
const storeRows = computed<StoreRow[]>(() => stores.value.map(store => ({
  id: store.id,
  label: STORE_INFO[store.id]?.label ?? store.label,
  name: store.label,
  up: store.status === 'up',
  latency: store.latency_ms == null ? '–' : `${store.latency_ms} ms`,
  detail: store.detail,
  pages: STORE_INFO[store.id]?.pages ?? '–'
})))
const storeColumns: TableColumn<StoreRow>[] = [
  { accessorKey: 'label', header: '저장소' },
  { accessorKey: 'up', header: '상태' },
  { accessorKey: 'latency', header: '응답', meta: NUMBER_COLUMN },
  { accessorKey: 'pages', header: '쓰는 화면' }
]
const storeMeta = { class: { tr: (row: { original: StoreRow }) => row.original.up ? '' : 'bg-(--sk-bad-tint)' } }

type FamilyRow = { id: string, label: string, count: { online: number, total: number } | null, note?: string }
const familyRows = computed<FamilyRow[]>(() => [
  ...families.map((family, index) => ({ ...family, count: counts.value?.[index] ?? null })),
  ...(useAfmEnabled()
    ? [{ id: 'afm', label: 'AFM', count: afm.value, note: '연결이 아니라 데이터를 조회할 수 있는 장비 수입니다.' }]
    : [])
])
const familyColumns: TableColumn<FamilyRow>[] = [
  { accessorKey: 'label', header: '계열' },
  { id: 'bar', header: '연결', meta: { class: { td: 'w-[46%]' } } },
  { id: 'count', header: '연결 / 전체', meta: NUMBER_COLUMN },
  { id: 'off', header: '조회 불가', meta: NUMBER_COLUMN }
]

const offlineEmptyText = computed(() => {
  if (toolsPending.value) return '장비 목록을 불러오는 중입니다.'
  return counts.value ? '조회할 수 없는 장비가 없습니다.' : '장비 목록을 불러오지 못했습니다.'
})

const familyLabel = (model: string) =>
  families.find(({ id }) => id === classifyToolType(model))?.label ?? '–'
const offlineColumns: TableColumn<(typeof offline.value)[number]>[] = [
  { accessorKey: 'eqp_id', header: 'Equipment ID' },
  { id: 'family', header: '계열' },
  { accessorKey: 'eqp_model_cd', header: 'Model' },
  { accessorKey: 'fab_name', header: 'Fab' },
  { accessorKey: 'eqp_ip', header: 'IP Address' }
]
</script>

<template>
  <div class="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col gap-4">
    <EbeamMetaBar
      flat
      eyebrow="SYSTEM"
      title="시스템 상태"
    >
      <template #leading>
        <AppBackButton to="/" />
      </template>
      <template #toggle>
        <SkNavPillGroup
          v-model="tab"
          :items="tabs"
          label="시스템 상태 보기"
        />
      </template>
      <!-- The roster tab has its own refresh: it reads another list. -->
      <template
        v-if="tab !== 'pending'"
        #actions
      >
        <span
          v-if="checkedAt"
          class="whitespace-nowrap sk-meta"
        >저장소 확인 <b class="font-mono font-medium tabular-nums text-(--sk-ink)">{{ formatKstDateTime(checkedAt) }}</b> KST</span>
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-rotate-ccw"
          label="새로고침"
          :loading="refreshing"
          @click="refreshAll"
        />
      </template>
    </EbeamMetaBar>

    <!-- Its table has nothing to focus, so the summary panel itself takes the focus. -->
    <div
      v-if="tab === 'summary'"
      role="tabpanel"
      aria-label="요약"
      tabindex="0"
      class="flex flex-col gap-4"
    >
      <p class="flex shrink-0 items-center gap-2.5 text-lg font-semibold">
        <StatusDot :state="summary.state" />
        {{ summary.text }}
        <span
          class="text-(--sk-ink-muted)"
          aria-hidden="true"
        >·</span>
        E-Beam 연결 <span class="font-mono tabular-nums">{{ formatToolCount(ebeam) }}</span>
        <UBadge
          v-for="family in emptied"
          :key="family.id"
          color="warning"
          variant="subtle"
          :label="`${family.label} 연결 0대`"
        />
      </p>

      <UCard
        class="dashboard-surface shrink-0"
        :ui="{ header: 'px-4 py-3 sm:px-4', body: 'p-0 sm:p-0' }"
      >
        <template #header>
          <div class="flex items-baseline gap-3">
            <h2 class="sk-heading">
              데이터 저장소
            </h2>
            <span class="sk-meta">문제가 있으면 오른쪽에 적힌 화면에서 데이터가 비거나 오래된 값이 나올 수 있습니다.</span>
          </div>
        </template>
        <UTable
          :columns="storeColumns"
          :data="storeRows"
          :meta="storeMeta"
          :ui="toolTableUi"
          :empty="summary.text"
        >
          <template #label-cell="{ row }">
            <b class="font-semibold">{{ row.original.label }}</b>
            <span class="ml-1.5 text-(--sk-ink-muted)">{{ row.original.name }}</span>
          </template>
          <template #up-cell="{ row }">
            <span
              v-if="row.original.up"
              class="flex items-center gap-2"
            ><StatusDot state="ok" />정상</span>
            <span
              v-else
              class="flex items-center gap-2"
            >
              <UBadge
                color="error"
                variant="subtle"
                label="점검 필요"
              />
              <span class="font-mono text-(--sk-ink-muted)">{{ row.original.detail }}</span>
            </span>
          </template>
          <template #pages-cell="{ row }">
            <span class="whitespace-normal">{{ row.original.pages }}</span>
          </template>
        </UTable>
      </UCard>

      <UCard
        class="dashboard-surface shrink-0"
        :ui="{ header: 'px-4 py-3 sm:px-4', body: 'p-0 sm:p-0' }"
      >
        <template #header>
          <div class="flex items-baseline gap-3">
            <h2 class="sk-heading">
              장비 연결
            </h2>
            <span class="sk-meta">연결 대수만 보여 줍니다. 몇 대가 빠진 것만으로 장애라고 하지 않습니다.</span>
          </div>
        </template>
        <UTable
          :columns="familyColumns"
          :data="familyRows"
          :ui="toolTableUi"
        >
          <template #label-cell="{ row }">
            <b class="font-semibold">{{ row.original.label }}</b>
          </template>
          <template #bar-cell="{ row }">
            <span
              v-if="row.original.note"
              class="text-(--sk-ink-muted)"
            >{{ row.original.note }}</span>
            <StatusCountBar
              v-else
              :count="row.original.count"
            />
          </template>
          <template #count-cell="{ row }">
            {{ formatToolCount(row.original.count) }}
          </template>
          <template #off-cell="{ row }">
            {{ row.original.count ? row.original.count.total - row.original.count.online : '–' }}
          </template>
        </UTable>
      </UCard>
    </div>

    <UCard
      v-else-if="tab === 'off'"
      role="tabpanel"
      aria-label="지금 조회할 수 없는 장비"
      class="dashboard-surface flex min-h-0 flex-1 flex-col"
      :ui="{ header: 'px-4 py-3 sm:px-4', body: 'flex min-h-0 flex-1 flex-col p-0 sm:p-0' }"
    >
      <template #header>
        <div class="flex items-baseline gap-3">
          <h2 class="sk-heading">
            지금 조회할 수 없는 장비
          </h2>
          <span class="sk-meta">장비 목록에 있지만 지금 연결이 확인되지 않은 장비입니다. 원인은 장비마다 확인합니다.</span>
        </div>
      </template>
      <UTable
        sticky
        class="min-h-0 flex-1"
        :columns="offlineColumns"
        :data="offline"
        :ui="toolTableUi"
        :empty="offlineEmptyText"
      >
        <template #eqp_id-cell="{ row }">
          <span class="font-mono">{{ row.original.eqp_id }}</span>
        </template>
        <template #family-cell="{ row }">
          {{ familyLabel(row.original.eqp_model_cd) }}
        </template>
        <template #eqp_model_cd-cell="{ row }">
          <span class="font-mono">{{ row.original.eqp_model_cd }}</span>
        </template>
        <template #fab_name-cell="{ row }">
          <span class="font-mono">{{ row.original.fab_name }}</span>
        </template>
        <template #eqp_ip-cell="{ row }">
          <span class="font-mono">{{ row.original.eqp_ip }}</span>
        </template>
      </UTable>
    </UCard>

    <StatusPendingTools
      v-else
      role="tabpanel"
      aria-label="연결 준비 중인 장비"
    />
  </div>
</template>
