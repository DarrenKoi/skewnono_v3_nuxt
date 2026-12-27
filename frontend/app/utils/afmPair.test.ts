// Pure-logic tests for afmPair. Run: node --test app/utils/afmPair.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pairBase, pairPoints } from './afmPair.ts'

test('pairPoints lists the points both have, largest change first, and names every other measured point', () => {
  const base = new Map([['0001', 10], ['0002', 20], ['0003', 30], ['0005', 5]])
  const target = new Map([['0001', 11], ['0002', 17], ['0003', 30], ['0004', 4]])
  // 0006 was measured, and is a good reading on neither side.
  assert.deepEqual(pairPoints(['0001', '0002', '0003', '0004', '0005', '0006'], base, target), {
    pairs: [
      { point: '0002', base: 20, target: 17, delta: -3 },
      { point: '0001', base: 10, target: 11, delta: 1 },
      { point: '0003', base: 30, target: 30, delta: 0 }
    ],
    missing: ['0004', '0005', '0006']
  })
})

const list = [
  { key: 'a', recipe: 'R1' }, { key: 'x', recipe: 'R2' }, { key: 'b', recipe: 'R1' }, { key: 'c', recipe: 'R1' }
]

test('pairBase keeps the pick, else takes the measurement of that recipe just before the target', () => {
  assert.equal(pairBase(list, 'c', 'a'), 'a')
  assert.equal(pairBase(list, 'c', ''), 'b')
  assert.equal(pairBase(list, 'b', ''), 'a')
  // The first of its recipe has none before it, so the next one stands in.
  assert.equal(pairBase(list, 'a', ''), 'b')
})

test('pairBase never pairs a measurement with itself, another recipe, or one that left the group', () => {
  assert.equal(pairBase(list, 'b', 'b'), 'a')
  assert.equal(pairBase(list, 'b', 'x'), 'a')
  assert.equal(pairBase(list, 'b', 'gone'), 'a')
  assert.equal(pairBase(list, 'x', ''), null)
  assert.equal(pairBase(list, null, 'a'), null)
})
