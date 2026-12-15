<template>
  <div class="flex items-center gap-2">
    <span class="sk-field-label">Fab</span>
    <div
      role="radiogroup"
      aria-label="Fab"
      class="inline-flex flex-wrap items-center gap-1 rounded-lg bg-zinc-100/70 p-1 dark:bg-zinc-800/60"
    >
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        role="radio"
        :aria-checked="fab === option.value"
        class="inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors"
        :class="fab === option.value
          ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/80 dark:bg-zinc-900 dark:text-zinc-50 dark:ring-zinc-700/80'
          : 'text-(--sk-ink-muted) hover:text-(--sk-ink)'"
        @click="fab = option.value"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
defineProps<{ options: readonly { label: string, value: T }[] }>()
const fab = defineModel<T>({ required: true })
</script>
