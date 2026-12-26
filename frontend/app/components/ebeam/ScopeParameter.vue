<template>
  <!-- Shown only beside an answer: the list is read from the measurements, so
       before one there is nothing to pick from. A pick asks again at once. -->
  <div class="flex min-w-0 flex-wrap items-center gap-1.5">
    <span class="mr-1 flex items-center gap-1 sk-label">
      파라미터
      <SkInfoTip
        label="파라미터"
        text="여러 개를 고를 수 있습니다. 고른 파라미터 모두에서 맞는 장비만 그룹으로 묶습니다."
      />
    </span>
    <div
      class="flex flex-wrap gap-1.5"
      role="group"
      aria-label="분석할 파라미터"
    >
      <SkChip
        size="sm"
        label="전체"
        :active="parameters.length === 0"
        @click="emit('update:parameters', [])"
      />
      <SkChip
        v-for="name in parameterNames"
        :key="name"
        size="sm"
        :label="name"
        :active="parameters.includes(name)"
        @click="emit('update:parameters', parameters.includes(name) ? parameters.filter(p => p !== name) : [...parameters, name])"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  parameters: string[]
  parameterNames: string[]
}>()

const emit = defineEmits<{
  (e: 'update:parameters', value: string[]): void
}>()
</script>
