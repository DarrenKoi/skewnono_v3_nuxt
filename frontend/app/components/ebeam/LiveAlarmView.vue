<script setup lang="ts">
// Shared view for the 라이브 알람 board, one per tool type. Same shape as the
// other Ebeam*View components: the page files stay thin wrappers that only
// resolve the fab and sync navigation state.
import { boardCounts, distinctLotCount, formatElapsed, filterEvents, groupMeasEvents, inScope, scopeGroups, KIND_LABEL } from '~/utils/liveAlarm'
import type { AlarmFilter, ScopeGroup } from '~/utils/liveAlarm'
import { buildFabSegment } from '~/utils/fab'

const props = defineProps<{
  fabs: string[]
  toolLabel: string
  toolType: string
}>()

const fabSegment = computed(() => buildFabSegment(props.fabs))
const multiFab = computed(() => props.fabs.length > 1)

const {
  events, hasLoaded, feedStatus, fetchedAt, unmatchedCount, notConfiguredFabs,
  serverOffsetMs, unseenCount, highlightIds, error, markSeen
} = useLiveAlarmFeed(props.toolType, props.fabs)

const highlightSet = computed(() => new Set(highlightIds.value))
const counts = computed(() => boardCounts(events.value))

// Every event on the board, align and meas alike, regardless of the selected
// tab: how far a recipe, tool or lot reaches is a property of the window, not
// of the view the user happens to be in.
const scope = computed(() => scopeGroups(events.value))

const filter = useLiveAlarmFilter()

const chips = computed<{ value: AlarmFilter, label: string, count: number }[]>(() => [
  { value: 'all', label: '전체', count: events.value.length },
  { value: 'align', label: KIND_LABEL.align, count: counts.value.align },
  { value: 'meas', label: KIND_LABEL.meas, count: counts.value.meas }
])

// The 사건 범위 group the board is narrowed to. It replaces the kind filter
// while it is on rather than stacking with it: a group counts both kinds, so
// the two together could leave a group saying 5건 beside an empty board. The
// stored kind is untouched and comes back when the group is dropped.
const picked = ref<Pick<ScopeGroup, 'key' | 'label'> | null>(null)
const pickKind = (value: AlarmFilter) => {
  picked.value = null
  filter.value = value
}
// The scope chip goes away with the click that clears it, so focus moves to the
// kind that is back in force.
const kindChips = ref<HTMLElement | null>(null)
const clearScope = async () => {
  picked.value = null
  await nextTick()
  kindChips.value?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus()
}
const pickScope = (group: ScopeGroup) => {
  if (picked.value?.key === group.key) return void (picked.value = null)
  // Only a recipe is keyed by fab. A lot or a tool can gain rows from another
  // fab on the next poll, so naming one here would go stale.
  const prefix = group.key.startsWith('lot:')
    ? 'lot '
    : group.key.startsWith('recipe:') && multiFab.value ? `${group.fabNames[0]} · ` : ''
  picked.value = { key: group.key, label: `${prefix}${group.label}` }
}

const grouped = computed(() => !picked.value && filter.value === 'meas')

// The flat list. 'meas' renders groups instead, so this stays empty there
// rather than carrying a list nothing reads.
const visibleEvents = computed(() => {
  const key = picked.value?.key
  if (key) return events.value.filter(event => inScope(event, key))
  return grouped.value ? [] : filterEvents(events.value, filter.value)
})
const measGroups = computed(() => grouped.value ? groupMeasEvents(events.value) : [])
const hasRows = computed(() => visibleEvents.value.length > 0 || measGroups.value.length > 0)

const boardEl = ref<HTMLElement | null>(null)
watch([filter, picked], () => boardEl.value?.scrollTo(0, 0))

// Per-mode, because "이 팹은 조용하다" and "이 필터에 해당하는 것이 없다" are
// different facts and a single sentence can only claim one of them.
const emptyMessage = computed(() => {
  // First: nothing about the last 20 minutes holds while the feed is behind.
  if (error.value || feedStatus.value === 'stale') return '마지막으로 받은 목록에 표시할 알람이 없습니다.'
  if (picked.value) return `최근 20분간 ${picked.value.label} 알람이 더 이상 없습니다.`
  return {
    all: '최근 20분간 알람이 없습니다.',
    align: '최근 20분간 Align 실패가 없습니다.',
    meas: '최근 20분간 측정 실패가 없습니다.'
  }[filter.value]
})

