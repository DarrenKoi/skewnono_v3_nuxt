// One Provision wafer can carry more points for ONE parameter than V8 accepts as
// call arguments (~120k), so `Math.max(...values)` over measurement rows throws
// "Maximum call stack size exceeded" and blanks the 스큐보아 page. Every util the
// page runs on focus-MSR rows is driven here at that size.
//
// Run: cd frontend && node --test app/utils/rowScale.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cduMetrics, paramTableStats } from './skewvoirAnalysis/cdu.ts'
import { analyzeSequence } from './skewvoirAnalysis/sequence.ts'
import { featureRows } from './skewvoirAnalysis/features.ts'
import { buildCdCdRelationship } from './skewvoirAnalysis/relationships.ts'
import { analyzeSpatial } from './skewvoirAnalysis/spatial.ts'
import { analyzeRadialProfile, radialYExtent } from './radialAnalysis.ts'
import { extent, fitLine } from './stats.ts'
import { parseWaferGeometry } from './waferGeometry.ts'
import type { MsrFileRow } from '~/composables/useMsrFileApi'

const N = 200_000
const CHIPS = 400
const value = (i: number) => 20 + (i % 101) / 100 // 20.00 .. 21.00

const row = (i: number, parameter: string): MsrFileRow => ({
  msr: 'M1', sequence: i + 1,
  chip_number: `${(i % CHIPS) % 20 - 10}, ${Math.floor((i % CHIPS) / 20) - 10}`,
  chip_coordinate: '',
  stage_coordinate: `${20_000_000 + (i % 260) * 1_000_000},${150_000_000 + (i % 7) * 1_000_000}`,
  dnum_group: '0, -1', mp_number: 1, parameter, cd_value: value(i),
  no_of_mp_image: 0, mp_image_name_01: '', mp_image_names: [], meas_condition_mag: 250030,
  meas_condition_vac: 500, meas_condition_pixel: '512,512', addressing1_score: null,
  addressing2_score: null, measurement_score: null, meas_method: 'Score',
  object_type: 'MP', meas_kind: 'Multi Point'
})
const exe = {
  class_name: 'C', recipe_name: 'R', idp_name: '', lot_id: '', process: '', wafer_id: '',
  idw_name: '', chip_array: '20,20', chip_pitch: '15000000,15000000', wafer_size: '300000000',
  map_offset: '0,0', map_origin: '0,0', site_layout_hash: '', recipe_revision: '',
  coordinate_transform_version: '', sequence_timestamp: ''
}
const rows = Array.from({ length: N }, (_, i) => row(i, 'A'))
const values = rows.map(r => r.cd_value!)
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !== ${b}`)

test('extent answers exactly what the Math.min / Math.max spread did', () => {
  assert.deepEqual(extent([3, -1, 2]), { min: -1, max: 3 })
  assert.deepEqual(extent([]), { min: Infinity, max: -Infinity })
  assert.ok(Number.isNaN(extent([1, NaN]).min))
  assert.deepEqual(extent(values), { min: 20, max: 21 })
})

test('파라미터 요약 and the CDU verdict survive a row-scale parameter', () => {
  near(cduMetrics(rows, 'A').spread!.range, 1)
  const t = paramTableStats(rows, 'A')
  assert.deepEqual([t.count, t.min, t.max], [N, 20, 21])
})

test('sequence, feature, relationship and spatial models survive it', () => {
  const source = { msr: 'M1', parameters: [], rows, fixed_fdc: {}, dynamic_fdc: {}, fdc_params: [], exe_detail_info: exe }
  near(analyzeSequence(source, 'A', 'nm').cd.stats.range, 1)
  assert.equal(featureRows([source], 'A')[0]!.level!.n, N)
  assert.equal(buildCdCdRelationship([...rows, ...rows.map(r => ({ ...r, parameter: 'B' }))], 'A', 'B').points.length, CHIPS)
  assert.equal(analyzeSpatial(rows, 'A', parseWaferGeometry(exe)).sites.length, N)
})

test('the radial profile and the fit line survive it', () => {
  const samples = rows.map((r, i) => ({ radius: (i % 1500) / 10, value: r.cd_value!, sequence: r.sequence }))
  const profile = analyzeRadialProfile(samples)
  assert.equal(profile.metrics.n, N)
  assert.ok(radialYExtent(profile, 'none'))
  assert.ok(fitLine(values.map((v, i) => [i, v])))
})
