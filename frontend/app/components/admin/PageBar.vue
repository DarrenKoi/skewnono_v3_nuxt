<template>
  <!-- The line under the admin tabs: what this page counts, and its refresh. -->
  <div class="flex items-center justify-between gap-4">
    <p class="sk-meta">
      <slot />
    </p>
    <div class="flex shrink-0 items-center gap-1">
      <slot name="actions" />
      <UButton
        :loading="loading"
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="ghost"
        @click="emit('refresh')"
      >
        새로고침
      </UButton>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ loading: boolean }>()
const emit = defineEmits<{ refresh: [] }>()
</script>
