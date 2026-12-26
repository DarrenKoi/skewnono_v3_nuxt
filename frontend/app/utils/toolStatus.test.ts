import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isToolDown, toolStatusRank } from './toolStatus.ts'

test('a Hitachi tool is judged by its one check', () => {
  assert.deepEqual([isToolDown({ available: 'Off' }), toolStatusRank({ available: 'Off' })], [true, 0])
  assert.deepEqual([isToolDown({ available: 'On' }), toolStatusRank({ available: 'On' })], [false, 1])
})

test('either check failing puts an AMAT tool first', () => {
  assert.equal(toolStatusRank({ available: 'Off', data_available: 'Off', tool_available: 'On' }), 0)
  assert.equal(toolStatusRank({ available: 'On', data_available: 'On', tool_available: 'Off' }), 0)
  assert.equal(toolStatusRank({ available: 'Off', data_available: '', tool_available: 'Off' }), 0)
})

test('an unprobed data host is not down, though the backend sends available Off', () => {
  const row = { available: 'Off', data_available: '', tool_available: 'On' } as const
  assert.equal(isToolDown(row), false)
  assert.equal(toolStatusRank(row), 2)
  assert.equal(toolStatusRank({ available: 'On', data_available: 'On' }), 2)
})
