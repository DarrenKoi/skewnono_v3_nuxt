<template>
  <!-- Underline tabs that swap the content of one panel (DESIGN.md
       §Selection Primitives). Plain buttons, not <SkNavPill>: that component
       sets aria-pressed, which is invalid on role="tab". -->
  <div
    role="tablist"
    :aria-label="label"
    class="sk-tabs"
  >
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      role="tab"
      :aria-selected="item.value === modelValue"
      class="sk-tab"
      @click="emit('update:modelValue', item.value)"
    >
      {{ item.label }}
      <span
        v-if="item.count != null"
        class="font-mono text-xs font-medium tabular-nums text-(--sk-ink-muted)"
      >{{ item.count }}</span>
    </button>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
defineProps<{
  items: readonly { value: T, label: string, count?: number }[]
  modelValue: T
  /** Group name for assistive tech, e.g. FDC 보기. */
  label: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()
</script>
