import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  setBaseline, recipeBaselines, buildTrendSeries, placeTrendPoints, distinctEqpIds,
  buildSetDistributionGroups, buildToolSkew, distinctToolCount,
  setParamOptions, setIntegrity, buildSequenceSeries, sequenceAxisBounds, formatChip,
  type TrendRowInput, type TrendFileInput, type TrendPoint, type DistFileInput,
  type OptionFileInput, type SeqFileInput, type SequenceGroup
} from './timeSeries.ts'
import { DEFAULT_METHOD_CONFIG } from '../anomaly/types.ts'

const row = (msr: string, eqpId: string, timestamp: string, recipeName = 'RCP_A'): TrendRowInput =>
  ({ msr, label: `${eqpId} · ${timestamp}`, eqpId, timestamp, recipeName })

/** A TrendPoint stub for the skew tests: only eqpId, mean and recipeName are
 *  read, and defaulting the recipe keeps the single-recipe cases (which are the
 *  ordinary ones) as short as they were before recipes entered the math. */
const pt = (eqpId: string, mean: number, recipeName = 'RCP_A'): TrendPoint =>
  ({ eqpId, mean, recipeName } as TrendPoint)

const file = (parameter: string, mean: number, min: number, max: number, std: number): TrendFileInput =>
  ({ parameters: [{ parameter, count: 9, mean, std, min, max, unit: 'nm' }] })

test('setBaseline returns the median and does NOT require pre-sorted input', () => {
  // quantileSorted indexes without sorting — an unsorted caller silently gets
  // a wrong "median", so setBaseline must sort defensively.
  assert.equal(setBaseline([5, 1, 3]), 3)
  assert.equal(setBaseline([10, 2, 8, 4]), 6) // even count → midpoint of 4 and 8
  assert.equal(setBaseline([7]), 7)
  assert.ok(Number.isNaN(setBaseline([])))
})

test('buildTrendSeries sorts by timestamp, not by authored order', () => {
  const rows = [
    row('m1', 'TP01', '2026-07-03T10:00:00'),
    row('m2', 'TP02', '2026-07-01T10:00:00'),
    row('m3', 'TP03', '2026-07-02T10:00:00')
  ]
  const files = new Map<string, TrendFileInput>([
    ['m1', file('WAFER', 30, 28, 32, 1)],
    ['m2', file('WAFER', 10, 9, 11, 1)],
    ['m3', file('WAFER', 20, 19, 21, 1)]
  ])
  const out = buildTrendSeries(rows, files, 'WAFER', { baseline: 'raw', config: DEFAULT_METHOD_CONFIG })
  assert.deepEqual(out.map(p => p.msr), ['m2', 'm3', 'm1'])
})

test('raw baseline leaves value and band equal to the measured statistics', () => {
  const rows = [row('m1', 'TP01', '2026-07-01T10:00:00')]
  const files = new Map([['m1', file('WAFER', 20, 18, 24, 2)]])
  const [p] = buildTrendSeries(rows, files, 'WAFER', { baseline: 'raw', config: DEFAULT_METHOD_CONFIG })
  assert.equal(p!.mean, 20)
  assert.equal(p!.value, 20)
  assert.equal(p!.bandLo, 18)
  assert.equal(p!.bandHi, 24)
})

test('residual baseline shifts value AND both band edges by the same amount', () => {
  const rows = [
    row('m1', 'TP01', '2026-07-01T10:00:00'),
    row('m2', 'TP02', '2026-07-02T10:00:00'),
    row('m3', 'TP03', '2026-07-03T10:00:00')
  ]
  const files = new Map([
    ['m1', file('WAFER', 10, 8, 12, 1)],
    ['m2', file('WAFER', 20, 18, 24, 2)],
    ['m3', file('WAFER', 30, 28, 32, 1)]
  ])
  const out = buildTrendSeries(rows, files, 'WAFER', { baseline: 'resid', config: DEFAULT_METHOD_CONFIG })
  const mid = out.find(p => p.msr === 'm2')!
  assert.equal(mid.mean, 20) // raw statistic preserved
  assert.equal(mid.value, 0) // 20 - median(10,20,30) = 0
  assert.equal(mid.bandLo, -2) // 18 - 20
  assert.equal(mid.bandHi, 4) // 24 - 20
  assert.equal(mid.min, 18) // raw statistic preserved, NOT shifted
  assert.equal(mid.max, 24) // raw statistic preserved, NOT shifted
  assert.equal(mid.std, 2) // raw statistic preserved, NOT shifted
})

