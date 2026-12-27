<template>
  <section
    class="dashboard-surface flex min-h-[66px] shrink-0 flex-wrap items-center gap-x-5 gap-y-2 rounded-(--sk-r-card) px-4 py-2.5"
    aria-label="측정 요약"
  >
    <div class="min-w-0">
      <p class="truncate font-mono text-base font-bold leading-tight text-(--sk-ink)">
        {{ text('Recipe ID') || '–' }}
      </p>
      <p class="mt-0.5 flex flex-wrap gap-x-3 sk-meta">
        <span
          v-for="fact in facts"
          :key="fact.label"
        >{{ fact.label }} <b class="sk-value-num font-semibold">{{ fact.value }}</b></span>
      </p>
    </div>
    <span class="h-9 w-px bg-(--sk-border)" />
    <div class="flex items-center gap-2">
      <span class="sk-value-num text-sm font-semibold">{{ readings.length }} 포인트</span>
      <UBadge
        v-for="tag in tags"
        :key="tag.label"
        :label="`${tag.label} ${tag.count}`"
        :color="tag.color"
        variant="subtle"
      />
      <span
        v-if="!tags.length"
        class="sk-meta"
      >측정값이 기록되지 않았습니다</span>
    </div>
    <span
      v-if="blocks.length > 1 || columns.length"
      class="h-9 w-px bg-(--sk-border)"
    />
    <!-- Not under the columns' condition: a stopped block has no column, and its
         picker is the only way back to the block that has. -->
    <label
      v-if="blocks.length > 1"
      class="flex items-center gap-1.5"
    >
      <span class="sk-label">블록</span>
      <USelect
        v-model="block"
        :items="blocks"
        size="sm"
        class="min-w-44"
      />
    </label>
    <label
      v-if="laps > 1"
      class="flex items-center gap-1.5"
    >
      <span class="sk-label">회차</span>
      <USelect
        v-model="lap"
        :items="lapItems"
        size="sm"
        class="min-w-28"
      />
    </label>
    <template v-if="columns.length">
      <!-- Chips while they fit; a 51-column recipe searches a list instead. -->
      <div
        v-if="columns.length <= 4"
        class="flex items-center gap-1.5"
        role="group"
        aria-label="측정 항목"
      >
        <span class="sk-label">항목</span>
        <SkChip
          v-for="item in columns"
          :key="item"
          tone="ink"
          :label="columnLabel(item)"
          :active="item === column"
          @click="column = item"
        />
      </div>
      <label
        v-else
        class="flex items-center gap-1.5"
      >
        <span class="sk-label">항목 {{ columns.length }}</span>
        <USelectMenu
          v-model="column"
          :items="columns"
          size="sm"
          class="w-56"
          :search-input="{ placeholder: '항목 검색' }"
        />
      </label>
      <dl class="ml-auto flex items-center gap-5">
        <div
          v-for="item in AFM_SUMMARY_ITEMS"
          :key="item"
        >
          <dt class="sk-label">
            {{ item }}
          </dt>
          <dd class="font-mono text-sm font-semibold tabular-nums text-(--sk-ink)">
            {{ fmt2(stats[item]) }}
          </dd>
        </div>
        <span class="sk-meta">nm</span>
      </dl>
    </template>
  </section>
</template>

<script setup lang="ts">
import type { AfmInformation, AfmSummaryItem } from '~/composables/useAfmDetailApi'
import { AFM_SUMMARY_ITEMS } from '~/composables/useAfmDetailApi'
import type { PointReading } from '~/utils/afmDetail'

// Which measurement this is, how it went, and the one block · lap · column that
// every card below reads.
const props = defineProps<{
  information: AfmInformation
  slotNumber?: string | number | null
  readings: PointReading[]
  blocks: string[]
  laps: number
  columns: string[]
  // The block's Summary rows as the tool wrote them, never recomputed.
  stats: Record<AfmSummaryItem, number | null>
}>()
const block = defineModel<string>('block', { required: true })
const lap = defineModel<number>('lap', { required: true })
const column = defineModel<string>('column', { required: true })

const text = (key: string) => String(props.information[key] ?? '').trim()
const facts = computed(() => {
  const seat = ['Tip Cassette ID', 'Tip Port No', 'Tip Slot No'].map(text).filter(Boolean).join('/')
  return [
    { label: 'Lot', value: text('Lot ID') },
    { label: 'Slot', value: String(props.slotNumber ?? '') },
    { label: '시작', value: text('Start Time') },
    { label: '팁', value: [text('Tip ID'), seat].filter(Boolean).join(' · ') }
  ].filter(fact => fact.value)
})

const tags = computed(() => {
  const counts = new Map<string, number>()
  for (const { row, issue } of props.readings) {
    if (row) counts.set(issue ?? '유효', (counts.get(issue ?? '유효') ?? 0) + 1)
  }
  const unread = props.readings.filter(reading => !reading.row).length
  return [
    ...[...counts].sort(([a], [b]) => Number(b === '유효') - Number(a === '유효')).map(([label, count]) => ({
      label,
      count,
      color: label === '유효' ? 'success' as const : STATE_BADGE[label] ?? 'warning' as const
    })),
    ...(counts.size && unread ? [{ label: `이 ${lap.value ? '회차' : '블록'}에 행 없음`, count: unread, color: 'neutral' as const }] : [])
  ]
})
const lapItems = computed(() => [
  { label: '마지막', value: 0 },
  ...Array.from({ length: props.laps }, (_, i) => ({ label: `${i + 1}회차`, value: i + 1 }))
])
</script>
