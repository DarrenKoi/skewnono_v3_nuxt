// frontend/app/utils/anomaly/peer.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { peerVerdicts } from './peer.ts'
import { DEFAULT_METHOD_CONFIG, type MethodConfig } from './types.ts'

const rangeCfg: MethodConfig = DEFAULT_METHOD_CONFIG
const stddevCfg: MethodConfig = { ...DEFAULT_METHOD_CONFIG, method: 'stddev' }

test('below minN → all insufficient (length preserved)', () => {
  const v = peerVerdicts([10, 11], { config: rangeCfg, metric: 'mean' })
  assert.equal(v.length, 2)
  assert.ok(v.every(x => x.status === 'insufficient'))
})

test('clean series → all normal', () => {
  const v = peerVerdicts([10, 10, 10, 10, 10], { config: rangeCfg, metric: 'mean' })
  assert.ok(v.every(x => x.status === 'evaluated' && x.severity === 'normal'))
})

test('MASKING N=5: a true +20% outlier is abnormal thanks to LOO', () => {
  // Non-LOO (center includes the point) would show only +15.4% → missed.
  const v = peerVerdicts([10, 10, 10, 10, 12], { config: rangeCfg, metric: 'mean' })
  assert.equal(v[4]!.severity, 'abnormal')
  assert.ok(v.slice(0, 4).every(x => x.severity === 'normal'))
})

test('MASKING N=15: lone outlier still abnormal under LOO', () => {
  const vals = Array(14).fill(10).concat([12])
  const v = peerVerdicts(vals, { config: rangeCfg, metric: 'mean' })
  assert.equal(v[14]!.severity, 'abnormal')
})

test('MASKING: two co-directional outliers both flagged (LOO)', () => {
  const v = peerVerdicts([10, 10, 10, 10, 10, 12.5, 12.5], { config: rangeCfg, metric: 'mean' })
  assert.equal(v[5]!.severity, 'abnormal')
  assert.equal(v[6]!.severity, 'abnormal')
})

test('stddev method: lone extreme is flagged under LOO at N=7', () => {
  const v = peerVerdicts([50, 51, 49, 50, 52, 48, 90], { config: stddevCfg, metric: 'mean' })
  assert.equal(v[6]!.severity, 'abnormal')
  assert.equal(v[6]!.method, 'stddev')
  assert.equal(v[6]!.peerMean, 50)
  assert.ok(Math.abs(v[6]!.peerStd! - Math.sqrt(2)) < 1e-12)
})

test('verdict carries metric, signal=peer, and active method', () => {
  const v = peerVerdicts([10, 10, 10, 20], { config: rangeCfg, metric: 'spread', tag: '산포' })
  assert.equal(v[3]!.metric, 'spread')
  assert.equal(v[3]!.signal, 'peer')
  assert.equal(v[3]!.method, 'range')
  assert.match(v[3]!.reason, /산포/)
})

test('non-finite entries → that item insufficient, others evaluated', () => {
  const v = peerVerdicts([10, 10, 10, 10, NaN], { config: rangeCfg, metric: 'mean' })
  assert.equal(v[4]!.status, 'insufficient')
  assert.ok(v.slice(0, 4).every(x => x.status === 'evaluated'))
})

test('effective N after excluding missing drops below minN → all insufficient', () => {
  const v = peerVerdicts([10, 10, NaN, NaN], { config: rangeCfg, metric: 'mean' })
  assert.ok(v.every(x => x.status === 'insufficient'))
})

test('leave-one-out figures equal a direct re-scan of the others', () => {
  const vals = Array.from({ length: 60 }, (_, i) => i % 13 === 4 ? NaN : 21.5 + Math.sin(i * 7.3) + (i === 31 ? 40 : 0))
  const got = peerVerdicts(vals, { config: stddevCfg, metric: 'mean' })
  vals.forEach((value, i) => {
    if (!Number.isFinite(value)) return
    const others = vals.filter((v, j) => j !== i && Number.isFinite(v))
    const mean = others.reduce((s, v) => s + v, 0) / others.length
    const std = Math.sqrt(others.reduce((s, v) => s + (v - mean) ** 2, 0) / (others.length - 1))
    assert.ok(Math.abs(got[i]!.peerMean! - mean) < 1e-10)
    assert.ok(Math.abs(got[i]!.peerStd! - std) < 1e-10)
  })
})

test('identical others leave exactly std 0, so the zero-spread rule still applies', () => {
  const v = peerVerdicts([0.1, 0.1, 0.1, 5, 0.1, 0.1, 0.1, 0.1], { config: stddevCfg, metric: 'mean' })
  assert.equal(v[3]!.peerStd, 0)
  assert.equal(v[3]!.severity, 'abnormal')
  assert.match(v[3]!.reason, /표준편차 0/)
  const flat = peerVerdicts(Array(8).fill(0.1), { config: stddevCfg, metric: 'mean' })
  assert.ok(flat.every(x => x.severity === 'normal' && x.score === 0))
})
