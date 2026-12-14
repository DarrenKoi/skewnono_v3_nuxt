<script setup lang="ts">
const target = useRoute().meta.workspaceTarget as string
onMounted(() => window.location.replace(target))
</script>

<template>
  <p>작업 공간으로 이동합니다. <a :href="target">직접 열기</a></p>
</template>
