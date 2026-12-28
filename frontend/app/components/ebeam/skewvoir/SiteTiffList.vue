<template>
  <div class="flex min-h-0 flex-col">
    <p class="mb-1 text-xs text-(--sk-ink-muted)">
      사이트 TIFF {{ index + 1 }} / {{ names.length }}
    </p>
    <!-- A list that scrolls, not chips: one site can hold 271 files (office 확인
         2026-12-29), and only their names tell them apart. -->
    <div
      class="min-h-0 overflow-y-auto rounded-(--sk-r-sidebar) border border-(--sk-border)"
      role="group"
      aria-label="사이트 TIFF 선택"
    >
      <button
        v-for="(name, i) in names"
        :key="name"
        type="button"
        class="block w-full px-2 py-1 text-left font-mono text-xs break-all transition-colors duration-200"
        :class="i === index
          ? 'bg-(--sk-ink) text-(--sk-ink-fg)'
          : 'text-(--sk-ink-muted) hover:bg-(--sk-chip-bg) hover:text-(--sk-ink)'"
        :aria-pressed="i === index"
        @click="index = i"
      >
        {{ siteTiffName(name) }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// The TIFFs in one Provision point's own folder (composables/useSiteTiffs).
// NAVIGATE family, like VariantChips: it changes which image is shown. Only the
// chosen one is fetched.
import { siteTiffName } from '~/utils/imageKind'

defineProps<{ names: string[] }>()

/** Index into `names`; the host binds the remembered-variant computed. */
const index = defineModel<number>({ required: true })
</script>
