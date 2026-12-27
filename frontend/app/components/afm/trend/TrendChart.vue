<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <AfmTrendAnswer
      :text="answer"
      :note="tipNote"
    >
      <SkSegmentedToggle
        v-model="mode"
        :items="MODES"
        label="그림"
      />
      <USelect
        v-if="mode === 'line'"
        v-model="band"
        :items="BANDS"
        size="xs"
        class="w-36"
        aria-label="막대"
        :disabled="stat !== 'MEAN'"
      />
      <UCheckbox
        v-model="showLimits"
        label="기준 범위"
        size="sm"
      />
      <SkSegmentedToggle
        :model-value="seq ? 'seq' : 'time'"
        :items="axes"
        label="가로축"
        @update:model-value="axis = $event"
      />
    </AfmTrendAnswer>
    <div class="min-h-0 flex-1 overflow-y-auto px-3 pt-2">
      <div
        ref="chartEl"
        class="h-full min-h-[600px] w-full"
      />
    </div>
    <p class="flex shrink-0 flex-wrap gap-x-3.5 gap-y-0.5 px-4 pb-2.5 pt-1 sk-meta">
      <template v-if="recipes.length > 1">
        <span
          v-for="(recipe, i) in recipes"
          :key="recipe"
        ><span :style="{ color: recipeColor(i) }">●</span> {{ recipe }}</span>
      </template>
      <span v-if="limitsApply"><span :style="{ color: OUT }">●</span> {{ bandName }} 밖</span>
      <span class="text-(--sk-ink)">◎ 고른 측정</span>
      <span v-if="valueNote">{{ valueNote }}</span>
      <span v-if="limitsApply">┄ {{ bandName }} = μ ± 3σ (σ = {{ mode === 'box' ? 'MEAN' : stat }}들의 MAD 기반 강건 표준편차)</span>
      <span v-if="pinnedCount">기준 {{ pinnedCount }}건 고정 · 기준 측정은 판정하지 않음</span>
      <span
        v-for="recipe in shortRecipes"
        :key="`short-${recipe}`"
        class="text-(--sk-warn-ink)"
      >{{ recipes.length > 1 ? `${recipe} · ` : '' }}{{ pinnedCount ? '기준 표본 부족 (기준 값 2건 이상부터)' : '값이 1건이라 기준 범위를 내지 않음' }}</span>
      <span
        v-if="unknownTimes"
        class="text-(--sk-warn-ink)"
      >시각을 읽지 못한 {{ unknownTimes }}건은 실제 시간 축에 그리지 않음</span>
      <span>세로선 = 앞 측정과 팁이 다른 지점 (ID·카세트·포트·슬롯 변화, 또는 Mileage 감소 + Pick Up 갱신)</span>
      <span>아래 다섯 줄은 측정 전체의 기록이라 블록·항목과 무관합니다 · {{ groupNote }}</span>
    </p>
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption, SeriesOption } from 'echarts'
import type { HealthPoint, RecipeCentre, TrendRow, TrendStat } from '~/utils/afmTrend'
import { SK_SCALE, SK_STATE } from '~/utils/chartPalette'
import { mean } from '~/utils/stats'

const props = defineProps<{
  rows: TrendRow[]
  // One per row, in the same order.
  health: HealthPoint[]
  recipes: string[]
  centres: Map<string, RecipeCentre>
  column: string
  stat: TrendStat
  selected: string | null
  exportName: string
}>()
const emit = defineEmits<{ select: [key: string] }>()
const showLimits = defineModel<boolean>('showLimits', { required: true })

const MODES = [{ value: 'line', label: '추세' }, { value: 'box', label: '박스플롯' }]
const BANDS = [{ value: 'minmax', label: '막대 MIN–MAX' }, { value: 'sigma', label: '막대 ± 1 STDEV' }, { value: 'none', label: '막대 없음' }]
// The page mounts one tab at a time, so what is set here outlives the component.
const mode = useState<string>('afm-trend:mode', () => 'line')
const band = useState<string>('afm-trend:band', () => 'minmax')
const axis = useState<string>('afm-trend:axis', () => 'seq')

