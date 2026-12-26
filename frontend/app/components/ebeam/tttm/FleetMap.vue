<template>
  <section class="dashboard-surface flex min-h-0 min-w-0 flex-col rounded-[var(--sk-r-card)]">
    <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-(--sk-border-soft) px-4 py-2.5">
      <h2 class="flex items-center gap-1 sk-title">
        장비 그룹 배치도
        <SkInfoTip
          label="장비 그룹 배치도"
          :text="howToRead"
        />
      </h2>
      <slot />
    </header>

    <!-- Square by construction. Both axes share one domain (see `domain`), so
         the box has to be square too — on a wide box the same nm would be
         drawn longer horizontally than vertically and every distance on a map
         whose whole point is distance would be misread. -->
    <div
      v-if="map.points.length"
      ref="el"
      class="mx-auto aspect-square min-h-0 max-w-full flex-1"
    />
    <p
      v-else
      class="flex-1 px-4 py-3 sk-body"
    >
      배치할 수 있는 장비가 2대 미만이라 배치도를 그리지 않습니다.
    </p>

    <!-- Always visible, and bound to the SAME values the series use. -->
    <footer
      v-if="map.points.length || map.detached.length"
      class="flex min-h-[60px] flex-wrap content-start items-center gap-x-4 gap-y-1 px-4 pb-3 pt-1 sk-meta"
    >
      <template v-if="map.points.length">
        <span
          v-if="groupTools?.length"
          class="inline-flex items-center gap-1.5"
        >
          <span
            class="size-3 rounded-full"
            :style="{ backgroundColor: sk.series }"
          />추천 그룹
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span
            class="size-3 rounded-full border-2"
            :style="{ borderColor: outColor }"
          />{{ groupTools?.length ? '그룹에서 빠짐' : '비교 장비' }}
        </span>
        <span
          v-if="groupCentroid"
          class="inline-flex items-center gap-1.5"
        >
          <UIcon
            name="i-lucide-plus"
            class="size-4 text-(--sk-ink)"
          />그룹 중심
        </span>
        <!-- PCA: how much of the spread the two drawn axes carry — the honesty
           figure for a projection, the way stress is for MDS. -->
        <span
          v-if="pca"
          :style="{ color: explainedTone.color }"
        >PCA · PC1 {{ pct(pca.explained[0]) }} · PC2 {{ pct(pca.explained[1]) }}{{ explainedTone.text }}</span>
        <span
          v-else
          :style="{ color: stress.color }"
        >stress {{ map.stress.toFixed(3) }} · {{ stress.text }}</span>
      </template>
      <span v-if="map.detached.length">
        <b class="font-mono font-medium text-(--sk-ink)">{{ map.detached.map(labelFor).join(' · ') }}</b>
        {{ pca ? '측정하지 않은 파라미터가 있어 배치하지 않았습니다.' : '공통 측정이 없어 배치하지 않았습니다.' }}
      </span>
      <!-- The tooltip's reading, for a tool picked with the keyboard. -->
      <span
        v-if="pickedPoint"
        aria-live="polite"
      >
        <b class="font-mono font-medium text-(--sk-ink)">{{ labelFor(pickedPoint.eqp_id) }}</b>
        가장 가까운 장비 {{ unit(pickedPoint.nearest) }} · 평균 {{ unit(pickedPoint.score) }} (허용 {{ unit(allowed) }})
      </span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import type { EChartsOption, SeriesOption } from 'echarts'
import { nearestPoint } from '~/utils/chartNearest'
import { fleetMap } from '~/utils/fleetMap'
import type { PcaResult } from '~/utils/parameterPca'
import { mean } from '~/utils/stats'
import { SK_STATE } from '~/utils/chartPalette'
import { CHART_AXIS_LABEL } from '~/utils/chartType'
import type { PairReading } from '~/utils/tttmCells'
import { toolLabels } from '~/utils/toolLabels'
import { effectiveToleranceNm, resolveNominalCd } from '~/utils/tttmLimits'
import { placeLabel, type Rect } from '~/utils/labelPlacement'
import type { FleetToday, ToolRef } from '~/composables/useTttmApi'

