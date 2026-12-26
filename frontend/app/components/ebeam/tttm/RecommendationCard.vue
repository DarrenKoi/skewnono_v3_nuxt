<template>
  <section class="dashboard-surface rounded-[var(--sk-r-card)] px-5 py-4">
    <div
      v-if="primary"
      class="flex items-baseline gap-x-3"
    >
      <h2 class="text-[38px] font-bold leading-none tracking-[-0.02em] tabular-nums text-(--sk-ink)">
        {{ primary.n }}대
      </h2>
      <span class="sk-body">모든 비교 셀에서 서로 허용 오차 안에 맞는 장비입니다.</span>
    </div>
    <template v-else>
      <h2 class="text-lg font-bold text-(--sk-ink)">
        서로 맞는 장비 그룹이 없습니다.
      </h2>
      <p class="mt-1 sk-body">
        허용 오차를 넓히거나 비교할 장비를 바꾸면 그룹이 나올 수 있습니다.
      </p>
    </template>

    <!-- Every compared tool is a button here, in or out: the map takes a mouse
         only, so this is how the keyboard picks one. The dot is the map's mark. -->
    <div
      v-for="row in chipRows"
      :key="row.label"
      class="mt-3 flex items-start gap-3"
    >
      <span class="flex h-7 w-14 shrink-0 items-center sk-label">{{ row.label }}</span>
      <div
        role="group"
        :aria-label="row.label"
        class="flex min-w-0 flex-wrap gap-1.5"
      >
        <SkChip
          v-for="eqp in row.tools"
          :key="eqp"
          size="sm"
          tone="ink"
          :active="eqp === pickedTool"
          @click="emit('update:pickedTool', eqp === pickedTool ? null : eqp)"
        >
          <span class="inline-flex items-center gap-1.5 font-mono">
            <span
              class="size-2 rounded-full"
              :style="row.mark"
            />
            {{ labelFor(eqp) }}
          </span>
        </SkChip>
      </div>
    </div>

    <!-- Why it is out, in the units the decision was made in. The blocking pair
         is against a GROUP MEMBER, never this tool's worst pair overall — see
         excludedTools() in utils/tttmCells.

         Three cases, and they must not be collapsed. A tool can be out WITHOUT
         exceeding anything: N배화 needs a measured, in-tolerance pair with EVERY
         member, so one missing pair drops it while every pair it does have
         passes. Printing "초과" there asserts a violation the data does not show. -->
    <p
      v-if="subject"
      class="mt-3 rounded-[var(--sk-r-chip)] bg-(--sk-bad-tint) px-3 py-2 sk-body leading-relaxed"
    >
      <b class="font-mono text-(--sk-ink)">{{ labelFor(subject.eqp_id) }}</b>
      <template v-if="subject.blocker && subject.cell">
        — {{ cellLabel(subject.cell) }} 셀에서 {{ labelFor(subject.blocker.b) }} 와
        <b
          class="font-mono"
          :class="subject.exceeds ? 'text-(--sk-bad-ink)' : 'text-(--sk-ink)'"
        >{{ subject.blocker.skewNm.toFixed(3) }} nm</b>
        <template v-if="subject.exceeds">
          차이로 허용 오차 {{ subject.thresholdNm.toFixed(3) }} nm를 넘습니다.
        </template>
        <template v-else>
          차이로 허용 오차 안이지만, 일부 장비와 공통 측정이 없습니다.
        </template>
      </template>
      <template v-else>
        — 그룹과 공통 측정이 없어 비교할 수 없습니다.
      </template>
      <template v-if="deviation !== undefined">
        기간 잔차 {{ formatSignedNm(deviation) }} nm는 PM/BM 한계 ±{{ actionLimit.toFixed(3) }} nm
        {{ Math.abs(deviation) > actionLimit ? '밖입니다.' : '안입니다.' }}
      </template>
      <span
        v-if="epoch"
        class="block sk-field-label"
      >최근 이벤트 {{ epoch.date }} · {{ epoch.label }}</span>
    </p>

    <dl
      v-if="primary"
      class="mt-3.5 flex flex-wrap gap-x-7 gap-y-2 border-t border-(--sk-border-soft) pt-3"
    >
      <div>
        <dt class="sk-field-label">
          가장 먼 장비쌍
        </dt>
        <!-- Index first, nm second: the index is what ordered these groups. -->
        <dd class="font-mono sk-value-num">
          CD 대비 {{ primary.weakestPairIndex.toFixed(2) }}× · {{ primary.weakestPairSkew.toFixed(3) }} nm
        </dd>
      </div>
      <div>
        <dt class="sk-field-label">
          신뢰도
        </dt>
        <dd
          class="sk-value"
          :class="{ High: 'text-(--sk-ok-ink)', Low: 'text-(--sk-bad-ink)' }[primary.confidence as string] ?? 'text-(--sk-warn-ink)'"
        >
          {{ primary.confidence }}<template v-if="primary.tier === 'predicted'">
            · 예측값 포함
          </template>
        </dd>
      </div>
      <div class="min-w-0 flex-1">
        <dt class="sk-field-label">
          다른 후보
        </dt>
        <dd class="sk-value">
          <template v-if="others.length">
            {{ otherSummary }}
            <EbeamTttmCaptionMore label="목록">
              <span
                v-for="(g, i) in others"
                :key="i"
                class="block"
              >N={{ g.n }} · {{ g.tools.map(labelFor).join(' · ') }}</span>
            </EbeamTttmCaptionMore>
          </template>
          <template v-else>
            없음
          </template>
        </dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import { cellLabel, type ExcludedTool } from '~/utils/tttmCells'
