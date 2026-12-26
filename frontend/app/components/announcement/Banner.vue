<template>
  <div
    v-if="visible.length > 0"
    class="flex flex-col gap-2 px-4 md:px-6 lg:px-8 pt-3"
  >
    <UAlert
      v-for="item in visible"
      :key="item.id"
      :color="colorFor(item.level)"
      variant="subtle"
      :icon="item.level === 'info' ? 'i-lucide-info' : 'i-lucide-triangle-alert'"
      :title="item.title"
      :description="item.body"
      :close="item.dismissible ? { color: 'neutral', variant: 'link' } : undefined"
      :ui="announcementUi"
      @update:open="(open: boolean) => !open && dismiss(item.id)"
    />
  </div>
</template>

<script setup lang="ts">
import type { AnnouncementLevel } from '~/composables/useAnnouncementsApi'

const STORAGE_KEY = 'sk:dismissed_announcement_ids'

const { data } = useAnnouncements()

// One line when it fits; a long body wraps and is never cut. Text stays ink, so
// the level color is carried by the icon and the tint. Centered on the bar: the
// close button is out of the flow, and px-11 keeps the text clear of it.
const announcementUi = {
  root: 'items-center justify-center px-11 py-2',
  wrapper: 'flex-initial flex-row flex-wrap items-baseline justify-center gap-x-3 text-center [overflow-wrap:anywhere]',
  title: 'font-semibold text-(--sk-ink)',
  description: 'mt-0 text-(--sk-ink)',
  actions: 'absolute inset-y-0 right-3.5 items-center'
}

const dismissedIds = ref<Set<string>>(new Set())

onMounted(() => {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return
  try {
    const arr = JSON.parse(raw)
    if (Array.isArray(arr)) dismissedIds.value = new Set(arr.filter(x => typeof x === 'string'))
  } catch {
    // ignore corrupt storage
  }
})

// Everywhere for 긴급, which must also reach a reader who enters by a bookmark;
// the landing page only for the rest (user decision 2026-12-27).
const route = useRoute()
const visible = computed(() => (data.value ?? []).filter(a =>
  !dismissedIds.value.has(a.id) && (a.level === 'critical' || route.path === '/')))

const dismiss = (id: string) => {
  const next = new Set(dismissedIds.value)
  next.add(id)
  dismissedIds.value = next
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]))
}

const colorFor = (level: AnnouncementLevel): 'info' | 'warning' | 'error' => {
  if (level === 'critical') return 'error'
  if (level === 'warning') return 'warning'
  return 'info'
}
</script>