// Terracotta marks a value outside its recipe's limits, in both themes.
const OUT = SK_SCALE[4]
const sk = useChartPalette()
const { palette, surface } = useEchartsTheme()
// Palette index 1 is skipped: most themes make it the warm accent, which would
// read as "outside the limits".
const recipeColor = (i: number) => i === 0 ? sk.value.series : palette.value[(i + 1) % palette.value.length] ?? sk.value.series

const pinnedCount = computed(() => props.rows.filter(row => row.role === 'baseline').length)
const bandName = computed(() => trendBandName(pinnedCount.value > 0))
const shortRecipes = computed(() => props.recipes.filter((r) => {
  const centre = props.centres.get(r)
  return centre && !centre.limits && (centre.reason || centre.n > 0)
}))
// A box plot is a picture of point values in nm, so its limits are the MEANs'.
const limitsApply = computed(() => showLimits.value && (mode.value === 'line' || props.stat === 'MEAN'))

const answer = computed(() => mode.value === 'box' && props.stat !== 'MEAN'
  ? '포인트 값의 분포입니다. 기준 범위는 통계 = MEAN 에서만 판정합니다'
  : trendAnswer(props.rows, props.centres, showLimits.value))

const tipNote = computed(() => {
  const named = props.health.filter(h => h.tip !== null)
  if (!named.length) return '측정 정보에 팁이 기록되지 않았습니다'
  // The office stores 'NaN' for a width the measurement did not record.
  const noWidth = named.filter(h => h.tipWidth === null).length
  return `팁 ${new Set(named.map(h => h.tip)).size}개, 달라진 지점 ${tipRuns(props.health).length - 1}곳${noWidth ? ` · 폭 기록 없음 ${noWidth}건` : ''} · 원인을 뜻하지 않습니다`
})

const groupNote = computed(() => {
  const approaches = props.health.flatMap(h => h.approach ?? [])
  const open = props.health.reduce((sum, h) => sum + h.notCompleted, 0)
  return `그룹 전체 Approach 평균 ${approaches.length ? fmt2(mean(approaches)) : '–'}회, FAILED + STOPPED ${open}행`
})

const valueNote = computed(() => {
  if (mode.value === 'box') {
    const lacking = props.rows.filter(row => row.value !== null && !row.stats?.box).length
    return `상자 = Q1–Q3 · 수염 = MIN–MAX · 상자는 포인트별 행에서 계산 · ◆ = MEAN (Summary 가 있으면 그 값)${lacking ? ` · 포인트 행이 없는 ${lacking}건 제외` : ''}${props.stat === 'MEAN' ? '' : ' · 기준 범위는 통계 = MEAN 에서만'}`
  }
  if (props.stat !== 'MEAN') return '막대는 통계 = MEAN 에서만 그립니다'
  return band.value === 'none' ? '' : `막대 = ${band.value === 'minmax' ? 'MIN–MAX' : 'MEAN ± 1 STDEV'}`
})

// ---- where each measurement stands on the shared x axis
// A time nobody could read has no place on a time axis; with none at all, only
// the order is left to draw.
const unknownTimes = computed(() => seq.value ? 0 : props.rows.length - timed.value)
const timed = computed(() => props.rows.filter(row => Number.isFinite(row.entry.time)).length)
const axes = computed(() => [
  { value: 'seq', label: '측정 순서' },
  { value: 'time', label: '실제 시간', disabled: !timed.value, disabledReason: '시각을 읽은 측정이 없습니다' }
])
const seq = computed(() => axis.value === 'seq' || !timed.value)
const xs = computed(() => props.rows.map((row, i) => seq.value ? i : row.entry.time))
// Unread times stand last (prepareEntries), so what is drawn is the head of the list.
const runs = computed(() => tipRuns(props.health.slice(0, props.rows.length - unknownTimes.value)))
const between = (i: number) => (xs.value[i]! + xs.value[i - 1]!) / 2
// The measurements nearest an x: several, where they share one time.
const nearest = (x: number): number[] => {
  const gaps = xs.value.map(at => Number.isFinite(at) ? Math.abs(at - x) : Infinity)
  const least = Math.min(...gaps)
  return Number.isFinite(least) ? gaps.flatMap((gap, i) => gap === least ? [i] : []) : []
}
const selectedIndex = computed(() => props.rows.findIndex(row => row.entry.key === props.selected))

