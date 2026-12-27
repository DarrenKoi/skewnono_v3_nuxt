// Pure-logic tests for afmTrend. Run: node --test app/utils/afmTrend.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AfmDetailPayload, AfmDetailRow, AfmSummaryRow } from '~/composables/useAfmDetailApi'
import {
  controlLimits,
  healthSeries,
  isOutside,
  measurementStats,
  missingReason,
  pointIssues,
  pointMatrix,
  pointScope,
  pointStability,
  pointValues,
  prepareEntries,
  quartiles,
  repeatPairs,
  robustSd,
  shortTime,
  tipRuns,
  trendAnswer,
  trendBandName,
  trendRows,
  trendTable,
  varianceSplit,
  type TrendSource
} from './afmTrend.ts'

const COL = 'Left_H (nm)'

const row = (point: string, value: number | string | null, extra: Partial<AfmDetailRow> = {}): AfmDetailRow => ({
  'measurement_point': point,
  'Point No': Number(point),
  'X (um)': 0,
  'Y (um)': 0,
  'Method ID': 2,
  'State': 'COMPLETED',
  'Valid': true,
  'Pick Up Count': 1,
  'Sample Count': 1,
  'Approach Count': 1,
  'Mileage': 10,
  ...(value === null ? {} : { [COL]: value }),
  ...extra
} as AfmDetailRow)

const summaryOf = (site: string, stats: Record<string, number | string>): AfmSummaryRow[] =>
  Object.entries(stats).map(([ITEM, value]) => ({ Site: site, ITEM, [COL]: value }))

const payload = (summary: AfmSummaryRow[], data: AfmDetailRow[], information: Record<string, string> = {}): AfmDetailPayload => ({
  filename: 'f', tool: 'MAP608', pickle_filename: 'f.pkl', information, summary, data, available_points: []
})

const source = (filename: string, extra: Partial<TrendSource> = {}): TrendSource => ({
  filename, recipeName: 'VED_BS_TOP01', lotId: 'LOT1', slotNumber: 3, formattedDate: '2026-10-01', ...extra
})

test('robustSd ignores one excursion, and falls back to STDEV when the MAD is 0', () => {
  const calm = [10, 10.2, 9.8, 10.1, 9.9]
  assert.ok(Math.abs(robustSd([...calm, 30]) - robustSd(calm)) < 0.1)
  // Half the values identical → MAD 0 → sample STDEV.
  assert.equal(robustSd([1, 1, 1, 5]), 2)
})

test('controlLimits are μ ± 3σ, and need two values', () => {
  assert.equal(controlLimits([]), null)
  assert.equal(controlLimits([5]), null)
  const limits = controlLimits([9, 10, 11])!
  assert.equal(limits.mu, 10)
  assert.equal(limits.sigma, 1.4826)
  assert.ok(Math.abs(limits.ucl - (10 + 3 * 1.4826)) < 1e-9)
  assert.ok(isOutside(20, limits))
  assert.ok(!isOutside(10, limits))
  assert.ok(!isOutside(1e9, null))
})

test('quartiles are R-7 and null on nothing', () => {
  assert.deepEqual(quartiles([1, 2, 3, 4, 5]), { min: 1, q1: 2, median: 3, q3: 4, max: 5 })
  assert.equal(quartiles([]), null)
})

test('measurementStats prefers the Summary and counts rows from data', () => {
  const [entry] = prepareEntries([{
    source: source('a'),
    payload: payload(
      summaryOf('Profile_LEFT_UL', { MEAN: '80.5', STDEV: 1, MIN: 79, MAX: 82, RANGE: 3 }),
      [row('1', 79), row('2', 82, { Valid: false }), row('3', 'n/a', { State: 'FAILED' })]
    )
  }])
  const stats = measurementStats(entry!, 'Profile_LEFT_UL', COL)!
  assert.equal(stats.source, 'summary')
  assert.equal(stats.MEAN, 80.5)
  assert.equal(stats.n, 3)
  assert.equal(stats.nValid, 1)
  // A non-numeric cell is no value at all, never 0.
  assert.deepEqual([...stats.points.entries()], [['1', 79], ['2', 82]])
  assert.equal(stats.box?.median, 80.5)
})

