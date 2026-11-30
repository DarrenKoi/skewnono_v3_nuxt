import assert from 'node:assert/strict'
import test from 'node:test'

import { buildHwMonitorSeries, HW_MONITOR_SLOT_MS } from './hwMonitorChart.ts'

const point = (ts: string, avg: number | null, min: number | null = avg, max: number | null = avg) => ({
  ts, avg, min, max, last: null, changes: null, n_lines: 60, n_bad: 0
})

test('band is min plus a non-negative width, null where either edge is missing', () => {
  const series = buildHwMonitorSeries([
    point('2026-05-20T08:40:00', -1500, -1502, -1499),
    point('2026-05-20T08:50:00', 5, null, 6)
  ])
  assert.deepEqual(series.low.map(([, v]) => v), [-1502, null])
  assert.deepEqual(series.width.map(([, v]) => v), [3, null])
  assert.deepEqual(series.avg.map(([, v]) => v), [-1500, 5])
})

test('an offline gap becomes a null row so the line breaks instead of bridging', () => {
  const series = buildHwMonitorSeries([
    point('2026-05-20T08:00:00', 1),
    point('2026-05-20T08:10:00', 2),
    point('2026-05-20T09:30:00', 3)
  ])
  const xs = series.avg.map(([x]) => x)
  assert.equal(xs.length, 4)
  assert.equal(xs[2], xs[1]! + HW_MONITOR_SLOT_MS)
  assert.equal(series.avg[2]![1], null)
  assert.equal(series.nBad[2]![1], null)
})

test('consecutive slots insert nothing', () => {
  const series = buildHwMonitorSeries([
    point('2026-05-20T08:00:00', 1),
    point('2026-05-20T08:10:00', 2)
  ])
  assert.equal(series.avg.length, 2)
})
