<template>
  <div class="space-y-6">
    <!-- Token calls only: 화면 요청 counts the browser, this page the scripts. -->
    <AdminPageBar
      :loading="refreshing"
      @refresh="refreshAll"
    >
      API Token으로 들어온 /api 호출만 셉니다. 화면에서 보낸 요청은 화면 요청 탭에서 봅니다. 경로의 id 부분은 하나의 엔드포인트로 묶습니다.
      <template #actions>
        <UButton
          to="/admin/logs?identity_source=token"
          icon="i-lucide-file-search"
          color="neutral"
          variant="ghost"
        >
          호출 로그 보기
        </UButton>
      </template>
    </AdminPageBar>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="호출 데이터를 불러오지 못했습니다."
      :description="loadError"
      :actions="[{ label: '다시 시도', onClick: refreshAll }]"
    />

    <!-- Not drawn before the data arrives: an empty series here would claim
         "호출 기록이 없습니다" about a request that failed. -->
    <template v-if="days.length">
      <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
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

      <UCard class="dashboard-surface">
        <template #header>
          <div class="flex items-center justify-between gap-3">
            <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
              <UIcon name="i-lucide-chart-column-stacked" />
              일별 호출 추이
              <span class="sk-meta font-normal">· 기간 내 상위 5개 + 기타, KST 기준, 오늘은 진행 중</span>
            </span>
            <div class="flex items-center gap-2">
              <UTabs
                v-model="trendAxis"
                :content="false"
                :items="TREND_AXIS_TABS"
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
              <!-- The sheet has a column for every endpoint, not the top five. -->
              <ActivityExportButtons
                title="일별 호출 추이"
                :name="`admin-api-calls-daily-by-${trendAxis === 'users' ? 'user' : 'endpoint'}`"
                :table="() => endpointsTable(windowDays, trendAxis, stats?.names ?? {})"
                :image="() => trendChart?.downloadImage()"
                :image-disabled="!windowDays.some(day => day.requests > 0)"
              />
            </div>
          </div>
        </template>
        <ActivityEndpointsChart
          ref="trendChart"
          export-name="API Token 호출 추이"
          :series="windowDays"
          :axis="trendAxis"
          :names="stats?.names ?? {}"
        />
      </UCard>

      <!-- Both rankings follow the chart's tab, so the three cards always
           describe the same days. -->
      <section class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <UCard class="dashboard-surface">
          <template #header>
            <div class="flex items-center justify-between gap-3">
              <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
                <UIcon name="i-lucide-list-ordered" />
                호출이 많은 엔드포인트 Top 10
                <span class="sk-meta font-normal">· {{ windowLabel }}</span>
              </span>
              <ActivityExportButtons
                title="호출이 많은 엔드포인트"
                :name="`admin-api-calls-endpoints-${windowKey}`"
                :table="() => countTable(endpointRows, { label: '엔드포인트', hint: 'Method', count: '호출' })"
                :disabled="!endpointRows.length"
              />
            </div>
          </template>
          <ActivityCountBarList
            :items="endpointRows"
            unit="건"
            empty-text="아직 데이터가 없습니다."
          />
        </UCard>

        <UCard class="dashboard-surface">
          <template #header>
            <div class="flex items-center justify-between gap-3">
              <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
                <UIcon name="i-lucide-trophy" />
                호출이 많은 사용자 Top 10
                <span class="sk-meta font-normal">· {{ windowLabel }}</span>
              </span>
              <ActivityExportButtons
                title="호출이 많은 사용자"
                :name="`admin-api-calls-users-${windowKey}`"
                :table="() => countTable(callerRows, { label: '이름', hint: '팀', count: '호출' })"
                :disabled="!callerRows.length"
              />
            </div>
          </template>
          <ActivityCountBarList
            :items="callerRows"
            unit="건"
            empty-text="아직 데이터가 없습니다."
          />
        </UCard>
      </section>

      <!-- One endpoint's callers, fetched when picked. Same window tab as
           above, so it reads as a zoom into the cards over it. -->
      <UCard class="dashboard-surface">
        <template #header>
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <span class="text-sm font-medium text-(--sk-ink-muted) flex items-center gap-1.5">
              <UIcon name="i-lucide-users-round" />
              엔드포인트별 호출자
              <span class="sk-meta font-normal">· {{ windowLabel }}</span>
            </span>
            <div class="flex items-center gap-2">
              <USelectMenu
                v-model="selectedEndpoint"
                :items="endpointOptions"
                class="w-[32rem]"
                :ui="{ content: 'min-w-[32rem]' }"
                size="sm"
                color="neutral"
                variant="subtle"
                icon="i-lucide-route"
                aria-label="엔드포인트"
                placeholder="엔드포인트 선택"
              />
              <ActivityExportButtons
                title="엔드포인트별 호출자"
                :name="`admin-api-calls-callers-${slugifyChartName(selectedEndpoint ?? '')}`"
                :table="() => endpointsTable(callerDays, 'users', callers?.names ?? {})"
                :image="() => callersChart?.downloadImage()"
                :disabled="callersLoading || !!callersError || !callerDays.length"
                :image-disabled="!callerDays.some(day => day.requests > 0)"
              />
            </div>
          </div>
        </template>
        <UAlert
          v-if="callersError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="호출자 데이터를 불러오지 못했습니다."
          :description="callersError"
          :actions="[{ label: '다시 시도', onClick: loadCallers }]"
        />
        <p
          v-else-if="!selectedEndpoint"
          class="sk-body"
        >
          엔드포인트를 고르면 누가 호출했는지 보여줍니다.
        </p>
        <div
          v-else
          class="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4"
          :class="{ 'opacity-60': callersLoading }"
        >
          <ActivityEndpointsChart
            ref="callersChart"
            :export-name="`호출자 추이 ${selectedEndpoint}`"
            :series="callerDays"
            axis="users"
            :names="callers?.names ?? {}"
          />
          <ActivityCountBarList
            :items="callerRowsForEndpoint"
            unit="건"
            :empty-text="callersLoading ? '불러오는 중입니다.' : '이 기간에는 호출 기록이 없습니다.'"
          />
        </div>
      </UCard>
    </template>

    <AppLoadingState
      v-else-if="refreshing"
      title="호출 데이터를 불러오는 중입니다."
    />
  </div>
