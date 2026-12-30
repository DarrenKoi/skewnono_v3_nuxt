<template>
  <span class="block h-1.5 overflow-hidden rounded-(--sk-r-chip) bg-(--sk-chip-bg)">
    <span
      class="block h-full rounded-(--sk-r-chip)"
      :style="{ width: count?.total ? `${count.online / count.total * 100}%` : 0, background: SK_SCALE[0] }"
    />
  </span>
</template>

<script setup lang="ts">
import { SK_SCALE } from '~/utils/chartPalette'

defineProps<{ count: { online: number, total: number } | null | undefined }>()
</script>
