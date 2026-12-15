<template>
  <EbeamDevstatFilterCard
    title="측정 상위"
    field="90일 기준"
  >
    <button
      type="button"
      :class="[CHIP_BASE, chipClass(topN === null)]"
      @click="topN = null"
    >
      전체
    </button>
    <button
      v-for="option in options"
      :key="option"
      type="button"
      :class="[CHIP_BASE_MONO, chipClass(topN === option)]"
      @click="topN = topN === option ? null : option"
    >
      {{ option }}
    </button>
  </EbeamDevstatFilterCard>
</template>

<script setup lang="ts">
import { CHIP_BASE, CHIP_BASE_MONO, chipClass } from '~/utils/chipClass'

/** null = 전체. */
const topN = defineModel<number | null>({ required: true })

// 20 은 상위 10 경계에서 한두 칸 밀린 device 때문에 있습니다 — 11→12위로
// 내려간 lot 을 찾으려고 25 까지 넓힐 필요가 없습니다.
const options = [10, 20, 25, 50] as const
</script>