test('measurementStats computes from data when the Summary is empty', () => {
  const [entry] = prepareEntries([{ source: source('a'), payload: payload([], [row('1', 1), row('2', 3)]) }])
  const stats = measurementStats(entry!, 'Block 1', COL)!
  assert.equal(stats.source, 'data')
  assert.deepEqual([stats.MEAN, stats.MIN, stats.MAX, stats.RANGE], [2, 1, 3, 2])
  assert.ok(Math.abs(stats.STDEV! - Math.SQRT2) < 1e-12)
})

test('measurementStats keeps Summary-only stats when there is no data table', () => {
  const [entry] = prepareEntries([{ source: source('a'), payload: payload(summaryOf('B', { MEAN: 5 }), []) }])
  const stats = measurementStats(entry!, 'B', COL)!
  assert.equal(stats.MEAN, 5)
  assert.equal(stats.STDEV, null)
  assert.equal(stats.n, null)
  assert.equal(stats.box, null)
  assert.equal(stats.points.size, 0)
})

test('measurementStats is null for a missing block or column, and says why', () => {
  const stopped = [row('1', 1, { Site: 'L' }), row('2', 2, { Site: 'L' }), row('1', null, { State: 'STOPPED', Site: 'R' })]
  const [entry] = prepareEntries([{ source: source('a'), payload: payload(summaryOf('L', { MEAN: 1.5 }), stopped) }])
  assert.equal(measurementStats(entry!, 'L', 'Other (nm)'), null)
  // The stopped second block has the row it stopped on, no Summary, no values.
  assert.deepEqual(entry!.blocks, ['L', 'R'])
  assert.equal(measurementStats(entry!, 'R', COL), null)
  assert.equal(missingReason(entry!, 'R'), '블록 STOPPED')
  assert.equal(missingReason(entry!, 'Nope'), '블록 없음')
  // The block is there; it is the column that has nothing.
  assert.equal(missingReason(entry!, 'L'), '항목 값 없음')
})

test('a Summary-less file lines up with its siblings by the rows\' own block', () => {
  const twoBlocks = [row('1', 1, { Site: 'L' }), row('2', 2, { Site: 'L' }), row('1', 7, { Site: 'R' }), row('2', 9, { Site: 'R' })]
  // A repeat recipe: the points come round again inside one block.
  const repeat = [row('1', 1, { Site: 'L' }), row('2', 3, { Site: 'L' }), row('1', 5, { Site: 'L' }), row('2', 7, { Site: 'L' })]
  const entries = prepareEntries([
    { source: source('named'), payload: payload([...summaryOf('L', { MEAN: 1 }), ...summaryOf('R', { MEAN: 8 })], twoBlocks) },
    { source: source('bare'), payload: payload([], twoBlocks) },
    { source: source('repeat'), payload: payload([], repeat) },
    { source: source('unnamed'), payload: payload([], [row('1', 1), row('1', 3)]) }
  ])
  const bare = entries.find(e => e.key === 'bare')!
  assert.deepEqual(bare.blocks, ['L', 'R'])
  assert.equal(measurementStats(bare, 'R', COL)!.MEAN, 8)
  const repeated = entries.find(e => e.key === 'repeat')!
  assert.deepEqual(repeated.blocks, ['L'])
  assert.equal(measurementStats(repeated, 'L', COL)!.n, 4)
  assert.deepEqual(entries.find(e => e.key === 'unnamed')!.blocks, ['Block 1'])
})

