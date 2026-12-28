// Skewvoir Time-Series — derivations for the multi-measurement (set) lenses.
//
// Every function here is pure so it runs under raw `node --test`; the composable
// only wires them to reactive state and the .vue files only render.
//
// A TrendPoint carries BOTH raw statistics and display values:
//   mean / min / max   — always as measured
//   value / bandLo/Hi  — what the chart plots, after the baseline is applied
//
// That split is load-bearing, not redundancy. The `range` scoring method divides
// by the leave-one-out center, so judging baseline-shifted values would change
// every percentage. Anomaly verdicts and tool skew read the RAW fields.
import type { TsAxisMode, TsBaseline } from './types.ts'
import type { MsrParamSummary } from '~/composables/useMsrFileApi'
import { quantileSorted, mean as meanOf, sampleStd } from '../stats.ts'
import { peerVerdicts, combineVerdicts, type MethodConfig, type CombinedVerdict } from '../anomaly/index.ts'
import { isNamedParam } from './paramOrder.ts'

/** The meas_hist facts a trend point needs. Structural (not MeasHistRow) so the
 *  tests can build one without a 25-field fixture. */
export interface TrendRowInput {
  msr: string
  /** Presentation label, built by the caller (`eqp_id · timestamp`). */
  label: string
  eqpId: string
  timestamp: string
  /** The recipe this measurement ran under. Load-bearing, not decoration: it is
   *  the grouping key for the baseline, because a measured value is a response
   *  to a CONDITION and the recipe is what fixes that condition. */
  recipeName: string
}

/** The MsrFile facts a trend point needs. */
export interface TrendFileInput {
  parameters: MsrParamSummary[]
}

export interface TrendPoint {
  msr: string
  label: string
  eqpId: string
  recipeName: string
  /** Epoch ms, or null when the timestamp could not be parsed. */
  ts: number | null
  // Raw statistics — never baseline-shifted.
  mean: number
  min: number
  max: number
  std: number
  // Display values — baseline applied.
  value: number
  bandLo: number
  bandHi: number
  /** Absent ONLY for an unnamed settling MP. With too few peers the verdict is
   *  still present, carrying status 'insufficient' — peerVerdicts returns an
   *  insufficient verdict rather than nothing, and the chart renders that as
   *  the grey 판정 불가 tone. */
  verdict?: CombinedVerdict
}

export interface BuildTrendOptions {
  baseline: TsBaseline
  config: MethodConfig
}

/** Median of a group's measurement means — the `기준`.
 *
 *  Sorts defensively: quantileSorted indexes without sorting (its contract says
 *  "caller pre-sorts"), so an unsorted caller gets a confident wrong number. */
export const setBaseline = (means: number[]): number => {
  const sorted = means.filter(v => Number.isFinite(v)).sort((a, b) => a - b)
  if (sorted.length === 0) return Number.NaN
  return quantileSorted(sorted, 0.5)
}

/** One baseline per recipe, rather than one for the whole set.
 *
 *  Recipe fixes the measurement condition — mag, pixel, vac, method, what
 *  feature is even being measured — so measurements under different recipes sit
 *  at different levels for reasons that have nothing to do with the tools. A
 *  single set-wide median inherits that level difference and then hands it to
 *  the 잔차 display and every tool offset as if it were signal.
 *
 *  Centering WITHIN recipe removes the recipe level and leaves what varies
 *  underneath it. When the set holds one recipe this returns that one median, so
 *  the ordinary single-recipe set behaves exactly as it did before. */
export const recipeBaselines = (points: readonly TrendPoint[]): Map<string, number> => {
  const byRecipe = new Map<string, number[]>()
  for (const p of points) {
    const list = byRecipe.get(p.recipeName)
    if (list) list.push(p.mean)
    else byRecipe.set(p.recipeName, [p.mean])
  }
  return new Map([...byRecipe].map(([recipe, means]) => [recipe, setBaseline(means)]))
}

const parseTs = (timestamp: string): number | null => {
  const t = new Date(timestamp).getTime()
  return Number.isFinite(t) ? t : null
}

