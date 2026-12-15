// Pure-logic tests for the rule-less family tables. Run: node --test app/utils/familyStatistics.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { familyFac, filterFamilyDevices, missingParamsMessage, okRecipes, otherFabs, paramsForStep, summarizeFamilyDevices, type FamilyActivity, type FamilyRecipeStatus, type FamilyStep } from './familyStatistics.ts'

const step = (over: Partial<FamilyStep>): FamilyStep => ({
  tool_type: 'hv-sem',
  fab_name: 'R3',
  prod_id: 'REXA_BASE',
  lot_cd: 'REXA',
  oper_id: 'PH-1',
  oper_desc: 'GATE ETCH HV',
  oper_seq: 10,
  samp_seq: 1,
  recipe_id: 'RCP_A',
  eqp_id: 'PCD101',
  skip_yn: 'N',
  chg_tm: '',
  normal: true,
  sample: false,
  in_catalog: true,
  ...over
})

const status = (recipe_id: string, s: FamilyRecipeStatus['status'], fab = 'R3'): FamilyRecipeStatus => ({
  tool_type: 'hv-sem', recipe_id, status: s, source_kind: 'idp', source_ref: '', source_tm: '', note: '', fabs: s === 'not_found' ? [] : [{ fab_name: fab, status: s, note: '' }]
})

const activity = (fac_id: string, lot_cd: string, meas_count: number): FamilyActivity => ({
  tool_type: 'hv-sem', fac_id, lot_cd, meas_count, window_days: 90, as_of: '2026-11-30T09:00:00', in_catalog: lot_cd !== 'MZ99'
})

test('rolls steps up per device and joins activity by lot_cd only', () => {
  const rows = summarizeFamilyDevices(
    [
      step({}),
      // Same recipe twice in one device is one recipe, two steps.
      step({ oper_desc: 'CBL HV AVIS', normal: false }),
      step({ fab_name: 'R4', recipe_id: 'RCP_B_S', sample: true, normal: false }),
      step({ lot_cd: 'MZ01', prod_id: '', fab_name: 'M16A', recipe_id: 'RCP_C', oper_seq: null, samp_seq: null })
    ],
    [status('RCP_A', 'ok'), status('RCP_B_S', 'not_found'), status('RCP_C', 'ok', 'M16A')],
    // R7QA-style fab mismatch: activity fac_id differs from the step fab, still joins.
    [activity('R3', 'REXA', 4), activity('M16', 'REXA', 2), activity('M16', 'MZ99', 30)]
  )
  assert.deepEqual(rows.map(r => r.lot_cd), ['MZ99', 'REXA', 'MZ01'])
  const rexa = rows.find(r => r.lot_cd === 'REXA')!
  assert.deepEqual(rexa, {
    lot_cd: 'REXA',
    fab_names: ['R3', 'R4'],
    steps: 3,
    normal: 1,
    sample: 1,
    recipes: 2,
    recipes_ok: 1,
    meas_count: 6,
    has_steps: true,
    in_catalog: true
  })
  const onlyActivity = rows.find(r => r.lot_cd === 'MZ99')!
  assert.equal(onlyActivity.has_steps, false)
  assert.equal(onlyActivity.steps, 0)
  // Off-catalog lots stay listed; the screen labels them 카탈로그 없음.
  assert.equal(onlyActivity.in_catalog, false)
  const noActivity = rows.find(r => r.lot_cd === 'MZ01')!
  assert.equal(noActivity.meas_count, null)
})

test('paramsForStep joins table B on recipe AND fab', () => {
  const param = (fab_name: string, source_ref: string) => ({
    tool_type: 'hv-sem' as const, recipe_id: 'RCP_A', fab_name, param_seq: 1, param_name: 'A',
    param_type: '', point_count: null, mother: null, region: null, source_ref, source_tm: 't'
  })
  const rows = [param('R3', 'v6'), param('M16A', 'v7')]
  assert.deepEqual(paramsForStep(rows, 'R3').map(r => r.source_ref), ['v6'])
  assert.deepEqual(paramsForStep(rows, 'R4'), [])
  assert.deepEqual(otherFabs(rows, 'R4'), ['M16A', 'R3'])
})

