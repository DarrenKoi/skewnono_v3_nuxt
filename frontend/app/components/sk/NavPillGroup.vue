<template>
  <!-- Underline tabs that swap the content of one panel (DESIGN.md
       §Selection Primitives). Plain buttons, not <SkNavPill>: that component
       sets aria-pressed, which is invalid on role="tab". -->
  <div
    role="tablist"
    :aria-label="label"
    class="sk-tabs"
    @keydown.left.prevent="move($event, -1)"
    @keydown.right.prevent="move($event, 1)"
  >
    <template
      v-for="(item, index) in items"
      :key="item.value"
    >
      <!-- A caption between runs of tabs. The tab names carry it too, so it is
           hidden here rather than read as a stray child of the tablist. -->
      <span
        v-if="item.group && item.group !== items[index - 1]?.group"
        aria-hidden="true"
        class="self-center sk-label"
        :class="{ 'ml-3 border-l border-(--sk-border) pl-4': index > 0 }"
      >{{ item.group }}</span>
      <button
        type="button"
        role="tab"
        :aria-label="item.group ? `${item.group} ${item.label}` : undefined"
        :aria-selected="item.value === modelValue"
        :tabindex="item.value === modelValue ? 0 : -1"
        class="sk-tab"
        @click="emit('update:modelValue', item.value)"
      >
        <UIcon
          v-if="item.icon"
          :name="item.icon"
          class="size-4"
        />
        {{ item.label }}
        <span
          v-if="item.count != null"
          class="font-mono text-xs font-medium tabular-nums text-(--sk-ink-muted)"
        >{{ item.count }}</span>
      </button>
    </template>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
const props = defineProps<{
  items: readonly { value: T, label: string, icon?: string, count?: number, group?: string }[]
  modelValue: T
  /** Group name for assistive tech, e.g. FDC 보기. */
  label: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

// One tab stop for the group; the arrows move the selection and the focus.
const move = (event: KeyboardEvent, step: number) => {
  const count = props.items.length
  const next = (props.items.findIndex(item => item.value === props.modelValue) + step + count) % count
  emit('update:modelValue', props.items[next]!.value)
  ;(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus()
}
</script>
