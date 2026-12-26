<template>
  <section class="dashboard-surface rounded-[var(--sk-r-card)] px-4 pb-4">
    <header class="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
      <h2 class="sk-title">
        장비쌍 스큐 행렬
      </h2>
      <!-- "셀 합계" is load-bearing: the count beside the matrix is ONE cell's,
           and the two differ by design. -->
      <span class="sk-meta">
        추천 그룹 <b class="sk-value-num">{{ groupSize }}</b>대 ·
        비교 셀 <b class="sk-value-num">{{ cells.length }}</b>개 ·
        허용 오차를 넘는 장비쌍 <b class="sk-value-num">{{ failingPairs }}</b>쌍 (셀 합계)
        <template v-if="cells[0]?.worstPair">
          · CD 대비 최대 <b class="sk-value-num">{{ cells[0].worstPair.index.toFixed(2) }}× · {{ cells[0].worstPair.skewNm.toFixed(3) }} nm</b> ({{ cellLabel(cells[0].cell) }})
        </template>
      </span>
      <div class="ml-auto">
        <slot />
      </div>
    </header>

    <!-- One cell at a time, worst first; the tab carries each cell's CD-relative
         index so the ordering is visible without opening them. -->
    <div
      v-if="active"
      class="flex flex-wrap items-end justify-between gap-x-4 border-b border-(--sk-border-soft)"
    >
      <SkNavPillGroup
        class="-mb-px"
        :model-value="active.cell.cell_id"
        :items="cellTabs"
        label="비교 셀"
        @update:model-value="selectedId = $event"
      />
      <span class="pb-2 sk-meta">
        <template v-if="active.cd.assumed">CD 미상 · 모니터 웨이퍼 {{ active.cd.nm }} nm 가정</template>
        <template v-else>CD {{ active.cd.nm.toFixed(1) }} nm</template>
        · 허용 {{ active.thresholdNm.toFixed(3) }} nm
        · 넘는 장비쌍 <b class="sk-value-num">{{ active.failingPairs }}</b>
        · {{ active.cell.tier === 'direct' ? '직접' : '예측' }}
        · {{ active.cell.confidence }}
        <template
          v-for="l in active.cell.labels"
          :key="l"
        > · {{ l }}</template>
      </span>
    </div>

    <div
      v-if="active"
      class="mt-3 overflow-x-auto"
    >
      <table class="border-separate border-spacing-[3px] text-center font-mono text-[13px] tabular-nums">
        <thead>
          <tr>
            <th />
            <th
              v-for="t in active.matrix.tools"
              :key="t"
              class="px-2 py-1 sk-label font-semibold"
            >
              {{ shortLabel(t) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(cols, i) in active.matrix.values"
            :key="i"
          >
            <th class="pr-2 text-right sk-label font-semibold">
              {{ shortLabel(active.matrix.tools[i]!) }}
            </th>
            <td
              v-for="(v, j) in cols"
              :key="j"
              class="rounded-[var(--sk-r-sidebar)] px-2.5 py-1.5"
              :style="cellStyle(v, i, j)"
              :title="pairTitle(i, j, v)"
            >
              {{ i === j ? '—' : (v === null ? '·' : v.toFixed(3)) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p
      v-else
      class="mt-2 sk-body text-(--sk-ink-muted)"
    >
      이 선택에는 장비쌍을 그릴 수 있는 셀이 없습니다.
    </p>
  </section>
</template>

<script setup lang="ts">
import { toolLabels } from '~/utils/toolLabels'
import { cellLabel, type RankedCell } from '~/utils/tttmCells'
import { ACTION_LIMIT_PERCENT, fractionOfLimit } from '~/utils/tttmLimits'
import type { ToolRef } from '~/composables/useTttmApi'

const props = defineProps<{
  /** Already ranked worst-first — see rankCells in utils/tttmCells. */
  cells: RankedCell[]
  tools: ToolRef[]
  /** The recommended group at this tolerance, so the knob shows its effect here too. */
  groupSize: number
}>()

// Sticky by cell_id, not by index: the tolerance never reorders the strip (see
// rankCells) but a recipe change replaces the cells outright, and an index would
// then silently point at a different cell than the one that was open.
// useState, so the open cell survives a trip to another tab.
const selectedId = useState<string | null>('tttm-cell', () => null)
const active = computed(() =>
  props.cells.find(c => c.cell.cell_id === selectedId.value) ?? props.cells[0] ?? null
)

const cellTabs = computed(() => props.cells.map(row => ({
  value: row.cell.cell_id,
  label: cellLabel(row.cell) + (row.severity === null ? '' : ` · ${row.severity.toFixed(2)}×`)
})))
const failingPairs = computed(() => props.cells.reduce((sum, c) => sum + c.failingPairs, 0))

// The prefix is derived from the fleet's own labels, not a literal 'CD-SEM ',
// which quietly stopped shortening for any other tool family.
const labels = computed(() => toolLabels(props.tools))
const shortLabel = (eqp: string) => labels.value.shortLabel(eqp)

const cellStyle = (v: number | null, i: number, j: number) => {
  if (i === j || v === null) return { color: 'var(--sk-ink-subtle)' }
  return v <= (active.value?.thresholdNm ?? 0)
    ? { background: 'var(--sk-ok-soft)', color: 'var(--sk-ink)', fontWeight: 600 }
    : { background: 'var(--sk-bad-soft)', color: 'var(--sk-bad-ink)', fontWeight: 700 }
}

const pairTitle = (i: number, j: number, v: number | null) => {
  const row = active.value
  if (!row || i === j || v === null) return ''
  const state = v <= row.thresholdNm ? 'TTTM' : 'tolerance 초과'
  // The fraction is what ranks pairs ACROSS cells: 0.24 nm at a 15 nm CD and
  // 0.24 nm at 68 nm are the same nanometres and nowhere near the same problem.
  // Named "CD 대비", never "한계 대비" — a pairwise limit is not fab policy, and
  // this file asserted one for a commit by calling it 한계.
  const index = fractionOfLimit(v, row.cd.nm)
  const basis = row.cd.assumed ? ' · CD 가정값' : ''
  return `${row.matrix.tools[i]} · ${row.matrix.tools[j]} = ${v.toFixed(3)} nm (${state})`
    + ` · CD 대비 ${index.toFixed(2)}× (CD의 ${ACTION_LIMIT_PERCENT}% 기준)${basis}`
}
</script>