export const buildTrendSeries = (
  rows: readonly TrendRowInput[],
  files: ReadonlyMap<string, TrendFileInput>,
  parameter: string,
  opts: BuildTrendOptions
): TrendPoint[] => {
  const raw: TrendPoint[] = []
  for (const row of rows) {
    const summary = files.get(row.msr)?.parameters.find(p => p.parameter === parameter)
    if (!summary) continue
    raw.push({
      msr: row.msr,
      label: row.label,
      eqpId: row.eqpId,
      recipeName: row.recipeName,
      ts: parseTs(row.timestamp),
      mean: summary.mean,
      min: summary.min,
      max: summary.max,
      std: summary.std,
      // Overwritten below once the baseline is known.
      value: summary.mean,
      bandLo: summary.min,
      bandHi: summary.max
    })
  }

  // Chronological, with unparseable timestamps held at the end in authored
  // order rather than dropped — they are still real measurements, and the
  // `order` axis can show them honestly.
  raw.sort((a, b) => {
    if (a.ts == null && b.ts == null) return 0
    if (a.ts == null) return 1
    if (b.ts == null) return -1
    return a.ts - b.ts
  })

  // Per-recipe, so a residual is a distance from measurements taken the same
  // way. A set-wide shift would make a recipe's level difference look like a
  // deviation of every measurement that ran the other recipe.
  const bases = opts.baseline === 'resid' ? recipeBaselines(raw) : null
  const shiftOf = (p: TrendPoint): number => {
    const base = bases?.get(p.recipeName)
    return base != null && Number.isFinite(base) ? base : 0
  }
  const points = raw.map((p) => {
    const shift = shiftOf(p)
    return { ...p, value: p.mean - shift, bandLo: p.min - shift, bandHi: p.max - shift }
  })

  // No peer judgement on an unnamed settling MP: comparing one measurement's
  // warm-up shot against another's says nothing about either wafer.
  if (!isNamedParam(parameter)) return points

  // Judged on RAW means, so the verdicts are identical in raw and residual mode.
  const meanV = peerVerdicts(points.map(p => p.mean), { config: opts.config, metric: 'mean' })
  const spreadV = peerVerdicts(points.map(p => p.std), { config: opts.config, metric: 'spread', tag: '산포' })
  return points.map((p, i) => ({ ...p, verdict: combineVerdicts([meanV[i]!, spreadV[i]!]) }))
}

/** A trend point paired with the x value it is drawn at. */
export interface PlacedTrendPoint {
  p: TrendPoint
  /** Epoch ms under a `time` axis; the point's index under `order`; the tool's
   *  index into `distinctEqpIds` under `eqp`. */
  x: number
}

/** The category-axis labels for `eqp` mode, in a deterministic order (sorted by
 *  id). BOTH the chart's axis data and placeTrendPoints index into this same
 *  list, so a point can never land under another tool's label. */
export const distinctEqpIds = (points: readonly TrendPoint[]): string[] =>
  [...new Set(points.map(p => p.eqpId))].sort((a, b) => a.localeCompare(b))

/** The points the trend chart can actually position, in plot order.
 *
 *  A measurement whose timestamp would not parse has NO position on a time
 *  axis, so the `time` branch drops it. `order` plots by index, which every
 *  point has, so it drops nothing — an unparseable timestamp is still a real
 *  measurement and the order axis can show it honestly. `eqp` places every
 *  point on its tool's column (each point has an eqpId), so it also drops
 *  nothing.
 *
 *  Under `order` the x is the index into the FULL array, so it lines up with a
 *  category axis whose `data` is built from every point; under `eqp` it is the
 *  index into `distinctEqpIds`, the same list the axis renders.
 *
 *  Exported rather than kept inside the chart component so a panel can report
 *  what the chart hid — `points.length - placeTrendPoints(points, mode).length`
 *  — without reaching into the component for it. */
