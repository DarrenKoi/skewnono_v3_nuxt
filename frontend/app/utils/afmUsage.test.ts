// Pure-logic tests for afmUsage. Run: node --test app/utils/afmUsage.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AfmFileRow } from '~/composables/useAfmDetailApi'
import {
  comparePeriods,
  dailyUsage,
  dayBand,
  dayLabel,
  dayRows,
  hourGrid,
  hourOf,
  inWindow,
  latestDay,
  recipeRank,
  usageRows,
  usageSummary,
  usageWindow,
  usageDays
} from './afmUsage.ts'

let seq = 0
const row = (day: string | null, extra: Partial<AfmFileRow> = {}): AfmFileRow => ({
  filename: `f${String(++seq).padStart(4, '0')}`,
  recipe_name: 'R',
  lot_id: 'L',
  slot_number: '01',
  measured_info: '',
  formatted_date: day,
  time: '070000',
  point_count: 5,
  not_completed_count: 0,
  invalid_count: 0,
  ...extra
})

// What the office sends today: the failure columns null on every row.
const OFFICE = { not_completed_count: null, invalid_count: null }

test('an N-day window ends today, today included, and is exactly N days', () => {
  const rows = [row('2026-10-07'), row('2026-10-01'), row('2026-09-30'), row('2026-10-08')]
  const window = usageWindow(usageRows(rows), 7, '2026-10-07')!
  assert.deepEqual(window, ['2026-10-01', '2026-10-07'])
  assert.equal(usageDays(window).length, 7)
  assert.deepEqual(inWindow(usageRows(rows), window).map(r => r.day), ['2026-10-07', '2026-10-01'])
  // A window crosses a month end on calendar days.
  assert.deepEqual(usageDays(usageWindow(usageRows(rows), 30, '2026-10-07')!).slice(0, 2), ['2026-09-08', '2026-09-09'])
})

test('전체 spans the first to the last measured day; undated rows are in no window', () => {
  const rows = [row('2026-10-05'), row(null), row('2026-10-02'), row('')]
  const window = usageWindow(usageRows(rows), null, '2026-10-07')!
  assert.deepEqual(window, ['2026-10-02', '2026-10-05'])
  const all = usageRows(rows)
  assert.equal(all.filter(r => r.day === null).length, 2)
  assert.equal(inWindow(all, window).length, 2)
  assert.equal(usageWindow(usageRows([row(null)]), null, '2026-10-07'), null)
})