test('prepareEntries sorts by Start Time and reads Sample ID, else lot.slot', () => {
  const entries = prepareEntries([
    { source: source('late'), payload: payload([], [], { 'Start Time': '2026-10-02 10:00:00', 'Sample ID': 'S.01' }) },
    { source: source('early', { formattedDate: '2026-09-30' }), payload: payload([], [], { 'Start Time': '' }) }
  ])
  assert.deepEqual(entries.map(e => e.key), ['early', 'late'])
  assert.deepEqual(entries.map(e => e.sample), ['LOT1.3', 'S.01'])
})

test('prepareEntries reads the tool\'s dotted Start Time as KST', () => {
  const [entry] = prepareEntries([
    { source: source('dotted'), payload: payload([], [], { 'Start Time': '2026.10.01 00:13:58' }) }
  ])
  assert.equal(entry!.time, Date.UTC(2026, 8, 30, 15, 13, 58))
})

test('pointMatrix unions points in natural order and picks the baseline', () => {
  const series = [
    { key: 'a', points: new Map([['2', 2], ['10', 10]]) },
    { key: 'b', points: new Map([['2', 4]]) }
  ]
  const byMean = pointMatrix(series, 'mean', null)
  assert.deepEqual(byMean.points, ['2', '10'])
  assert.deepEqual(byMean.rows[1]!.values, [4, null])
  assert.deepEqual(byMean.baseline, [3, 10])
  assert.deepEqual(pointMatrix(series, 'first', null).baseline, [2, 10])
  assert.deepEqual(pointMatrix(series, 'selected', 'b').baseline, [4, null])
  const lost = pointMatrix(series, 'selected', 'gone')
  assert.equal(lost.baselineUsed, 'mean')
  assert.deepEqual(lost.baseline, [3, 10])
})

test('pointStability flags the point whose STDEV clears mean + 1.5·sd', () => {
  const points = (wobble: number) => new Map(Array.from({ length: 10 }, (_, i) => [String(i + 1), i === 6 ? 50 + wobble : 50 + wobble / 20]))
  const matrix = pointMatrix([points(0), points(8), points(-6), points(3)].map((p, i) => ({ key: String(i), points: p })), 'mean', null)
  const stability = pointStability(matrix)
  assert.deepEqual(stability.filter(s => s.unstable).map(s => s.point), ['7'])
  const lone = pointStability(pointMatrix([{ key: 'a', points: new Map([['1', 1]]) }], 'mean', null))
  assert.deepEqual(lone, [{ point: '1', sd: null, unstable: false }])
})

test('varianceSplit is lot σ of the MEANs against the mean wafer σ', () => {
  const split = varianceSplit([{ MEAN: 1, STDEV: 1 }, { MEAN: 3, STDEV: 1 }, { MEAN: null, STDEV: 5 }])!
  assert.ok(Math.abs(split.lotSd - Math.SQRT2) < 1e-12)
  assert.equal(split.waferSd, 7 / 3)
  assert.equal(split.lotPct, Math.round(100 * 2 / (2 + (7 / 3) ** 2)))
  assert.equal(varianceSplit([{ MEAN: 1, STDEV: 1 }]), null)
  // Nothing varied: there is no share to give, not a wafer share of 100%.
  assert.equal(varianceSplit([{ MEAN: 10, STDEV: 0 }, { MEAN: 10, STDEV: 0 }])!.lotPct, null)
})