export const placeTrendPoints = (
  points: readonly TrendPoint[],
  axisMode: TsAxisMode
): PlacedTrendPoint[] => {
  if (axisMode === 'eqp') {
    const eqps = distinctEqpIds(points)
    return points.map(p => ({ p, x: eqps.indexOf(p.eqpId) }))
  }
  return points
    .map((p, i) => ({ p, x: axisMode === 'time' ? p.ts : i }))
    .filter((e): e is PlacedTrendPoint => e.x != null)
}

/** The site facts the distribution lens needs.
 *
 *  Deliberately a MINIMAL structural type, not `MsrFileRow`. `MsrFileRow` has
 *  ~20 required fields (coordinates, image names, measurement conditions,
 *  scores); demanding it here would force every test fixture to invent all of
 *  them. `nuxt typecheck` covers `app/**` INCLUDING `*.test.ts`, so a shortcut
 *  fixture would not merely be untidy — it would fail the build. A real
 *  MsrFileRow still satisfies this shape structurally. */
export interface DistSiteInput {
  parameter: string
  mp_number: number
  cd_value: number | null
}

export interface DistFileInput {
  rows: DistSiteInput[]
}

/** Local mirror of utils/msrRows.ts's isMeasuredRow, narrowed to DistSiteInput.
 *  Same rule — mp_number < 0 is a metadata-only point with no measurement, and
 *  a null cd_value is the contract for "no data" — but it does not demand a
 *  full MsrFileRow. Keep the two in sync. */
const isMeasuredSite = (r: DistSiteInput): r is DistSiteInput & { cd_value: number } =>
  r.mp_number >= 0 && r.cd_value != null && Number.isFinite(r.cd_value)

/** Matches DistributionChart.vue's `DistributionGroup` prop shape. */
export interface SetDistributionGroup {
  label: string
  values: number[]
}

/** One box per measurement, from the site rows already in setFiles.
 *
 *  A measurement with no measured site is dropped rather than contributed as an
 *  empty box — the caller reports the count in the panel meta. */
export const buildSetDistributionGroups = (
  rows: readonly TrendRowInput[],
  files: ReadonlyMap<string, DistFileInput>,
  parameter: string
): SetDistributionGroup[] => {
  const groups: SetDistributionGroup[] = []
  for (const row of rows) {
    const file = files.get(row.msr)
    if (!file) continue
    const values: number[] = []
    for (const site of file.rows) {
      if (site.parameter === parameter && isMeasuredSite(site)) values.push(site.cd_value)
    }
    if (values.length === 0) continue
    groups.push({ label: row.label, values })
  }
  return groups
}

export interface ToolSkewRow {
  eqpId: string
  /** Measurements this tool contributed to the set, across every recipe. */
  n: number
  /** Mean of this tool's measurement means (raw, across every recipe). */
  mean: number
  /** Mean of this tool's within-recipe centered values, over the recipes that
   *  carry a tool contrast. `null` when this tool ran only recipes no other
   *  tool ran — there is nothing to be offset FROM, and a number there would be
   *  a recipe difference wearing a tool's name. */
  offset: number | null
  /** Sample std across the centered values behind `offset`; null under 2. */
  sigma: number | null
  /** How many recipes the offset was estimated from. 0 ⇔ offset is null. */
  recipes: number
}

export interface ToolSkewResult {
  /** Sorted most-skewed first; empty for a single-tool or empty set, and empty
   *  when recipe and tool are fully confounded (see `contrastRecipes`). */
  rows: ToolSkewRow[]
  /** Distinct recipes among the points. */
  recipes: number
  /** Recipes whose measurements span 2+ tools. Only those can separate a tool
   *  difference from a recipe difference, so `recipes > 1 && contrastRecipes
   *  === 0` is the fully-confounded set: every recipe was run by exactly one
   *  tool, and no arithmetic can tell the two apart. */
  contrastRecipes: number
}

/** Distinct equipment in the set. The panel needs this to tell "one tool"
 *  (say 단일 장비) apart from "no data" (say nothing) — buildToolSkew returns an
 *  empty array for both. */
