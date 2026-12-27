// Pure-logic tests for afmTips. Run: node --test app/utils/afmTips.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AfmFileRow } from '~/composables/useAfmDetailApi'
import { lastTip, leadParam, recipeSpread, tipPoints, tipRange, tipRecipes, tipReseats, tipUnits, tipValue, widthIsPerTip } from './afmTips.ts'

const row = (n: number, extra: Partial<AfmFileRow> = {}): AfmFileRow => ({
  filename: `f${n}`,
  recipe_name: 'R',
  lot_id: 'L',
  slot_number: '01',
  measured_info: '',
  formatted_date: `2026-10-${String(n).padStart(2, '0')}`,
  time: '070000',
  tip_id: 'DT-NCHR_CM',
  tip_cassette_id: 'TC10',
  tip_port_no: '1',
  tip_slot_no: '3',
  tip_width: 40,
  approach_count_mean: 1,
  mileage_mean: 10,
  not_completed_count: 0,
  invalid_count: 0,
  ...extra
})

test('tipPoints keeps the measurements that name a tip, in time order', () => {
  const points = tipPoints([
    row(2, { tip_slot_no: null }),
    row(1),
    row(3, { tip_id: null }),
    row(4, { tip_id: undefined })
  ])
  assert.deepEqual(points.map(p => [p.key, p.type, p.tip]), [
    ['f1', 'DT-NCHR_CM', 'DT-NCHR_CM · TC10/1/3'],
    ['f2', 'DT-NCHR_CM', 'DT-NCHR_CM · TC10/1/?']
  ])
  assert.equal(points[0]!.time, Date.parse('2026-10-01 07:00:00'))
})

test('a measurement whose time cannot be read is never among the latest', () => {
  const lost = row(9, { formatted_date: '', time: '', tip_slot_no: '9' })
  assert.deepEqual(tipPoints([row(2), lost, row(1)]).map(p => p.key), ['f9', 'f1', 'f2'])
  // Nor does its tip come before one known to be in use.
  assert.deepEqual(tipUnits(tipPoints([lost, ...[1, 2, 3, 4, 5].map(n => row(n))])).map(t => t.tip.at(-1)), ['3', '9'])
})

test('tipUnits judges a tip against its own type, whatever slot it sits in', () => {
  const widths = [40, 41, 39, 40, 41, 39, 40, 60]
  const units = tipUnits(tipPoints([
    ...widths.map((tip_width, i) => row(i + 1, { tip_width, tip_slot_no: i < 4 ? '3' : '9' })),
    // Not recorded: out of the statistics, never an outlier.
    row(9, { tip_width: null, not_completed_count: null, tip_slot_no: '9' }),
    // Another type with a width that would be far out among the others.
    row(10, { tip_id: 'CDR-70', tip_width: 70 })
  ]))
  // Worst first across the types; one of its last five outside is 주의, none is
  // 정상, and too few measurements to draw any limit is 보류.
  assert.deepEqual(units.map(t => [t.tip, t.points.length, [...t.outside], t.recentOut, t.recentParams, t.state]), [
    ['DT-NCHR_CM · TC10/1/9', 5, [['f8', ['tipWidth']]], 1, ['tipWidth'], 'warn'],
    ['DT-NCHR_CM · TC10/1/3', 4, [], 0, [], 'ok'],
    ['CDR-70 · TC10/1/3', 1, [], 0, [], 'hold']
  ])
  const [worn, fine, held] = units
  assert.deepEqual(worn!.limits.tipWidth, fine!.limits.tipWidth)
  // Mileage is a counter, not a level: no limits however many values there are.
  assert.equal(worn!.limits.mileage, null)
  assert.deepEqual(held!.limits, { tipWidth: null, mileage: null, approach: null, notCompleted: null })
})

test('within one state the tip used last comes first', () => {
  const units = tipUnits(tipPoints([1, 2, 3, 4, 5, 6].map(n => row(n, { tip_slot_no: String(n % 3) }))))
  assert.deepEqual(units.map(t => [t.tip.at(-1), t.state]), [['0', 'ok'], ['2', 'ok'], ['1', 'ok']])
})

