import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isToolDown, toolStatusRank } from './toolStatus.ts'

test('a Hitachi tool is judged by its one check', () => {
  assert.deepEqual([isToolDown({ available: 'Off' }), toolStatusRank({ available: 'Off' })], [true, 2])
  assert.deepEqual([isToolDown({ available: 'On' }), toolStatusRank({ available: 'On' })], [false, 0])
})

test('either check failing puts an AMAT tool last', () => {
  assert.equal(toolStatusRank({ available: 'Off', data_available: 'Off', tool_available: 'On' }), 2)
  assert.equal(toolStatusRank({ available: 'On', data_available: 'On', tool_available: 'Off' }), 2)
  assert.equal(toolStatusRank({ available: 'Off', data_available: '', tool_available: 'Off' }), 2)
})

test('an unprobed data host is not down, though the backend sends available Off', () => {
  const row = { available: 'Off', data_available: '', tool_available: 'On' } as const
  assert.equal(isToolDown(row), false)
  assert.equal(toolStatusRank(row), 1)
  assert.equal(toolStatusRank({ available: 'On', data_available: 'On' }), 1)
})
