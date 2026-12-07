<template>
  <EbeamSkewvoirWorkspace
    tool-label="Provision"
    tool-type="provision"
  />
</template>

<script setup lang="ts">
definePageMeta({
  hideFabSidebar: true,
  lockDesktopPageScroll: true
})

const { setToolType } = useNavigation()

setToolType('provision')
</script>