test('repeatPairs groups one sample under one recipe and rates the spread', () => {
  const pairs = repeatPairs([
    { key: 'a', sample: 'S.1', recipe: 'R', time: 0, mean: 10 },
    { key: 'b', sample: 'S.2', recipe: 'R', time: 1, mean: 11 },
    { key: 'c', sample: 'S.1', recipe: 'R', time: 7_200_000, mean: 10.5 },
    { key: 'd', sample: 'S.1', recipe: 'Q', time: 9e6, mean: 99 },
    { key: 'e', sample: 'S.1', recipe: 'Q', time: 9e6, mean: null }
  ], recipe => recipe === 'R' ? 1 : null)
  assert.deepEqual(pairs[0], { sample: 'S.1', recipe: 'R', keys: ['a', 'c'], used: 2, hours: 2, spread: 0.5, ratio: 0.5 })
  // Q measured S.1 twice too; with one MEAN between the two there is nothing to compare, and it says so.
  assert.deepEqual(pairs[1], { sample: 'S.1', recipe: 'Q', keys: ['d', 'e'], used: 1, hours: 0, spread: null, ratio: null })
  assert.equal(pairs.length, 2)
  // The span is that of the measurements compared, not of the one without a MEAN.
  const three = repeatPairs([0, 1, 3].map(h => ({ key: String(h), sample: 'S', recipe: 'R', time: h * 3_600_000, mean: h || null })), () => 1)[0]!
  assert.deepEqual([three.keys.length, three.used, three.hours, three.spread], [3, 2, 2, 2])
  assert.equal(repeatPairs([{ key: 'a', sample: 'S', recipe: 'R', time: 0, mean: 1 }, { key: 'b', sample: 'S', recipe: 'R', time: 0, mean: 3 }], () => null)[0]!.ratio, null)
})

test('healthSeries counts every block\'s rows', () => {
  const [entry] = prepareEntries([{
    source: source('a'),
    payload: payload([], [
      row('1', 1, { 'Approach Count': 1, 'Mileage': 4 }),
      row('2', 1, { 'State': 'FAILED', 'Approach Count': 3, 'Mileage': 'x' as unknown as number }),
      row('1', 1, { Valid: false }),
      row('2', 1, { Valid: '' as unknown as boolean })
    ])
  }])
  assert.deepEqual(healthSeries([entry!])[0], { key: 'a', time: entry!.time, notCompleted: 1, approach: 1.5, mileage: 8, tip: null, tipWidth: null, pickUp: null })
  const [empty] = prepareEntries([{ source: source('b'), payload: payload([], []) }])
  assert.equal(healthSeries([empty!])[0]!.approach, null)
})

test('healthSeries reads the tip from Info; tipRuns breaks where its ID or seat differs', () => {
  const tipChanges = (of: HealthPoint[]) => tipRuns(of).slice(1).map(run => of[run.from]!.time)
  const at = (name: string, minute: number, info: Record<string, string | null>) => {
    const p = payload([], [row('1', 1)])
    return { source: source(name), payload: { ...p, information: { ...p.information, 'Start Time': `2026-10-06 06:${String(minute).padStart(2, '0')}:00`, ...info } } }
  }
  const seat = { 'Tip Cassette ID': 'TC1', 'Tip Port No': '1', 'Tip Slot No': '3' }
  const health = healthSeries(prepareEntries([
    at('a', 0, { ...seat, 'Tip ID': 'T1', 'Tip Width': '40.9' }),
    at('b', 1, { 'Tip ID': null, 'Tip Width': null }),
    at('c', 2, { ...seat, 'Tip ID': 'T1', 'Tip Width': '41.2 nm' }),
    // Same Tip ID in another slot is another tip; its width is the office's 'NaN'.
    at('d', 3, { ...seat, 'Tip ID': 'T1', 'Tip Slot No': '7', 'Tip Width': 'NaN' }),
    at('e', 4, { ...seat, 'Tip ID': 'T2', 'Tip Slot No': '7', 'Tip Width': '39' })
  ]))
  const by = new Map(health.map(h => [h.key, h]))
  assert.deepEqual([by.get('a')!.tip, by.get('a')!.tipWidth], ['T1 · TC1/1/3', 40.9])
  assert.deepEqual([by.get('b')!.tip, by.get('b')!.tipWidth], [null, null])
  assert.equal(by.get('c')!.tipWidth, 41.2)
  assert.deepEqual([by.get('d')!.tip, by.get('d')!.tipWidth], ['T1 · TC1/1/7', null])
  // The unnamed measurement between two identical tips is not a change.
  assert.deepEqual(tipChanges(health), [by.get('d')!.time, by.get('e')!.time])
  // A new tip in the same seat: Mileage falls and the pick-up time is new.
  // Either alone is not a change — a fall could be a restart.
  const worn = health.map((h, i) => ({
    ...h,
    tip: 'T1 · TC1/1/3',
    mileage: [900, 950, 12, 40, 5][i]!,
    pickUp: ['01:33', '01:33', '01:33', '09:10', '09:10'][i]!
  }))
  assert.deepEqual(tipChanges(worn), [])
  worn[2]!.pickUp = '09:10'
  assert.deepEqual(tipChanges(worn), [worn[2]!.time])
})

