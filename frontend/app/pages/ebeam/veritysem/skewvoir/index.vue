<template>
  <EbeamSkewvoirSearchLanding
    tool-label="VeritySEM"
    tool-type="veritysem"
  />
</template>

<script setup lang="ts">
definePageMeta({
  hideFabSidebar: true,
  lockDesktopPageScroll: true
})

const { setToolType } = useNavigation()

setToolType('veritysem')
</script>
