<template>
  <!-- 한 그룹이 한 상자 안에 들어가야 어느 칩이 어느 필터인지 제목만 보고 알 수
       있습니다. -->
  <div class="rounded-xl border border-(--sk-border-soft) bg-(--sk-muted-surface) px-3.5 py-3">
    <div class="mb-2.5 flex items-baseline justify-between gap-2">
      <span class="text-sm font-bold text-(--sk-ink)">{{ title }}</span>
      <span class="sk-field-name">{{ field }}</span>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string, field: string }>()
</script>
