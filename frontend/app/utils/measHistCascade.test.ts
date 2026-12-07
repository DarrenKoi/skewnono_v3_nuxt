// Pure-logic tests — run with: npm --prefix frontend test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildCascadedOptions,
  landingCategories,
  landingToolType,
  pruneCascadedFilters,
  reconcileCascadedFilters
} from './measHistCascade.ts'
import type { SemListRow } from '~/composables/useSemListApi'

const sem = (eqp_id: string, eqp_model_cd: string, fab_name: string): SemListRow => ({
  fac_id: fab_name.startsWith('R') ? 'R3' : 'M16',
  eqp_id,
  eqp_model_cd,
  eqp_grp_id: 'GRP',
  // CD-SEM (CG/GT) and HV-SEM (TP) are both Hitachi; AMAT is VeritySEM and
  // Provision only, neither of which appears in this fleet.
  vendor_nm: eqp_model_cd.startsWith('VERITYSEM') || eqp_model_cd.startsWith('PROVISION')
    ? 'AMAT'
    : 'HITACHI',
  eqp_ip: '10.0.0.1',
  fab_name,
  updt_dt: '2026-07-01',
  available: 'On',
  version: '1A'
})

// Fleet: R3 has CD-SEM (CG6300) + HV-SEM (TP3000); M16A is CD-SEM only.
const FLEET = [
  sem('ECDX100', 'CG6300', 'R3'),
  sem('ECDX200', 'CG6360', 'M16A'),
  sem('PCD300', 'TP3000', 'R3')
]

const FACETS = {
  model: [
    { value: 'CG6300', count: 50 },
    { value: 'CG6360', count: 30 },
    { value: 'TP3000', count: 20 }
  ],
  eq: [
    { value: 'ECDX100', count: 50 },
    { value: 'ECDX200', count: 30 },
    { value: 'PCD300', count: 20 },
    // Retired tool: inside retention but no longer in sem_list.
    { value: 'ECDX999', count: 5 }
  ]
}

const NO_PICKS = { fab: [], category: [], model: [] }

test('no picks: everything offered, category counts sum model doc counts', () => {
  const r = buildCascadedOptions(FACETS, FLEET, NO_PICKS)
  assert.deepEqual(r.category, [
    { value: 'CD-SEM', count: 80 },
    { value: 'HV-SEM', count: 20 }
  ])
  assert.deepEqual(r.model.map(o => o.value), ['CG6300', 'CG6360', 'TP3000'])
  // Retired ECDX999 stays offered while no pick requires mapping it.
  assert.deepEqual(r.eq.map(o => o.value), ['ECDX100', 'ECDX200', 'PCD300', 'ECDX999'])
})

test('category pick narrows models statically and eqs via the fleet', () => {
  const r = buildCascadedOptions(FACETS, FLEET, { ...NO_PICKS, category: ['CD-SEM'] })
  assert.deepEqual(r.model.map(o => o.value), ['CG6300', 'CG6360'])
  // ECDX999 is unmapped -> dropped once a pick requires the fleet join.
  assert.deepEqual(r.eq.map(o => o.value), ['ECDX100', 'ECDX200'])
})

test('both categories picked behaves like a family-complete pick', () => {
  const r = buildCascadedOptions(FACETS, FLEET, { ...NO_PICKS, category: ['CD-SEM', 'HV-SEM'] })
  assert.deepEqual(r.model.map(o => o.value), ['CG6300', 'CG6360', 'TP3000'])
  assert.deepEqual(r.eq.map(o => o.value), ['ECDX100', 'ECDX200', 'PCD300'])
})

test('fab pick narrows models and eqs through sem_list', () => {
  const r = buildCascadedOptions(FACETS, FLEET, { ...NO_PICKS, fab: ['R3'] })
  assert.deepEqual(r.model.map(o => o.value), ['CG6300', 'TP3000'])
  assert.deepEqual(r.eq.map(o => o.value), ['ECDX100', 'PCD300'])
})

test('fab + category compose', () => {
  const r = buildCascadedOptions(FACETS, FLEET, { fab: ['R3'], category: ['CD-SEM'], model: [] })
  assert.deepEqual(r.model.map(o => o.value), ['CG6300'])
  assert.deepEqual(r.eq.map(o => o.value), ['ECDX100'])
})

test('model pick narrows eq', () => {
  const r = buildCascadedOptions(FACETS, FLEET, { ...NO_PICKS, model: ['CG6360'] })
  assert.deepEqual(r.eq.map(o => o.value), ['ECDX200'])
})

test('empty sem_list skips fleet constraints but keeps the static category rule', () => {
  const r = buildCascadedOptions(FACETS, [], { fab: ['R3'], category: ['HV-SEM'], model: [] })
  // fab constraint unenforceable -> skipped; category rule still applies to models.
  assert.deepEqual(r.model.map(o => o.value), ['TP3000'])
  // eq cannot be mapped at all without the fleet -> left un-narrowed.
  assert.deepEqual(r.eq.map(o => o.value), ['ECDX100', 'ECDX200', 'PCD300', 'ECDX999'])
  // Both categories stay offered even when the fleet table is empty.
  assert.deepEqual(r.category.map(o => o.value), ['CD-SEM', 'HV-SEM'])
})