</template>

<script setup lang="ts">
import { fetchEndpointCallers, resetActivityCache, useActivityEndpoints, type EndpointCallersResponse } from '~/composables/useActivityApi'
import { TREND_AXIS_TABS, endpointChoices, endpointKpis, endpointsTable, topCallers, topEndpoints, type TrendAxis } from '~/utils/activityEndpoints'
import { slugifyChartName } from '~/utils/chartExport'
import { VISITOR_WINDOW_TABS, countTable, visitorWindow, type VisitorWindowKey } from '~/utils/activityVisitors'
import { operationalDataErrorMessage } from '~/utils/operationalDataError'

useHead({ title: 'API Token 호출 분석 | SKEWNONO' })

// Not awaited, for the same reason as 방문자: the tab is already this page's.
const query = useActivityEndpoints()

const stats = computed(() => query.data.value ?? null)
const days = computed(() => stats.value?.days ?? [])

const loadError = computed(() => {
  const error = query.error.value
  return error ? operationalDataErrorMessage(error, '잠시 후 다시 시도해 주세요.') : null
})

const refreshAll = async () => {
  resetActivityCache()
  await Promise.all([query.refresh(), loadCallers()])
}

const kpiCards = computed(() => endpointKpis(days.value))

const windowKey = ref<VisitorWindowKey>('1m')
const trendAxis = ref<TrendAxis>('endpoints')
const windowDays = computed(() => visitorWindow(days.value, windowKey.value))
const trendChart = ref<{ downloadImage: () => void } | null>(null)
const callersChart = ref<{ downloadImage: () => void } | null>(null)
const windowLabel = computed(() => VISITOR_WINDOW_TABS.find(tab => tab.value === windowKey.value)?.label ?? '')

const endpointRows = computed(() => topEndpoints(windowDays.value))
const callerRows = computed(() => topCallers(windowDays.value, stats.value?.names ?? {}))

const endpointOptions = computed(() => endpointChoices(windowDays.value))
const selectedEndpoint = ref<string | undefined>()
// Defaults to the window's busiest endpoint, once data arrives.
watch(endpointOptions, (options) => {
  if (!selectedEndpoint.value) selectedEndpoint.value = options[0]
}, { immediate: true })

const callers = ref<EndpointCallersResponse | null>(null)
const callersLoading = ref(false)
const callersError = ref<string | null>(null)
// Both halves: the callers card is part of what 새로고침 reloads.
const refreshing = computed(() => query.status.value === 'pending' || callersLoading.value)
let callersTicket = 0

const loadCallers = async () => {
  const endpoint = selectedEndpoint.value
  if (!endpoint) return
  // A slower answer for an endpoint picked earlier must not overwrite this one.
  const ticket = ++callersTicket
  callersLoading.value = true
  callersError.value = null
  try {
    const result = await fetchEndpointCallers(endpoint)
    if (ticket === callersTicket) callers.value = result
  } catch (error) {
    if (ticket === callersTicket) callersError.value = operationalDataErrorMessage(error, '잠시 후 다시 시도해 주세요.')
  } finally {
    if (ticket === callersTicket) callersLoading.value = false
  }
}
// Immediate: the default above is set before this watcher exists.
watch(selectedEndpoint, loadCallers, { immediate: true })

const callerDays = computed(() =>
  callers.value && callers.value.endpoint === selectedEndpoint.value ? visitorWindow(callers.value.days, windowKey.value) : []
)
const callerRowsForEndpoint = computed(() => topCallers(callerDays.value, callers.value?.names ?? {}))
</script>
