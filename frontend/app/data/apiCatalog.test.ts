// Run: node --test app/data/apiCatalog.test.ts
// apiSamples.json is what the backend suite replays (tests/test_api_catalog.py). This
// keeps it the catalog's own examples: edit an endpoint without recapturing and the
// backend would go on checking the old call while the page shows the new one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { apiGroups } from './apiCatalog.ts'
import { exampleUrl } from '../utils/apiSnippets.ts'
import { endpointKey } from '../utils/apiLlmDoc.ts'

const samples = JSON.parse(readFileSync(new URL('./apiSamples.json', import.meta.url), 'utf8'))
const endpoints = apiGroups.flatMap(group => group.endpoints)

test('apiSamples.json holds the catalog examples — run scripts.verify.capture_api_samples', () => {
  assert.deepEqual(
    Object.entries(samples).map(([key, entry]) => {
      const { url, body } = entry as { url: string, body?: unknown }
      return { key, url, body }
    }),
    endpoints.map(endpoint => ({ key: endpointKey(endpoint), url: exampleUrl(endpoint), body: endpoint.example.body }))
  )
})

test('an example sends no argument the endpoint does not document, and all it requires', () => {
  for (const endpoint of endpoints) {
    const sent = [
      ...Object.keys(endpoint.example.query ?? {}),
      ...Object.keys((endpoint.example.body as object | undefined) ?? {})
    ]
    const named = endpoint.args.filter(arg => arg.kind !== 'path')
    const documented = named.map(arg => arg.name)
    assert.deepEqual(sent.filter(name => !documented.includes(name)), [], endpointKey(endpoint))
    const missing = named.filter(arg => arg.required && !sent.includes(arg.name))
    assert.deepEqual(missing, [], `${endpointKey(endpoint)} example leaves out a required argument`)
    const inPath = [...endpoint.path.matchAll(/\{(\w+)\}/g)].map(match => match[1])
    assert.deepEqual(endpoint.args.filter(arg => arg.kind === 'path').map(arg => arg.name), inPath, endpointKey(endpoint))
  }
})
