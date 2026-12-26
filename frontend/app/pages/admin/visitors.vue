<template>
  <div class="space-y-6">
    <AdminPageBar
      :loading="refreshing"
      @refresh="refreshAll"
    >
      DAU·WAU·MAU 추이와 누가 얼마나 자주 방문하는지 보여줍니다.
    </AdminPageBar>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="일부 방문자 데이터를 불러오지 못했습니다."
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
         "이 기간에는 방문 기록이 없습니다" about a request that failed. -->
    <UCard
      v-if="days.length"
      class="dashboard-surface"
    >
      <template #header>
        <div class="flex items-center justify-between gap-3">
          <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
            <UIcon name="i-lucide-trending-up" />
            방문자 추이
            <!-- Says what the lines are: a rolling count ending on each day,
                 not a calendar week or month, so the last point is the KPI
                 card above it. -->
            <span class="sk-meta font-normal">· WAU·MAU는 그날까지의 7일·30일 누적 사용자</span>
          </span>
          <div class="flex items-center gap-2">
            <UTabs
              v-model="metricKey"
              :content="false"
              :items="VISITOR_METRIC_TABS"
              variant="pill"
              size="xs"
            />
            <UTabs
              v-model="windowKey"
              :content="false"
              :items="VISITOR_WINDOW_TABS"
              variant="pill"
              size="xs"
            />
            <ActivityExportButtons
              title="방문자 추이"
              name="admin-visitors-daily"
              :table="() => visitorsTable(windowDays)"
              :image="() => trendChart?.downloadImage()"
              :image-disabled="!windowDays.some(day => day.mau > 0)"
            />
          </div>
        </div>
      </template>
      <ActivityVisitorsChart
        ref="trendChart"
        :series="windowDays"
        :metric="metricKey"
      />
    </UCard>

    <template v-if="users">
      <!-- Narrows everything below — both cards and the table — so a
           team that visits daily stops hiding everyone else. The KPI row
           and trend above stay whole-app numbers. -->
      <div class="flex items-center justify-end gap-2">
        <label
          for="visitors-team-exclude"
          class="sk-meta"
        >
          팀 제외
        </label>
        <USelectMenu
          id="visitors-team-exclude"
          v-model="excludedTeams"
          multiple
          class="w-64"
          size="sm"
          color="neutral"
          variant="subtle"
          icon="i-lucide-users-round"
          placeholder="제외할 팀 선택"
          :items="teamOptions"
          value-key="value"
          :ui="{ itemTrailingIcon: 'hidden' }"
        />
        <UButton
          v-if="excludedTeams.length"
          size="sm"
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          aria-label="팀 제외 해제"
          @click="excludedTeams = []"
        />
      </div>

      <!-- Both read the same 30-day users list the table below shows. Who comes
           most often is that table sorted by 활동일, so it has no card here. -->
      <section class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <UCard class="dashboard-surface">
          <template #header>
            <div class="flex items-center justify-between gap-3">
              <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
                <UIcon name="i-lucide-chart-column" />
                방문 빈도 분포
                <span class="sk-meta font-normal">· 30일 중 방문한 날 수</span>
              </span>
              <ActivityExportButtons
                title="방문 빈도 분포"
                name="admin-visitors-frequency"
                :table="() => countTable(frequencyBuckets, { label: '활동일', hint: '설명', count: '사용자' })"
              />
            </div>
          </template>
          <ActivityCountBarList
            :items="frequencyBuckets"
            unit="명"
          />
        </UCard>

        <UCard class="dashboard-surface">
          <template #header>
            <div class="flex items-center justify-between gap-3">
              <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
                <UIcon name="i-lucide-building-2" />
                팀별 방문자
                <!-- The list caps at ten; the count says when it is not all of
                     them. The Excel sheet has every team. -->
                <span class="sk-meta font-normal">· {{ teams.length }}개 팀 (30일)</span>
              </span>
              <ActivityExportButtons
                title="팀별 방문자"
                name="admin-visitors-teams"
                :table="() => countTable(teams, { label: '팀', count: '사용자' })"
                :disabled="!teams.length"
              />
            </div>
          </template>
          <ActivityCountBarList
            :items="teams"
            unit="명"
            empty-text="아직 데이터가 없습니다."
          />
        </UCard>
      </section>

      <ActivityUserTable :users="shownUsers" />
    </template>

    <AppLoadingState
      v-if="refreshing && !(days.length && users)"
      title="방문자 데이터를 불러오는 중입니다."
    />
  </div>
