// Pure-logic tests for afmSearch. Run: node --test app/utils/afmSearch.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AfmMeasurement } from '~/composables/useAfmCart'
import type { AfmFileRow } from '~/composables/useAfmDetailApi'
import { dateWindow, filterMeasurements, isSessionTime, latestToAdd, repeatCounts, sortMeasurements, toMeasurement, uniqueFiles } from './afmSearch.ts'

const row = (recipeName: string, lotId: string, formattedDate: string): AfmMeasurement => ({
  filename: `#${formattedDate}#${recipeName}#${lotId}#.csv`,
  recipeName,
  lotId,
  slotNumber: '01',
  measuredInfo: 'standard',
  formattedDate
})

const rows = [
  row('CMP_POST', 'T7HQR16', '2026-04-24 09:30:00'),
  row('ETCH_TRIM', 'T3HQR17', '2026-04-23 08:30:00'),
  row('CMP_POST', 'CRAP119', '2026-04-22'),
  row('ETCH_TRIM', 'T7HQR1A', '2026-04-13 08:30:00')
]
const today = '2026-04-24'
const all = { query: '', recipes: [], days: null, today }

test('dateWindow: a preset counts back from today; no preset is the span of the list', () => {
  assert.deepEqual(dateWindow(rows, null, today), ['2026-04-13', '2026-04-24'])
  assert.deepEqual(dateWindow(rows, 1, today), ['2026-04-24', '2026-04-24'])
  assert.deepEqual(dateWindow(rows, 3, today), ['2026-04-22', '2026-04-24'])
  // A tool that last measured days ago: the window is still today's.
  assert.deepEqual(dateWindow(rows, 3, '2026-05-01'), ['2026-04-29', '2026-05-01'])
  assert.deepEqual(dateWindow([], 3, today), ['2026-04-22', '2026-04-24'])
  assert.equal(dateWindow([], null, today), null)
})

test('filterMeasurements: each filter narrows, and they combine', () => {
  assert.equal(filterMeasurements(rows, all).length, 4)
  assert.equal(filterMeasurements(rows, { ...all, days: 1 }).length, 1)
  assert.equal(filterMeasurements(rows, { ...all, days: 3 }).length, 3)
  assert.equal(filterMeasurements(rows, { ...all, recipes: ['ETCH_TRIM'] }).length, 2)
  // Every word of the box must be somewhere in the row, in any order.
  assert.equal(filterMeasurements(rows, { ...all, query: 't7hqr' }).length, 2)
  assert.deepEqual(filterMeasurements(rows, { ...all, query: ' T7  cmp ' }).map(r => r.lotId), ['T7HQR16'])
  assert.deepEqual(
    filterMeasurements(rows, { ...all, query: 't7', recipes: ['ETCH_TRIM'] }).map(r => r.lotId),
    ['T7HQR1A']
  )
  assert.deepEqual(filterMeasurements([], { ...all, days: 3 }), [])
  // A row with no date stays in 전체 and leaves every dated window.
  const undated = [...rows, row('CMP_POST', 'X', '')]
  assert.equal(filterMeasurements(undated, { ...all, query: 'cmp' }).length, 3)
  assert.equal(filterMeasurements(undated, { ...all, days: 30 }).length, 4)
  assert.deepEqual(dateWindow(undated, null, today), ['2026-04-13', '2026-04-24'])
  // Nothing measured today: "오늘" is empty, it does not fall back to the newest day.
  assert.deepEqual(filterMeasurements(rows, { ...all, days: 1, today: '2026-04-25' }), [])
})

test('toMeasurement: folds the time into the date; a missing cell becomes an empty string', () => {
  const full = toMeasurement({
    filename: 'a.csv', recipe_name: 'CMP_POST', lot_id: 'T7HQR16', slot_number: '01',
    measured_info: 'standard', formatted_date: '2026-04-24', time: '0930', has_data: true
  })
  assert.equal(full.formattedDate, '2026-04-24 09:30:00')
  assert.equal(full.hasData, true)
  // What an office row might leave out, however the type reads.
  const bare = toMeasurement({ filename: 'b.csv', time: '093000' } as AfmFileRow)
  assert.deepEqual(
    [bare.recipeName, bare.lotId, bare.slotNumber, bare.measuredInfo, bare.formattedDate],
    ['', '', '', '', '']
  )
  assert.deepEqual(filterMeasurements([full, bare], { ...all, query: 'cmp t7' }), [full])
})

