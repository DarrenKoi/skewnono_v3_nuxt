<template>
  <AppAsyncBoundary title="디바이스 통계를 불러오는 중입니다.">
    <EbeamDevstatFamilyStatisticsView
      tool-type="provision"
      label="Provision"
    />
  </AppAsyncBoundary>
</template>

<script setup lang="ts">
// Rule 없는 계열의 표 A~D. CD-SEM 의 Rule 화면과 달리 fab 을 고르지 않습니다.
definePageMeta({
  hideFabSidebar: true
})

const { setToolType } = useNavigation()

setToolType('provision')
</script>
