<template>
  <div />
</template>

<script setup lang="ts">
// The tabs in pages/admin.vue are the way around; /admin only needs a landing.
definePageMeta({ redirect: '/admin/visitors' })
</script>
