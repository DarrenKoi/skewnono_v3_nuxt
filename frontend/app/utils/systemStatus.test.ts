import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countTools, emptyFamilies, offlineTools, storeSummary } from './systemStatus.ts'

const store = (id: string, status: 'up' | 'down') => ({ id, label: id, status, latency_ms: 3, detail: '' })
const tool = (eqp_id: string, eqp_model_cd: string, available: 'On' | 'Off') => ({ eqp_id, eqp_model_cd, available })
const families = [{ id: 'cd-sem', label: 'CD-SEM' }, { id: 'hv-sem', label: 'HV-SEM' }] as const

test('all stores up reads as one healthy line', () => {
  const stores = [store('redis', 'up'), store('opensearch', 'up'), store('minio', 'up')]
  assert.deepEqual(storeSummary(stores, false), { state: 'ok', text: '저장소 3개 정상' })
})

test('one store down is named; several are counted', () => {
  assert.deepEqual(
    storeSummary([store('redis', 'up'), store('opensearch', 'down')], false),
    { state: 'bad', text: '측정 이력 저장소 점검 필요' }
  )
  assert.deepEqual(
    storeSummary([store('redis', 'down'), store('opensearch', 'down')], false),
    { state: 'bad', text: '저장소 2개 점검 필요' }
  )
})

test('a store this page does not know yet is still named', () => {
  assert.equal(storeSummary([store('kafka', 'down')], false).text, 'kafka 저장소 점검 필요')
})

test('no answer is never healthy', () => {
  assert.deepEqual(storeSummary([], false), { state: 'unknown', text: '상태 확인 중입니다' })
  assert.deepEqual(storeSummary([], true), { state: 'unknown', text: '상태를 확인하지 못했습니다' })
  // A refresh that failed leaves the old answer behind; it is no longer known to hold.
  assert.equal(storeSummary([store('redis', 'up')], true).state, 'unknown')
})

test('tools are counted per family; an unknown model belongs to none', () => {
  const rows = [
    tool('A1', 'CG6300', 'On'), tool('A2', 'GT2000', 'Off'), tool('B1', 'TP4500', 'Off'), tool('X1', 'ZZ1', 'Off')
  ]
  assert.deepEqual(countTools(rows, families), [
    { id: 'cd-sem', label: 'CD-SEM', online: 1, total: 2 },
    { id: 'hv-sem', label: 'HV-SEM', online: 0, total: 1 }
  ])
  // The list holds exactly the tools the counts say are missing.
  assert.deepEqual(offlineTools(rows, families).map(row => row.eqp_id), ['A2', 'B1'])
})

test('only a family with tools and none connected stands out', () => {
  const count = (label: string, online: number, total: number) => ({ id: label, label, online, total })
  const counts = [count('CD-SEM', 185, 196), count('HV-SEM', 0, 72), count('Provision', 0, 0)]
  assert.deepEqual(emptyFamilies(counts).map(family => family.label), ['HV-SEM'])
})