const props = defineProps<{
  fleet: Pick<FleetToday, 'matrix' | 'median_cd_nm'>
  tools: ToolRef[]
  /** CD-relative; converted against THIS matrix's own CD below, not against nm. */
  toleranceIndex: number
  /**
   * The recommended group's members: a filled point, where every other tool is
   * a hollow one.
   *
   * This mixes two computations: the POSITIONS come from the parameter profile
   * (or one matrix) while MEMBERSHIP comes from the AND-fold across every
   * occupied cell. They can disagree, and a member can sit apart from its
   * group. Marking it PER POINT is what keeps that legible: a point states a
   * fact about one tool, where a region silently states one about whatever
   * falls inside it.
   */
  groupTools?: string[]
  /**
   * The blocking pair to annotate — which two tools produced the worst blocked
   * skew, and how large it was. Drawn as a solid connector.
   *
   * The reading itself, not a restatement of its fields: the same object the
   * exclusion card explains in words, so the two cannot describe different
   * pairs.
   */
  blockedPair?: PairReading | null
  /**
   * The tool selected on the map or in the group card. Drawn as an ink ring
   * plus a bold label, never a recolor: the color says in or out of the group.
   */
  pickedTool?: string | null
  /**
   * PCA placement over the picked parameters (utils/parameterPca). When
   * given, positions, `score` and `nearest` are in CD-relative index units;
   * when null the map falls back to classical MDS over `fleet.matrix` in nm.
   */
  pca?: PcaResult | null
}>()

const emit = defineEmits<{ 'update:pickedTool': [value: string | null] }>()

const el = ref<HTMLDivElement | null>(null)
const sk = useChartPalette()
// The card's own background, for the outline pass under the centroid marker —
// a stroke drawn straight onto a symbol is unreadable in either theme.
const { surface } = useEchartsTheme()

// Same point shape from either engine, so everything below (halo, link,
// domain, labels) is written once. Only the units differ — `unit` says which.
const map = computed(() =>
  props.pca
    ? { points: props.pca.points, detached: props.pca.detached, stress: 0 }
    : fleetMap(props.fleet.matrix)
)
const unit = (v: number) => (props.pca ? `CD 대비 ${v.toFixed(2)}×` : `${v.toFixed(3)} nm`)

const allowed = computed(() => (props.pca
  ? props.toleranceIndex
  : effectiveToleranceNm(props.toleranceIndex, resolveNominalCd(props.fleet.median_cd_nm).nm)))
// Out of the group, or no group to be out of: only the first is a finding.
const outColor = computed(() => (groupSet.value.size ? SK_STATE.bad : sk.value.muted))

const howToRead = computed(() => (props.pca
  ? '파라미터별 잔차가 비슷한 장비일수록 가까이 놓입니다. 그룹 소속은 거리가 아니라 모든 비교 셀의 장비쌍으로 정하므로, 가까워도 빠질 수 있습니다.'
  : '장비별 마지막 측정의 장비쌍 거리로 배치합니다. 파라미터 데이터가 없어 튜닝 목표는 계산하지 않습니다.')
+ ' 점을 누르면 튜닝 목표가 나오고, 휠로 확대하고 끌어서 옮깁니다.')

const pct = (fraction: number) => `${(fraction * 100).toFixed(0)}%`
// Two components carrying under half the spread is a picture to read with the
// pairwise matrix beside it — the same warning the stress ladder gives MDS.
const explainedTone = computed(() => {
  const carried = (props.pca?.explained[0] ?? 0) + (props.pca?.explained[1] ?? 0)
  if (carried >= 0.8) return { text: '', color: 'var(--sk-ink-subtle)' }
  if (carried >= 0.5) return { text: ' · 위치는 참고만', color: 'var(--sk-ink-muted)' }
  return { text: ' · 2축으로 부족 — 장비쌍 행렬을 보세요', color: 'var(--sk-bad-ink)' }
})
const labels = computed(() => toolLabels(props.tools))
const labelFor = (eqp: string) => labels.value.labelFor(eqp)