test('residual baseline centers each measurement on ITS OWN recipe', () => {
  // RCP_B sits 100 above RCP_A. Against a set-wide median every RCP_B point
  // would read as a huge deviation; against its own recipe it reads as the
  // ordinary spread it is.
  const rows = [
    row('m1', 'TP01', '2026-07-01T10:00:00', 'RCP_A'),
    row('m2', 'TP02', '2026-07-02T10:00:00', 'RCP_A'),
    row('m3', 'TP03', '2026-07-03T10:00:00', 'RCP_B'),
    row('m4', 'TP04', '2026-07-04T10:00:00', 'RCP_B')
  ]
  const files = new Map([
    ['m1', file('WAFER', 10, 9, 11, 1)],
    ['m2', file('WAFER', 14, 13, 15, 1)],
    ['m3', file('WAFER', 110, 109, 111, 1)],
    ['m4', file('WAFER', 114, 113, 115, 1)]
  ])
  const out = buildTrendSeries(rows, files, 'WAFER', { baseline: 'resid', config: DEFAULT_METHOD_CONFIG })
  const at = (msr: string) => out.find(p => p.msr === msr)!
  assert.equal(at('m1').value, -2) // RCP_A median 12
  assert.equal(at('m2').value, 2)
  assert.equal(at('m3').value, -2) // RCP_B median 112 — same shape, own level
  assert.equal(at('m4').value, 2)
  assert.equal(at('m3').mean, 110) // raw statistic preserved
})

test('measurements whose file lacks the parameter are dropped', () => {
  const rows = [
    row('m1', 'TP01', '2026-07-01T10:00:00'),
    row('m2', 'TP02', '2026-07-02T10:00:00')
  ]
  const files = new Map([
    ['m1', file('WAFER', 10, 9, 11, 1)],
    ['m2', file('GATE_CD', 50, 48, 52, 1)]
  ])
  const out = buildTrendSeries(rows, files, 'WAFER', { baseline: 'raw', config: DEFAULT_METHOD_CONFIG })
  assert.deepEqual(out.map(p => p.msr), ['m1'])
})

test('an unparseable timestamp yields ts null and sorts to the end, still plotted', () => {
  const rows = [
    row('bad', 'TP09', 'not-a-date'),
    row('m1', 'TP01', '2026-07-01T10:00:00')
  ]
  const files = new Map([
    ['bad', file('WAFER', 15, 14, 16, 1)],
    ['m1', file('WAFER', 10, 9, 11, 1)]
  ])
  const out = buildTrendSeries(rows, files, 'WAFER', { baseline: 'raw', config: DEFAULT_METHOD_CONFIG })
  assert.deepEqual(out.map(p => p.msr), ['m1', 'bad'])
  assert.equal(out[1]!.ts, null)
})

test('an unnamed settling MP gets no verdicts — no peer judgement on a warm-up shot', () => {
  const rows = Array.from({ length: 6 }, (_, i) =>
    row(`m${i}`, 'TP01', `2026-07-0${i + 1}T10:00:00`))
  const files = new Map(rows.map((r, i) => [r.msr, file('', 10 + i, 9 + i, 11 + i, 1)]))
  const out = buildTrendSeries(rows, files, '', { baseline: 'raw', config: DEFAULT_METHOD_CONFIG })
  assert.equal(out.length, 6)
  assert.ok(out.every(p => p.verdict === undefined))
})

test('a named parameter DOES get verdicts once there are enough peers', () => {
  const rows = Array.from({ length: 6 }, (_, i) =>
    row(`m${i}`, 'TP01', `2026-07-0${i + 1}T10:00:00`))
  const files = new Map(rows.map((r, i) => [r.msr, file('WAFER', 10 + i, 9 + i, 11 + i, 1)]))
  const out = buildTrendSeries(rows, files, 'WAFER', { baseline: 'raw', config: DEFAULT_METHOD_CONFIG })
  assert.ok(out.every(p => p.verdict?.status === 'evaluated'))
})

