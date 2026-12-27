<template>
  <UBadge
    v-if="reading?.issue"
    :label="reading.issue"
    :color="STATE_BADGE[reading.issue] ?? 'warning'"
    variant="subtle"
    class="shrink-0"
  />
  <span
    v-else
    class="flex shrink-0 items-center gap-1.5 sk-value"
  >
    <span
      class="size-[7px]"
      :class="reading?.row ? 'bg-(--sk-ok)' : 'bg-(--sk-border)'"
    />{{ reading?.row?.State ?? '측정값 없음' }}
  </span>
</template>

<script setup lang="ts">
import type { PointReading } from '~/utils/afmDetail'

// The normal state stays quiet; only a reading with a stated problem gets a badge.
defineProps<{ reading?: PointReading }>()
</script>