export const distinctToolCount = (points: readonly TrendPoint[]): number =>
  new Set(points.map(p => p.eqpId)).size

/** Per-equipment offset, with the recipe's contribution removed.
 *
 *  Reads the RAW `mean`, so the rows are identical in raw and residual mode —
 *  an offset is already a delta. No verdict or status is produced: even a clean
 *  offset from a hand-picked set is not attributable enough to grade.
 *
 *  Two things make an offset meaningless rather than merely noisy, and both
 *  produce NO row rather than a number:
 *
 *  1. A single-tool set. Its baseline is that tool's own median, so the offset
 *     would be a number about nothing — a row reading ≈0 invites the conclusion
 *     that the tool agrees with its peers when it has none.
 *  2. Recipe fully confounded with tool: every recipe run by exactly one tool.
 *     Then "this tool differs by +2.5nm" and "this recipe differs by +2.5nm"
 *     are the SAME statement about the same numbers, and no arithmetic here can
 *     separate them. Centering within recipe collapses every offset to exactly
 *     0 in that case — an answer that reads as perfect agreement, which is the
 *     most misleading output available. `contrastRecipes: 0` says it instead.
 *
 *  What survives is the partially-crossed set: some recipe was run by 2+ tools,
 *  so within THAT recipe the tools are comparable. The offset uses only those
 *  recipes; a tool present in none of them gets `offset: null`, not a zero. */
export const buildToolSkew = (points: readonly TrendPoint[]): ToolSkewResult => {
  const byRecipe = new Map<string, TrendPoint[]>()
  for (const p of points) {
    const list = byRecipe.get(p.recipeName)
    if (list) list.push(p)
    else byRecipe.set(p.recipeName, [p])
  }

  // A recipe carries a tool contrast only if 2+ tools ran it.
  const contrast = new Set(
    [...byRecipe]
      .filter(([, group]) => new Set(group.map(p => p.eqpId)).size >= 2)
      .map(([recipe]) => recipe)
  )
  const result = { recipes: byRecipe.size, contrastRecipes: contrast.size }

  if (distinctToolCount(points) < 2 || contrast.size === 0) return { ...result, rows: [] }

  const bases = recipeBaselines(points)

  // `all` feeds the 평균 column — a raw fact about the tool, true across every
  // recipe. `centered` feeds the offset, and only the contrast recipes may
  // contribute to it.
  const byTool = new Map<string, { all: number[], centered: number[], recipes: Set<string> }>()
  for (const p of points) {
    let acc = byTool.get(p.eqpId)
    if (!acc) {
      acc = { all: [], centered: [], recipes: new Set() }
      byTool.set(p.eqpId, acc)
    }
    acc.all.push(p.mean)
    const base = bases.get(p.recipeName)
    if (contrast.has(p.recipeName) && base != null && Number.isFinite(base)) {
      acc.centered.push(p.mean - base)
      acc.recipes.add(p.recipeName)
    }
  }

  const rows: ToolSkewRow[] = []
  for (const [eqpId, acc] of byTool) {
    rows.push({
      eqpId,
      n: acc.all.length,
      mean: meanOf(acc.all),
      offset: acc.centered.length ? meanOf(acc.centered) : null,
      sigma: acc.centered.length > 1 ? sampleStd(acc.centered) : null,
      recipes: acc.recipes.size
    })
  }

  // Most-skewed first, with the unestimable tools last rather than sorted as if
  // their offset were zero.
  rows.sort((a, b) => {
    if (a.offset == null || b.offset == null) return (a.offset == null ? 1 : 0) - (b.offset == null ? 1 : 0)
    return Math.abs(b.offset) - Math.abs(a.offset)
  })
  return { ...result, rows }
}

/** The MsrFile facts the parameter selector needs: which parameters exist, and
 *  the MP order rows that break coverage ties. */
export interface OptionFileInput {
  /** True: an image-only run, which has no CD to compare. */
  image_only?: boolean | null
  parameters: MsrParamSummary[]
  rows: { parameter: string, mp_number: number, sequence: number }[]
}