test('verdicts are computed from RAW means, so residual mode cannot change them', () => {
  const rows = Array.from({ length: 6 }, (_, i) =>
    row(`m${i}`, 'TP01', `2026-07-0${i + 1}T10:00:00`))
  const files = new Map(rows.map((r, i) => [r.msr, file('WAFER', 100 + i, 99 + i, 101 + i, 1)]))
  const raw = buildTrendSeries(rows, files, 'WAFER', { baseline: 'raw', config: DEFAULT_METHOD_CONFIG })
  const resid = buildTrendSeries(rows, files, 'WAFER', { baseline: 'resid', config: DEFAULT_METHOD_CONFIG })
  assert.deepEqual(
    raw.map(p => p.verdict?.severity),
    resid.map(p => p.verdict?.severity)
  )
})

const placeable = [
  { msr: 'm1', ts: 1000, eqpId: 'TP01' },
  { msr: 'm2', ts: null, eqpId: 'TP01' },
  { msr: 'm3', ts: 3000, eqpId: 'TP02' }
] as TrendPoint[]

test('placeTrendPoints drops the unplaceable points on a time axis and keeps epoch x', () => {
  // A null ts has no position on a time axis: plotting it anywhere would be an
  // invented timestamp, so it is hidden and the caller reports the count.
  const out = placeTrendPoints(placeable, 'time')
  assert.deepEqual(out.map(e => e.p.msr), ['m1', 'm3'])
  assert.deepEqual(out.map(e => e.x), [1000, 3000])
  assert.equal(placeable.length - out.length, 1) // what a panel meta reports
})

test('placeTrendPoints hides nothing on an order axis and indexes the FULL array', () => {
  // x must be the index into the full point list, because the category axis
  // data is built from every point — indexing the filtered array would slide
  // every label one slot left of its measurement.
  const out = placeTrendPoints(placeable, 'order')
  assert.deepEqual(out.map(e => e.p.msr), ['m1', 'm2', 'm3'])
  assert.deepEqual(out.map(e => e.x), [0, 1, 2])
})

test('placeTrendPoints keeps a ts of 0 rather than treating it as missing', () => {
  // Epoch 0 is falsy but perfectly placeable; only null means "no position".
  const out = placeTrendPoints([{ msr: 'm0', ts: 0 }] as TrendPoint[], 'time')
  assert.deepEqual(out.map(e => e.x), [0])
})

test('placeTrendPoints puts every point on its tool column under an eqp axis', () => {
  // distinctEqpIds is sorted, so TP01 → 0 and TP02 → 1; the null-ts point is
  // still placeable because the eqp axis positions by tool, not by time.
  assert.deepEqual(distinctEqpIds(placeable), ['TP01', 'TP02'])
  const out = placeTrendPoints(placeable, 'eqp')
  assert.deepEqual(out.map(e => e.p.msr), ['m1', 'm2', 'm3'])
  assert.deepEqual(out.map(e => e.x), [0, 0, 1])
})

const siteRow = (parameter: string, mp_number: number, cd_value: number | null) =>
  ({ parameter, mp_number, cd_value })

test('buildSetDistributionGroups makes one group per measurement, measured sites only', () => {
  const rows = [row('m1', 'TP01', '2026-07-01T10:00:00'), row('m2', 'TP02', '2026-07-02T10:00:00')]
  const files = new Map<string, DistFileInput>([
    ['m1', { rows: [siteRow('WAFER', 0, 10), siteRow('WAFER', 1, 12), siteRow('GATE_CD', 2, 99)] }],
    ['m2', { rows: [siteRow('WAFER', 0, 20), siteRow('WAFER', -1, null)] }]
  ])
  const out = buildSetDistributionGroups(rows, files, 'WAFER')
  assert.deepEqual(out.map(g => g.label), ['TP01 · 2026-07-01T10:00:00', 'TP02 · 2026-07-02T10:00:00'])
  assert.deepEqual(out[0]!.values, [10, 12])
  assert.deepEqual(out[1]!.values, [20]) // the mp_number -1 / null site is excluded
})

test('buildSetDistributionGroups drops a measurement with no measured site', () => {
  const rows = [row('m1', 'TP01', '2026-07-01T10:00:00'), row('m2', 'TP02', '2026-07-02T10:00:00')]
  const files = new Map<string, DistFileInput>([
    ['m1', { rows: [siteRow('WAFER', 0, 10)] }],
    ['m2', { rows: [siteRow('WAFER', -1, null)] }]
  ])
  const out = buildSetDistributionGroups(rows, files, 'WAFER')
  assert.deepEqual(out.map(g => g.label), ['TP01 · 2026-07-01T10:00:00'])
})

