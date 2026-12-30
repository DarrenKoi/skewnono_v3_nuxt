import assert from 'node:assert/strict'
import { test } from 'node:test'
import { payloadCacheOnInitial } from './asyncDataCache.ts'

const app = (error?: unknown) => ({
  payload: { data: { key: 'old' }, _errors: { key: error } },
  static: { data: {} }
}) as unknown as Parameters<typeof payloadCacheOnInitial>[1]

test('a mount reuses what was fetched; a refresh does not', () => {
  assert.equal(payloadCacheOnInitial('key', app(), { cause: 'initial' }), 'old')
  assert.equal(payloadCacheOnInitial('key', app(), { cause: 'refresh:manual' }), undefined)
})

test('a failed refresh is not undone by opening the next page', () => {
  // Nuxt keeps the payload from before the failure and would serve it as a success.
  assert.equal(payloadCacheOnInitial('key', app(new Error('503')), { cause: 'initial' }), undefined)
})