test('recipeSpread counts every measurement of the tip, the recipe with most outside first', () => {
  const widths = [40, 41, 39, 40, 60, 39, 61, 40]
  const [unit] = tipUnits(tipPoints(widths.map((tip_width, i) => row(i + 1, { tip_width, recipe_name: i < 4 ? 'A' : i < 7 ? 'B' : 'C' }))))
  assert.deepEqual(recipeSpread(unit!), [
    { recipe: 'B', count: 3, out: 2 },
    { recipe: 'A', count: 4, out: 0 },
    { recipe: 'C', count: 1, out: 0 }
  ])
})

test('a tip is judged on its last five measurements only', () => {
  const widths = [60, 40, 41, 39, 40, 41, 39, 40, 41, 39, 61, 40, 62]
  const points = tipPoints(widths.map((tip_width, i) => row(i + 1, {
    tip_width,
    tip_slot_no: i < 6 ? '3' : '9',
    recipe_name: i % 3 ? 'A' : 'B'
  })))
  // The newer tip went out twice in its last five; the older one's excursion
  // is six measurements back, so it no longer speaks for the tip.
  assert.deepEqual(tipUnits(points).map(t => [t.tip, t.outside.size, t.recentOut, t.state]), [
    ['DT-NCHR_CM · TC10/1/9', 2, 2, 'bad'],
    ['DT-NCHR_CM · TC10/1/3', 1, 0, 'ok']
  ])
  assert.deepEqual(tipRecipes(points), [{ recipe: 'A', count: 8 }, { recipe: 'B', count: 5 }])
})

test('an MCNT tip width is held against that tip, not its type', () => {
  assert.deepEqual(['MCNT-150', 'mcnt_500', 'DT-NCHR_CM'].map(widthIsPerTip), [true, true, false])
  // Two slots at their own levels: a type-wide band would straddle both and
  // miss the reading that left its own slot's.
  const low = [34, 34.2, 33.9, 34.1, 34, 36]
  const high = [39, 38.8, 39.1, 38.9, 39]
  const [warned, fine] = tipUnits(tipPoints([
    ...low.map((tip_width, i) => row(i + 1, { tip_id: 'MCNT-150', tip_width, mileage_mean: 5000 * i })),
    ...high.map((tip_width, i) => row(i + 10, { tip_id: 'MCNT-150', tip_width, tip_slot_no: '9' }))
  ]))
  assert.deepEqual([...warned!.outside], [['f6', ['tipWidth']]])
  assert.deepEqual([warned!.tip, warned!.state, fine!.state], ['MCNT-150 · TC10/1/3', 'warn', 'ok'])
  assert.ok(warned!.limits.tipWidth!.ucl < 36 && fine!.limits.tipWidth!.lcl > 36)
})

test('a type that records almost no width gets no width limits and no flags', () => {
  // 5EAP1501's OMCL-AC160TS: Tip Width is NaN on most measurements.
  const [omcl] = tipUnits(tipPoints(
    [null, null, 7, null, null, null, 7.1, null].map((tip_width, i) => row(i + 1, { tip_id: 'OMCL-AC160TS', tip_width }))
  ))
  assert.deepEqual([omcl!.limits.tipWidth, omcl!.outside.size, omcl!.state], [null, 0, 'ok'])
})

test('an MCNT tip with too few widths and nothing else to judge is held, not called normal', () => {
  // Info-only measurements: no rows, so every aggregate is null and the only
  // limit there can be is the tip's own width band. Slot 9 has one reading.
  const bare = { approach_count_mean: null, mileage_mean: null, not_completed_count: null, invalid_count: null }
  const by = new Map(tipUnits(tipPoints([
    ...[1, 2, 3, 4, 5].map(n => row(n, { ...bare, tip_id: 'MCNT-150', tip_width: 35 })),
    row(6, { ...bare, tip_id: 'MCNT-150', tip_width: 35, tip_slot_no: '9' })
  ])).map(t => [t.tip, t]))
  assert.deepEqual([by.get('MCNT-150 · TC10/1/3')!.state, by.get('MCNT-150 · TC10/1/9')!.state], ['ok', 'hold'])
  assert.equal(by.get('MCNT-150 · TC10/1/9')!.limits.tipWidth, null)
})