// ---- the lanes, top to bottom, sharing that axis
type LaneId = 'value' | 'sd' | 'tip' | 'width' | 'mileage' | 'approach' | 'open'
interface Lane {
  id: LaneId
  name: string
  // Relative height.
  h: number
  of: (i: number) => number | null
  fmt: (value: number) => string
  // Breaks where the tip changes: the counter and the width belong to one tip.
  perTip?: boolean
  bar?: boolean
  zero?: boolean
}
const LANES: Lane[] = [
  { id: 'value', name: '', h: 250, of: i => props.rows[i]!.value, fmt: fmt2 },
  { id: 'sd', name: '측정 내 σ (nm)', h: 70, of: i => props.rows[i]!.stats?.STDEV ?? null, fmt: fmt2, zero: true },
  { id: 'tip', name: '팁', h: 30, of: () => null, fmt: String },
  { id: 'width', name: 'Tip Width', h: 66, of: i => props.health[i]!.tipWidth, fmt: v => v.toFixed(1), perTip: true },
  { id: 'mileage', name: 'Mileage 평균', h: 66, of: i => props.health[i]!.mileage, fmt: v => Math.round(v).toLocaleString(), perTip: true, zero: true },
  { id: 'approach', name: 'Approach Count 평균', h: 66, of: i => props.health[i]!.approach, fmt: fmt2 },
  { id: 'open', name: 'FAILED + STOPPED 행', h: 54, of: i => props.health[i]!.notCompleted, fmt: String, bar: true, zero: true }
]
const GAP = 14
// Room under the last lane for two lines of labels and the zoom slider.
const FOOT = 78
const TOTAL = 8 + LANES.reduce((sum, lane) => sum + lane.h + GAP, 0) + FOOT
const pct = (px: number) => `${(px / TOTAL * 100).toFixed(2)}%`
const LANE_TOPS = LANES.reduce<number[]>((tops, lane, i) => [...tops, i ? tops[i - 1]! + LANES[i - 1]!.h + GAP : 8], [])
const LEFT = 196

const limitsOf = (recipe: string) => limitsApply.value ? props.centres.get(recipe)?.limits ?? null : null

const tooltipAt = (i: number) => {
  const row = props.rows[i]
  if (!row) return ''
  const { entry } = row
  const h = props.health[i]!
  const limits = limitsOf(entry.recipe)
  const b = row.stats?.box
  return [
    `<b>${escapeHtml(entry.lot)}·${escapeHtml(entry.slot)}</b> ${shortTime(entry.time)}`,
    ...(props.recipes.length > 1 ? [escapeHtml(entry.recipe)] : []),
    row.stats
      ? `${props.stat} ${fmt2(row.value)} nm · μ 와의 차 ${row.delta === null ? '–' : formatSignedNm(row.delta, 2)}`
      : escapeHtml(row.reason),
    ...(limits ? [`${bandName.value} ${fmt2(limits.lcl)} ~ ${fmt2(limits.ucl)}`] : []),
    ...(mode.value === 'box' && b ? [`MIN ${fmt2(b.min)} · Q1 ${fmt2(b.q1)} · 중앙값 ${fmt2(b.median)} · Q3 ${fmt2(b.q3)} · MAX ${fmt2(b.max)}`] : []),
    `팁 ${escapeHtml(h.tip ?? '기록 없음')}`,
    ...LANES.slice(3).map(lane => `${lane.name} ${lane.of(i) === null ? '–' : lane.fmt(lane.of(i)!)}`)
  ].join('<br/>')
}

// The pick is a ring, so it never paints over what the colour says.
const pointStyle = (i: number, color: string) => i === selectedIndex.value
  ? { color, borderColor: sk.value.ink, borderWidth: 3 }
  : { color, borderColor: surface.value.surface, borderWidth: 1.5 }

