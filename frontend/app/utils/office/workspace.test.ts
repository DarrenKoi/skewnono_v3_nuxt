import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseWorkspace } from './workspace.ts'

const reserved = new Set(['/chat'])
const parse = (url: string, slug = 'my_tool') =>
  parseWorkspace(slug, JSON.stringify({ label: '도구', url }), reserved)

test('linked and bundled workspaces keep the same entry path', () => {
  const linked = parse('https://tool.example')
  assert.equal(linked.target, 'https://tool.example/')
  assert.deepEqual(parse('/ws/my_tool/index.html'), {
    path: '/my-tool',
    category: '작업 공간',
    label: '도구',
    description: '',
    icon: 'panels-top-left',
    target: '/ws/my_tool/index.html'
  })
  assert.equal(linked.path, '/my-tool')
})

test('a UTF-8 BOM in front of valid JSON is ignored', () => {
  // Windows PowerShell 5.1's `Set-Content -Encoding UTF8` prepends one (office 확인 2026-12-14).
  const json = '\uFEFF' + JSON.stringify({ label: '도구', url: 'https://tool.example' })
  assert.equal(parseWorkspace('my_tool', json, reserved).label, '도구')
})

test('rejects conflicting routes, malformed manifests and unsafe redirects', () => {
  for (const slug of ['chat', 'my-tool', '../other', '_private']) {
    assert.throws(() => parse('https://tool.example', slug))
  }
  for (const url of ['/ws/other/index.html', '//host', 'javascript:alert(1)', 'https://a:b@host']) {
    assert.throws(() => parse(url))
  }
  assert.throws(() => parseWorkspace('tool', '{', reserved))
  assert.throws(() => parseWorkspace('tool', '{}', reserved))
  assert.throws(() => parseWorkspace('tool', '{"category":" ","label":"도구","url":"https://tool.example"}', reserved))
})

test('a card takes its one-line description and icon from the manifest', () => {
  const manifest = (extra: object) =>
    parseWorkspace('foup_manager', JSON.stringify({ label: 'Foup Manager', url: 'https://tool.example', ...extra }), reserved)

  const entry = manifest({ description: ' FOUP 위치와 사용 이력 ', icon: 'package' })
  assert.equal(entry.description, 'FOUP 위치와 사용 이력')
  assert.equal(entry.icon, 'package')

  // Decoration: a bad value costs the decoration, never the service.
  for (const icon of [7, '', 'i-lucide-package', 'Package', '../x']) {
    assert.equal(manifest({ icon }).icon, 'panels-top-left')
  }
  assert.equal(manifest({ description: 7 }).description, '')
})
