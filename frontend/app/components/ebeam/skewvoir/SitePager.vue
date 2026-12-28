<!-- Footer of a per-point table. Draws nothing while the rows fit on one page. -->
<template>
  <div
    v-if="total > SITE_PAGE_SIZE"
    class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-(--sk-border-soft) pt-2"
  >
    <span class="sk-meta tabular-nums">
      {{ ((page - 1) * SITE_PAGE_SIZE + 1).toLocaleString() }}–{{ Math.min(page * SITE_PAGE_SIZE, total).toLocaleString() }} / {{ total.toLocaleString() }}
    </span>
    <UPagination
      v-model:page="page"
      :total="total"
      :items-per-page="SITE_PAGE_SIZE"
      :sibling-count="1"
      size="xs"
    />
  </div>
</template>

<script setup lang="ts">
import { SITE_PAGE_SIZE } from '~/composables/usePagedRows'

const props = defineProps<{
  total: number
  /** The table's scroll box, returned to its start when the page turns. */
  scroller?: HTMLElement | null
}>()

const page = defineModel<number>('page', { required: true })

watch(page, () => props.scroller?.scrollTo({ top: 0, left: 0 }))
</script>