const eyebrow = computed(() => `${props.toolLabel} · ${props.fabs.join(' + ')}`)

// The last-updated time is shown whether or not there are alarms. An empty
// board means nothing on its own: "quiet fab" and "we know nothing" render
// identically without it.
const sinceLastPoll = computed(() => {
  if (!fetchedAt.value) return '갱신 기록 없음'
  // The clock advances with each answered poll, so an elapsed label would
  // freeze at "방금" exactly while nothing is arriving.
  if (error.value || feedStatus.value === 'stale') return `마지막 수신 ${fetchedAt.value.slice(11, 16)}`
  return `${formatElapsed(Date.now() + serverOffsetMs.value - Date.parse(fetchedAt.value))} 갱신`
})

// False until the first successful poll: the badge shows "연결 중" instead of
// "수신 중", so it never contradicts a "연결 불안정" error during startup.
const status = computed(() => {
  if (error.value) return { color: 'warning' as const, label: '연결 불안정' }
  if (!hasLoaded.value) return { color: 'neutral' as const, label: '연결 중' }
  return {
    live: { color: 'success' as const, label: '수신 중' },
    stale: { color: 'warning' as const, label: '피드 지연' },
    not_configured: { color: 'neutral' as const, label: '미설정' }
  }[feedStatus.value]
})

// A multi-facility board is `stale` as soon as one facility is, and fetched_at
// is the oldest of them (null when one has no record). The rows may be current
// for the rest, so this says what may be missing, not that nothing arrives.
const staleMessage = computed(() => fetchedAt.value
  ? `수신이 늦어지고 있습니다. ${fetchedAt.value.slice(11, 16)} 이후의 알람은 일부 빠져 있을 수 있습니다.`
  : '수신 이력을 확인할 수 없는 설비군이 있습니다. 일부 알람이 빠져 있을 수 있습니다.'
)

// The alarm count alone reads the same whether one lot tripped four tools or
// four unrelated lots each tripped one, and those are different problems. The
// counts by kind sit on the chips.
const metaStats = computed(() => !hasLoaded.value || feedStatus.value === 'not_configured'
  ? []
  : [{ key: 'lots', value: distinctLotCount(events.value), label: '관련 lot' }]
)

useHead({
  title: computed(() =>
    unseenCount.value
      ? `(${unseenCount.value}) 라이브 알람 · ${props.fabs.join(' + ')}`
      : `라이브 알람 · ${props.fabs.join(' + ')}`
  )
})
</script>

