<template>
  <div class="flex shrink-0 items-center gap-1">
    <UButton
      size="xs"
      color="neutral"
      variant="outline"
      icon="i-lucide-download"
      label="Excel"
      :aria-label="`${title} Excel 다운로드`"
      :disabled="disabled"
      @click="downloadExcel"
    />
    <UButton
      v-if="image"
      size="xs"
      color="neutral"
      variant="outline"
      icon="i-lucide-image-down"
      label="그림 저장"
      :aria-label="`${title} 그림 저장`"
      :disabled="disabled"
      @click="image()"
    />
  </div>
</template>

<script setup lang="ts">
import type { ExportTable } from '~/utils/tableExport'
import { todayStamp } from '~/utils/dateTime'

const props = defineProps<{
  /** The card's title, for the accessible names. */
  title: string
  /** File name before the date stamp. */
  name: string
  /** Built on click: a wide sheet is not worth recomputing on every render. */
  table: () => ExportTable
  /** Saves the card's chart as PNG. Left out for a card without a canvas. */
  image?: () => void
  disabled?: boolean
}>()

const download = useTableDownload()

const downloadExcel = () => {
  const { headers, rows } = props.table()
  return download(`${props.name}-${todayStamp()}.xlsx`, headers, rows)
}
</script>
