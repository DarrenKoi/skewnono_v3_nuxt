<script setup lang="ts">
import { useBoardApi } from '~/composables/useBoardApi'

defineProps<{
  images: string[]
  /** Height cap: a post shows its pictures larger than a comment does. */
  size: 'post' | 'comment'
}>()

const { imageUrl } = useBoardApi()
</script>

<template>
  <div
    v-if="images.length"
    class="flex flex-wrap gap-2"
  >
    <a
      v-for="(id, index) in images"
      :key="id"
      :href="imageUrl(id)"
      target="_blank"
      rel="noopener"
      title="새 탭에서 크게 보기"
    >
      <img
        :src="imageUrl(id)"
        :alt="`첨부 사진 ${index + 1}`"
        class="max-w-full rounded-(--sk-r-chip) border border-(--sk-border)"
        :class="size === 'post' ? 'max-h-[480px]' : 'max-h-48'"
      >
    </a>
  </div>
</template>