test('every day of the window is there, idle ones with nothing measured', () => {
  const days = usageDays(['2026-10-01', '2026-10-04'])
  const rows = usageRows([row('2026-10-01'), row('2026-10-04'), row('2026-10-04'), row('2026-09-01'), row(null)])
  assert.deepEqual(days, ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'])
  assert.deepEqual(dailyUsage(rows, days).map(d => d.count), [1, 0, 0, 2])
})

test('recipes rank by count, then name, with the change between the two periods', () => {
  const made = (counts: Record<string, number>) => usageRows(Object.entries(counts).flatMap(([recipe_name, n]) =>
    Array.from({ length: n }, () => row('2026-10-01', { recipe_name }))))
  const rows = made({ 'B': 2, 'A': 2, 'C': 3, '': 1 })
  assert.deepEqual(recipeRank(rows, { now: rows, before: made({ A: 5, C: 1 }) }), [
    { recipe: 'C', count: 3, change: 2 },
    { recipe: 'A', count: 2, change: -3 },
    { recipe: 'B', count: 2, change: 2 },
    { recipe: '', count: 1, change: 1 }
  ])
  assert.deepEqual(recipeRank(made({ A: 1 }), null), [{ recipe: 'A', count: 1, change: null }])
})

test('two periods are compared up to the same time of their last days', () => {
  // Read at 10:30 on 10-14: the last seven days against 10-01 ~ 10-07.
  const at = (filename: string, day: string, extra: Partial<AfmFileRow>) => row(day, { filename, ...extra })
  const rows = usageRows([
    at('first', '2026-10-01', {}),
    at('early', '2026-10-07', { measured_time: '103000' }),
    at('late', '2026-10-07', { measured_time: '103001' }),
    // When these started nobody knows, so they are on neither last day.
    at('session', '2026-10-07', { measured_time: null, time: '070000' }),
    at('timeless', '2026-10-07', { measured_time: null, time: null }),
    at('untimed but earlier', '2026-10-08', { measured_time: null, time: null }),
    at('now', '2026-10-14', { measured_time: '093000' }),
    at('just now', '2026-10-14', { measured_time: '103001' }),
    at('this session', '2026-10-14', { measured_time: null, time: '070000' })
  ])
  const names = (window: [string, string]) => {
    const both = comparePeriods(rows, window, '10:30:00')
    return both && [both.now, both.before].map(of => of.map(r => r.row.filename))
  }
  assert.deepEqual(names(['2026-10-08', '2026-10-14']), [['untimed but earlier', 'now'], ['first', 'early']])
  // The list does not reach back that far: a smaller count would read as a rise.
  assert.equal(names(['2026-10-07', '2026-10-13']), null)
  assert.equal(comparePeriods([], ['2026-10-08', '2026-10-14'], '10:30:00'), null)
})

test('the hour is the head of a 4- or 6-digit code; null and NA have none', () => {
  assert.equal(hourOf('0705'), 7)
  assert.equal(hourOf('235959'), 23)
  assert.equal(hourOf('000000'), 0)
  for (const bad of [null, undefined, '', 'NA', '7', '2500', '07:05:00', '12345', '1260', '126099']) assert.equal(hourOf(bad), null)
  assert.equal(usageRows([row('2026-10-01', { time: '0705' })])[0]!.clock, '07:05:00')
})

test('the hour grid leaves out measurements with no start of their own and counts them', () => {
  const days = ['2026-10-01', '2026-10-02']
  const grid = hourGrid(usageRows([
    row('2026-10-01', { measured_time: '070000' }),
    row('2026-10-01', { measured_time: '075959' }),
    row('2026-10-02', { measured_time: '2300' }),
    row('2026-10-02', { measured_time: null, time: null }),
    // A session's time is not when the measurement started.
    row('2026-10-02', { measured_time: null, time: '070000' })
  ]), days)
  assert.deepEqual(grid.cells.sort(), [[0, 7, 2], [1, 23, 1]])
  assert.equal(grid.max, 2)
  assert.equal(grid.missing, 2)
  assert.deepEqual(hourGrid([], days), { cells: [], max: 0, missing: 0 })
})

test('a null point_count stays out of the sum and is counted', () => {
  const summary = usageSummary(usageRows([
    row('2026-10-01', { point_count: 5 }),
    row('2026-10-01', { point_count: 0 }),
    row('2026-10-02', { point_count: null }),
    row('2026-10-02', { point_count: undefined, recipe_name: 'S', lot_id: '' })
  ]))
  assert.equal(summary.points, 5)
  assert.equal(summary.pointsMissing, 2)
  assert.equal(summary.count, 4)
  assert.equal(summary.activeDays, 2)
  assert.equal(summary.perActiveDay, 2)
  assert.equal(summary.recipes, 2)
  assert.equal(summary.lots, 1)
})

test('an empty window averages over nothing', () => {
  const summary = usageSummary([])
  assert.equal(summary.perActiveDay, null)
  assert.deepEqual([summary.notCompleted, summary.invalid], [{ hit: 0, known: 0 }, { hit: 0, known: 0 }])
})

test('all-null failure columns are "no data", not zeros', () => {
  const days = ['2026-10-01', '2026-10-02']
  const rows = usageRows([row('2026-10-01', OFFICE), row('2026-10-02', OFFICE)])
  assert.deepEqual(dailyUsage(rows, days).map(d => d.notCompleted.known + d.invalid.known), [0, 0])
  assert.deepEqual(usageSummary(rows).notCompleted, { hit: 0, known: 0 })
})

test('a mixed set judges only the measurements that have the value', () => {
  const days = ['2026-10-01', '2026-10-02']
  const rows = usageRows([
    row('2026-10-01', { not_completed_count: 2, invalid_count: null }),
    row('2026-10-01', { not_completed_count: 0, invalid_count: 3 }),
    row('2026-10-02', OFFICE),
    row('2026-10-02', { not_completed_count: null, invalid_count: 0 }),
    // Outside the days drawn: neither a bar nor a missing count.
    row('2026-09-01', { not_completed_count: 9, invalid_count: 9 })
  ])
  assert.deepEqual(dailyUsage(rows, days), [
    { count: 2, notCompleted: { hit: 1, known: 2 }, invalid: { hit: 1, known: 1 } },
    { count: 2, notCompleted: { hit: 0, known: 0 }, invalid: { hit: 0, known: 1 } }
  ])
  // b < total: two of the four in-window measurements carry not_completed_count.
  const summary = usageSummary(inWindow(rows, ['2026-10-01', '2026-10-02']))
  assert.deepEqual([summary.notCompleted, summary.invalid], [{ hit: 1, known: 2 }, { hit: 1, known: 2 }])
  assert.equal(summary.count, 4)
})

test('the day band is the day\'s share of the plot, and nothing for a day not drawn', () => {
  const grid = { left: 40, right: 12, top: 36, bottom: 28 }
  const days = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']
  assert.deepEqual(dayBand(days, '2026-10-03', grid), {
    left: 'calc(40px + (100% - 52px) * 2 / 4)',
    width: 'calc((100% - 52px) / 4)',
    top: '36px',
    bottom: '28px'
  })
  assert.equal(dayBand(days, '2026-09-30', grid), null)
  assert.equal(dayBand(days, null, grid), null)
})

test('the selected day lists newest first, timeless measurements last', () => {
  const rows = usageRows([
    row('2026-10-01', { filename: 'b', time: '070000' }),
    row('2026-10-01', { filename: 'd', time: null }),
    row('2026-10-01', { filename: 'c', time: '0930' }),
    row('2026-10-01', { filename: 'a', time: '070000' }),
    row('2026-10-03', { filename: 'z' }),
    row(null, { filename: 'n' })
  ])
  assert.deepEqual(dayRows(rows, '2026-10-01').map(r => r.row.filename), ['c', 'a', 'b', 'd'])
  assert.equal(latestDay(rows), '2026-10-03')
  assert.equal(latestDay(usageRows([row(null)])), null)
})

test('the hour is the measurement\'s own start; a session\'s time is told apart', () => {
  // On MAP608 `time` is the session's: three measurements, one `time`.
  const rows = usageRows([
    row('2026-10-07', { time: '070000', measured_time: '093000' }),
    row('2026-10-07', { time: '070000', measured_time: null }),
    row('2026-10-07', { time: null, measured_time: null })
  ])
  assert.deepEqual(rows.map(r => [r.hour, r.clock, r.session]), [[9, '09:30:00', false], [null, '07:00:00', true], [null, '', false]])
})

test('a day is labelled with its weekday', () => {
  assert.deepEqual(['2026-12-27', '2026-10-01'].map(dayLabel), ['12/27 (일)', '10/01 (목)'])
})
