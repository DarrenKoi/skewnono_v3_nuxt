<script setup lang="ts">
// 사건 범위: the same 20-minute board, read along three axes instead of by
// time. Every number comes from scopeGroups() in the parent; a click asks the
// parent to keep only that group's alarms on the board.
import { formatElapsed } from '~/utils/liveAlarm'
import type { ScopeGroup, ScopeGroups } from '~/utils/liveAlarm'

const props = defineProps<{
  scope: ScopeGroups
  // Server clock in ms (Date.now() + the feed's serverOffsetMs), so "마지막 n분
  // 전" agrees with the rows on the board below.
  serverNow: number
  // More than one fab is selected, so a recipe or lot row has to say which fab
  // it belongs to — the same recipe name in two fabs is two recipes.
  multiFab?: boolean
  // ScopeGroup.key of the group the board is narrowed to.
  picked?: string
}>()

defineEmits<{ pick: [group: ScopeGroup] }>()

// The counts line leads with what the axis reaches ACROSS. A lot row would
// otherwise read "lot 1" every time, so it reports recipes in that slot.
const columns = computed(() => [
  {
    key: 'recipe',
    title: '한 recipe · 여러 장비',
    groups: props.scope.recipeAcrossTools,
    fabBadge: true,
    counts: (g: ScopeGroup) => `장비 ${g.toolCount} · lot ${g.lotCount}`
  },
  {
    key: 'tool',
    title: '한 장비 · 여러 recipe',
    groups: props.scope.toolAcrossRecipes,
    fabBadge: false,
    counts: (g: ScopeGroup) => `recipe ${g.recipeCount} · lot ${g.lotCount}`
  },
  {
    key: 'lot',
    title: '한 lot · 여러 장비',
    groups: props.scope.lotAcrossTools,
    fabBadge: true,
    counts: (g: ScopeGroup) => `장비 ${g.toolCount} · recipe ${g.recipeCount}`
  }
])

const alids = (g: ScopeGroup): string =>
  Object.entries(g.alids).map(([alid, count]) => `${alid}×${count}`).join(' ')

const span = (g: ScopeGroup): string => {
  const minutes = Math.floor((g.lastEpoch - g.firstEpoch) / 60)
  const width = minutes < 1 ? '1분 미만' : `${minutes}분 폭`
  return `${width} · 마지막 ${formatElapsed(props.serverNow - g.lastEpoch * 1000)}`
}

// Alarms left out of a column because the field it groups on is blank. Said
// out loud so a column never looks complete when it is not.
const omittedNote = computed(() => {
  const { blankRecipe, blankLot } = props.scope.omitted
  const parts = [
    blankRecipe > 0 ? `recipe 없는 알람 ${blankRecipe}건` : '',
    blankLot > 0 ? `lot 없는 알람 ${blankLot}건` : ''
  ].filter(Boolean)
  return parts.length ? `${parts.join(' · ')}은 해당 묶음에서 뺐습니다.` : ''
})
</script>

<template>
  <section class="dashboard-surface flex min-h-0 flex-col rounded-[var(--sk-r-card)]">
    <header class="flex shrink-0 items-baseline justify-between border-b border-(--sk-border) px-4 py-2.5">
      <h2 class="sk-panel-title">
        사건 범위
      </h2>
      <span class="sk-meta">최근 20분 전체 기준</span>
    </header>

    <div class="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
      <div
        v-for="column in columns"
        :key="column.key"
      >
        <p class="flex items-baseline justify-between sk-title">
          {{ column.title }}
          <span
            v-if="!column.groups.length"
            class="sk-meta"
          >해당 없음</span>
        </p>

        <ul class="mt-1.5 space-y-1.5">
          <li
            v-for="group in column.groups"
            :key="group.key"
          >
            <button
              type="button"
              class="block w-full rounded-(--sk-r-chip) border px-3 py-1.5 text-left transition-colors"
              :class="picked === group.key
                ? 'border-(--sk-brand) bg-(--sk-brand-soft)'
                : 'border-(--sk-border) hover:bg-(--sk-muted-surface)'"
              :aria-pressed="picked === group.key"
              @click="$emit('pick', group)"
            >
              <span class="flex items-center gap-1.5">
                <span
                  class="truncate sk-value-num text-[13px] font-semibold"
                  :title="group.label"
                >{{ group.label }}</span>
                <template v-if="multiFab && column.fabBadge">
                  <span
                    v-for="fab in group.fabNames"
                    :key="fab"
                    class="sk-fab-badge shrink-0"
                  >{{ fab }}</span>
                </template>
                <span class="ml-auto shrink-0 sk-value-num font-semibold">{{ group.eventCount }}건</span>
              </span>
              <span class="block truncate sk-meta">{{ column.counts(group) }} · {{ span(group) }}</span>
              <span class="block truncate sk-meta">Align {{ group.kinds.align }} · 측정 {{ group.kinds.meas }} <span class="ml-1 font-mono">{{ alids(group) }}</span></span>
            </button>
          </li>
        </ul>
      </div>

      <p class="sk-meta">
        {{ omittedNote }}
        관측된 범위이며 원인이나 해결을 뜻하지 않습니다.
      </p>
    </div>
  </section>
</template>