test('buildToolSkew groups by equipment, offsets against the recipe baseline', () => {
  // One recipe, so its baseline is the median of [10, 12, 30] = 12 and the math
  // is the plain set-wide centering it always was.
  const points = [pt('TP01', 10), pt('TP01', 12), pt('TP02', 30)]
  const out = buildToolSkew(points)
  const tp01 = out.rows.find(r => r.eqpId === 'TP01')!
  assert.equal(tp01.n, 2)
  assert.equal(tp01.mean, 11)
  assert.equal(tp01.offset, -1) // mean(10-12, 12-12)
  assert.equal(tp01.sigma, Math.sqrt(2)) // sample std of the centered values
  assert.equal(out.recipes, 1)
  assert.equal(out.contrastRecipes, 1)
})

test('buildToolSkew reports sigma null for a single-measurement tool', () => {
  // sampleStd returns 0 for n<2; rendering that reads as "no variation" when
  // the truth is "not estimable".
  const out = buildToolSkew([pt('TP01', 10), pt('TP02', 30)])
  assert.ok(out.rows.every(r => r.n === 1))
  assert.ok(out.rows.every(r => r.sigma === null))
})

test('buildToolSkew sorts by absolute offset, most-skewed tool first', () => {
  const points = [pt('NEAR', 21), pt('FAR', 40), pt('MID', 14)]
  assert.deepEqual(buildToolSkew(points).rows.map(r => r.eqpId), ['FAR', 'MID', 'NEAR'])
})

test('buildToolSkew produces NO rows for a single-tool set', () => {
  // An offset against a baseline the tool itself defines is not a comparison.
  // The spec requires no row at all — the panel says 단일 장비 instead.
  assert.deepEqual(buildToolSkew([pt('TP01', 10), pt('TP01', 20)]).rows, [])
})

test('buildToolSkew on an empty set returns no rows', () => {
  assert.deepEqual(buildToolSkew([]).rows, [])
})

test('buildToolSkew centers WITHIN recipe, so a recipe level shift is not tool skew', () => {
  // Both tools ran both recipes and agree perfectly inside each. RCP_B simply
  // sits 100 higher. A set-wide median would have called every RCP_B
  // measurement +100 skewed; within-recipe centering calls it what it is: zero.
  const points = [
    pt('TP01', 10, 'RCP_A'), pt('TP02', 10, 'RCP_A'),
    pt('TP01', 110, 'RCP_B'), pt('TP02', 110, 'RCP_B')
  ]
  const out = buildToolSkew(points)
  assert.equal(out.recipes, 2)
  assert.equal(out.contrastRecipes, 2)
  assert.ok(out.rows.every(r => r.offset === 0))
})

test('buildToolSkew refuses to produce rows when recipe is fully confounded with tool', () => {
  // Each recipe run by exactly one tool: "TP02 reads higher" and "RCP_B reads
  // higher" are the same sentence about the same two numbers. Centering within
  // recipe would return two 0.000 rows, which reads as perfect agreement
  // between tools that were never compared — so there are no rows at all.
  const out = buildToolSkew([pt('TP01', 10, 'RCP_A'), pt('TP02', 30, 'RCP_B')])
  assert.equal(out.recipes, 2)
  assert.equal(out.contrastRecipes, 0)
  assert.deepEqual(out.rows, [])
})

test('buildToolSkew estimates from the crossed recipes only, and nulls the tool that has none', () => {
  // RCP_A is crossed (TP01 + TP02). RCP_B is TP03 alone, so TP03 has no
  // comparison to be offset from and must not be handed a 0.
  const points = [
    pt('TP01', 10, 'RCP_A'), pt('TP02', 14, 'RCP_A'),
    pt('TP03', 99, 'RCP_B')
  ]
  const out = buildToolSkew(points)
  assert.equal(out.contrastRecipes, 1)
  const tp03 = out.rows.find(r => r.eqpId === 'TP03')!
  assert.equal(tp03.offset, null)
  assert.equal(tp03.recipes, 0)
  assert.equal(tp03.mean, 99) // the raw mean is still a fact worth showing
  const tp01 = out.rows.find(r => r.eqpId === 'TP01')!
  assert.equal(tp01.offset, -2) // RCP_A median is 12
  assert.equal(tp01.recipes, 1)
})

