<template>
  <!-- 디바이스 통계는 장비 사이드바를 숨기므로(hideFabSidebar) 장비 모델 전환을
       여기 둡니다. 화면을 바꾸는 토글이라 BLACK 계열 segmented control 입니다. -->
  <SkSegmentedToggle
    :items="items"
    :model-value="current"
    label="장비 모델"
    @update:model-value="value => navigateTo(`/ebeam/${value}/device-statistics`)"
  />
</template>

<script setup lang="ts">
import type { ToolType } from '~/utils/toolType'

defineProps<{ current: ToolType }>()

const items = [
  { label: 'CD-SEM', value: 'cd-sem' },
  { label: 'HV-SEM', value: 'hv-sem' },
  { label: 'VeritySEM', value: 'veritysem' },
  { label: 'Provision', value: 'provision' }
]
</script>