const valueSeries = (): SeriesOption[] => {
  const boxed = mode.value === 'box'
  return props.recipes.flatMap((recipe, r): SeriesOption[] => {
    const color = recipeColor(r)
    const own = props.rows.flatMap((row, i) => row.entry.recipe === recipe && (boxed ? row.stats?.box : row.value !== null) ? [i] : [])
    if (!own.length) return []
    const limits = limitsOf(recipe)
    const markLine = limits
      ? {
          symbol: 'none' as const,
          silent: true,
          label: { ...CHART_LEGEND_LABEL, position: 'insideEndTop' as const, formatter: (p: { name: string, value: unknown }) => `${props.recipes.length > 1 ? `${recipe} ` : ''}${p.name} ${Number(p.value).toFixed(2)}` },
          data: [
            { name: 'μ', yAxis: limits.mu, lineStyle: { color: sk.value.muted, width: 1.5, type: 'solid' as const } },
            { name: 'μ+3σ', yAxis: limits.ucl, lineStyle: { color: OUT, type: 'dashed' as const } },
            { name: 'μ−3σ', yAxis: limits.lcl, lineStyle: { color: OUT, type: 'dashed' as const } }
          ]
        }
      : undefined
    const outside = (i: number) => limitsApply.value && props.rows[i]!.out
    if (boxed) {
      return [{
        type: 'boxplot',
        boxWidth: [10, 26],
        silent: true,
        data: own.map((i) => {
          const b = props.rows[i]!.stats!.box!
          const on = i === selectedIndex.value
          return {
            value: [xs.value[i]!, b.min, b.q1, b.median, b.q3, b.max],
            itemStyle: { color: surface.value.surface, borderColor: outside(i) ? OUT : on ? sk.value.ink : color, borderWidth: on ? 2 : 1.2 }
          }
        }),
        markLine
      }, {
        type: 'scatter',
        symbol: 'diamond',
        symbolSize: 8,
        silent: true,
        z: 5,
        itemStyle: { color: sk.value.ink },
        data: own.flatMap(i => props.rows[i]!.stats!.MEAN === null ? [] : [[xs.value[i]!, props.rows[i]!.stats!.MEAN!]])
      }] as SeriesOption[]
    }
    const spans = props.stat !== 'MEAN' || band.value === 'none'
      ? []
      : own.flatMap((i) => {
          const s = props.rows[i]!.stats!
          const [lo, hi] = band.value === 'minmax'
            ? [s.MIN, s.MAX]
            : s.STDEV === null ? [null, null] : [s.MEAN! - s.STDEV, s.MEAN! + s.STDEV]
          return lo === null || hi === null ? [] : [[xs.value[i]!, lo, hi]]
        })
    return [
      ...(spans.length
        ? [{
            type: 'custom',
            silent: true,
            z: 1,
            encode: { x: 0, y: [1, 2] },
            data: spans,
            renderItem: (_: unknown, api: { value: (d: number) => number, coord: (v: number[]) => number[] }) => {
              const [x, bottom] = api.coord([api.value(0), api.value(1)]) as [number, number]
              const top = api.coord([api.value(0), api.value(2)])[1]!
              return { type: 'line', shape: { x1: x, y1: bottom, x2: x, y2: top }, style: { stroke: SK_SCALE[1], lineWidth: 8, lineCap: 'round', opacity: 0.45 } }
            }
          } as unknown as SeriesOption]
        : []),
      {
        type: 'line',
        symbol: 'circle',
        z: 5,
        silent: true,
        lineStyle: { color, width: 2 },
        data: own.map(i => ({
          value: [xs.value[i]!, props.rows[i]!.value!],
          symbolSize: i === selectedIndex.value ? 13 : 9,
          itemStyle: pointStyle(i, outside(i) ? OUT : color)
        })),
        markLine
      } as SeriesOption
    ]
  })
}

