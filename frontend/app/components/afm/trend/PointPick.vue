<template>
  <label class="flex items-center gap-1.5">
    <span class="sk-label">포인트</span>
    <USelectMenu
      :model-value="point"
      :items="items"
      value-key="value"
      size="xs"
      class="w-40"
      aria-label="포인트"
      placeholder="고르기"
      :search-input="items.length > 8 ? { placeholder: '포인트 검색' } : false"
      @update:model-value="emit('pick', $event)"
    />
  </label>
</template>

<script setup lang="ts">
// Every point of the tab by name: the way to one without a mouse, and to one the
// picture beside it has no room for.
const props = defineProps<{
  points: string[]
  point: string
}>()
const emit = defineEmits<{ pick: [point: string] }>()

const items = computed(() => [...pointNames(props.points)].map(([value, { no, site }]) => ({ value, label: `${no} ${site}`.trim() })))
</script>
