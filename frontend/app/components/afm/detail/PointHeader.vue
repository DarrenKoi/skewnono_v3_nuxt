<template>
  <div class="flex min-h-[46px] shrink-0 items-center gap-3 border-b border-(--sk-border-soft) px-4 py-1.5">
    <p class="flex shrink-0 items-baseline gap-2 font-mono text-(--sk-ink)">
      <b
        class="text-base font-bold"
        :title="reading?.point"
      >{{ name?.no ?? '–' }}</b>
      <span
        v-if="name?.site"
        class="sk-value-num"
      >{{ name.site }}</span>
    </p>
    <AfmDetailPointState :reading="reading" />
    <div class="min-w-0 flex-1">
      <slot />
    </div>
    <slot name="actions" />
    <div class="flex shrink-0 gap-1.5">
      <UButton
        v-for="arrow in ARROWS"
        :key="arrow.by"
        size="sm"
        color="neutral"
        variant="outline"
        :icon="arrow.icon"
        :aria-label="arrow.label"
        :title="arrow.label"
        :disabled="single"
        @click="emit('step', arrow.by)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PointName, PointReading } from '~/utils/afmDetail'

// Which point is open and what state its reading is in, with ← →. The slot is
// what the caller wants to say about the point.
defineProps<{
  name?: PointName
  reading?: PointReading
  // Only one point: nothing to step to.
  single?: boolean
}>()
const emit = defineEmits<{ step: [by: number] }>()

const ARROWS = [
  { by: -1, icon: 'i-lucide-chevron-left', label: '이전 포인트 (←)' },
  { by: 1, icon: 'i-lucide-chevron-right', label: '다음 포인트 (→)' }
]
</script>
