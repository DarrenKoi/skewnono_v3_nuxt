<template>
  <div class="space-y-6">
    <!-- Says what a 요청 is, because the obvious reading — every HTTP call — is
         not it, and the gap is large (polling, failures). -->
    <AdminPageBar
      :loading="refreshing"
      @refresh="refreshAll"
    >
      사용자가 화면에서 보낸 API 요청 건수입니다. 페이지 열람·실패한 요청·API Token 호출·백그라운드 갱신·익명 요청은 세지 않습니다.
    </AdminPageBar>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="일부 요청 데이터를 불러오지 못했습니다."
      :description="loadError"
      :actions="[{ label: '다시 시도', onClick: refreshAll }]"
    />

    <section
      v-if="days.length"
      class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      <ActivityKpiCard
        v-for="kpi in kpiCards"
        :key="kpi.label"
        :label="kpi.label"
        :value="kpi.value"
        :hint="kpi.hint"
        :icon="kpi.icon"
        :color="kpi.color"
      />
    </section>

    <!-- Not drawn before its data arrives: an empty series here would claim
         "이 기간에는 요청 기록이 없습니다" about a request that failed. -->
    <UCard
      v-if="days.length"
      class="dashboard-surface"
    >
      <template #header>
        <div class="flex items-center justify-between gap-3">
          <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
            <UIcon name="i-lucide-chart-column" />
            일별 요청 추이
            <!-- Today's bar is a day still in progress; said so it is not
                 read as a drop. -->
            <span class="sk-meta font-normal">· KST 기준, 오늘은 진행 중</span>
          </span>
          <div class="flex items-center gap-2">
            <UTabs
              v-model="windowKey"
              :content="false"
              :items="VISITOR_WINDOW_TABS"
              variant="pill"
              size="xs"
            />
            <ActivityExportButtons
              title="일별 요청 추이"
              name="admin-requests-daily"
              :table="() => requestsTable(windowDays)"
              :image="() => trendChart?.downloadImage()"
              :image-disabled="!windowDays.some(day => day.requests > 0)"
            />
          </div>
        </div>
      </template>
      <ActivityRequestsChart
        ref="trendChart"
        :series="windowDays"
      />
    </UCard>

    <section class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <UCard
        v-if="stats"
        class="dashboard-surface"
      >
        <template #header>
          <div class="flex items-center justify-between gap-3">
            <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
              <UIcon name="i-lucide-list-ordered" />
              기능별 요청 Top 10
              <!-- Not 사용 통계's 인기 기능: that one ranks page opens. -->
              <span class="sk-meta font-normal">· 열람 수가 아닌 요청 건수</span>
            </span>
            <div class="flex items-center gap-2">
              <UTabs
                v-model="featureWindowKey"
                :content="false"
                :items="RANKING_WINDOW_TABS"
                variant="pill"
                size="xs"
              />
              <ActivityExportButtons
                title="기능별 요청"
                :name="`admin-requests-features-${featureWindowKey}`"
                :table="() => featureTable(featureWindow)"
              />
            </div>
          </div>
        </template>
        <ActivityFeatureBarList
          :items="featureWindow?.features ?? []"
          empty-text="아직 데이터가 없습니다."
        />
        <p
          v-if="remainderNote"
          class="mt-2 text-xs text-(--sk-ink-subtle)"
        >
          {{ remainderNote }}
        </p>
      </UCard>

      <UCard
        v-if="usersQuery.data.value"
        class="dashboard-surface"
      >
        <template #header>
          <div class="flex items-center justify-between gap-3">
            <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
              <UIcon name="i-lucide-trophy" />
              요청이 많은 사용자 Top 10
              <span class="sk-meta font-normal">· 요청 (30일)</span>
            </span>
            <ActivityExportButtons
              title="요청이 많은 사용자"
              name="admin-requests-users-30d"
              :table="() => countTable(requesters, { label: '이름', hint: '팀', count: '요청 (30일)' })"
              :disabled="!requesters.length"
            />
          </div>
        </template>
        <ActivityCountBarList
          :items="requesters"
          unit="건"
          empty-text="아직 데이터가 없습니다."
        />
      </UCard>
    </section>

    <AppLoadingState
      v-if="refreshing && !(stats && usersQuery.data.value)"
      title="요청 데이터를 불러오는 중입니다."
    />
  </div>
</template>

<script setup lang="ts">
import {
  resetActivityCache,
  useActivityRequests,
  useActivityUsers
} from '~/composables/useActivityApi'
import { RANKING_WINDOW_TABS, type RankingWindowKey } from '~/utils/activity'
import { featureTable, requestKpis, requestRemainderNote, requestsTable, topRequesters } from '~/utils/activityRequests'
import { VISITOR_WINDOW_TABS, countTable, visitorWindow, type VisitorWindowKey } from '~/utils/activityVisitors'
import { operationalDataErrorMessage } from '~/utils/operationalDataError'

useHead({ title: '화면 요청 분석 | SKEWNONO' })

// Not awaited, for the same reason as 방문자: the tab is already this page's.
const requestsQuery = useActivityRequests()
const usersQuery = useActivityUsers()

const stats = computed(() => requestsQuery.data.value ?? null)
const days = computed(() => stats.value?.days ?? [])

const loadError = computed(() => {
  const error = requestsQuery.error.value ?? usersQuery.error.value
  if (!error) return null
  return operationalDataErrorMessage(error, '요청 데이터를 불러오지 못했습니다.')
})

const refreshing = computed(() =>
  requestsQuery.status.value === 'pending' || usersQuery.status.value === 'pending'
)

const refreshAll = async () => {
  resetActivityCache()
  await Promise.all([requestsQuery.refresh(), usersQuery.refresh()])
}

const kpiCards = computed(() => requestKpis(days.value))

const windowKey = ref<VisitorWindowKey>('1m')
const windowDays = computed(() => visitorWindow(days.value, windowKey.value))
const trendChart = ref<{ downloadImage: () => void } | null>(null)

const featureWindowKey = ref<RankingWindowKey>('7d')
const featureWindow = computed(() => stats.value?.[`window_${featureWindowKey.value}`])
const remainderNote = computed(() => requestRemainderNote(featureWindow.value))

const requesters = computed(() => topRequesters(usersQuery.data.value?.users ?? []))
</script>
