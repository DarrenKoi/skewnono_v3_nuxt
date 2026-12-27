<template>
  <div class="flex min-w-0 items-center gap-3">
    <!-- One line high: the columns that do not fit wrap below it and are cut,
         so a 51-column recipe shows what there is room for. -->
    <ul class="flex h-6 min-w-0 flex-1 flex-wrap items-baseline gap-x-5 overflow-hidden">
      <li
        v-for="item in inline"
        :key="item.column"
        class="flex items-baseline gap-1.5 whitespace-nowrap"
      >
        <span class="sk-meta">{{ columnLabel(item.column) }}</span>
        <b
          class="font-mono font-semibold tabular-nums text-(--sk-ink)"
          :class="item.column === column ? 'text-lg leading-6' : 'text-sm leading-6'"
        >{{ fmt2(item.value) }}</b>
        <span
          v-if="item.delta"
          class="sk-value-num"
          title="이 블록의 MEAN 과의 차이"
        >Δ {{ item.delta }}</span>
      </li>
    </ul>
    <UPopover
      v-if="columns.length > 1 || cells.length > 1"
      :content="{ align: 'end' }"
    >
      <UButton
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-table-properties"
        :label="`모든 값 ${columns.length * cells.length}`"
        class="shrink-0"
      />
      <template #content>
        <div class="max-h-[60vh] max-w-[720px] overflow-auto p-3">
          <table>
            <thead>
              <tr class="border-b border-(--sk-border) align-bottom">
                <th class="px-2 pb-2 text-left sk-label">
                  항목 (nm)
                </th>
                <th
                  v-for="(cell, i) in cells"
                  :key="i"
                  class="px-2 pb-2 text-right"
                >
                  <span class="block whitespace-nowrap sk-value-num">{{ cell.name }}{{ cell.row.Lap ? ` · ${cell.row.Lap}회차` : '' }}</span>
                  <span
                    class="block whitespace-nowrap sk-value-num"
                    :class="isValidRow(cell.row) ? '' : 'text-(--sk-bad-ink)'"
                  >{{ cell.row.State }} · Valid {{ formatPointCell(cell.row.Valid) }}</span>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-(--sk-border-soft)">
              <tr
                v-for="key in columns"
                :key="key"
              >
                <th class="whitespace-nowrap px-2 py-1.5 text-left sk-value">
                  {{ columnLabel(key) }}
                </th>
                <td
                  v-for="(cell, i) in cells"
                  :key="i"
                  class="whitespace-nowrap px-2 py-1.5 text-right sk-value-num"
                >
                  <b class="font-semibold">{{ fmt2(summaryNumber(cell.row[key])) }}</b>
                  <span class="ml-2 inline-block w-16">{{ deltaText(cell.name, cell.row, key) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </UPopover>
  </div>
</template>

<script setup lang="ts">
import type { AfmDetailRow, AfmSummaryRow } from '~/composables/useAfmDetailApi'

// The open point's numbers: the row being read (block and lap picked above) on
// one line, and every block, lap and column of the point behind 모든 값.
const props = defineProps<{
  // The point's row under the picked block and lap.
  row: AfmDetailRow | null
  // As the page tags them: a repeat recipe's rows carry their `Lap`.
  data: AfmDetailRow[]
  summary: AfmSummaryRow[]
  point: string
  block: string
  column: string
}>()

const meanOf = (block: string, column: string) =>
  summaryNumber(props.summary.find(row => row.Site === block && row.ITEM === 'MEAN')?.[column])
const deltaText = (block: string, row: AfmDetailRow, column: string) => {
  const value = summaryNumber(row[column])
  const mean = meanOf(block, column)
  return value !== null && mean !== null ? formatSignedNm(value - mean, 2) : ''
}

const cells = computed(() => blocksOfPoint(props.data, props.summary, props.point))
// Every column any block of the point carries: a stopped block has none.
const columns = computed(() =>
  derivePointColumns(cells.value.map(cell => cell.row)).map(c => c.key).filter(isMeasurementKey))

// The picked column leads, so it is never the one that does not fit.
const inline = computed(() => {
  const row = props.row
  if (!row) return []
  return [props.column, ...columns.value.filter(key => key !== props.column)]
    .filter(key => key in row)
    .map(key => ({ column: key, value: summaryNumber(row[key]), delta: deltaText(props.block, row, key) }))
})
</script>