import { formatSignedNm } from '~/utils/tttmLimits'
import { toolLabels } from '~/utils/toolLabels'
import type { NbaGroup } from '~/utils/tttmGrouping'
import type { EpochMarker, ToolRef } from '~/composables/useTttmApi'

const props = defineProps<{
  primary: NbaGroup | null
  others: NbaGroup[]
  /** Worst first — see excludedTools() in utils/tttmCells. */
  excluded: ExcludedTool[]
  /** The excluded tool to explain: the picked one, or the worst. */
  subject: ExcludedTool | null
  pickedTool: string | null
  tools: ToolRef[]
  /** Re-based consensus deviation for the current selection, by eqp_id. */
  deviations: Record<string, number>
  /** PM/BM limit in nm for the CD behind today's fleet numbers. */
  actionLimit: number
  markers: EpochMarker[]
}>()

const emit = defineEmits<{ 'update:pickedTool': [value: string | null] }>()

const sk = useChartPalette()
const labels = computed(() => toolLabels(props.tools))
const labelFor = (eqp: string) => labels.value.labelFor(eqp)

const chipRows = computed(() => (props.primary
  ? [
      { label: '추천 그룹', tools: props.primary.tools, mark: { background: sk.value.series } },
      { label: '빠진 장비', tools: props.excluded.map(t => t.eqp_id), mark: { border: '2px solid var(--sk-bad)' } }
    ]
  : [{ label: '비교 장비', tools: props.tools.map(t => t.eqp_id), mark: { border: '2px solid var(--sk-ink-subtle)' } }]
).filter(row => row.tools.length))

const deviation = computed(() => props.deviations[props.subject?.eqp_id ?? ''])

// The most recent epoch event for this tool. A PM that reset the MDC epoch is
// usually the answer to "why is it suddenly out".
const epoch = computed(() => props.markers
  .filter(m => m.eqp_id === props.subject?.eqp_id)
  .sort((a, b) => b.date.localeCompare(a.date))[0])

// "N=3 그룹 2개" rather than every runner-up spelled out: a fleet of ten answers
// with a dozen maximal cliques. The names are one disclosure away.
const otherSummary = computed(() => {
  const counts = new Map<number, number>()
  for (const g of props.others) counts.set(g.n, (counts.get(g.n) ?? 0) + 1)
  return [...counts.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([n, many]) => `N=${n} 그룹 ${many}개`)
    .join(' · ')
})
</script>
