<script setup lang="ts">
import { BOARD_CATEGORIES, type BoardPost } from '~/composables/useBoardApi'

// The kind of post and, when it is hidden, that it is hidden.
const props = defineProps<{ post: BoardPost }>()

const label = computed(() => BOARD_CATEGORIES.find(c => c.value === props.post.category)?.label)
</script>

<template>
  <span class="inline-flex flex-none items-center gap-1.5">
    <span
      class="board-tag"
      :class="post.category === 'issue'
        ? 'border-transparent bg-(--sk-brand-soft) text-(--sk-brand-ink)'
        : 'border-(--sk-border) bg-(--sk-muted-surface) text-(--sk-ink-muted)'"
    >{{ label }}</span>
    <span
      v-if="post.private_by"
      class="board-tag border-(--sk-border) text-(--sk-ink)"
    >
      <UIcon
        name="i-lucide-lock"
        class="h-3 w-3"
      />
      비공개
    </span>
  </span>
</template>

<style scoped>
.board-tag {
  display: inline-flex;
  height: 22px;
  align-items: center;
  gap: 4px;
  padding: 0 7px;
  border-width: 1px;
  border-radius: var(--sk-r-sidebar);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
</style>
