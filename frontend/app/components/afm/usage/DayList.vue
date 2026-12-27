<template>
  <AfmCard
    icon="i-lucide-calendar-days"
    :title="day ? dayLabel(day) : '날짜'"
    :count="rows.length"
    flush
    fill
  >
    <template #actions>
      <span class="flex items-center gap-1">
        <span class="mr-1 sk-meta">미완료 있음 <b class="sk-value-num">{{ hits('notCompleted') }}</b> · 무효 있음 <b class="sk-value-num">{{ hits('invalid') }}</b></span>
        <UButton
          v-for="step in STEPS"
          :key="step.by"
          size="xs"
          color="neutral"
          variant="outline"
          :icon="step.icon"
          :aria-label="step.label"
          :disabled="!days[at + step.by]"
          @click="emit('select', days[at + step.by]!)"
        />
      </span>
    </template>
    <div class="min-h-0 flex-1 overflow-y-auto">
      <div
        v-if="!rows.length"
        class="flex h-full flex-col items-center justify-center gap-1 text-center"
      >
        <p class="sk-body font-semibold">
          측정 기록이 없습니다.
        </p>
        <p class="sk-meta">
          장비가 멈췄다는 뜻은 아닙니다.
        </p>
      </div>
      <table
        v-else
        class="w-full border-collapse"
      >
        <thead class="sticky top-0 z-[1] bg-(--sk-surface) shadow-[inset_0_-1px_0_var(--sk-border)]">
          <tr>
            <th
              v-for="col in COLUMNS"
              :key="col.label"
              class="px-2 py-2 whitespace-nowrap sk-label first:pl-4 last:pr-4"
              :class="col.num ? 'text-right' : 'text-left'"
              :title="col.hint"
            >
              {{ col.label }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-(--sk-border-soft)">
          <tr
            v-for="item in rows"
            :key="item.row.filename"
            class="h-8 cursor-pointer hover:bg-(--sk-muted-surface)"
            @click="openRow(item)"
          >
            <td class="pl-4 pr-2 whitespace-nowrap sk-value-num">
              <span
                v-if="item.session"
                class="text-(--sk-ink-muted)"
                title="시작 시각이 없어 세션 시각을 적었습니다."
              >{{ item.clock.slice(0, 5) }} 세션</span>
              <template v-else>
                {{ item.clock.slice(0, 5) || '–' }}
              </template>
            </td>
            <td class="max-w-0 w-full px-2">
              <NuxtLink
                :to="hrefOf(item)"
                class="block truncate text-sm text-(--sk-ink) hover:underline"
                :title="item.recipe"
                @click.stop="visit(item)"
              >{{ item.recipe || '이름 없음' }}</NuxtLink>
            </td>
            <td class="px-2 whitespace-nowrap sk-value-num">
              {{ item.lot || '–' }}·{{ item.row.slot_number || '–' }}
            </td>
            <td
              class="px-2 text-right sk-value-num"
              :class="item.notCompleted ? 'font-semibold text-(--sk-bad-ink)' : ''"
            >
              {{ item.notCompleted ?? '–' }}
            </td>
            <td
              class="pl-2 pr-4 text-right sk-value-num"
              :class="item.invalid ? 'font-semibold text-(--sk-warn-ink)' : ''"
            >
              {{ item.invalid ?? '–' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <template #footer>
      <p class="sk-meta">
        최근 측정부터{{ noStart ? ` · 시작 시각이 없는 측정 ${noStart}건` : '' }} · 행을 누르면 측정 상세가 열립니다
      </p>
    </template>
  </AfmCard>
</template>

<script setup lang="ts">
import type { UsageRow } from '~/utils/afmUsage'

// The measurements of one day, newest first.
const props = defineProps<{
  toolId: string
  days: string[]
  day: string | null
  rows: UsageRow[]
}>()
const emit = defineEmits<{ select: [day: string] }>()

const COLUMNS = [
  { label: '시작' }, { label: 'Recipe' }, { label: 'Lot · Slot' },
  { label: '미완료 행', num: true, hint: 'State 가 COMPLETED 가 아닌 행 수' },
  { label: '무효', num: true, hint: 'Valid 가 FALSE 인 행 수' }
]
const STEPS = [
  { by: -1, icon: 'i-lucide-chevron-left', label: '전날' },
  { by: 1, icon: 'i-lucide-chevron-right', label: '다음 날' }
]
const at = computed(() => props.day ? props.days.indexOf(props.day) : -9)
const hits = (key: 'notCompleted' | 'invalid') =>
  props.rows.length && props.rows.every(row => row[key] === null) ? '미기록' : props.rows.filter(row => row[key]).length

const noStart = computed(() => props.rows.filter(row => row.hour === null).length)

const cart = useAfmCart(props.toolId)
const hrefOf = (item: UsageRow) => `/afm/${props.toolId}/${encodeURIComponent(item.row.filename)}`
const visit = (item: UsageRow) => cart.addToHistory(toMeasurement(item.row))
const openRow = (item: UsageRow) => {
  // A drag that selected a Lot to copy also ends in a click.
  if (window.getSelection()?.toString()) return
  visit(item)
  navigateTo(hrefOf(item))
}
</script>