// Stress-1 reading, on the conventional Kruskal bands. Said out loud because a
// 2D map of non-Euclidean distances can be badly wrong while still looking
// tidy, and the reader has no other cue that it is. Text and tone come from one
// ladder so the wording and the color can never disagree about which band it is.
const stress = computed(() => {
  const s = map.value.stress
  if (s < 0.05) return { text: '거리 재현 우수', color: 'var(--sk-ink-subtle)' }
  if (s < 0.10) return { text: '양호', color: 'var(--sk-ink-subtle)' }
  if (s < 0.20) return { text: '보통 — 위치는 참고만', color: 'var(--sk-ink-muted)' }
  return { text: '나쁨 — 장비쌍 행렬을 보세요', color: 'var(--sk-bad-ink)' }
})

// One square domain shared by both axes. MDS distances are only readable if the
// two axes are on the SAME scale — letting ECharts fit each axis independently
// would stretch one direction and silently misstate every gap on the chart.
const domain = computed(() => {
  // Pool both coordinates: the output is a single square window containing
  // every point, so there is nothing to gain by tracking the axes separately.
  const all = map.value.points.flatMap(p => [p.x, p.y])
  if (!all.length) return { min: -1, max: 1 }
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const centre = (lo + hi) / 2
  const pad = ((hi - lo) / 2 || 0.1) * 1.2
  return { min: centre - pad, max: centre + pad }
})

// The datum tuple, named once. Spelling it inline at each formatter is how the
// meaning of `value[3]` gets lost.
type FleetValue = [x: number, y: number, score: number, nearest: number]
interface FleetDatum { name: string, value: FleetValue }

const pointAt = computed(() => new Map(map.value.points.map(p => [p.eqp_id, p])))

const pickedPoint = computed(() => pointAt.value.get(props.pickedTool ?? ''))

/** Fast membership lookup for the per-point mark below. */
const groupSet = computed(() => new Set(props.groupTools ?? []))

/**
 * The group's centre of gravity, in DATA space — and NOT a region.
 *
 * This used to also return a radius, and the map drew a circle of it around the
 * members. That circle was a lie by construction: its radius was the farthest
 * member's, so any NON-member closer to the centroid than that member fell
 * inside it and read as enclosed. On R3 / QC_DAILY_MATCH with three parameters
 * two of the three excluded tools (ECXDX382, HCDX131) sat inside the "13대"
 * ring, painted the same blue as the members, and nothing on the card said
 * otherwise.
 *
 * The error underneath it was a category one, not an arithmetic one. Positions
 * come from PCA over the parameter profile while MEMBERSHIP comes from the
 * AND-fold across every occupied cell — the two are allowed to disagree (the
 * caption says so), so membership is not a region in this space and no shape
 * drawn from the geometry can state it. It is a per-tool fact, so it is now
 * drawn per tool: filled or hollow, in `chartOption`.
 *
 * Members the map dropped (`map.detached` — a tool sharing no measurement with
 * anyone has no defined distance, so MDS cannot place it) do not move the
 * centroid.
 *
 * This is the INCLUSIVE centroid — every placed member, the picked one too.
 * The 튜닝 목표 card aims at the mean of the OTHER members (leave-one-out),
 * which is where this cross ends up once the picked tool gets there; the two
 * differ before the move by design, and the card says which centre it quotes.
 */
const groupCentroid = computed(() => {
  const members = (props.groupTools ?? [])
    .map(eqp => pointAt.value.get(eqp))
    .filter(p => p !== undefined)
  if (members.length === 0) return null

  return { cx: mean(members.map(p => p.x)), cy: mean(members.map(p => p.y)) }
})

/** The blocked pair as map coordinates, when both ends were placed. */
const blockedLink = computed(() => {
  const pair = props.blockedPair
  if (!pair) return null
  const a = pointAt.value.get(pair.a)
  const b = pointAt.value.get(pair.b)
  if (!a || !b) return null
  return { a, b, skewNm: pair.skewNm }
})

