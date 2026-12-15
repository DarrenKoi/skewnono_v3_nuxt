<template>
  <!-- 디바이스 통계는 장비 사이드바를 숨기므로(hideFabSidebar) 장비 모델 전환을
       여기 둡니다. Fab 선택과 한 줄에 섞이면 무엇을 고르는 자리인지 헷갈려서,
       모델만 화면 맨 위의 제 줄에 따로 세웁니다. 화면을 바꾸는 링크라 BLACK 계열
       nav pill 입니다. -->
  <nav
    aria-label="장비 모델"
    class="dashboard-surface flex flex-wrap items-center gap-x-4 gap-y-2 rounded-(--sk-r-card) px-4 py-2.5"
  >
    <span class="text-sm font-bold text-(--sk-ink)">장비 모델</span>
    <div class="flex flex-wrap items-center gap-2">
      <SkNavPill
        v-for="item in items"
        :key="item.value"
        size="lg"
        class="min-w-32 justify-center"
        :label="item.label"
        :active="item.value === current"
        :to="`/ebeam/${item.value}/device-statistics`"
      />
    </div>
  </nav>
</template>

<script setup lang="ts">
import type { ToolType } from '~/utils/toolType'

defineProps<{ current: ToolType }>()

const items: { label: string, value: ToolType }[] = [
  { label: 'CD-SEM', value: 'cd-sem' },
  { label: 'HV-SEM', value: 'hv-sem' },
  { label: 'VeritySEM', value: 'veritysem' },
  { label: 'Provision', value: 'provision' }
]
</script>