test('buildToolSkew sorts the unestimable tools last, not as if their offset were zero', () => {
  const points = [
    pt('CROSSED_A', 10, 'RCP_A'), pt('CROSSED_B', 14, 'RCP_A'),
    pt('ALONE', 99, 'RCP_B')
  ]
  assert.equal(buildToolSkew(points).rows.at(-1)!.eqpId, 'ALONE')
})

test('recipeBaselines gives each recipe its own median', () => {
  const bases = recipeBaselines([
    pt('TP01', 10, 'RCP_A'), pt('TP02', 20, 'RCP_A'), pt('TP03', 30, 'RCP_A'),
    pt('TP01', 100, 'RCP_B')
  ])
  assert.equal(bases.get('RCP_A'), 20)
  assert.equal(bases.get('RCP_B'), 100)
})

test('distinctToolCount lets the panel tell "one tool" apart from "no data"', () => {
  // Both cases give buildToolSkew an empty array, but they need different copy.
  assert.equal(distinctToolCount([pt('TP01', 10)]), 1)
  assert.equal(distinctToolCount([]), 0)
  assert.equal(distinctToolCount([pt('TP01', 10), pt('TP02', 20)]), 2)
})

const optFile = (params: string[], mpRows: { parameter: string, mp_number: number, sequence: number }[]): OptionFileInput =>
  ({ parameters: params.map(p => ({ parameter: p, count: 1, mean: 0, std: 0, min: 0, max: 0, unit: 'nm' })), rows: mpRows })

test('setParamOptions counts how many LOADED measurements carry each parameter', () => {
  const rows = [row('m1', 'TP01', 't1'), row('m2', 'TP02', 't2'), row('m3', 'TP03', 't3')]
  const files = new Map<string, OptionFileInput>([
    ['m1', optFile(['WAFER', 'GATE_CD'], [{ parameter: 'WAFER', mp_number: 1, sequence: 1 }, { parameter: 'GATE_CD', mp_number: 2, sequence: 2 }])],
    ['m2', optFile(['WAFER'], [{ parameter: 'WAFER', mp_number: 1, sequence: 1 }])]
    // m3 has no file — it was never loaded, so it is not in the denominator
  ])
  const out = setParamOptions(rows, files)
  assert.equal(out.find(o => o.parameter === 'WAFER')!.covered, 2)
  assert.equal(out.find(o => o.parameter === 'GATE_CD')!.covered, 1)
  assert.ok(out.every(o => o.loaded === 2))
})

test('setParamOptions sorts by coverage, then MP order, then name', () => {
  const rows = [row('m1', 'TP01', 't1'), row('m2', 'TP02', 't2')]
  const files = new Map<string, OptionFileInput>([
    ['m1', optFile(['B_LATE', 'A_EARLY', 'RARE'], [
      { parameter: 'A_EARLY', mp_number: 1, sequence: 1 },
      { parameter: 'B_LATE', mp_number: 5, sequence: 5 },
      { parameter: 'RARE', mp_number: 9, sequence: 9 }
    ])],
    ['m2', optFile(['B_LATE', 'A_EARLY'], [
      { parameter: 'A_EARLY', mp_number: 1, sequence: 1 },
      { parameter: 'B_LATE', mp_number: 5, sequence: 5 }
    ])]
  ])
  // A_EARLY and B_LATE both cover 2; A_EARLY has the lower mp_number.
  // RARE covers 1, so it sorts last regardless of anything else.
  assert.deepEqual(setParamOptions(rows, files).map(o => o.parameter), ['A_EARLY', 'B_LATE', 'RARE'])
})

test('setIntegrity counts requested vs resolved vs loaded and counts recipes', () => {
  const resolved = [
    { ...row('m1', 'TP01', 't1'), recipeName: 'RCP_A' },
    { ...row('m2', 'TP02', 't2'), recipeName: 'RCP_B' }
  ]
  const files = new Map<string, OptionFileInput>([['m1', optFile(['WAFER'], [])]])
  const out = setIntegrity(['m1', 'm2', 'ghost'], resolved, files)
  assert.equal(out.requested, 3)
  assert.equal(out.resolved, 2)
  assert.equal(out.loaded, 1)
  assert.equal(out.recipeCount, 2)
})