export interface SetParamOption {
  parameter: string
  /** Measurements in the set whose file carries this parameter. */
  covered: number
  /** Measurements whose file loaded at all — the coverage denominator. */
  loaded: number
}

/** Set-aware parameter list with coverage.
 *
 *  NOT `ParamCoverage` — utils/overview.ts already owns that name for
 *  attempted/measured/failed SITES within one measurement.
 *
 *  Ordering must be deterministic across a heterogeneous set. sortByRowMpOrder
 *  answers "what order are one measurement's parameters in", and recipes can
 *  disagree, so the set uses: coverage desc → lowest (mp_number, sequence) in
 *  the set → name. */
export const setParamOptions = (
  rows: readonly TrendRowInput[],
  files: ReadonlyMap<string, OptionFileInput>
): SetParamOption[] => {
  const covered = new Map<string, number>()
  const rank = new Map<string, [number, number]>()
  let loaded = 0

  for (const row of rows) {
    const file = files.get(row.msr)
    if (!file) continue
    loaded++
    for (const p of file.parameters) {
      covered.set(p.parameter, (covered.get(p.parameter) ?? 0) + 1)
    }
    for (const r of file.rows) {
      if (r.mp_number < 0) continue
      const current = rank.get(r.parameter)
      if (!current || r.mp_number < current[0] || (r.mp_number === current[0] && r.sequence < current[1])) {
        rank.set(r.parameter, [r.mp_number, r.sequence])
      }
    }
  }

  const options = [...covered].map(([parameter, n]) => ({ parameter, covered: n, loaded }))
  const NO_RANK: [number, number] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY]
  options.sort((a, b) => {
    if (b.covered !== a.covered) return b.covered - a.covered
    const ra = rank.get(a.parameter) ?? NO_RANK
    const rb = rank.get(b.parameter) ?? NO_RANK
    if (ra[0] !== rb[0]) return ra[0] - rb[0]
    if (ra[1] !== rb[1]) return ra[1] - rb[1]
    return a.parameter.localeCompare(b.parameter)
  })
  return options
}

/** A resolved set row. Identical to TrendRowInput now that the recipe is part
 *  of every trend row (it groups the baseline, not just the badge). Kept as a
 *  name so setIntegrity's signature still says what it reads. */
export type IntegrityRowInput = TrendRowInput

export interface SetIntegrity {
  /** Ids in the URL `msrs`. */
  requested: number
  /** Ids that matched a measurement-history row. Since the analysis resolves
   *  against BOTH SEM families' histories, an unresolved id means a stale or
   *  hand-edited link, not a cross-family pick. */
  resolved: number
  /** Resolved measurements whose MsrFile actually came back. */
  loaded: number
  /** Loaded measurements that are image-only runs: on hand, but with no CD. */
  imageOnly: number
  /** Distinct recipes among the measurements that can carry CD. >1 means tool
   *  skew is confounded; an image-only run contributes nothing to confound. */
  recipeCount: number
}

export const setIntegrity = (
  msrList: readonly string[],
  resolvedRows: readonly IntegrityRowInput[],
  files: ReadonlyMap<string, Pick<OptionFileInput, 'image_only'>>
): SetIntegrity => {
  const cdRows = resolvedRows.filter(r => files.get(r.msr)?.image_only !== true)
  return {
    requested: msrList.length,
    resolved: resolvedRows.length,
    loaded: resolvedRows.filter(r => files.has(r.msr)).length,
    imageOnly: resolvedRows.length - cdRows.length,
    recipeCount: new Set(cdRows.map(r => r.recipeName)).size
  }
}

/** The site facts one Sequence Trend line needs. `sequence` and `chip_number`
 *  on top of the distribution lens's fields: the x axis IS the sequence, and
 *  every sequence step is a MOVE to a different die — so what a point stands
 *  for is "this die, measured at this point in the run", not a bare index. */