test('trendRows keeps μ, limits and Δ inside each recipe, and lists what is missing', () => {
  const entry = (name: string, recipe: string, mean: number) =>
    ({ source: source(name, { recipeName: recipe }), payload: payload(summaryOf('B', { MEAN: mean }), [row('1', mean)]) })
  const entries = prepareEntries([
    // μ is the plain mean, σ the MAD one: the excursion drags μ by 0.3, not σ.
    ...[10, 10.4, 9.6, 10.2, 9.8, 10.1, 9.9, 10.3, 9.7].map((v, i) => entry(i ? `r${i}` : 'a', 'R', v)),
    entry('d', 'R', 13),
    entry('e', 'Q', 100),
    { source: source('f', { recipeName: 'R' }), payload: payload(summaryOf('Other', { MEAN: 1 }), []) }
  ])
  const { rows, centres } = trendRows(entries, 'B', COL, 'MEAN', true)
  const byKey = new Map(rows.map(r => [r.entry.key, r]))
  assert.equal(byKey.get('d')!.out, true)
  assert.equal(byKey.get('a')!.out, false)
  assert.ok(Math.abs(centres.get('R')!.mu! - 10.3) < 1e-9)
  assert.ok(Math.abs(byKey.get('a')!.delta! + 0.3) < 1e-9)
  assert.equal(rows.filter(r => r.out).length, 1)
  // Alone in its recipe: a centre, so Δ 0, but no limits to fall outside of.
  assert.equal(centres.get('Q')!.limits, null)
  assert.deepEqual([byKey.get('e')!.delta, byKey.get('e')!.out], [0, false])
  assert.deepEqual([byKey.get('f')!.value, byKey.get('f')!.reason, byKey.get('f')!.state], [null, '블록 없음', null])
  assert.equal(byKey.get('a')!.state, 'COMPLETED')
  assert.ok(!trendRows(entries, 'B', COL, 'MEAN', false).rows.some(r => r.out))
})

test('trendTable writes one numeric cell per column and names the reason for a gap', () => {
  const [entry] = prepareEntries([{ source: source('a.csv'), payload: payload(summaryOf('B', { MEAN: 2 }), []) }])
  const table = trendTable(trendRows([entry!], 'B', COL, 'MEAN', true).rows)
  assert.equal(table.headers.length, table.rows[0]!.length)
  assert.deepEqual(table.rows[0]!.slice(1), ['VED_BS_TOP01', 'LOT1', '3', null, null, 2, null, null, null, null, 0, null, 'a.csv'])
  const missing = trendTable(trendRows([entry!], 'Z', COL, 'MEAN', true).rows)
  assert.equal(missing.rows[0]![12], '블록 없음')
})

// The chart tick can drop the year; a sheet cannot — it outlives the screen,
// and a group can straddle New Year.
test('trendTable writes the full start time, year included', () => {
  const [entry] = prepareEntries([{
    source: source('a.csv'),
    payload: payload(summaryOf('B', { MEAN: 2 }), [], { 'Start Time': '2025-12-31 23:45:00' })
  }])
  assert.equal(trendTable(trendRows([entry!], 'B', COL, 'MEAN', true).rows).rows[0]![0], '2025-12-31 23:45')
})

