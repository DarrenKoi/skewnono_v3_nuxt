<script setup lang="ts">
const { fabs } = useFabRoute('hv-sem')
</script>

<template>
  <div class="h-full">
    <AppAsyncBoundary title="장비 리스트를 불러오는 중입니다.">
      <EbeamToolInventoryView
        tool-type="hv-sem"
        :fabs="fabs"
        :eyebrow="`HV-SEM · ${fabs.join(' + ')}`"
        title="장비 상태"
        cadence="1시간 주기"
      />
    </AppAsyncBoundary>
  </div>
</template>
