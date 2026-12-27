<template>
  <div class="flex min-h-[50px] shrink-0 flex-wrap items-center gap-x-3.5 gap-y-1.5 border-b border-(--sk-border-soft) px-4 py-1.5">
    <p class="text-base font-semibold text-(--sk-ink)">
      {{ text }}
    </p>
    <p
      v-if="note"
      class="sk-meta"
    >
      {{ note }}
    </p>
    <div class="ml-auto flex flex-wrap items-center gap-2.5">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
// The first line of every 시계열 비교 tab: what was computed, in one sentence. It
// never names a cause. The slot holds the controls that change the view below.
defineProps<{
  text: string
  note?: string
}>()
</script>