const laneSeries = (lane: Lane, g: number): SeriesOption[] => {
  const at = { xAxisIndex: g, yAxisIndex: g, silent: true }
  const marks = [
    ...(selectedIndex.value < 0 ? [] : [{ xAxis: xs.value[selectedIndex.value]!, lineStyle: { color: sk.value.ink, width: 26, opacity: 0.07, type: 'solid' as const } }]),
    ...runs.value.slice(1).map(run => ({ xAxis: between(run.from), lineStyle: { color: sk.value.muted, width: 1.5, type: 'solid' as const } }))
  ]
  // One empty series per lane carries the lines every lane shares.
  const rules: SeriesOption = { ...at, type: 'line', data: [], markLine: { symbol: 'none', silent: true, animation: false, label: { show: false }, data: marks } }
  if (lane.id === 'value') return [rules, ...valueSeries().map(series => ({ ...series, xAxisIndex: g, yAxisIndex: g }) as SeriesOption)]
  if (lane.id === 'tip') {
    return [rules, {
      ...at,
      type: 'custom',
      encode: { x: [0, 1], y: 2 },
      data: runs.value.map(run => [
        run.from ? between(run.from) : xRange.value[0],
        run === runs.value.at(-1) ? xRange.value[1] : between(run.to + 1),
        0.5
      ]),
      renderItem: (params: { dataIndex: number, coordSys: { x: number, y: number, width: number, height: number } }, api: { value: (d: number) => number, coord: (v: number[]) => number[] }) => {
        const { x: left, y, width, height } = params.coordSys
        const from = Math.max(left, api.coord([api.value(0), 0])[0]!) + 2
        const to = Math.min(left + width, api.coord([api.value(1), 0])[0]!) - 2
        if (to - from < 4) return
        const tip = runs.value[params.dataIndex]?.tip ?? '기록 없음'
        return {
          type: 'rect',
          shape: { x: from, y, width: to - from, height, r: 6 },
          style: { fill: sk.value.sand, stroke: sk.value.muted, lineWidth: 0.6 },
          textConfig: { position: 'inside' },
          textContent: { style: { ...CHART_AXIS_LABEL, text: tip, fill: sk.value.ink, width: to - from - 12, overflow: 'truncate' } }
        }
      }
    } as unknown as SeriesOption]
  }
  const color = (i: number) => recipeColor(lane.id === 'sd' ? props.recipes.indexOf(props.rows[i]!.entry.recipe) : 0)
  const pointsOf = (indexes: number[]) => indexes.map(i => ({ value: [xs.value[i]!, lane.of(i)], symbolSize: i === selectedIndex.value ? 9 : 6, itemStyle: pointStyle(i, color(i)) }))
  if (lane.bar) {
    return [rules, {
      ...at,
      type: 'bar',
      barWidth: 14,
      // A zero draws no bar and prints no number: only what happened is said.
      label: { show: true, position: 'top', distance: 1, ...CHART_AXIS_LABEL, formatter: (p: unknown) => (p as { value: number[] }).value[1] ? String((p as { value: number[] }).value[1]) : '' },
      itemStyle: { color: SK_STATE.bad, borderRadius: [3, 3, 0, 0] },
      data: props.rows.map((_, i) => [xs.value[i]!, lane.of(i) ?? 0])
    } as SeriesOption]
  }
  const all = props.rows.map((_, i) => i)
  const groups = lane.perTip
    ? runs.value.map(run => all.slice(run.from, run.to + 1))
    : lane.id === 'sd'
      ? props.recipes.map(recipe => all.filter(i => props.rows[i]!.entry.recipe === recipe))
      : [all]
  return [rules, ...groups.filter(group => group.length).map(group => ({
    ...at, type: 'line', symbol: 'circle', connectNulls: false, lineStyle: { color: color(group[0]!), width: 1.6 }, data: pointsOf(group)
  }) as SeriesOption)]
}

const xRange = computed<[number, number]>(() => {
  const known = xs.value.filter(Number.isFinite)
  const [from, to] = [Math.min(...known), Math.max(...known)]
  if (seq.value) return [-0.5, props.rows.length - 0.5]
  const pad = (to - from) * 0.02 || 3_600_000
  return [from - pad, to + pad]
})

// The value axis stretches to the drawn limits: ECharts sizes it from the series
// alone, so a μ−3σ below every value would sit off the chart. A fixed bound is
// printed as its first tick, so it is rounded to half a decade.
const valueAxis = computed(() => {
  const drawn = props.recipes.flatMap(recipe => limitsOf(recipe) ?? [])
  if (!drawn.length) return {}
  const bounds = (v: { min: number, max: number }) => {
    const lo = Math.min(v.min, ...drawn.map(l => l.lcl))
    const hi = Math.max(v.max, ...drawn.map(l => l.ucl))
    const step = 10 ** Math.floor(Math.log10(hi - lo || 1)) / 2
    return [+(Math.floor(lo / step) * step).toFixed(6), +(Math.ceil(hi / step) * step).toFixed(6)] as const
  }
  return { min: (v: { min: number, max: number }) => bounds(v)[0], max: (v: { min: number, max: number }) => bounds(v)[1] }
})

