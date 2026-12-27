<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <AfmTrendAnswer
      :text="answer"
      :note="`Start · End Time 이 모두 있는 ${counted}/${rows.length}건으로 계산했습니다`"
    />
    <ul
      v-if="recipes.length > 1"
      class="shrink-0 border-b border-(--sk-border-soft) px-4 py-2"
    >
      <li
        v-for="item in recipes"
        :key="item.recipe"
        class="flex flex-wrap gap-x-4 sk-meta"
      >
        <span class="font-mono font-semibold text-(--sk-ink)">{{ item.recipe }}</span>
        <span>계산 {{ item.counted }}/{{ item.total }}건</span>
        <span>중앙값 <b class="sk-value-num">{{ item.median === null ? '–' : formatDuration(item.median) }}</b></span>
        <span>포인트당 중앙값 <b class="sk-value-num">{{ item.medianPerPoint === null ? '–' : formatPerPoint(item.medianPerPoint) }}</b></span>
      </li>
    </ul>
    <div class="min-h-0 flex-1 overflow-auto">
      <table class="w-full border-collapse">
        <thead>
          <tr>
            <th
              v-for="h in HEADERS"
              :key="h.label"
              class="sticky top-0 z-1 border-b border-(--sk-border) bg-(--sk-surface) px-2.5 py-2 whitespace-nowrap sk-label first:pl-4"
              :class="h.class"
            >
              {{ h.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.entry.key"
            class="cursor-pointer border-b border-(--sk-border-soft) hover:bg-(--sk-muted-surface)"
            :class="row.entry.key === selected ? 'bg-(--sk-muted-surface)' : ''"
            :aria-selected="row.entry.key === selected"
            @click="emit('select', row.entry.key)"
          >
            <td class="py-1.5 pl-4 pr-2.5 whitespace-nowrap sk-value-num text-(--sk-ink-muted)">
              {{ shortTime(row.entry.time) }}
            </td>
            <td
              class="px-2.5 py-1.5 whitespace-nowrap sk-value-num"
              :class="row.entry.key === selected ? 'font-semibold' : ''"
            >
              {{ row.entry.lot }}·{{ row.entry.slot }}
              <span
                v-if="recipes.length > 1"
                class="ml-1 font-sans sk-meta"
              >{{ row.entry.recipe }}</span>
            </td>
            <template v-if="row.duration.kind === 'ok'">
              <td class="px-2.5 py-1.5 text-right whitespace-nowrap sk-value-num font-semibold">
                {{ formatDuration(row.duration.seconds) }}
              </td>
              <td class="px-2.5 py-1.5">
                <span
                  class="block h-3 rounded-r-(--sk-r-sidebar) bg-(--sk-ink-subtle)"
                  :class="row.entry.key === selected ? 'bg-(--sk-ink)!' : ''"
                  :style="{ width: `${row.duration.seconds / longest * 100}%` }"
                />
              </td>
              <td class="px-2.5 py-1.5 text-right whitespace-nowrap sk-value-num">
                {{ row.ratio === null ? '–' : `${row.ratio.toFixed(1)}배` }}
              </td>
            </template>
            <td
              v-else
              colspan="3"
              class="px-2.5 py-1.5 sk-meta"
            >
              {{ DURATION_REASON_LABEL[row.duration.reason] }}
            </td>
            <td class="px-2.5 py-1.5 text-right whitespace-nowrap sk-value-num">
              {{ row.points || '–' }}
            </td>
            <td class="px-2.5 py-1.5 pr-4 text-right whitespace-nowrap sk-value-num">
              {{ row.perPoint === null ? '–' : formatPerPoint(row.perPoint) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="shrink-0 px-4 pb-2.5 pt-1.5 sk-meta">
      포인트당 시간 = 소요시간 ÷ 측정 포인트 표의 행 수 (반복 회차 포함, 블록이 여럿이면 행이 가장 많은 블록). 중앙값 대비는 같은 Recipe 3건부터 냅니다.
    </p>
  </div>
</template>

<script setup lang="ts">
import { shortTime } from '~/utils/afmTrend'
import { DURATION_REASON_LABEL, formatDuration, formatPerPoint, type DurationRow, type RecipeDuration } from '~/utils/afmDuration'

const props = defineProps<{
  rows: DurationRow[]
  recipes: RecipeDuration[]
  selected: string | null
}>()
const emit = defineEmits<{ select: [key: string] }>()

const HEADERS = [
  { label: '측정 시각', class: 'text-left' },
  { label: 'Lot · Slot', class: 'text-left' },
  { label: '소요시간', class: 'text-right' },
  { label: '', class: 'w-[45%]' },
  { label: '중앙값 대비', class: 'text-right' },
  { label: '행', class: 'text-right' },
  { label: '포인트당', class: 'pr-4! text-right' }
]

const seconds = computed(() => props.rows.flatMap(row => row.duration.kind === 'ok' ? [row.duration.seconds] : []))
const counted = computed(() => seconds.value.length)
const longest = computed(() => Math.max(...seconds.value, 1))
const answer = computed(() => {
  if (!counted.value) return '소요시간을 낼 수 있는 측정이 없습니다'
  const only = props.recipes.length === 1 ? props.recipes[0]! : null
  if (!only) return `Recipe ${props.recipes.length}종, 측정 ${counted.value}건의 소요시간입니다`
  return `한 건에 중앙값 ${formatDuration(only.median!)}${only.medianPerPoint === null ? '' : `, 포인트당 ${formatPerPoint(only.medianPerPoint)}`}`
})
</script>