export interface SeqSiteInput extends DistSiteInput {
  sequence: number
  /** Die index `"col,row"`, as `MsrFileRow.chip_number` carries it. */
  chip_number: string
}

export interface SeqFileInput {
  rows: SeqSiteInput[]
}

/** A Sequence Trend datum: the sequence step, the value measured there, and the
 *  die it was measured on.
 *
 *  A 3-tuple rather than an object because ECharts maps a value array
 *  positionally (dim0 → x, dim1 → y) and hands the whole array to the tooltip
 *  untouched — so the chip rides along with no parallel lookup structure that
 *  could drift out of step with the series. */
export type SequencePoint = [sequence: number, value: number, chip: string]

/** One Sequence Trend line per measurement in the set. */
export interface SequenceGroup {
  msr: string
  label: string
  eqpId: string
  /** [sequence, cd_value, chip_number] in sequence order. */
  points: SequencePoint[]
}

/** Every loaded measurement's internal sequence for one parameter, so the
 *  Sequence Trend can overlay the whole set (one line per measurement, colored
 *  by tool) instead of showing the focus alone. A measurement with no measured
 *  site for the parameter contributes no line — same drop rule as the
 *  distribution lens. */
export const buildSequenceSeries = (
  rows: readonly TrendRowInput[],
  files: ReadonlyMap<string, SeqFileInput>,
  parameter: string
): SequenceGroup[] => {
  const groups: SequenceGroup[] = []
  for (const row of rows) {
    const file = files.get(row.msr)
    if (!file) continue
    const points: SequencePoint[] = []
    for (const site of file.rows) {
      if (site.parameter === parameter && isMeasuredSite(site)) {
        points.push([site.sequence, site.cd_value, site.chip_number])
      }
    }
    if (points.length === 0) continue
    points.sort((a, b) => a[0] - b[0])
    groups.push({ msr: row.msr, label: row.label, eqpId: row.eqpId, points })
  }
  return groups
}

/** The x bounds the Sequence Trend axis should use, or null when nothing is
 *  drawn (leave the axis to ECharts; there is no shape to distort).
 *
 *  The axis must be bounded by the DATA, not by zero. An ECharts `type: 'value'`
 *  axis defaults to `scale: false`, which always includes the origin — so a
 *  recipe whose sequences run 5000…5100 draws every point into the last 2% of a
 *  0–5100 axis. The result reads as a vertical smear, and the flatness is an
 *  artifact of the origin rather than a fact about the measurement.
 *
 *  Padded by 2% of the span so the first and last points sit inside the frame
 *  instead of on it, then rounded OUTWARD to whole numbers: a sequence is an
 *  integer step counter, so a fractional bound is both meaningless and visible —
 *  ECharts prints the exact max as the end tick, which is how a 128-step run
 *  ends up labelled `130.52`. A single distinct sequence has zero span, which
 *  would collapse the axis, so it is given a ±1 window and lands mid-axis.
 *
 *  Pure and exported so the bound is unit-tested rather than an expression
 *  buried in a chart option. */
export const sequenceAxisBounds = (
  groups: readonly SequenceGroup[]
): { min: number, max: number } | null => {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const g of groups) {
    for (const [seq] of g.points) {
      if (seq < min) min = seq
      if (seq > max) max = seq
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null
  if (min === max) return { min: min - 1, max: max + 1 }
  // At least 1 so a short run (span < 50) still gets a visible margin.
  const pad = Math.max(1, Math.ceil((max - min) * 0.02))
  return { min: min - pad, max: max + pad }
}

/** `chip_number` ("3,-2") as a display pair ("3, -2").
 *
 *  Lives beside the builder rather than inside the chart so every consumer
 *  formats a die the same way. An unparseable value comes back as-is: a raw
 *  string in the tooltip beats a confidently wrong die. */
export const formatChip = (chip: string): string => {
  const parts = chip.split(',')
  if (parts.length !== 2) return chip
  const x = parts[0]!.trim()
  const y = parts[1]!.trim()
  return x && y ? `${x}, ${y}` : chip
}