/**
 * What sits around the scatter: the group's centroid and the blocked-pair link.
 *
 * Both are `silent`, so they never intercept a hover meant for a point, and
 * both are omitted entirely when their inputs are absent — an empty group or an
 * unplaceable endpoint draws nothing rather than a degenerate marker at the
 * origin.
 *
 * There is deliberately NO enclosing shape for the group; see `groupCentroid`
 * for why one cannot be honest here.
 */
const backdrop = computed<SeriesOption[]>(() => {
  const out: SeriesOption[] = []
  const centroid = groupCentroid.value

  // The centre of gravity, as its own series ABOVE the scatter (z: 3) — a
  // tightly-matched group puts its centre exactly where the points are, and at
  // any lower z the marker is invisible under them.
  //
  // Drawn because the 튜닝 목표 table quotes this point as a coordinate: a
  // table that says "move to the group centre" is only readable if the reader
  // can see where that is. A crosshair rather than a filled symbol so it is
  // never mistaken for a tool, and each stroke is laid twice — once wide in
  // the card's own background colour, once narrow in ink — so it
  // stays legible over a symbol as well as over empty canvas.
  if (centroid) {
    out.push({
      type: 'custom',
      silent: true,
      z: 3,
      // One datum, one renderItem call. The shape is computed in PIXELS on
      // every render rather than baked once, which is what keeps it aligned
      // through the host ResizeObserver's re-layout.
      data: [[centroid.cx, centroid.cy]],
      renderItem: (_params: unknown, api: unknown) => {
        const { coord } = api as { coord: (d: number[]) => number[] }
        const centre = coord([centroid.cx, centroid.cy])
        const cx = centre[0] ?? 0
        const cy = centre[1] ?? 0
        const arm = 7
        const stroke = (wide: boolean) => [
          {
            type: 'line' as const,
            shape: { x1: cx - arm, y1: cy, x2: cx + arm, y2: cy },
            style: { stroke: wide ? surface.value.surface : sk.value.ink, lineWidth: wide ? 4 : 1.75 }
          },
          {
            type: 'line' as const,
            shape: { x1: cx, y1: cy - arm, x2: cx, y2: cy + arm },
            style: { stroke: wide ? surface.value.surface : sk.value.ink, lineWidth: wide ? 4 : 1.75 }
          }
        ]
        // No caption on the marker. It carried one, and a group tight enough
        // to be worth reading is exactly the case where its centre lands in
        // the middle of the cluster — where the text overlapped two eqp_id
        // labels. Those go through `labelLayout` and a custom series' children
        // cannot join that pass, so the collision had no fix at this altitude.
        // The captions under the chart and on the 튜닝 목표 card both name it.
        return { type: 'group', children: [...stroke(true), ...stroke(false)] }
      }
    })
  }

  const link = blockedLink.value
  if (link) {
    out.push({
      type: 'lines',
      coordinateSystem: 'cartesian2d',
      silent: true,
      z: 2,
      data: [{ coords: [[link.a.x, link.a.y], [link.b.x, link.b.y]] }],
      lineStyle: { color: SK_STATE.bad, width: 1.5, type: 'solid', opacity: 0.9 },
      label: {
        show: true,
        position: 'middle',
        formatter: `${link.skewNm.toFixed(3)} nm`,
        color: SK_STATE.bad,
        ...CHART_AXIS_LABEL
      }
    })
  }

  return out
})

