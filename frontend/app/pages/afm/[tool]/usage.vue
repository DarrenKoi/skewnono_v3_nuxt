<template>
  <div class="flex min-h-[820px] flex-col gap-3 lg:h-full">
    <EbeamMetaBar
      flat
      :eyebrow="`AFM · ${toolName}`"
      title="AFM 가동 현황"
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
            :to="`/afm/${tool.id}/usage`"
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
      v-else-if="!span || !range"
      icon="i-lucide-activity"
      title="날짜가 있는 측정이 없습니다."
      :description="undated ? `이 장비의 측정 ${undated.toLocaleString()}건에 모두 측정일(formatted_date)이 없어 가동 현황을 낼 수 없습니다.` : '이 장비의 측정 목록이 비어 있습니다.'"
    />

    <template v-else>
      <section
        class="dashboard-surface flex shrink-0 flex-wrap items-stretch rounded-(--sk-r-card)"
        aria-label="기간 요약"
      >
        <div
          class="flex items-center gap-1 px-4 py-3"
          role="group"
          aria-label="기간"
        >
          <span class="mr-1 sk-label">기간</span>
          <SkChip
            v-for="item in PERIODS"
            :key="item.label"
            size="sm"
            :label="item.label"
            :active="state.period === item.days"
            @click="state.period = item.days"
          />
        </div>
        <div
          v-for="tile in tiles"
          :key="tile.label"
          class="flex flex-1 flex-col gap-0.5 border-l border-(--sk-border-soft) px-5 py-3"
        >
          <span class="sk-label">{{ tile.label }}</span>
          <span class="font-mono text-xl font-semibold tracking-tight tabular-nums text-(--sk-ink)">{{ tile.value }}</span>
          <span class="sk-meta">{{ tile.note }}</span>
        </div>
      </section>

      <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_500px]">
        <AfmCard
          icon="i-lucide-chart-column"
          title="날짜를 따라 세로로 읽습니다"
          fill
        >
          <template #actions>
            <span
              v-if="hours.max"
              class="flex items-center gap-1.5 sk-meta"
            >
              시간당 측정 <span class="sk-value-num">1</span>
              <span
                class="h-2 w-20 rounded-full"
                :style="{ background: `linear-gradient(90deg, ${SK_SEQ.join(', ')})` }"
              />
              <span class="sk-value-num">{{ Math.max(hours.max, 2) }}건</span>
            </span>
          </template>
          <AfmUsageDayLanes
            :days="days"
            :daily="daily"
            :hours="hours"
            :selected="day"
            :export-name="`${toolId}-usage`"
            @select="state.day = $event"
          />
          <template #footer>
            <p class="sk-meta">
              두 비율은 그 값이 기록된 측정 가운데 미완료 · 무효 행이 하나라도 있는 측정의 몫입니다{{ hours.missing ? ` · 시작 시각이 없는 측정 ${hours.missing.toLocaleString()}건은 시간 칸에서 뺐습니다` : '' }}{{ periods ? ` · 앞 ${state.period}일과의 비교는 두 기간 모두 마지막 날 ${clock.slice(0, 5)} 까지 시작한 측정으로 합니다` : '' }}
            </p>
          </template>
        </AfmCard>

        <div class="flex min-h-0 min-w-0 flex-col gap-3">
          <AfmUsageDayList
            class="flex-1"
            :tool-id="toolId"
            :days="days"
            :day="day"
            :rows="dayList"
            @select="state.day = $event"
          />
          <AfmUsageRecipeRank
            v-model:scope="state.rank"
            :rows="ranked"
            :scopes="[{ value: 'window', label: periodLabel }, { value: 'day', label: day ? dayLabel(day) : '날짜' }]"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  comparePeriods,
  dailyUsage,
  dayRows,
  hourGrid,
  inWindow,
  latestDay,
  recipeRank,
  usageDays,
  usageRows,
  usageSummary,
  usageWindow,
  type UsageShare
} from '~/utils/afmUsage'
import { SK_SEQ } from '~/utils/chartPalette'

// `key` remounts the page per tool, so the route params are read once.
definePageMeta({
  key: route => route.path
})

const toolId = String(useRoute().params.tool ?? '')
const toolName = toolId.toUpperCase()
const { fabs } = useAfmToolData()