<template>
  <div
    class="flex h-full min-h-0 flex-col gap-3"
    @click="markSeen"
  >
    <EbeamMetaBar
      flat
      :eyebrow="eyebrow"
      title="라이브 알람"
      :stats="metaStats"
    >
      <template #actions>
        <UBadge
          :color="status.color"
          variant="subtle"
        >
          {{ status.label }}
        </UBadge>
        <span
          v-if="hasLoaded && feedStatus !== 'not_configured'"
          class="whitespace-nowrap sk-meta"
        >최근 20분 · {{ sinceLastPoll }} · 15초 주기</span>
      </template>
    </EbeamMetaBar>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      class="shrink-0"
      :description="hasLoaded ? `${error}. 아래는 마지막으로 받은 목록입니다.` : error"
    />
    <UAlert
      v-if="hasLoaded && feedStatus === 'stale'"
      color="warning"
      variant="subtle"
      class="shrink-0"
      icon="i-lucide-triangle-alert"
      :description="staleMessage"
    />

    <!-- Every mode renders the same "not collected" sentence on such a fab, so
         the chips and the rail would offer choices that do nothing. -->
    <div
      v-if="feedStatus === 'not_configured'"
      class="dashboard-surface rounded-[var(--sk-r-card)]"
    >
      <p class="px-4 py-10 text-center sk-body text-(--sk-ink-muted)">
        {{ fabs.join(' + ') }} 팹은 아직 라이브 알람 수집 대상이 아닙니다.
      </p>
    </div>

    <AppLoadingState
      v-else-if="!hasLoaded"
      title="라이브 알람 피드를 불러오는 중입니다."
    />

    <template v-else>
      <div
        ref="kindChips"
        role="group"
        aria-label="알람 종류 필터"
        class="flex shrink-0 flex-wrap items-center gap-1.5"
      >
        <SkChip
          v-for="chip in chips"
          :key="chip.value"
          :label="chip.label"
          :count="chip.count"
          :active="!picked && filter === chip.value"
          @click="pickKind(chip.value)"
        />
        <SkChip
          v-if="picked"
          class="ml-3"
          icon="i-lucide-x"
          :label="`${picked.label} 만`"
          :count="visibleEvents.length"
          active
          @click="clearScope"
        />
      </div>

      <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_clamp(300px,19.5vw,372px)] gap-3">
        <div
          ref="boardEl"
          class="dashboard-surface overflow-auto rounded-[var(--sk-r-card)]"
        >
          <!-- 알람 takes what the other columns leave, so they stay as tight as
               their content and the table keeps a floor. Without the floor the
               longest text on the board is the first thing a narrower window
               crushes. -->
          <table
            v-if="hasRows"
            class="w-full min-w-[1010px] table-fixed text-left [&_td]:px-2 [&_td]:py-0.5"
          >
            <thead class="sticky top-0 z-10 bg-(--sk-surface) shadow-[inset_0_-1px_0_var(--sk-border)]">
              <tr class="text-[11px] text-(--sk-ink-muted) [&>th]:px-2 [&>th]:py-2 [&>th]:font-semibold">
                <th
                  scope="col"
                  class="w-19"
                >
                  발생
                </th>
                <th
                  scope="col"
                  class="w-22"
                >
                  유형
                </th>
                <th
                  scope="col"
                  class="w-32"
                >
                  장비
                </th>
                <th
                  scope="col"
                  class="w-[15%]"
                >
                  Recipe
                </th>
                <th scope="col">
                  알람
                </th>
                <th
                  scope="col"
                  class="w-24"
                >
                  Lot · FOUP
                </th>
                <th
                  scope="col"
                  class="w-17"
                >
                  등급
                </th>
                <th
                  scope="col"
                  class="w-19 text-right"
                >
                  정렬 이미지
                </th>
              </tr>
            </thead>
            <tbody>
              <LiveAlarmRow
                v-for="event in visibleEvents"
                :key="event.id"
                :event="event"
                :server-offset-ms="serverOffsetMs"
                :is-new="highlightSet.has(event.id)"
                :tool-slug="toolType"
                :fab-segment="fabSegment"
                :fab-badge="multiFab ? event.fab_name : ''"
              />
              <LiveAlarmMeasGroup
                v-for="group in measGroups"
                :key="group.key"
                :group="group"
                :server-offset-ms="serverOffsetMs"
                :highlight-ids="highlightIds"
                :tool-slug="toolType"
                :fab-segment="fabSegment"
                :fab-badge="multiFab ? (group.events[0]?.fab_name ?? '') : ''"
              />
            </tbody>
          </table>

          <div
            v-else
            class="flex flex-col items-center gap-3 px-4 py-12"
          >
            <p class="sk-body text-(--sk-ink-muted)">
              {{ emptyMessage }}
            </p>
            <UButton
              v-if="events.length"
              color="neutral"
              variant="outline"
              label="전체 보기"
              @click="pickKind('all')"
            />
          </div>
        </div>

        <!-- `Date.now()` is read at render, and a poll replaces `events`, so the
             clock advances once per poll — the same cadence the rows use. -->
        <LiveAlarmScopePanel
          :scope="scope"
          :server-now="Date.now() + serverOffsetMs"
          :multi-fab="multiFab"
          :picked="picked?.key"
          @pick="pickScope"
        />
      </div>

      <!-- Reported outside the board, not as a row: these alarms belong to no
           fab, so placing them in this fab's list would be a guess. The count
           is FACILITY-wide (one office call serves every fab in a fac), which
           the wording has to say — sibling fabs all show the same number, and
           "이 팹에서" would be a claim the number cannot support. -->
      <p
        v-if="unmatchedCount > 0"
        class="shrink-0 sk-meta"
      >
        장비 목록에 없어 팹을 특정할 수 없는 알람이 이 설비군 피드에
        {{ unmatchedCount }}건 있습니다.
      </p>

      <!-- Partial-config footnote: selected fabs the server has no office
           adapter for yet. Distinct from the unmatched-count paragraph above —
           that one is alarms with no fab; this one is fabs with no alarms at
           all, silently missing from the merged board otherwise. -->
      <p
        v-if="notConfiguredFabs.length"
        class="shrink-0 sk-meta"
      >
        {{ notConfiguredFabs.join(', ') }} 팹은 아직 라이브 알람 수집 대상이
        아니라 이 보드에 포함되지 않습니다.
      </p>
    </template>
  </div>
</template>
