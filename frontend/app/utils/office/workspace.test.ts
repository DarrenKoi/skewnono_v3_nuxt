import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseWorkspace, workspaceGroups } from './workspace.ts'

const reserved = new Set(['/chat'])
const parse = (url: string, slug = 'my_tool') =>
  parseWorkspace(slug, JSON.stringify({ label: '도구', url }), reserved)

test('linked and bundled workspaces keep the same entry path', () => {
  const linked = parse('https://tool.example')
  assert.equal(linked.target, 'https://tool.example/')
  assert.deepEqual(parse('/ws/my_tool/index.html'), {
    path: '/my-tool', category: '작업 공간', label: '도구', target: '/ws/my_tool/index.html'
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
})

test('landing cards group workspace routes by category and skip ordinary pages', () => {
  const workspace = (category: string, label: string) => {
    const json = JSON.stringify({ category, label, url: 'https://tool.example' })
    const entry = parseWorkspace(label, json, reserved)
    return { path: entry.path, meta: { workspaceCategory: entry.category, workspaceLabel: entry.label } }
  }
  const groups = workspaceGroups([
    { path: '/chat', meta: {} },
    workspace('분석', 'a'),
    workspace('자동화', 'b'),
    workspace(' 분석 ', 'c')
  ])
  assert.deepEqual([...groups.keys()], ['분석', '자동화'])
  assert.deepEqual(groups.get('분석'), [{ path: '/a', label: 'a' }, { path: '/c', label: 'c' }])
  assert.throws(() => workspace(' ', 'blank'))
})