const { data, pending, error, refresh } = useAfmDetailApi().useAfmTipRows(toolName)

// 기간 ends when the list was read, in the viewer's own time zone.
const readAt = ref(new Date())
watch(data, () => {
  readAt.value = new Date()
})
const clock = computed(() => readAt.value.toTimeString().slice(0, 8))

const all = computed(() => usageRows(data.value ?? []))
const undated = computed(() => all.value.filter(r => r.day === null).length)
// The tool's whole dated span, whatever 기간 says.
const span = computed(() => usageWindow(all.value, null, ''))
const stats = computed(() => span.value
  ? [
      { key: 'span', label: '목록의 측정', value: `${dayLabel(span.value[0])} – ${dayLabel(span.value[1])}` },
      ...(undated.value ? [{ key: 'undated', label: '날짜 없는 측정', value: `${undated.value.toLocaleString()}건 제외` }] : [])
    ]
  : [])

const PERIODS = [{ days: 7, label: '7일' }, { days: 30, label: '30일' }, { days: null, label: '전체' }]
// What was chosen outlives the page, so coming back from a measurement finds the
// day as it was left.
const state = useState(`afm-usage:${toolId}`, () => ({
  period: 30 as number | null,
  day: null as string | null,
  rank: 'window'
}))
const periodLabel = computed(() => PERIODS.find(item => item.days === state.value.period)!.label)

const range = computed(() => state.value.period ? usageWindow(all.value, state.value.period, formatDateStamp(readAt.value)) : span.value)
const days = computed(() => range.value ? usageDays(range.value) : [])
const rows = computed(() => range.value ? inWindow(all.value, range.value) : [])
const periods = computed(() => range.value && state.value.period ? comparePeriods(all.value, range.value, clock.value) : null)

const percent = ({ hit, known }: UsageShare) => known ? `${(100 * hit / known).toFixed(1)}%` : '기록 없음'
const tiles = computed(() => {
  const s = usageSummary(rows.value)
  const past = periods.value && usageSummary(periods.value.before)
  const now = periods.value && usageSummary(periods.value.now)
  const n = state.value.period
  const change = past ? now!.count - past.count : 0
  return [
    {
      label: '측정',
      value: `${s.count.toLocaleString()}건`,
      note: past
        ? `앞 ${n}일보다 ${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change).toLocaleString()}건`
        : n ? `목록이 앞 ${n}일을 다 담고 있지 않아 비교하지 않습니다` : '전체는 비교할 앞 기간이 없습니다'
    },
    {
      label: '측정한 날',
      value: `${s.activeDays} / ${days.value.length}일`,
      note: s.perActiveDay === null ? '측정 기록이 없습니다' : `측정한 날 하루 평균 ${s.perActiveDay.toFixed(1)}건`
    },
    {
      label: '미완료 있는 측정',
      value: percent(s.notCompleted),
      note: `${s.notCompleted.hit} / ${s.notCompleted.known}건${past ? ` · 앞 ${n}일과 비교 ${percent(past.notCompleted)} → ${percent(now!.notCompleted)}` : ''} · 무효 있는 측정 ${percent(s.invalid)}`
    },
    {
      label: 'Recipe · Lot',
      value: `${s.recipes.toLocaleString()} · ${s.lots.toLocaleString()}`,
      note: `스캔한 위치 ${s.points.toLocaleString()}${s.pointsMissing ? ` · 위치 수 없는 ${s.pointsMissing.toLocaleString()}건 제외` : ''}`
    }
  ]
})

const daily = computed(() => dailyUsage(rows.value, days.value))
const hours = computed(() => hourGrid(rows.value, days.value))

// The day on show: the one picked, or the end of the window nearest to it; with
// none picked, the latest day that measured.
const day = computed(() => {
  const [first, last] = [days.value[0] ?? null, days.value.at(-1) ?? null]
  const { day } = state.value
  if (!day || !first || !last) return latestDay(rows.value) ?? last
  return day < first ? first : day > last ? last : day
})
const dayList = computed(() => day.value ? dayRows(rows.value, day.value) : [])
const ranked = computed(() => state.value.rank === 'day' ? recipeRank(dayList.value, null) : recipeRank(rows.value, periods.value))
</script>
