<script setup lang="ts">
const { fabs } = useFabRoute('provision')
</script>

<template>
  <div class="h-full">
    <AppAsyncBoundary title="장비 리스트를 불러오는 중입니다.">
      <EbeamToolInventoryView
        tool-type="provision"
        :fabs="fabs"
        :eyebrow="`Provision · ${fabs.join(' + ')}`"
        title="장비 상태"
      />
    </AppAsyncBoundary>
  </div>
</template>