</template>

<script setup lang="ts">
import {
  resetActivityCache,
  useActivityUsers,
  useActivityVisitors
} from '~/composables/useActivityApi'
import { normalizeStringArray, usePersistedState } from '~/composables/usePersistedState'
import { activeUserKpis } from '~/utils/activity'
import {
  VISITOR_METRIC_TABS,
  VISITOR_WINDOW_TABS,
  countTable,
  stickinessPercent,
  visitFrequencyBuckets,
  visitorWindow,
  visitorsByTeam,
  visitorsTable,
  withoutTeams,
  type VisitorMetricKey,
  type VisitorWindowKey
} from '~/utils/activityVisitors'
import { operationalDataErrorMessage } from '~/utils/operationalDataError'

useHead({ title: '방문자 분석 | SKEWNONO' })

// Not awaited: the tab in the shell is already marked as this page, so the
// loading state has to be this page's too, not the previous tab's content.
const usersQuery = useActivityUsers()
const visitorsQuery = useActivityVisitors()

const users = computed(() => usersQuery.data.value ?? null)
const days = computed(() => visitorsQuery.data.value?.days ?? [])

const loadError = computed(() => {
  const error = usersQuery.error.value ?? visitorsQuery.error.value
  if (!error) return null
  return operationalDataErrorMessage(error, '방문자 데이터를 불러오지 못했습니다.')
})

const refreshing = computed(() =>
  usersQuery.status.value === 'pending' || visitorsQuery.status.value === 'pending'
)

const refreshAll = async () => {
  resetActivityCache()
  await Promise.all([usersQuery.refresh(), visitorsQuery.refresh()])
}

// --- KPI row: the trend's last day, so the cards and the chart cannot disagree ---
const kpiCards = computed(() => {
  const today = days.value[days.value.length - 1]
  if (!today) return []
  const stickiness = stickinessPercent(today)
  return [
    ...activeUserKpis({ dau: today.visitors, wau: today.wau, mau: today.mau }),
    {
      label: 'DAU / MAU',
      value: stickiness === null ? '—' : `${stickiness}%`,
      hint: '월간 사용자 중 오늘 방문한 비율',
      icon: 'i-lucide-repeat-2',
      color: 'text-(--sk-ink-muted)'
    }
  ]
})

// --- trend metric and window toggles ---
const metricKey = ref<VisitorMetricKey>('dau')
const windowKey = ref<VisitorWindowKey>('2w')
const windowDays = computed(() => visitorWindow(days.value, windowKey.value))
const trendChart = ref<{ downloadImage: () => void } | null>(null)

// --- 팀 제외: remembered per browser, since the team worth hiding rarely changes ---
const excludedTeams = usePersistedState<string[]>('admin-visitors-excluded-teams', 'skewnono:adminVisitors.excludedTeams', {
  default: () => [],
  normalize: normalizeStringArray
})
// Offered from the unfiltered list, so an excluded team stays selectable.
const teamOptions = computed(() => visitorsByTeam(users.value?.users ?? [])
  .map(team => ({ label: `${team.label} (${team.count})`, value: team.label })))
const shownUsers = computed(() => users.value
  ? { ...users.value, users: withoutTeams(users.value.users, excludedTeams.value) }
  : null)

// --- how often, from where ---
const userRows = computed(() => shownUsers.value?.users ?? [])
const frequencyBuckets = computed(() => visitFrequencyBuckets(userRows.value))
const teams = computed(() => visitorsByTeam(userRows.value))
</script>
