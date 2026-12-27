import test from 'node:test'
import assert from 'node:assert/strict'
import type { AfmDetailRow } from '~/composables/useAfmDetailApi'
import { lapCount, lapRows, openingType, pointImages, pointNames, pointReadings, profileSection, reviewOrder, shownImage } from './afmDetail.ts'

const H = 'Bottom_H (nm)'
const row = (point: string, value: number | null, extra: Record<string, unknown> = {}) =>
  ({ measurement_point: point, State: 'COMPLETED', Valid: true, [H]: value, ...extra }) as unknown as AfmDetailRow

test('pointNames: a site-form key reads as its site number and position', () => {
  const names = pointNames(['0028_X-003_Y-001_0001', '0001_X000_Y000_0001'])
  assert.deepEqual(names.get('0028_X-003_Y-001_0001'), { no: '0028', site: 'X-3 Y-1' })
  assert.deepEqual(names.get('0001_X000_Y000_0001'), { no: '0001', site: 'X0 Y0' })
})

test('pointNames: points that share a site are told apart, a plain key is itself', () => {
  const names = pointNames(['0002_X-001_Y000_0001', '0002_X-001_Y000_0002', '0003_X000_Y-001_0001'])
  assert.deepEqual([...names.values()].map(name => name.no), ['0002-1', '0002-2', '0003'])
  assert.deepEqual(pointNames(['0007']).get('0007'), { no: '0007', site: '' })
})

test('lapRows: a repeat recipe shows one lap at a time, the last unless one is asked for', () => {
  const rows = [row('0001', 10), row('0002', 20), row('0001', 11), row('0002', 21), row('0001', 12)]
  assert.equal(lapCount(rows), 3)
  // 0002 stopped after two laps: its own last reading, not a hole.
  assert.deepEqual(lapRows(rows, 0).map(r => r[H]), [12, 21])
  assert.deepEqual(lapRows(rows, 1).map(r => r[H]), [10, 20])
  assert.deepEqual(lapRows(rows, 3).map(r => r[H]), [12])
  assert.equal(lapCount([]), 0)
})

test('pointReadings: every point is listed, with what is wrong with its reading', () => {
  const readings = pointReadings(
    ['0001', '0002', '0003', '0004'],
    [row('0001', 43), row('0002', 40, { Valid: false }), row('0003', null, { State: 'FAILED' })],
    H,
    42
  )
  assert.deepEqual(readings.map(({ point, value, delta, issue }) => ({ point, value, delta, issue })), [
    { point: '0001', value: 43, delta: 1, issue: null },
    { point: '0002', value: 40, delta: -2, issue: 'Valid FALSE' },
    { point: '0003', value: null, delta: null, issue: 'FAILED' },
    // No row in this block: nothing was read, which is not a failure.
    { point: '0004', value: null, delta: null, issue: null }
  ])
})

test('pointReadings: an unknown Valid is not an issue, and no MEAN means no Δ', () => {
  const [reading] = pointReadings(['0001'], [row('0001', 43, { Valid: null })], H, null)
  assert.equal(reading!.issue, null)
  assert.equal(reading!.delta, null)
})

test('reviewOrder: points to check first, then the farthest from the mean', () => {
  const readings = pointReadings(
    ['0001', '0002', '0003', '0004', '0005'],
    [row('0001', 43), row('0002', 90, { Valid: false }), row('0003', 38), row('0004', 42.5)],
    H,
    42
  )
  const { check, rest } = reviewOrder(readings)
  assert.deepEqual(check.map(r => r.point), ['0002'])
  assert.deepEqual(rest.map(r => r.point), ['0003', '0001', '0004', '0005'])
})

const named = (...names: string[]) => names.map(name => ({ name, url: `/${name}` }))

test('pointImages: point order, each with the point its name ends in; no point first', () => {
  const images = pointImages(named('a_0002_Height.webp', 'a_C_Result.webp', 'a_0001_Height.webp'), ['0001', '0002'])
  assert.deepEqual(images.map(({ point, kind }) => [point, kind]), [['', 'Result'], ['0001', 'Height'], ['0002', 'Height']])
})

test('shownImage: the point has its own image, a picked one, or none — never another point\'s', () => {
  const images = pointImages(named('a_0001_Height.webp', 'a_0001_Phase.webp', 'a_0002_Height.webp', 'a_C_Result.webp'), ['0001', '0002', '0003'])
  assert.equal(shownImage(images, '0001', '')?.name, 'a_0001_Height.webp')
  assert.equal(shownImage(images, '0001', 'a_0001_Phase.webp')?.name, 'a_0001_Phase.webp')
  assert.equal(shownImage(images, '0001', 'a_C_Result.webp')?.name, 'a_C_Result.webp')
  assert.equal(shownImage(images, '0003', ''), undefined)
  // A list with no point in any name (Align) opens on its first image.
  assert.equal(shownImage(pointImages(named('a_1_Result.webp', 'a_2_Result.webp'), ['0001']), '0001', '')?.name, 'a_1_Result.webp')
})

test('openingType: Result, else the first type that has images once every list is known', () => {
  const list = (n: number, loaded = true) => ({ loaded, failed: false, images: named(...Array.from({ length: n }, (_, i) => `${i}`)) })
  assert.equal(openingType({ tiff: list(3), capture: list(0, false), tip: list(0, false), align: list(0, false) }), 'tiff')
  assert.equal(openingType({ tiff: list(0), capture: list(4), tip: list(0), align: list(2) }), 'capture')
  // Not yet answered: nothing is skipped over a list that may still fill.
  assert.equal(openingType({ tiff: list(0), capture: list(0, false), tip: list(5), align: list(0) }), 'tiff')
  assert.equal(openingType({ tiff: list(0), capture: list(0), tip: list(0), align: list(0) }), null)
  // A failed Result stays open, to be retried; another failed list is passed over,
  // and never lets the measurement be called one without images.
  const failed = { ...list(0, false), failed: true }
  assert.equal(openingType({ tiff: failed, capture: list(4), tip: list(0), align: list(0) }), 'tiff')
  assert.equal(openingType({ tiff: list(0), capture: failed, tip: list(1), align: list(0) }), 'tip')
  assert.equal(openingType({ tiff: list(0), capture: failed, tip: list(0), align: list(0) }), 'tiff')
})

test('profileSection: the mean of the scan lines around one Y, holes left out', () => {
  const points = [0, 1, 2, 3, 4, 5].flatMap(y => [0, 1].map(x => ({ x, y, z: x === 1 && y === 2 ? null : x * 100 + y })))
  const ys = [0, 1, 2, 3, 4, 5]
  assert.deepEqual(profileSection(points, ys, 2, 1), { y: 2, lines: 1, data: [[0, 2]] })
  assert.deepEqual(profileSection(points, ys, 3, 3), { y: 3, lines: 3, data: [[0, 3], [1, 103.5]] })
  // At the edge there are fewer lines to average, and it says so.
  assert.deepEqual(profileSection(points, ys, 0, 3), { y: 0, lines: 2, data: [[0, 0.5], [1, 100.5]] })
  // The nearest scan line answers for a Y between two.
  assert.equal(profileSection(points, ys, 3.4, 1).y, 3)
})
