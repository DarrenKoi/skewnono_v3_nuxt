<template>
  <!-- 수집 기간 · 데이터 요청 — 조건의 마지막 칸. 사무실에서는 이 요청 한 번이
       장비마다 run 수만큼의 MinIO GET 이라, 조건을 바꿀 때마다 자동으로 다시 묻지
       않고 다 정한 뒤 한 번만 묻습니다. -->
  <div>
    <p class="mb-1.5 flex h-6 items-center gap-1 sk-label">
      수집 기간
      <SkInfoTip
        label="수집 기간"
        text="고른 기간의 측정 데이터를 모읍니다. 기간이 길면 근거가 늘지만 이전 장비 상태도 포함됩니다."
      />
    </p>
    <div class="flex items-center gap-1.5">
      <div
        role="group"
        aria-label="수집 기간"
        class="flex gap-1.5"
      >
        <SkChip
          v-for="weeks in WINDOW_WEEKS"
          :key="weeks"
          size="sm"
          :label="`${weeks}주`"
          :active="windowWeeks === weeks"
          @click="emit('update:windowWeeks', weeks)"
        />
      </div>
      <UButton
        color="neutral"
        variant="solid"
        icon="i-lucide-database"
        class="ml-3"
        :loading="pending"
        :disabled="disabled || pending"
        @click="emit('request')"
      >
        데이터 요청
      </UButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { WINDOW_WEEKS, type WindowWeeks } from '~/utils/analysisWindow'

defineProps<{
  windowWeeks: WindowWeeks
  /** A condition is still missing; the card says which one. */
  disabled: boolean
  pending: boolean
}>()

const emit = defineEmits<{
  (e: 'update:windowWeeks', value: WindowWeeks): void
  (e: 'request'): void
}>()
</script>
