<template>
  <div />
</template>

<script setup lang="ts">
// 미연결 장비 is a tab of 시스템 상태 since 2026-12-31. Redirect keeps old bookmarks working.
definePageMeta({
  middleware: [
    () => navigateTo({ path: '/status', query: { tab: 'pending' } }, { replace: true })
  ]
})
</script>
