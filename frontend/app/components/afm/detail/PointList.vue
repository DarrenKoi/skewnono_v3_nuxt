<template>
  <AfmCard
    icon="i-lucide-target"
    title="포인트"
    :count="readings.length"
    fill
    flush
  >
    <template
      v-if="readings.length > 1"
      #actions
    >
      <SkSegmentedToggle
        v-model="order"
        :items="ORDERS"
        label="포인트 순서"
      />
    </template>
    <div
      ref="listEl"
      class="min-h-0 flex-1 overflow-y-auto pb-1"
    >
      <template
        v-for="section in sections"
        :key="section.label"
      >
        <p
          v-if="section.label"
          class="px-4 pb-1 pt-2.5 sk-label"
        >
          {{ section.label }}
        </p>
        <ul>
          <li
            v-for="item in section.items"
            :key="item.point"
          >
            <button
              type="button"
              class="flex h-8 w-full items-center gap-2.5 border-b border-l-2 border-b-(--sk-border-soft) px-3.5 text-left transition-colors duration-200"
              :class="item.point === selected
                ? 'border-l-(--sk-ink) bg-(--sk-muted-surface)'
                : 'border-l-transparent hover:bg-(--sk-muted-surface)'"
              :data-selected="item.point === selected ? '' : undefined"
              :aria-pressed="item.point === selected"
              :title="item.point"
              @click="emit('select', item.point)"
            >
              <span class="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-(--sk-ink)">{{ names.get(item.point)?.no }}</span>
              <span class="shrink-0 sk-value-num">{{ names.get(item.point)?.site }}</span>
              <UIcon
                v-if="missing.has(item.point)"
                name="i-lucide-image-off"
                class="size-3.5 shrink-0 text-(--sk-ink-muted)"
                :title="`${typeLabel} 이미지 없음`"
                :aria-label="`${typeLabel} 이미지 없음`"
              />
              <UBadge
                v-if="item.issue"
                :label="item.issue"
                :color="STATE_BADGE[item.issue] ?? 'warning'"
                variant="subtle"
                size="sm"
                class="ml-auto"
              />
              <template v-else>
                <span class="ml-auto sk-value-num text-[13px]">{{ fmt2(item.value) }}</span>
                <span class="w-14 shrink-0 text-right sk-value-num">{{ item.delta === null ? '' : formatSignedNm(item.delta, 2) }}</span>
              </template>
            </button>
          </li>
        </ul>
      </template>
    </div>
  </AfmCard>
</template>

<script setup lang="ts">
import type { PointName, PointReading } from '~/utils/afmDetail'

// Every point of the measurement, once. The default order puts the readings with
// a stated problem first and then the ones farthest from the block's MEAN.
const props = defineProps<{
  readings: PointReading[]
  names: Map<string, PointName>
  // Points with no image of the open type.
  missing: Set<string>
  typeLabel: string
  selected: string
}>()
const emit = defineEmits<{ select: [point: string] }>()

const ORDERS = [
  { value: 'review', label: '먼저 볼 순서' },
  { value: 'number', label: '번호순' }
]
const order = ref('review')

// A point picked elsewhere (← →, a thumbnail) brings its row into view.
const listEl = ref<HTMLDivElement | null>(null)
watch([() => props.selected, order], async () => {
  await nextTick()
  listEl.value?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' })
})

const sections = computed(() => {
  if (order.value === 'number') return [{ label: '', items: props.readings }]
  const { check, rest } = reviewOrder(props.readings)
  const ranked = rest.some(reading => reading.delta !== null)
  return [
    { label: `상태 확인 ${check.length}`, items: check },
    { label: ranked ? '평균에서 먼 순서 · 판정 아님' : check.length ? '그 밖의 포인트' : '', items: rest }
  ].filter(section => section.items.length)
})
</script>