const option = computed<EChartsOption>(() => {
  const all = LANES.map((_, g) => g)
  const chosen = selectedIndex.value
  return {
    // Every pick rebuilds the chart, and nothing in it moves.
    animation: false,
    // The lane names are chart titles, so a saved picture says what each lane is.
    title: LANES.map((lane, g) => {
      const value = chosen < 0 ? null : lane.of(chosen)
      return {
        left: 0,
        top: pct(LANE_TOPS[g]! - 2),
        padding: 0,
        itemGap: 3,
        text: lane.id === 'value' ? `${columnLabel(props.column)}\n${mode.value === 'box' ? '포인트 값의 분포' : props.stat} (nm)` : lane.name,
        subtext: lane.id === 'tip' ? '' : `{v|${value === null ? '–' : lane.fmt(value)}}`,
        textStyle: { ...CHART_LEGEND_LABEL, color: sk.value.ink, fontWeight: 600, lineHeight: 16 },
        subtextStyle: { rich: { v: { ...CHART_AXIS_LABEL, color: sk.value.ink, fontSize: lane.id === 'value' ? 20 : 14, fontWeight: 600 } } }
      }
    }),
    grid: LANES.map((lane, g) => ({ left: LEFT, right: 16, top: pct(LANE_TOPS[g]!), height: pct(lane.h) })),
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'line', snap: true, label: { show: false } },
      formatter: (params: unknown) => {
        const list = (Array.isArray(params) ? params : [params]) as { axisValue?: number | string }[]
        return nearest(Number(list[0]?.axisValue)).map(tooltipAt).join('<hr style="margin:6px 0;opacity:.3">')
      }
    },
    xAxis: LANES.map((_, g) => {
      const last = g === LANES.length - 1
      return {
        gridIndex: g,
        type: seq.value ? 'value' as const : 'time' as const,
        min: xRange.value[0],
        max: xRange.value[1],
        // Or the lane with bars gives them room at both ends and leaves the shared x.
        containShape: false,
        axisTick: { show: false },
        axisLine: { show: last, onZero: false, lineStyle: { color: sk.value.muted } },
        splitLine: { show: false },
        axisLabel: {
          show: last,
          ...CHART_AXIS_LABEL,
          hideOverlap: true,
          ...(seq.value
            ? {
                // One label per measurement: ticks of a value axis need not fall on them.
                customValues: props.rows.map((_, i) => i),
                lineHeight: 15,
                formatter: (value: number) => {
                  const entry = Number.isInteger(value) ? props.rows[value]?.entry : undefined
                  return entry ? `${entry.lot}\n${shortTime(entry.time).slice(0, 5)}` : ''
                }
              }
            : { formatter: '{MM}/{dd} {HH}:{mm}' })
        }
      }
    }) as EChartsOption['xAxis'],
    yAxis: LANES.map((lane, g) => ({
      gridIndex: g,
      type: 'value' as const,
      show: lane.id !== 'tip',
      splitNumber: lane.id === 'value' ? 5 : 2,
      axisLine: { show: false },
      axisTick: { show: false },
      ...(lane.id === 'tip' ? { min: 0, max: 1 } : {}),
      ...(lane.zero ? { min: 0 } : { scale: true }),
      ...(lane.bar ? { minInterval: 1 } : {}),
      ...(lane.id === 'value' ? valueAxis.value : {}),
      // The end labels stay inside their lane, clear of the next one's.
      axisLabel: { ...CHART_AXIS_LABEL, hideOverlap: true, verticalAlignMinLabel: 'bottom' as const, verticalAlignMaxLabel: 'top' as const, ...(lane.id === 'mileage' ? { formatter: (v: number) => v >= 10_000 ? `${v / 1000}k` : String(v) } : {}) }
    })),
    // Weak: a tip's bar stays while any part of it is in the window.
    dataZoom: [{ type: 'inside', xAxisIndex: all, filterMode: 'weakFilter' }, { type: 'slider', xAxisIndex: all, filterMode: 'weakFilter', height: 16, bottom: 4, left: LEFT, right: 16, showDetail: false }],
    series: LANES.flatMap(laneSeries)
  }
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, option, {
  exportName: props.exportName,
  // Anywhere in any lane: the measurement nearest in x. Where several share its
  // time, another click goes to the next of them.
  onGridClick: ({ x }) => {
    const near = nearest(x)
    const next = near[(near.indexOf(selectedIndex.value) + 1) % near.length]
    if (next !== undefined) emit('select', props.rows[next]!.entry.key)
  }
})
</script>
