<template>
  <AfmCard
    icon="i-lucide-list-checks"
    title="측정"
    :count="rows.length"
    class="flex-1"
    fill
    flush
  >
    <template #actions>
      <span class="sk-meta">{{ pairing ? '기준과 대상을 하나씩 고릅니다' : `▲ 미완료 행 · ${stat} · 차` }}</span>
    </template>
    <ul class="min-h-0 flex-1 divide-y divide-(--sk-border-soft) overflow-y-auto">
      <li
        v-for="row in rows"
        :key="row.entry.key"
        class="flex items-center hover:bg-(--sk-muted-surface)"
        :class="row.entry.key === selected || (pairing && row.entry.key === base) ? 'bg-(--sk-muted-surface)' : ''"
      >
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-2 py-2 pl-4 text-left"
          :aria-pressed="row.entry.key === selected"
          :title="titleOf(row)"
          @click="emit('select', row.entry.key)"
        >
          <span class="shrink-0 font-mono text-xs tabular-nums text-(--sk-ink-muted)">{{ pairing ? shortTime(row.entry.time).slice(0, 5) : shortTime(row.entry.time) }}</span>
          <span
            class="truncate font-mono text-xs text-(--sk-ink)"
            :class="row.entry.key === selected ? 'font-bold' : 'font-medium'"
          >{{ row.entry.lot }}·{{ row.entry.slot }}</span>
          <span
            v-if="notCompleted.get(row.entry.key)"
            class="shrink-0 font-mono text-xs text-(--sk-bad-ink)"
          >▲{{ notCompleted.get(row.entry.key) }}</span>
          <span
            v-if="!row.stats"
            class="ml-auto shrink-0 text-xs font-semibold text-(--sk-warn-ink)"
          >{{ row.reason }}</span>
          <template v-else>
            <span class="ml-auto shrink-0 sk-value-num">{{ fmt2(row.value) }}</span>
            <span
              v-if="!pairing"
              class="w-[46px] shrink-0 text-right font-mono text-xs tabular-nums"
              :class="row.out ? 'font-semibold text-(--sk-brand-ink)' : 'text-(--sk-ink-muted)'"
            >{{ row.delta === null ? '' : formatSignedNm(row.delta, 2) }}</span>
          </template>
        </button>
        <div
          v-if="pairing"
          class="flex shrink-0 gap-1 px-2"
        >
          <SkChip
            size="sm"
            tone="ink"
            label="기준"
            :active="row.entry.key === base"
            :disabled="row.entry.key === selected || row.entry.recipe !== targetRecipe"
            :aria-label="`${nameOf(row)} 기준`"
            @click="emit('pickBase', row.entry.key)"
          />
          <SkChip
            size="sm"
            tone="ink"
            label="대상"
            :active="row.entry.key === selected"
            :disabled="row.entry.key === base"
            :aria-label="`${nameOf(row)} 대상`"
            @click="emit('select', row.entry.key)"
          />
        </div>
        <UButton
          v-else
          size="xs"
          color="neutral"
          :variant="row.role === 'baseline' ? 'soft' : 'ghost'"
          icon="i-lucide-pin"
          class="mx-1.5 shrink-0"
          :class="row.role === 'baseline' ? '' : 'opacity-40 hover:opacity-100 focus-visible:opacity-100'"
          :aria-pressed="row.role === 'baseline'"
          :aria-label="`${nameOf(row)} 기준으로 고정`"
          :title="row.role === 'baseline' ? '기준에서 빼기' : '기준으로 고정'"
          @click="emit('toggleBaseline', row.entry.key)"
        />
      </li>
    </ul>
    <p class="shrink-0 border-t border-(--sk-border) px-4 py-2 sk-meta">
      <template v-if="pairing">
        이 한 쌍은 추세의 고정 기준과 따로입니다.
      </template>
      <template v-else>
        핀을 누른 측정이 기준이 됩니다. 기준 범위는 이 그룹에서 계산한 참고 범위이며 관리 한계나 규격이 아닙니다.
      </template>
    </p>
  </AfmCard>
</template>

<script setup lang="ts">
import type { TrendRow, TrendStat } from '~/utils/afmTrend'

const props = defineProps<{
  rows: TrendRow[]
  stat: TrendStat
  // The one measurement every tab highlights; the 대상 of a pair.
  selected: string | null
  // Rows that are not COMPLETED, by filename.
  notCompleted: Map<string, number>
  // Filenames of samples measured more than once by one recipe.
  repeatKeys: Set<string>
  // 두 건 대조: each row offers 기준 and 대상 instead of the pin.
  pairing: boolean
  base: string | null
}>()
const emit = defineEmits<{ select: [key: string], toggleBaseline: [key: string], pickBase: [key: string] }>()

const nameOf = ({ entry }: TrendRow) => `${entry.lot}·${entry.slot}`
const targetRecipe = computed(() => props.rows.find(row => row.entry.key === props.selected)?.entry.recipe)
const titleOf = (row: TrendRow) => [
  `${nameOf(row)} ${shortTime(row.entry.time)}`,
  row.entry.recipe,
  props.repeatKeys.has(row.entry.key) ? '같은 Sample ID 재측정' : '',
  row.role === 'baseline' ? '고정 기준' : ''
].filter(Boolean).join(' · ')
</script>
