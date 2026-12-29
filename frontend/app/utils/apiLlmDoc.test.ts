// Run: node --test app/utils/apiLlmDoc.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { apiGroups } from '../data/apiCatalog.ts'
import { API_PROMPTS } from '../data/apiPrompts.ts'
import { ENDPOINT_PROMPTS } from '../data/apiEndpointPrompts.ts'
import { apiDoc, endpointKey, guideDoc, promptDoc } from './apiLlmDoc.ts'

const samples = JSON.parse(readFileSync(new URL('../data/apiSamples.json', import.meta.url), 'utf8'))
const keys = apiGroups.flatMap(group => group.endpoints.map(endpointKey))

test('a request carries its task, the rules and exactly the endpoints it names', () => {
  for (const prompt of API_PROMPTS) {
    assert.deepEqual(prompt.endpoints.filter(key => !keys.includes(key)), [], `${prompt.title}: unknown endpoint`)
    const text = promptDoc(prompt, apiGroups, samples)
    assert.ok(text.startsWith(`# 부탁할 일\n\n${prompt.ask}`))
    assert.match(text, /SKEWNONO_TOKEN/)
    const documented = [...text.matchAll(/^### (.+)$/gm)].map(match => match[1]!)
    assert.deepEqual(documented.sort(), [...prompt.endpoints].sort(), prompt.title)
  }
})

test('the whole document names every endpoint once and closes every code fence', () => {
  const text = apiDoc(apiGroups, samples)
  assert.deepEqual([...text.matchAll(/^### (.+)$/gm)].map(match => match[1]), keys)
  assert.equal([...text.matchAll(/^```/gm)].length % 2, 0)
  assert.doesNotMatch(text, /undefined|\[object Object\]/)
})

test('every endpoint has its own request, and each names only endpoints that exist', () => {
  assert.deepEqual(Object.keys(ENDPOINT_PROMPTS).sort(), [...keys].sort())
  for (const [key, prompt] of Object.entries(ENDPOINT_PROMPTS)) {
    assert.deepEqual((prompt.with ?? []).filter(other => !keys.includes(other)), [], `${key}: unknown endpoint`)
  }
})

test('the guide lists every path once and stays far shorter than the whole document', () => {
  const text = guideDoc(apiGroups)
  assert.deepEqual([...text.matchAll(/^- `((?:GET|POST) [^`]+)`/gm)].map(match => match[1]), keys)
  assert.ok(text.length < apiDoc(apiGroups, samples).length / 4)
  assert.doesNotMatch(text, /undefined|\[object Object\]/)
})