test('an unknown catalog (null) is neither in nor out', () => {
  const rows = summarizeFamilyDevices([step({ in_catalog: null })], [], [])
  assert.equal(rows[0]!.in_catalog, null)
})

test('missingParamsMessage tells a failed or empty fab apart from a missing one', () => {
  const row: FamilyRecipeStatus = {
    ...status('RCP_A', 'ok'),
    fabs: [
      { fab_name: 'M16A', status: 'empty', note: '' },
      { fab_name: 'M16B', status: 'failed', note: 'raw_data 형태를 읽지 못했습니다 (str)' },
      { fab_name: 'R3', status: 'ok', note: '' }
    ]
  }
  assert.match(missingParamsMessage(row, 'M16B'), /M16B.*읽기 실패.*raw_data/)
  assert.match(missingParamsMessage(row, 'M16A'), /M16A.*파라미터 0개/)
  assert.match(missingParamsMessage(row, 'R4'), /R4.*원천 문서가 없습니다.*M16A, M16B, R3/)
  assert.match(missingParamsMessage(status('RCP_X', 'not_found'), 'R3'), /원천 없음/)
})

test('familyFac folds step fabs and activity facs to one selector value', () => {
  assert.deepEqual(['R3', 'R4', 'M16A', 'M16', 'm14b', ''].map(familyFac), ['R3', 'R3', 'M16', 'M16', 'M14', ''])
})

test('filterFamilyDevices cuts the top N before the other filters', () => {
  const devices = summarizeFamilyDevices(
    [step({ lot_cd: 'A' }), step({ lot_cd: 'B' }), step({ lot_cd: 'C' }), step({ lot_cd: 'D' })],
    [],
    [activity('R3', 'A', 30), activity('R3', 'B', 20), activity('R3', 'C', 10)]
  )
  const info = new Map([
    ['A', { category: 'DRAM', tech: 'T1Y', desc: '' }],
    ['C', { category: 'NAND', tech: 'T1Z', desc: 'Vega lot' }]
  ])
  const run = (over: Partial<Parameters<typeof filterFamilyDevices>[2]>) =>
    filterFamilyDevices(devices, info, { topN: null, categories: [], techs: [], lots: [], search: '', ...over })
      .map(d => d.lot_cd)

  assert.deepEqual(run({}), ['A', 'B', 'C', 'D'])
  assert.deepEqual(run({ topN: 2 }), ['A', 'B'])
  // C is NAND but ranks third, so it is not in the top 2.
  assert.deepEqual(run({ topN: 2, categories: ['NAND'] }), [])
  // D was never measured: not a ranked device even when N is large.
  assert.deepEqual(run({ topN: 50 }), ['A', 'B', 'C'])
  assert.deepEqual(run({ techs: ['T1Y'] }), ['A'])
  assert.deepEqual(run({ lots: ['B', 'D'] }), ['B', 'D'])
  assert.deepEqual(run({ search: 'vega' }), ['C'])
})

test('a recipe is secured only where the step\'s own fab has parameters', () => {
  const steps = [step({ lot_cd: 'MZ01', fab_name: 'M16A' })]
  const statuses = [{
    ...status('RCP_A', 'ok'),
    fabs: [{ fab_name: 'R3', status: 'ok' as const, note: '' }, { fab_name: 'M16A', status: 'empty' as const, note: '' }]
  }]
  const [row] = summarizeFamilyDevices(steps, statuses, [])
  assert.deepEqual([row!.recipes_ok, row!.recipes, okRecipes(steps, statuses).size], [0, 1, 0])
  assert.equal(okRecipes([...steps, step({})], statuses).size, 1)
})
