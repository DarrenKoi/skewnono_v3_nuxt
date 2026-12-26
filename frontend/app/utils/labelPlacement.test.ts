import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placeLabel, type Rect } from './labelPlacement.ts'

const point = (x: number, y: number): Rect => ({ x, y, width: 10, height: 10 })
const label: Rect = { x: 0, y: 0, width: 60, height: 14 }

test('a lone label sits to the right of its point', () => {
  assert.deepEqual(placeLabel(point(100, 100), label, []), { x: 116, y: 98 })
})

test('labels of a tight cluster never cover each other', () => {
  const taken: Rect[] = []
  const spots = Array.from({ length: 12 }, (_, i) =>
    placeLabel(point(100 + (i % 4) * 12, 100 + Math.floor(i / 4) * 12), label, taken))
  for (const [i, a] of spots.entries()) {
    for (const b of spots.slice(i + 1)) {
      assert.ok(Math.abs(a.x - b.x) >= 60 || Math.abs(a.y - b.y) >= 14)
    }
  }
})

test('a label stays inside the canvas', () => {
  assert.deepEqual(placeLabel(point(185, 100), label, [], 200), { x: 119, y: 98 })
})
