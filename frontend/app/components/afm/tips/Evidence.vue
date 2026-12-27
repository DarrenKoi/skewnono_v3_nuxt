<template>
  <AfmCard
    icon="i-lucide-list-checks"
    :title="whole ? '이 팁의 모든 측정' : `판정에 쓴 최근 ${rows.length}건`"
    flush
    fill
    class="shrink-0"
  >
    <template #actions>
      <UButton
        v-if="unit.points.length > TIP_RECENT"
        size="xs"
        color="neutral"
        variant="ghost"
        :label="whole ? `최근 ${TIP_RECENT}건만 보기` : `전체 ${unit.points.length}건 보기`"
        @click="all = !all"
      />
    </template>
    <div
      ref="scrollEl"
      class="max-h-[340px] overflow-auto"
    >
      <table class="w-full border-collapse">
        <thead class="sticky top-0 z-[1] bg-(--sk-surface) shadow-[inset_0_-1px_0_var(--sk-border)]">
          <tr class="align-bottom">
            <th class="px-4 py-1.5 text-left sk-label">
              측정 시각
            </th>
            <th class="px-3 py-1.5 text-left sk-label">
              Recipe
            </th>
            <th class="px-3 py-1.5 text-left sk-label">
              Lot · Slot
            </th>
            <th
              v-for="param in COLUMNS"
              :key="param"
              class="px-3 py-1.5 text-right sk-label"
            >
              {{ TIP_PARAM_LABEL[param] }}
              <span
                class="block font-mono text-xs font-normal tabular-nums text-(--sk-ink-muted)"
                :title="unit.limits[param] ? `기준 범위 ${unit.limits[param].lcl} – ${unit.limits[param].ucl}` : undefined"
              >{{ param === 'mileage' ? '판정에 쓰지 않음' : tipRange(param, unit.limits[param]) }}</span>
            </th>
            <th class="w-24" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="point in rows"
            :key="point.key"
            class="h-9 cursor-pointer border-b border-(--sk-border-soft) last:border-b-0 hover:bg-(--sk-muted-surface)"
            :class="point.key === selected ? 'bg-(--sk-muted-surface) shadow-[inset_2px_0_0_var(--sk-ink)]' : ''"
            :data-key="point.key"
            @click="emit('select', point.key)"
          >
            <td class="px-4 whitespace-nowrap sk-value-num text-(--sk-ink-muted)">
              <button
                type="button"
                class="rounded-(--sk-r-sidebar) hover:text-(--sk-ink) hover:underline"
                :aria-pressed="point.key === selected"
                :aria-label="`${shortTime(point.time)} ${point.recipe} 차트에서 보기`"
                @click.stop="emit('select', point.key)"
              >
                {{ shortTime(point.time) }}
              </button>
            </td>
            <td class="px-3 text-sm font-medium text-(--sk-ink)">
              {{ point.recipe }}
            </td>
            <td class="px-3 whitespace-nowrap sk-value-num">
              {{ [point.lot, point.slot].filter(Boolean).join('·') || '–' }}
            </td>
            <td
              v-for="param in COLUMNS"
              :key="param"
              class="px-3 text-right sk-value-num"
            >
              <span
                v-if="unit.outside.get(point.key)?.includes(param)"
                class="rounded-(--sk-r-sidebar) bg-(--sk-bad-soft) px-1.5 py-0.5 font-semibold text-(--sk-bad-ink)"
                :title="`기준 범위 밖 (${point[param]})`"
              >{{ tipValue(param, point[param]) }}<span class="sr-only"> 기준 범위 밖</span></span>
              <template v-else>
                {{ tipValue(param, point[param]) }}
              </template>
            </td>
            <td class="pr-3 text-right">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                trailing-icon="i-lucide-arrow-right"
                label="측정 상세"
                :to="`/afm/${toolId}/${encodeURIComponent(point.key)}`"
                @click.stop
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AfmCard>
</template>

<script setup lang="ts">
import { TIP_PARAM_LABEL, TIP_RECENT, tipRange, tipValue, type TipUnit } from '~/utils/afmTips'

// The measurements a tip's state was read from, newest first, with what each
// value was held against at the head of its column.
const props = defineProps<{
  unit: TipUnit
  toolId: string
  selected: string | null
}>()
const emit = defineEmits<{ select: [key: string] }>()
const all = defineModel<boolean>('all', { required: true })

const COLUMNS = ['approach', 'tipWidth', 'notCompleted', 'mileage'] as const
const whole = computed(() => all.value && props.unit.points.length > TIP_RECENT)
const rows = computed(() => (whole.value ? props.unit.points : props.unit.points.slice(-TIP_RECENT)).toReversed())

// A measurement picked on the chart is brought into sight here.
const scrollEl = ref<HTMLDivElement | null>(null)
watch([() => props.selected, all], async ([key]) => {
  if (!key) return
  await nextTick()
  scrollEl.value?.querySelector(`[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' })
})
</script>
