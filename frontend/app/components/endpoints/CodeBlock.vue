<script setup lang="ts">
defineProps<{ title: string, code: string }>()
</script>

<template>
  <div class="overflow-hidden rounded-(--sk-r-nav) border border-(--sk-border) bg-(--sk-muted-surface)">
    <div class="flex items-center justify-between gap-3 border-b border-(--sk-border) px-3 py-1.5">
      <span class="sk-label">{{ title }}</span>
      <EndpointsCopyButton :text="code" />
    </div>
    <pre class="whitespace-pre-wrap break-words p-3 text-xs leading-5 text-(--sk-ink)"><code>{{ code }}</code></pre>
  </div>
</template>