// 고정 기준선 (S6): the centre and band come from the pinned measurements alone.
const meanEntry = (name: string, recipe: string, mean: number) =>
  ({ source: source(name, { recipeName: recipe }), payload: payload(summaryOf('B', { MEAN: mean }), [row('1', mean)]) })

test('a pinned baseline fixes μ and the band: later measurements do not move them', () => {
  const group = [meanEntry('a', 'R', 10), meanEntry('b', 'R', 12), meanEntry('c', 'R', 16)]
  // Unpinned, c widens its own band: μ 38/3, MAD 2 → σ 2.9652, +3σ ≈ 21.56.
  const loose = trendRows(prepareEntries(group), 'B', COL, 'MEAN', true)
  assert.deepEqual(loose.rows.map(r => [r.role, r.out]), [['target', false], ['target', false], ['target', false]])
  assert.equal(loose.centres.get('R')!.reason, '')
  // Neither name is a control limit: the band is the user's own measurements.
  assert.deepEqual([trendBandName(false), trendBandName(true)], ['그룹 기준 범위', '고정 기준 범위'])

  // Pinned on a, b: μ 11, MAD 1 → σ 1.4826, band 6.5522 – 15.4478.
  const pin = new Set(['a', 'b'])
  for (const extra of [[], [meanEntry('d', 'R', 100)]]) {
    const { rows, centres } = trendRows(prepareEntries([...group, ...extra]), 'B', COL, 'MEAN', true, pin)
    const { mu, limits } = centres.get('R')!
    assert.equal(mu, 11)
    assert.ok(Math.abs(limits!.ucl - 15.4478) < 1e-9)
    assert.ok(Math.abs(limits!.lcl - 6.5522) < 1e-9)
    const c = rows.find(r => r.entry.key === 'c')!
    assert.deepEqual([c.role, c.out, c.delta], ['target', true, 5])
    assert.deepEqual(rows.filter(r => r.role === 'baseline').map(r => r.entry.key), ['a', 'b'])
  }
})

test('a baseline measurement is never judged against the band it forms', () => {
  // μ 12.5, median 10.5, MAD 1 → σ 1.4826, +3σ 16.9478: 20 is past it.
  const entries = prepareEntries([9, 10, 11, 20].map((v, i) => meanEntry(`b${i}`, 'R', v)))
  const { rows, centres } = trendRows(entries, 'B', COL, 'MEAN', true, new Set(['b0', 'b1', 'b2', 'b3']))
  assert.ok(Math.abs(centres.get('R')!.limits!.ucl - 16.9478) < 1e-9)
  assert.deepEqual(rows.map(r => r.out), [false, false, false, false])
  assert.equal(rows[3]!.delta, 7.5)
})

test('a recipe with under two baseline values gets no band and says why', () => {
  const entries = prepareEntries([
    meanEntry('a', 'R', 10), meanEntry('b', 'R', 50),
    meanEntry('q1', 'Q', 1), meanEntry('q2', 'Q', 2), meanEntry('q3', 'Q', 3)
  ])
  const { rows, centres } = trendRows(entries, 'B', COL, 'MEAN', true, new Set(['a']))
  // One pinned value is a centre without a spread.
  assert.deepEqual(centres.get('R'), { mu: 10, n: 1, limits: null, reason: '기준 표본 부족' })
  assert.deepEqual([rows[1]!.delta, rows[1]!.out], [40, false])
  // Baselines are per recipe: Q pinned none, so it has no reference at all.
  assert.deepEqual(centres.get('Q'), { mu: null, n: 0, limits: null, reason: '기준 표본 부족' })
  assert.equal(rows.find(r => r.entry.key === 'q3')!.delta, null)
})

