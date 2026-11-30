<script setup lang="ts">
const { fabs } = useFabRoute('veritysem')
</script>

<template>
  <AppAsyncBoundary title="하드웨어 상태 데이터를 불러오는 중입니다.">
    <EbeamHwMonitorView
      :fabs="fabs"
      tool-label="VeritySEM"
      tool-type="veritysem"
    />
  </AppAsyncBoundary>
</template>
