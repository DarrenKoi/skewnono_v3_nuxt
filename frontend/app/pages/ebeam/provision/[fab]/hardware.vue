<script setup lang="ts">
const { fabs } = useFabRoute('provision')
</script>

<template>
  <AppAsyncBoundary title="하드웨어 상태 데이터를 불러오는 중입니다.">
    <EbeamHwMonitorView
      :fabs="fabs"
      tool-label="Provision"
      tool-type="provision"
    />
  </AppAsyncBoundary>
</template>
