<template>
  <div class="mx-auto max-w-7xl space-y-6 px-4 py-8">
    <header class="space-y-3">
      <h1 class="sk-page-title flex items-center gap-2">
        <UIcon
          name="i-lucide-shield-check"
          class="text-(--sk-ink-muted)"
        />
        관리자 도구
        <UBadge
          color="warning"
          variant="subtle"
          size="sm"
        >
          관리자 전용
        </UBadge>
      </h1>

      <!-- Real links, so aria-current="page" comes from the router. -->
      <nav
        v-if="!blocked"
        aria-label="관리자 화면"
        class="sk-tabs border-b border-(--sk-border)"
      >
        <template
          v-for="(tab, index) in ADMIN_TABS"
          :key="tab.to"
        >
          <span
            v-if="tab.group !== ADMIN_TABS[index - 1]?.group"
            aria-hidden="true"
            class="self-center sk-label"
            :class="{ 'ml-3 border-l border-(--sk-border) pl-4': index > 0 }"
          >{{ tab.group }}</span>
          <NuxtLink
            :to="tab.to"
            class="sk-tab"
          >
            <UIcon
              :name="tab.icon"
              class="size-4"
            />
            {{ tab.label }}
          </NuxtLink>
        </template>
      </nav>
    </header>

    <section
      v-if="blocked"
      class="dashboard-surface rounded-(--sk-r-card) p-6 text-center sk-body"
    >
      관리자만 접근할 수 있는 페이지입니다.
    </section>
    <NuxtPage v-else />
  </div>
</template>

<script setup lang="ts">
// The shell of every /admin/* page: one title, one admin gate, one row of tabs.
definePageMeta({ layout: 'hub' })

// 분석 answers "how much, by whom" from aggregates; 로그 answers "what exactly
// happened" one request at a time; 관리 is where something is changed.
const ADMIN_TABS = [
  { group: '분석', to: '/admin/visitors', icon: 'i-lucide-user-round-search', label: '방문자' },
  { group: '분석', to: '/admin/requests', icon: 'i-lucide-activity', label: '화면 요청' },
  { group: '분석', to: '/admin/endpoints', icon: 'i-lucide-route', label: 'API Token 호출' },
  { group: '로그', to: '/admin/logs', icon: 'i-lucide-file-search', label: '운영 로그' },
  { group: '관리', to: '/admin/access', icon: 'i-lucide-key-round', label: '접근 권한' },
  { group: '관리', to: '/admin/announcements', icon: 'i-lucide-megaphone', label: '배너 공지' }
]

// The route middleware has already asked /api/me who this is, and its
// `is_admin` is the same decision the backend's admin gate makes. So only a
// caller KNOWN not to be an admin is turned away here. When the identity could
// not be fetched at all the page mounts, and the backend's own answer — a 403,
// or the outage — shows in it.
const { identity } = useIdentity()
const blocked = computed(() => identity.value !== null && !identity.value.is_admin)
</script>
