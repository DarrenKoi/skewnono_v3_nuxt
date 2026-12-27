<template>
  <AfmCard
    icon="i-lucide-pen-tool"
    title="팁"
    :count="units.length"
    flush
    fill
  >
    <template #actions>
      <span class="flex gap-2.5 sk-meta">
        <span
          v-for="(label, state) in TIP_STATE_LABEL"
          :key="state"
        >{{ label }} <b class="sk-value-num">{{ counts[state] }}</b></span>
      </span>
    </template>
    <div class="min-h-0 flex-1 overflow-y-auto">
      <p
        v-if="!units.length"
        class="px-4 py-8 text-center sk-body"
      >
        {{ empty }}
      </p>
      <button
        v-for="unit in units"
        :key="unit.tip"
        type="button"
        class="flex w-full items-start gap-3 border-b border-(--sk-border-soft) px-4 py-2.5 text-left hover:bg-(--sk-muted-surface)"
        :class="unit.tip === picked ? 'bg-(--sk-muted-surface) shadow-[inset_2px_0_0_var(--sk-ink)]' : ''"
        :aria-pressed="unit.tip === picked"
        @click="emit('pick', unit.tip)"
      >
        <AfmTipsState :state="unit.state" />
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="flex items-center gap-1.5">
            <span class="truncate sk-value-num font-semibold">{{ unit.tip }}</span>
            <UBadge
              v-if="unit.tip === last"
              label="마지막으로 쓴 팁"
              color="neutral"
              variant="subtle"
              size="sm"
              class="shrink-0"
            />
          </span>
          <span class="flex justify-between gap-3 sk-meta">
            <span class="font-mono tabular-nums">{{ shortTime(unit.points[0]!.time).slice(0, 5) }} – {{ shortTime(unit.points.at(-1)!.time).slice(0, 5) }}</span>
            <span>측정 <b class="font-mono tabular-nums text-(--sk-ink)">{{ unit.points.length }}</b></span>
            <span
              class="w-14 text-right"
              :class="unit.state === 'bad' ? 'font-semibold text-(--sk-bad-ink)' : unit.state === 'warn' ? 'font-semibold text-(--sk-warn-ink)' : ''"
            >{{ unit.state === 'hold' ? '판정 보류' : `${unit.recentOut}/${Math.min(TIP_RECENT, unit.points.length)} 밖` }}</span>
          </span>
        </span>
      </button>
    </div>
    <template #footer>
      <p class="sk-meta">
        최근 {{ TIP_RECENT }}건 중 기준 범위 밖이 2건 이상이면 이상, 1건이면 주의입니다. 기준 범위를 낼 측정이 {{ TIP_MIN_SAMPLES }}건이 안 되거나 비교할 값이 없으면 보류합니다.
      </p>
    </template>
  </AfmCard>
</template>

<script setup lang="ts">
import { TIP_MIN_SAMPLES, TIP_RECENT, TIP_STATE_LABEL, type TipState, type TipUnit } from '~/utils/afmTips'

defineProps<{
  // In the order to look at them (tipUnits).
  units: TipUnit[]
  // Every tip's state, whatever the list was narrowed to.
  counts: Record<TipState, number>
  // What an empty list says.
  empty: string
  picked: string | null
  // The tip of the tool's latest measurement.
  last: string | null
}>()
const emit = defineEmits<{ pick: [tip: string] }>()
</script>
