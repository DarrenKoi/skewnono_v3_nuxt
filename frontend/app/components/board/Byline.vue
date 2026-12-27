<script setup lang="ts">
import { formatDateTimeLocal } from '~/utils/dateTime'
import { formatRelativeTime } from '~/utils/relativeTime'

defineProps<{
  name: string
  dept: string | null
  byAdmin: boolean
  at: string
}>()
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-x-1 sk-meta">
    <span class="font-medium text-(--sk-ink)">{{ name }}</span>
    <span v-if="byAdmin">· 운영자</span>
    <span v-if="dept">· {{ dept }}</span>
    <time
      :datetime="at"
      :title="formatDateTimeLocal(at)"
    >· {{ formatRelativeTime(at) }}</time>
  </span>
</template>