test('setIntegrity on a clean single-recipe set reports nothing to warn about', () => {
  const resolved = [
    { ...row('m1', 'TP01', 't1'), recipeName: 'RCP_A' },
    { ...row('m2', 'TP02', 't2'), recipeName: 'RCP_A' }
  ]
  const files = new Map<string, OptionFileInput>([
    ['m1', optFile(['WAFER'], [])], ['m2', optFile(['WAFER'], [])]
  ])
  const out = setIntegrity(['m1', 'm2'], resolved, files)
  assert.equal(out.recipeCount, 1)
  assert.equal(out.loaded, 2)
})

test('an image-only member is counted as such, and its recipe is not mixed into the comparison', () => {
  const resolved = [row('m1', 'TP01', 't1'), row('m2', 'TP02', 't2'), row('img', 'TP01', 't3', 'RCP_IMG')]
  const files = new Map<string, OptionFileInput>([
    ['m1', optFile(['WAFER'], [])], ['m2', { ...optFile(['WAFER'], []), image_only: false }],
    ['img', { ...optFile([], []), image_only: true }]
  ])
  assert.deepEqual(setIntegrity(['m1', 'm2', 'img'], resolved, files),
    { requested: 3, resolved: 3, loaded: 3, imageOnly: 1, recipeCount: 1 })
})

test('setIntegrity counts loaded as RESOLVED rows with a file, not the size of the files map', () => {
  const resolved = [
    { ...row('m1', 'TP01', 't1'), recipeName: 'RCP_A' },
    { ...row('m2', 'TP02', 't2'), recipeName: 'RCP_A' }
  ]
  // 'stale' is in the files map but is NOT part of the resolved set — a map
  // left over from a previous set. files.size would say 2; only m1 is loaded.
  const files = new Map<string, OptionFileInput>([
    ['m1', optFile(['WAFER'], [])],
    ['stale', optFile(['WAFER'], [])]
  ])
  assert.equal(setIntegrity(['m1', 'm2'], resolved, files).loaded, 1)
})

test('setParamOptions breaks an equal coverage AND equal MP-order tie by name', () => {
  // Both parameters come from the same measurement at the same (mp_number,
  // sequence) — an unusual recipe, but it isolates the name comparator: with
  // coverage and rank tied, only localeCompare can decide the order.
  const rows = [row('m1', 'TP01', 't1')]
  const files = new Map<string, OptionFileInput>([
    ['m1', optFile(['Z_LATE', 'A_FIRST'], [
      { parameter: 'Z_LATE', mp_number: 1, sequence: 1 },
      { parameter: 'A_FIRST', mp_number: 1, sequence: 1 }
    ])]
  ])
  assert.deepEqual(setParamOptions(rows, files).map(o => o.parameter), ['A_FIRST', 'Z_LATE'])
})

test('setParamOptions sorts an unranked parameter last within its coverage tier, and ignores negative-mp_number rows when ranking', () => {
  // RANKED has a real MP row (mp_number 2). UNRANKED's only row has a negative
  // mp_number, which must be excluded from ranking — if it were not excluded,
  // -1 would sort BEFORE 2 and UNRANKED would wrongly come first. Correctly
  // excluded, UNRANKED has no rank at all and falls back to the NO_RANK
  // sentinel, which sorts last within the (tied) coverage tier.
  const rows = [row('m1', 'TP01', 't1')]
  const files = new Map<string, OptionFileInput>([
    ['m1', optFile(['RANKED', 'UNRANKED'], [
      { parameter: 'RANKED', mp_number: 2, sequence: 1 },
      { parameter: 'UNRANKED', mp_number: -1, sequence: 1 }
    ])]
  ])
  assert.deepEqual(setParamOptions(rows, files).map(o => o.parameter), ['RANKED', 'UNRANKED'])
})