test('a baseline that names nothing in the group leaves the group band as it was', () => {
  const entries = prepareEntries([meanEntry('a', 'R', 10), meanEntry('b', 'R', 12)])
  assert.deepEqual(
    trendRows(entries, 'B', COL, 'MEAN', true, new Set(['gone'])),
    trendRows(entries, 'B', COL, 'MEAN', true)
  )
})

// 포인트별 비교's FAILED · Valid FALSE toggle. Point 4 is a repeat-lap point whose
// last lap FAILED after a valid one; point 2's only row is FAILED.
const lapData = [
  row('1', 10),
  row('2', 20, { State: 'FAILED' }),
  row('3', 30, { Valid: false }),
  row('4', 40),
  row('4', 44, { State: 'FAILED' })
]

test('pointValues keeps every row by default, and the last VALID lap when asked', () => {
  const [entry] = prepareEntries([{ source: source('a'), payload: payload([], lapData) }])
  // Included (default): unchanged — the last lap wins, valid or not.
  assert.deepEqual([...pointValues(entry!, 'Block 1', COL)], [['1', 10], ['2', 20], ['3', 30], ['4', 44]])
  assert.deepEqual([...measurementStats(entry!, 'Block 1', COL)!.points], [['1', 10], ['2', 20], ['3', 30], ['4', 44]])
  // Excluded: a point with no valid row is gone; point 4 falls back to its valid lap.
  assert.deepEqual([...pointValues(entry!, 'Block 1', COL, true)], [['1', 10], ['4', 40]])
})

test('pointScope swaps only the point values, and counts the rows the toggle decides', () => {
  const entries = prepareEntries([
    { source: source('a'), payload: payload([], lapData) },
    { source: source('b'), payload: payload([], [row('1', 11), row('2', 21)]) }
  ])
  const { rows } = trendRows(entries, 'Block 1', COL, 'MEAN', true)
  const included = pointScope(rows, 'Block 1', COL, false)
  assert.equal(included.rows, rows)
  assert.equal(included.invalid, 3)
  const excluded = pointScope(rows, 'Block 1', COL, true)
  assert.equal(excluded.invalid, 3)
  assert.deepEqual(excluded.rows.map(r => [...r.stats!.points]), [[['1', 10], ['4', 40]], [['1', 11], ['2', 21]]])
  // Section 01's statistics ride along untouched.
  assert.deepEqual(excluded.rows.map(r => r.stats!.MEAN), rows.map(r => r.stats!.MEAN))
  // Point stability follows: point 2 is left with one value, so no σ.
  const sd = (scope: typeof included) => pointStability(pointMatrix(
    scope.rows.map(r => ({ key: r.entry.key, points: r.stats!.points })), 'mean', null
  )).find(s => s.point === '2')!.sd
  assert.notEqual(sd(included), null)
  assert.equal(sd(excluded), null)
})

test('tipRuns groups the measurements one tip made; one that names no tip stays in the run around it', () => {
  const h = (time: number, tip: string | null, mileage: number | null = null, pickUp: string | null = null) =>
    ({ key: String(time), time, notCompleted: 0, approach: null, mileage, tip, tipWidth: null, pickUp })
  assert.deepEqual(tipRuns([h(1, null), h(2, 'A'), h(3, null), h(4, 'B'), h(5, 'B')]), [
    { from: 0, to: 2, tip: 'A' }, { from: 3, to: 4, tip: 'B' }
  ])
  // The same seat, re-picked: a new run under the same name.
  assert.deepEqual(tipRuns([h(1, 'A', 900, 'p1'), h(2, 'A', 10, 'p2')]), [
    { from: 0, to: 0, tip: 'A' }, { from: 1, to: 1, tip: 'A' }
  ])
  assert.deepEqual(tipRuns([]), [])
  // Two at one time: the change is where the tip is another, not the first with that time.
  assert.deepEqual(tipRuns([h(1, 'A'), h(2, 'A'), h(2, 'B')]), [{ from: 0, to: 1, tip: 'A' }, { from: 2, to: 2, tip: 'B' }])
})

