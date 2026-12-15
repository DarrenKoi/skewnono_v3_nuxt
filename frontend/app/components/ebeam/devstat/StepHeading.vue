<template>
  <div class="flex items-center gap-2.5">
    <span class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-(--sk-accent) font-mono text-[13px] font-bold text-white">{{ step }}</span>
    <h3 class="sk-panel-title">
      {{ title }}
    </h3>
    <span class="sk-hint">{{ hint }}</span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ step: number, title: string, hint: string }>()
</script>
