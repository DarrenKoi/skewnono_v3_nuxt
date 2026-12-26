import assert from 'node:assert/strict'
import test from 'node:test'
import type { EndpointDay } from '~/composables/useActivityApi'
import { endpointChoices, OTHER_CALLERS, OTHER_ENDPOINTS, UNATTRIBUTED, buildEndpointsOption, endpointKpis, endpointsTable, topCallers, topEndpoints } from './activityEndpoints.ts'

const DAYS: EndpointDay[] = [
  { date: '2026-11-01', requests: 10, endpoints: { 'GET /api/a': 6, 'POST /api/b': 4 }, users: { u1: 7 } },
  { date: '2026-11-02', requests: 5, endpoints: { 'GET /api/a': 1, 'GET /api/c': 4 }, users: { u1: 1, u2: 2 } }
]

test('endpoints are summed over the window and split into path and method', () => {
  assert.deepEqual(topEndpoints(DAYS), [
    { label: '/api/a', hint: 'GET', title: 'GET /api/a', count: 7 },
    { label: '/api/c', hint: 'GET', title: 'GET /api/c', count: 4 },
    { label: '/api/b', hint: 'POST', title: 'POST /api/b', count: 4 }
  ])
})

test('calls with no user become one ranked unattributed row', () => {
  const rows = topCallers(DAYS, { u1: { emp_nm: '홍길동', dept_nm: '계측팀' } })
  assert.deepEqual(rows.map(row => [row.label, row.count]), [['홍길동', 8], [UNATTRIBUTED, 5], ['u2', 2]])
})

test('the stacked bands add up to each day total', () => {
  for (const axis of ['endpoints', 'users'] as const) {
    const bands = buildEndpointsOption(DAYS, axis).series as { name: string, data: number[] }[]
    assert.equal(bands.at(-1)!.name, axis === 'endpoints' ? OTHER_ENDPOINTS : OTHER_CALLERS)
    for (const [index, day] of DAYS.entries()) {
      assert.equal(bands.reduce((total, band) => total + band.data[index]!, 0), day.requests)
    }
  }
})

test('KPIs read today and the trailing windows from the one series', () => {
  const [today, week] = endpointKpis(DAYS)
  assert.equal(today!.value, '5')
  assert.equal(week!.value, '15')
})

test('the tooltip escapes a Flask rule so its <params> survive innerHTML', () => {
  const days: EndpointDay[] = [{ date: '2026-11-02', requests: 1, endpoints: { 'GET /api/<tool_slug>/storage': 1 }, users: {} }]
  const { tooltip } = buildEndpointsOption(days) as { tooltip: { formatter: (p: unknown) => string } }
  const html = tooltip.formatter([{ dataIndex: 0, seriesName: 'GET /api/<tool_slug>/storage', value: 1 }])
  assert.match(html, /&lt;tool_slug&gt;/)
})

test('namesakes stay two series, keyed by employee number', () => {
  const days: EndpointDay[] = [{ date: '2026-11-02', requests: 3, endpoints: {}, users: { 111: 2, 222: 1 } }]
  const names = { 111: { emp_nm: '김민수', dept_nm: null }, 222: { emp_nm: '김민수', dept_nm: null } }
  const bands = buildEndpointsOption(days, 'users', names).series as { name: string }[]
  assert.deepEqual(bands.map(band => band.name).slice(0, 2), ['김민수 · 111', '김민수 · 222'])
})

test('the caller menu lists rules busiest first and never the unmatched bucket', () => {
  const days: EndpointDay[] = [{ date: '2026-11-02', requests: 9, endpoints: { 'GET /api/a': 1, '(미등록 경로)': 5, 'GET /api/b': 3 }, users: {} }]
  assert.deepEqual(endpointChoices(days), ['GET /api/b', 'GET /api/a'])
})

test('the unmatched bucket is a plain label, not split into a method', () => {
  const days: EndpointDay[] = [{ date: '2026-11-02', requests: 5, endpoints: { '(미등록 경로)': 5 }, users: {} }]
  assert.deepEqual(topEndpoints(days), [{ label: '(미등록 경로)', count: 5 }])
})

test('the trend sheet has every endpoint, and each row adds up to its day', () => {
  const byEndpoint = endpointsTable(DAYS)
  assert.deepEqual(byEndpoint.headers, ['날짜', '요일', '전체', 'GET /api/a', 'GET /api/c', 'POST /api/b'])
  assert.deepEqual(byEndpoint.rows[0], ['2026-11-01', '일', 10, 6, 0, 4])

  // Callers: the calls with no user get a column instead of going missing.
  const byUser = endpointsTable(DAYS, 'users', { u1: { emp_nm: '홍길동', dept_nm: null } })
  assert.deepEqual(byUser.headers, ['날짜', '요일', '전체', '홍길동 · u1', 'u2', UNATTRIBUTED])
  for (const row of byUser.rows) {
    assert.equal(row.slice(3).reduce<number>((total, cell) => total + Number(cell), 0), row[2])
  }
})