test('a limit never goes below zero: nothing these values measure can', () => {
  // A type whose widths are spread wide enough that median - 3σ is negative.
  const [unit] = tipUnits(tipPoints([5, 60, 120, 30, 90, 150, 10].map((tip_width, i) => row(i + 1, { tip_width }))))
  const width = unit!.limits.tipWidth!
  assert.equal(width.lcl, 0)
  assert.ok(width.ucl > 150)
})

test('tipRange prints a count in whole numbers and says when there is no range', () => {
  const limits = { mu: 1, sigma: 1.15, ucl: 4.45, lcl: 0 }
  assert.deepEqual([tipRange('notCompleted', limits), tipRange('approach', limits), tipRange('tipWidth', null)], ['0 – 4', '0.00 – 4.45', '기준 범위 없음'])
  assert.deepEqual([tipValue('mileage', 141015.4), tipValue('notCompleted', 2), tipValue('tipWidth', null)], ['141,015', '2', '–'])
})

test('lastTip is the tip of the tool\'s latest measurement, and unknown when that one names none', () => {
  assert.equal(lastTip([row(1), row(2, { tip_slot_no: '9' })]), 'DT-NCHR_CM · TC10/1/9')
  assert.equal(lastTip([row(1), row(2, { tip_id: null })]), null)
  assert.equal(lastTip([row(1, { formatted_date: '', time: '' })]), null)
  assert.equal(lastTip([]), null)
})

test('a tip with no value to hold against a range is held, however well its type is known', () => {
  const none = { tip_slot_no: '9', tip_width: null, approach_count_mean: null, not_completed_count: null }
  const units = tipUnits(tipPoints([...[1, 2, 3, 4, 5].map(n => row(n)), row(6, none), row(7, { ...none, tip_slot_no: '7' }), row(8, { tip_slot_no: '7' })]))
  assert.deepEqual(units.map(t => [t.tip.at(-1), t.state, t.recentJudged]), [['7', 'ok', 1], ['3', 'ok', 5], ['9', 'hold', 0]])
})

test('leadParam opens on the trouble: the latest, then any before it, then whatever was recorded', () => {
  const lead = (rows: Partial<AfmFileRow>[]) => leadParam(tipUnits(tipPoints(rows.map((r, i) => row(i + 1, r))))[0]!)
  const fine = Array.from({ length: 12 }, () => ({}))
  assert.equal(lead([...fine, { not_completed_count: 9 }]), 'notCompleted')
  assert.equal(lead([{ tip_width: 90 }, ...fine]), 'tipWidth')
  assert.equal(lead(fine), 'approach')
  assert.equal(lead(fine.map(() => ({ approach_count_mean: null }))), 'tipWidth')
  assert.equal(lead([{ approach_count_mean: null, tip_width: null, not_completed_count: null }]), 'mileage')
})

test('tipReseats finds a new tip in the same seat: Mileage falls and the pick-up is new', () => {
  const points = (mileages: number[], picks: (string | null)[]) =>
    tipPoints(mileages.map((mileage_mean, i) => row(i + 1, { mileage_mean, last_pick_up_time: picks[i]!, recipe_name: i % 2 ? 'B' : 'A' })))
  const reseats = (all: ReturnType<typeof points>, recipe?: string) =>
    tipReseats(tipUnits(all.filter(p => !recipe || p.recipe === recipe))[0]!, all)
  const worn = points([900, 950, 12, 40], ['a', 'a', 'b', 'b'])
  assert.deepEqual(reseats(worn), [2])
  // Narrowed to a recipe, the change stays between the measurements around it.
  assert.deepEqual([reseats(worn, 'A'), reseats(worn, 'B')], [[1], [1]])
  // Where the list has no pick-up time, a fall alone marks nothing.
  assert.deepEqual(reseats(points([900, 950, 12, 40], [null, null, null, null])), [])
  // Two measurements that are neighbours only once narrowed make no change.
  assert.deepEqual(reseats(points([100, 110, 10], ['a', 'b', 'b']), 'A'), [])
})