test('buildSequenceSeries overlays one line per loaded measurement, sequence-sorted, carrying the chip', () => {
  const rows = [row('m1', 'TP01', 't1'), row('m2', 'TP02', 't2'), row('m3', 'TP03', 't3')]
  const files = new Map<string, SeqFileInput>([
    ['m1', { rows: [
      { parameter: 'WAFER', mp_number: 1, sequence: 3, cd_value: 12, chip_number: '2,-1' },
      { parameter: 'WAFER', mp_number: 0, sequence: 1, cd_value: 10, chip_number: '0,0' },
      { parameter: 'GATE_CD', mp_number: 2, sequence: 2, cd_value: 99, chip_number: '1,0' }
    ] }],
    ['m2', { rows: [
      { parameter: 'WAFER', mp_number: -1, sequence: 0, cd_value: null, chip_number: '0,0' }
    ] }]
    // m3 has no file at all (not loaded).
  ])
  const out = buildSequenceSeries(rows, files, 'WAFER')
  // m2 has no measured WAFER site and m3 never loaded — both drop, same rule
  // as the distribution lens. m1's points come back in sequence order despite
  // the shuffled input, scoped to the requested parameter.
  assert.deepEqual(out.map(g => g.msr), ['m1'])
  assert.equal(out[0]!.eqpId, 'TP01')
  // dim2 is the die the value was measured on — this is what the tooltip reads,
  // so a point that lost its chip would silently become unattributable.
  assert.deepEqual(out[0]!.points, [[1, 10, '0,0'], [3, 12, '2,-1']])
})

const seqGroup = (points: SequenceGroup['points']): SequenceGroup =>
  ({ msr: 'm', label: 'l', eqpId: 'TP01', points })

test('sequenceAxisBounds brackets the DATA, never the origin', () => {
  // The regression this guards: a recipe whose sequences start at 5000 drew
  // every point into the last 2% of a 0-5100 axis, because an ECharts value
  // axis includes zero unless told otherwise. The bounds must sit ON the run.
  const bounds = sequenceAxisBounds([seqGroup([[5000, 10, '0,0'], [5100, 11, '1,0']])])
  assert.ok(bounds)
  assert.equal(bounds.min, 5000 - 2) // 2% of the 100-wide span
  assert.equal(bounds.max, 5100 + 2)
  // Emphatically not anchored at zero: the drawn span must dominate the axis.
  assert.ok(bounds.min > 4000)
})

test('sequenceAxisBounds spans every group, not just the first', () => {
  const bounds = sequenceAxisBounds([
    seqGroup([[50, 1, '0,0']]),
    seqGroup([[10, 1, '0,0'], [90, 1, '1,0']])
  ])
  assert.ok(bounds)
  assert.equal(bounds.min, 10 - 2) // ceil(2% of 80)
  assert.equal(bounds.max, 90 + 2)
})

test('sequenceAxisBounds stays on whole numbers', () => {
  // ECharts prints the exact min/max as the end ticks, so a fractional bound is
  // visible: a 2..128 run was labelled `130.52`. Sequences are integer steps.
  const bounds = sequenceAxisBounds([seqGroup([[2, 1, '0,0'], [128, 1, '1,0']])])
  assert.ok(bounds)
  assert.ok(Number.isInteger(bounds.min), `min ${bounds.min} is not whole`)
  assert.ok(Number.isInteger(bounds.max), `max ${bounds.max} is not whole`)
  assert.deepEqual(bounds, { min: -1, max: 131 })
})

test('sequenceAxisBounds keeps a visible margin on a short run', () => {
  // 2% of a 5-wide span rounds to a pad of 1, not 0 — otherwise the first and
  // last points sit exactly on the frame.
  assert.deepEqual(sequenceAxisBounds([seqGroup([[1, 1, '0,0'], [6, 1, '1,0']])]), { min: 0, max: 7 })
})

test('sequenceAxisBounds gives a single sequence a window instead of a zero-width axis', () => {
  // min === max would collapse the axis; the point must land mid-frame.
  assert.deepEqual(sequenceAxisBounds([seqGroup([[7, 1, '0,0']])]), { min: 6, max: 8 })
})

test('sequenceAxisBounds returns null when nothing is drawn', () => {
  assert.equal(sequenceAxisBounds([]), null)
  assert.equal(sequenceAxisBounds([seqGroup([])]), null)
})

test('formatChip spaces the die pair and passes anything else through untouched', () => {
  assert.equal(formatChip('3,-2'), '3, -2')
  assert.equal(formatChip('3, -2'), '3, -2')
  // Never guess a die: an unparseable value is shown as-is rather than as (0,0).
  assert.equal(formatChip(''), '')
  assert.equal(formatChip('3'), '3')
  assert.equal(formatChip('1,2,3'), '1,2,3')
})
