<template>
  <!-- Right side: two labelled menus, not a row of icons. The eight icons that used to sit
       here were a second, unlabelled hierarchy beside the feature tabs — same line, no way
       to tell a fab-scoped feature from a global page, and two icons duplicated across the
       two groups. 실험실 holds the tools, 계정 holds the caller and their own pages; both
       draw their rows from utils/headerNav, the one list the feature tabs also read. -->
  <UHeader :ui="isShellWide ? { container: 'max-w-none', left: 'lg:flex-none lg:mr-6' } : undefined">
    <template #left>
      <NuxtLink
        to="/"
        class="flex items-center"
      >
        <AppLogo />
      </NuxtLink>
    </template>

    <!-- At most one draws: the first on a tool-scoped e-beam route, the second under /afm/<tool>. -->
    <NavFeatureTabs />
    <NavAfmTabs />

    <template #right>
      <NavLabMenu />
      <NavAccountMenu />
    </template>
  </UHeader>
</template>

<script setup lang="ts">
// The e-beam and AFM pages fill the shell, so the header lines up with it there.
// Everywhere else the content is a 1280px column and so is the header.
const route = useRoute()
const isEbeamRoute = useEbeamRoute()
const isShellWide = computed(() => isEbeamRoute.value || /^\/afm(\/|$)/.test(route.path))
</script>