test('pointIssues speaks of the row the value came from, and of the last row where there is no value', () => {
  const [entry] = prepareEntries([{ source: source('a'), payload: payload([], [
    row('1', 1), row('2', 2, { State: 'FAILED' }), row('3', 3, { Valid: false }),
    // A good lap, then a failed one: 포함 shows the failed value, 제외 the good one.
    row('4', 10), row('4', 99, { State: 'FAILED' }),
    // A failed lap with a value, then a good row with none: the value is still the failed one's.
    row('5', 99, { State: 'FAILED' }), row('5', null),
    row('6', null, { State: 'STOPPED' })
  ]) }])
  const issues = (validOnly: boolean) => Object.fromEntries(pointIssues(entry!, 'Block 1', COL, validOnly))
  assert.deepEqual(issues(false), { 2: 'FAILED', 3: 'Valid FALSE', 4: 'FAILED', 5: 'FAILED', 6: 'STOPPED' })
  assert.deepEqual(issues(true), { 2: 'FAILED', 3: 'Valid FALSE', 6: 'STOPPED' })
})

test('trendAnswer counts what was judged, and says so when nothing could be', () => {
  const at = (key: string, value: number) => ({ source: source(key, { lotId: key }), payload: payload(summaryOf('1', { MEAN: value }), []) })
  const read = (values: Record<string, number>, on = true, pins?: Set<string>) => {
    const { rows, centres } = trendRows(prepareEntries(Object.entries(values).map(([k, v]) => at(k, v))), '1', COL, 'MEAN', on, pins)
    return trendAnswer(rows, centres, on)
  }
  const calm = { a: 10, b: 11, c: 9, d: 10.5, e: 9.5 }
  assert.equal(read(calm), '판정한 5건이 모두 기준 범위 안입니다')
  assert.equal(read({ ...calm, f: 16 }), '기준 범위 밖 1건 · f·3')
  assert.equal(read({ ...calm, f: 16, g: 17, h: 18, i: 19 }, true, new Set(['a', 'b', 'c'])), '기준 범위 밖 4건 · f·3, g·3, h·3 외 1건')
  assert.equal(read(calm, true, new Set(['a'])), '기준 값이 2건이 될 때까지 판정을 보류합니다')
  // Every measurement is the baseline: there is a band, and nothing to hold against it.
  assert.equal(read({ a: 10, b: 11 }, true, new Set(['a', 'b'])), '기준 말고는 판정할 측정이 없습니다')
  assert.equal(read({ a: 10 }), '값이 있는 측정이 2건 이상이어야 기준 범위를 냅니다')
  assert.equal(read(calm, false), '값이 있는 측정 5건 · 기준 범위를 껐습니다')
  assert.equal(read({}), '이 블록과 항목의 값이 있는 측정이 없습니다')
})

test('a measurement whose time cannot be read goes last and is never printed as NaN', () => {
  const at = (key: string, day: string) => ({ source: source(key, { formattedDate: day }), payload: payload([], []) })
  assert.deepEqual(prepareEntries([at('x', ''), at('b', '2026-10-02'), at('a', '2026-10-01')]).map(e => e.key), ['a', 'b', 'x'])
  assert.equal(shortTime(Number.NaN), '시각 미상')
})

test('pointMatrix leaves Δ blank where the reference measurement has no point values', () => {
  const series = [{ key: 'a', points: new Map<string, number>() }, { key: 'b', points: new Map([['1', 4]]) }]
  assert.deepEqual(pointMatrix(series, 'first', null).baseline, [null])
  assert.deepEqual([pointMatrix(series, 'selected', 'a').baseline, pointMatrix(series, 'selected', 'a').baselineUsed], [[null], 'selected'])
})
