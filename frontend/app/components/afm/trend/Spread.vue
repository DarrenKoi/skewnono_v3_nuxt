<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <AfmTrendAnswer
      :text="answer"
      :note="split ? `측정 간 σ ${fmt2(split.lotSd)} (MEAN 들의 표준편차) · 측정 내 σ 평균 ${fmt2(split.waferSd)} nm · 분산 비율` : ''"
    >
      <span class="sk-meta">{{ block }} · {{ columnLabel(column) }} · Excel 의 측정별 요약과 같은 표</span>
    </AfmTrendAnswer>
    <div
      v-if="share !== null"
      class="mx-4 mt-3 flex h-6 shrink-0 gap-0.5 overflow-hidden rounded-(--sk-r-chip)"
      role="img"
      :aria-label="`측정 사이 ${share}%, 측정 안 ${100 - share}%`"
    >
      <span
        v-for="part in [{ label: '측정 사이', pct: share, fill: SK_SCALE[0] }, { label: '측정 안', pct: 100 - share, fill: SK_SCALE[1] }]"
        :key="part.label"
        class="flex items-center justify-center overflow-hidden whitespace-nowrap text-xs font-semibold"
        :style="{ width: `${part.pct}%`, background: part.fill, color: SK_SCALE_INK }"
      >{{ part.pct >= 12 ? `${part.label} ${part.pct}%` : '' }}</span>
    </div>
    <div class="mt-3 min-h-0 flex-1 overflow-auto">
      <AfmTrendStatsTable
        :rows="rows"
        :stat="stat"
        :selected="selected"
        :mixed="mixed"
        :pinned="pinned"
        @select="emit('select', $event)"
      />
      <div class="px-4 pb-4 pt-5">
        <h3 class="sk-title">
          재현성{{ pairs.length ? ` ${pairs.length}쌍` : '' }}
          <span class="ml-1.5 sk-meta">같은 Sample ID 를 같은 Recipe 로 다시 잰 측정</span>
        </h3>
        <p
          v-if="!pairs.length"
          class="mt-1.5 sk-meta"
        >
          이 그룹에는 다시 잰 측정이 없습니다.
        </p>
        <ul
          v-else
          class="mt-2 grid grid-cols-1 gap-2 xl:grid-cols-3"
        >
          <li
            v-for="p in pairs"
            :key="`${p.recipe}:${p.sample}`"
            class="flex flex-col gap-1 rounded-(--sk-r-nav) bg-(--sk-muted-surface) px-3 py-2.5"
          >
            <span class="flex items-baseline justify-between gap-2">
              <span class="truncate font-mono text-xs font-semibold text-(--sk-ink)">{{ p.sample }}</span>
              <span class="shrink-0 sk-meta">{{ p.keys.length }}회{{ p.used < p.keys.length ? ` 중 MEAN 이 있는 ${p.used}회` : '' }}{{ p.spread === null ? '' : ` · ${hoursLabel(p.hours)}` }}</span>
            </span>
            <span
              v-if="p.spread === null"
              class="sk-meta"
            >MEAN 이 2회 이상 있어야 차이를 냅니다.</span>
            <span
              v-else
              class="flex items-baseline gap-3"
            >
              <span class="font-mono text-lg font-semibold tabular-nums text-(--sk-ink)">{{ fmt2(p.spread) }} nm</span>
              <span class="sk-meta">MEAN 의 최대 − 최소{{ p.ratio === null ? '' : ` · 측정 내 σ 평균의 ${p.ratio.toFixed(1)}배` }}</span>
            </span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { RepeatPair, TrendRow, TrendStat, VarianceSplit } from '~/utils/afmTrend'
import { SK_SCALE, SK_SCALE_INK } from '~/utils/chartPalette'

const props = defineProps<{
  rows: TrendRow[]
  block: string
  column: string
  stat: TrendStat
  split: VarianceSplit | null
  pairs: RepeatPair[]
  selected: string | null
  mixed: boolean
  pinned: boolean
}>()
const emit = defineEmits<{ select: [key: string] }>()

const share = computed(() => props.split?.lotPct ?? null)
const answer = computed(() => {
  if (share.value !== null) return `흔들림의 ${share.value}% 는 측정 사이에서, ${100 - share.value}% 는 측정 안에서 왔습니다`
  if (props.mixed) return 'Recipe 가 섞인 그룹에서는 흔들림을 나누지 않습니다'
  if (props.split) return '측정 사이에도 측정 안에도 흔들림이 없습니다'
  return props.rows.filter(row => row.stats?.MEAN != null).length < 2
    ? 'MEAN 이 있는 측정이 2건 이상이어야 흔들림을 나눕니다'
    : 'STDEV 가 있는 측정이 없어 흔들림을 나누지 못합니다'
})
const hoursLabel = (hours: number) => !Number.isFinite(hours) ? '간격 미상' : hours < 1 ? `${Math.round(hours * 60)}분 간격` : `${Math.round(hours)}시간 간격`
</script>