const chartOption = computed<EChartsOption>(() => {
  const points = map.value.points
  const taken: Rect[] = []
  const seen = new Set<number>()
  const startOver = () => {
    taken.length = 0
    seen.clear()
  }
  // A factory, not one shared object: both axes must stay identical for the
  // square domain to mean anything, but handing ECharts the same reference
  // twice is asking for trouble in its option merge.
  const axis = () => ({
    type: 'value' as const,
    min: domain.value.min,
    max: domain.value.max,
    axisLabel: { show: false },
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: sk.value.muted, opacity: 0.25, type: 'solid' as const } }
  })

  return {
    // Every pick and every step of the tolerance rebuilds the option, and the
    // points would fly in again each time.
    animation: false,
    // Equal insets on all four sides, so the square box yields a square plot
    // area and the shared axis domain really is drawn at one scale.
    grid: { top: 20, right: 20, bottom: 20, left: 20 },
    // Wheel to zoom, drag to pan. One component per axis, and BOTH must be
    // present: ECharts applies one scale factor to every dataZoom a wheel event
    // reaches, so with the two axes on one shared domain (see `domain`) they
    // keep an equal span and the map stays square through any zoom. Zooming a
    // single axis would stretch the picture and silently misstate every
    // distance on a chart whose entire content is distance.
    //
    // `filterMode: 'none'` is load-bearing, not a default worth changing: the
    // default filters data outside the window OUT of the series, which would
    // take the centroid marker and the blocked-pair connector off the chart as
    // soon as their coordinates left the view. Nothing is dropped, only clipped.
    //
    // No reset control, because scrolling back out is one: ECharts clamps the
    // window at the full 0–100%, so a wheel-out always lands on the whole map.
    dataZoom: [
      { type: 'inside', xAxisIndex: 0, filterMode: 'none' },
      { type: 'inside', yAxisIndex: 0, filterMode: 'none' }
    ],
    tooltip: {
      trigger: 'item',
      formatter: (p: unknown) => {
        const { name, value } = (p as { data: FleetDatum }).data
        return `${labelFor(name)}<br/>가장 가까운 장비 ${unit(value[3])} (허용 ${unit(allowed.value)})`
          + `<br/>평균 거리 ${unit(value[2])}`
      }
    },
    xAxis: axis(),
    yAxis: axis(),
    series: [...backdrop.value, {
      type: 'scatter',
      data: points.map(p => ({
        name: p.eqp_id,
        value: [p.x, p.y, p.score, p.nearest],
        // One fact per mark: filled = in the recommended group, hollow = out.
        // It used to be two (fill = has SOME partner inside the tolerance,
        // outline = membership), and a blue point outside the group read as in.
        itemStyle: {
          ...(groupSet.value.has(p.eqp_id)
            ? { color: sk.value.series, borderColor: surface.value.surface, borderWidth: 1 }
            : { color: surface.value.surface, borderColor: outColor.value, borderWidth: 2.5 }),
          ...(p.eqp_id === props.pickedTool
            ? { borderColor: sk.value.ink, borderWidth: 3 }
            : {})
        },
        ...(p.eqp_id === props.pickedTool
          ? { symbolSize: 20, label: { fontWeight: 700 as const } }
          : {})
      })),
      symbolSize: 15,
      label: {
        show: true,
        position: 'right',
        distance: 6,
        formatter: (p: unknown) => labelFor((p as { data: FleetDatum }).data.name),
        color: sk.value.ink,
        // From `chartType`, not hand-written. DESIGN.md §The row-card tier:
        // ECharts paints to a canvas where the sk-* classes cannot reach, so
        // `utils/chartType.ts` restates the floor for that one context and
        // "every chart on these screens reads from it". These labels are
        // eqp_ids — data values — and were sitting at 11px, under the floor.
        ...CHART_AXIS_LABEL
      },
      // A tightly-matched group is a tight cluster by construction, so its
      // labels collide exactly where the map is most worth reading. Each takes
      // the nearest free spot, with a line back to its point.
      labelLayout: (p) => {
        // ECharts asks once per visible point, all in one go, and does not say
        // when a new round starts. A zoomed-out point is not asked about, so no
        // particular index marks it: a repeat does, or the next task.
        if (seen.has(p.dataIndex!)) startOver()
        if (!seen.size) queueMicrotask(startOver)
        seen.add(p.dataIndex!)
        return placeLabel(p.rect, p.labelRect, taken, el.value?.clientWidth)
      },
      labelLine: { show: true, length2: 4, lineStyle: { color: sk.value.muted } }
    }]
  }
})

const clickable = computed(() => map.value.points.map(p => ({ x: p.x, y: p.y, item: p.eqp_id })))
useEchart(el, chartOption, {
  exportName: 'tttm-fleet-map',
  onGridClick: (detail) => {
    const tool = nearestPoint(clickable.value, detail, { maxDistancePx: 18 })
    emit('update:pickedTool', tool === props.pickedTool ? null : tool)
  }
})
</script>