test('prune drops picks the narrowed options no longer offer', () => {
  const options = buildCascadedOptions(FACETS, FLEET, { ...NO_PICKS, category: ['HV-SEM'] })
  const filters = { fab: [], category: ['HV-SEM'], model: ['CG6300'], eq: ['ECDX100', 'PCD300'], from: '', to: '' }
  const pruned = pruneCascadedFilters(filters, options)
  assert.ok(pruned)
  assert.deepEqual(pruned.model, [])
  assert.deepEqual(pruned.eq, ['PCD300'])
  // Untouched fields survive the spread.
  assert.deepEqual(pruned.category, ['HV-SEM'])
})

test('prune returns null when nothing changed', () => {
  const options = buildCascadedOptions(FACETS, FLEET, NO_PICKS)
  const filters = { fab: [], category: [], model: ['CG6300'], eq: ['ECDX999'], from: '', to: '' }
  assert.equal(pruneCascadedFilters(filters, options), null)
})

// Restored (localStorage) picks are the only case where two cascade levels can
// go stale at once, and single-pass pruning compounds the damage there.
test('reconcile keeps a still-valid eq when the model above it died', () => {
  const filters = {
    fab: ['R3'],
    category: ['CD-SEM'],
    // A model that no longer has documents in the retention window.
    model: ['CG9999'],
    eq: ['ECDX100'],
    from: '',
    to: ''
  }

  // Judged against one snapshot, the dead model narrows the eq list to nothing
  // and takes the perfectly valid ECDX100 with it.
  const singlePass = pruneCascadedFilters(filters, buildCascadedOptions(FACETS, FLEET, filters))
  assert.deepEqual(singlePass?.eq, [])

  // Top-down, the model is dropped first and the eq is judged against the
  // widened list it leaves behind.
  const reconciled = reconcileCascadedFilters(filters, FACETS, FLEET)
  assert.ok(reconciled)
  assert.deepEqual(reconciled.model, [])
  assert.deepEqual(reconciled.eq, ['ECDX100'])
  assert.deepEqual(reconciled.fab, ['R3'])
  assert.deepEqual(reconciled.category, ['CD-SEM'])
})

test('reconcile still drops an eq the surviving cascade does not offer', () => {
  const filters = {
    fab: [],
    category: ['HV-SEM'],
    model: [],
    eq: ['ECDX100', 'PCD300'],
    from: '',
    to: ''
  }
  const reconciled = reconcileCascadedFilters(filters, FACETS, FLEET)
  assert.ok(reconciled)
  assert.deepEqual(reconciled.eq, ['PCD300'])
})

test('reconcile returns null when every pick is still offered', () => {
  const filters = {
    fab: ['R3'],
    category: ['CD-SEM'],
    model: ['CG6300'],
    eq: ['ECDX100'],
    from: '',
    to: ''
  }
  assert.equal(reconcileCascadedFilters(filters, FACETS, FLEET), null)
})

// The FAB picks come from the meas-hist facets endpoint (OpenSearch) while fab_name comes
// from sem_list (Redis). Those two DBs report casing differently, so the fleet join has to
// compare case-insensitively or both dropdowns empty out on a mismatch.
test('the fleet join tolerates the two backends disagreeing on fab casing', () => {
  const rows = [
    sem('EQP1', 'CG1000', 'R3'),
    sem('EQP2', 'TP2000', 'M16A')
  ]
  const facets = {
    model: [{ value: 'CG1000', count: 5 }, { value: 'TP2000', count: 3 }],
    eq: [{ value: 'EQP1', count: 5 }, { value: 'EQP2', count: 3 }]
  }

  // Facets say 'r3', sem_list says 'R3' — the same fab.
  const lower = buildCascadedOptions(facets, rows, { fab: ['r3'], category: [], model: [] })
  assert.deepEqual(lower.model.map(o => o.value), ['CG1000'])
  assert.deepEqual(lower.eq.map(o => o.value), ['EQP1'])

  // And the reverse, in case sem_list is the lowercase side.
  const upper = buildCascadedOptions(facets, rows, { fab: ['M16A'], category: [], model: [] })
  assert.deepEqual(upper.model.map(o => o.value), ['TP2000'])
  assert.deepEqual(upper.eq.map(o => o.value), ['EQP2'])
})

test('an AMAT landing offers and pins only its own family', () => {
  assert.equal(landingToolType('veritysem'), 'veritysem')
  assert.equal(landingToolType('provision'), 'provision')
  // Hitachi landings are not pinned: the 카테고리 picks decide there.
  assert.equal(landingToolType('cd-sem'), undefined)
  assert.equal(landingToolType('hv-sem'), undefined)
  assert.deepEqual(landingCategories('hv-sem'), ['CD-SEM', 'HV-SEM'])

  // The AMAT landing's facets hold only that family's models (tool_type=veritysem).
  const facets = {
    model: [{ value: 'VERITYSEM_4', count: 3 }, { value: 'VERITYSEM_5', count: 2 }],
    eq: [{ value: 'VCD1', count: 3 }, { value: 'VCD2', count: 2 }]
  }
  const rows = [sem('VCD1', 'VERITYSEM_4', 'M16A'), sem('VCD2', 'VERITYSEM_5', 'R3')]
  const offered = landingCategories('veritysem')
  const r = buildCascadedOptions(facets, rows, NO_PICKS, offered)
  assert.deepEqual(r.category, [{ value: 'VeritySEM', count: 5 }])
  // Picking the family keeps every model and tool rather than emptying them.
  const picked = buildCascadedOptions(facets, rows, { ...NO_PICKS, category: ['VeritySEM'] }, offered)
  assert.deepEqual(picked.model.map(o => o.value), ['VERITYSEM_4', 'VERITYSEM_5'])
  assert.deepEqual(picked.eq.map(o => o.value), ['VCD1', 'VCD2'])
})
