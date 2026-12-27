<template>
  <div class="relative min-h-0 overflow-hidden rounded-(--sk-r-chip) bg-(--sk-muted-surface)">
    <p
      v-if="!image || broken === image.url"
      class="absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center"
    >
      <UIcon
        :name="image ? 'i-lucide-triangle-alert' : 'i-lucide-image-off'"
        class="mb-1 size-5 text-(--sk-ink-muted)"
      />
      <span class="sk-body font-semibold">{{ image ? '이미지를 불러오지 못했습니다.' : empty }}</span>
      <span
        v-if="!image && hint"
        class="sk-meta"
      >{{ hint }}</span>
    </p>
    <template v-else>
      <!-- The whole frame, never cropped: the edges of a scan are data too. -->
      <button
        type="button"
        class="absolute inset-0 size-full cursor-zoom-in"
        :aria-label="`${image.name} 팝업에서 보기`"
        :title="image.name"
        @click="emit('open')"
      >
        <img
          :key="image.url"
          :src="image.url"
          :alt="image.name"
          class="size-full object-contain"
          fetchpriority="high"
          @load="shown = image.url"
          @error="broken = image.url"
        >
      </button>
      <UIcon
        v-if="shown !== image.url"
        name="i-lucide-loader-circle"
        class="pointer-events-none absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 animate-spin text-(--sk-ink-muted)"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { AfmPointImage } from '~/utils/afmDetail'

// One image, fitted to whatever box the caller gives it.
defineProps<{
  image?: AfmPointImage
  // Said when there is no image, and what there is instead.
  empty: string
  hint?: string
}>()
const emit = defineEmits<{ open: [] }>()

const shown = ref('')
const broken = ref('')
</script>