test('toMeasurement: keeps what the list says of the rows and the tip, and null where it says nothing', () => {
  const said = toMeasurement({
    filename: 'a.csv', recipe_name: 'R', lot_id: 'L', slot_number: '01', measured_info: '', formatted_date: '2026-04-24',
    not_completed_count: 0, invalid_count: 5, point_count: 36,
    tip_id: 'MCNT-500', tip_cassette_id: 'TC16', tip_port_no: '2', tip_slot_no: '5'
  })
  assert.deepEqual([said.notCompleted, said.invalid, said.points, said.tip], [0, 5, 36, 'MCNT-500 · TC16/2/5'])
  const silent = toMeasurement({ filename: 'b.csv' } as AfmFileRow)
  assert.deepEqual([silent.notCompleted, silent.invalid, silent.points, silent.tip], [null, null, null, ''])
})

test('repeatCounts: one Lot and Slot measured more than once; a blank slot is no wafer to repeat', () => {
  const a = { ...row('R', 'L1', '2026-04-24'), slotNumber: '3' }
  const counts = repeatCounts([a, { ...a, filename: 'x' }, { ...a, slotNumber: '4' }, { ...a, slotNumber: '' }, { ...a, slotNumber: '' }])
  assert.deepEqual([...counts], [['L1|3', 2], ['L1|4', 1]])
})

test('sortMeasurements: the newest first within equals, and an unknown value last either way', () => {
  const at = (filename: string, day: string, notCompleted: number | null) => ({ ...row('R', 'L', day), filename, notCompleted })
  const list = [at('a', '2026-04-01', 0), at('b', '2026-04-03', 2), at('c', '2026-04-02', null), at('d', '2026-04-04', 0), at('e', '', 2)]
  const names = (key: 'time' | 'notCompleted', desc: boolean) => sortMeasurements(list, key, desc).map(r => r.filename).join('')
  assert.equal(names('time', true), 'dbcae')
  assert.equal(names('time', false), 'acbde')
  assert.equal(names('notCompleted', true), 'bedac')
  assert.equal(names('notCompleted', false), 'dabec')
})

test('latestToAdd: the newest of the result that are not in the group, up to the room left', () => {
  const list = rows.map((r, i) => ({ ...r, filename: String(i) }))
  // Whatever order the table is in.
  assert.deepEqual(latestToAdd(sortMeasurements(list, 'time', true), name => name === '1', 2).map(r => r.filename), ['0', '2'])
  assert.deepEqual(latestToAdd(list, () => false, 0), [])
})

test('a preset ends today: a row dated after it is in 전체 only', () => {
  const list = [row('A', 'L1', '2026-12-27 10:00:00'), row('A', 'L2', '2026-12-28 10:00:00')]
  const kept = (days: number | null) => filterMeasurements(list, { query: '', recipes: [], days, today: '2026-12-27' }).map(r => r.lotId)
  assert.deepEqual([kept(1), kept(7), kept(null)], [['L1'], ['L1'], ['L1', 'L2']])
})

test('a measurement with no recipe name can be picked by what the list calls it', () => {
  const list = [row('', 'L1', '2026-12-27'), row('A', 'L2', '2026-12-27')]
  assert.deepEqual(filterMeasurements(list, { query: '', recipes: ['이름 없음'], days: null, today: '2026-12-27' }).map(r => r.lotId), ['L1'])
})

test('uniqueFiles keeps one row per file name, which the pages key by', () => {
  const file = (filename: string, lot_id: string) => ({ filename, recipe_name: 'R', lot_id }) as AfmFileRow
  // The first, which is the one the measurement's own page reads.
  assert.deepEqual(uniqueFiles([file('a', '1'), file('b', '2'), file('a', '3')]).map(r => r.lot_id), ['1', '2'])
})

test('repeatCounts reads a slot the way 측정 상세 does: 07 is 7, and a blank one is unknown', () => {
  const at = (slotNumber: string) => ({ ...row('A', 'L', ''), slotNumber })
  assert.deepEqual([...repeatCounts([at('07'), at('7'), at(' '), at(' ')]).values()], [2])
})

test('isSessionTime tells a borrowed time from the measurement\'s own', () => {
  const at = (measured_time: string | null, time: string | null) => isSessionTime({ measured_time, time } as AfmFileRow)
  assert.deepEqual([at('070432', '070000'), at(null, '070000'), at(null, null), at('126000', '070000')], [false, true, false, true])
})
