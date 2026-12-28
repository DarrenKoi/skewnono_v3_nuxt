// frontend/app/utils/anomaly/peer.ts
// Peer comparison base: judge each value against the LEAVE-ONE-OUT mean of the
// others (and, for stddev, their LOO sample std). LOO is what prevents an
// outlier from inflating its own band and masking itself.
import type { AnomalyVerdict, MethodConfig } from './types.ts'
import { PEER_MIN_N } from './types.ts'
import { scoreByRange, scoreByStddev } from './score.ts'

export interface PeerOptions {
  config: MethodConfig
  metric: string // 'mean' | 'spread'
  tag?: string // Korean reason prefix, e.g. '산포'
  minN?: number
}

export interface PeerVerdict extends AnomalyVerdict {
  /** Leave-one-out reference centre and spread used for this verdict. */
  peerMean: number | null
  peerStd: number | null
}

interface Moments { n: number, mean: number, ss: number } // ss: Σ(v − mean)²

const EMPTY: Moments = { n: 0, mean: 0, ss: 0 }

const withValue = (m: Moments, v: number): Moments => {
  if (!Number.isFinite(v)) return m
  const n = m.n + 1
  const d = v - m.mean
  const mean = m.mean + d / n
  return { n, mean, ss: m.ss + d * (v - mean) }
}

const merged = (a: Moments, b: Moments): Moments => {
  const n = a.n + b.n
  if (n === 0) return EMPTY
  const d = b.mean - a.mean
  return { n, mean: a.mean + d * b.n / n, ss: a.ss + b.ss + d * d * a.n * b.n / n }
}

// For every index: mean + sample std (n-1) of all finite entries EXCEPT it, in
// one pass each way. Re-scanning the others per index is quadratic, and one
// Provision wafer holds >100k sites — minutes of a frozen tab. Merging the two
// sides rather than subtracting the value from the totals keeps "the others are
// all identical" at exactly std 0, which scoreByStddev branches on.
const looStats = (values: number[]): ({ mean: number, std: number } | null)[] => {
  const after = new Array<Moments>(values.length)
  let right = EMPTY
  for (let i = values.length - 1; i >= 0; i--) {
    after[i] = right
    right = withValue(right, values[i]!)
  }
  let left = EMPTY
  return values.map((value, i) => {
    const { n, mean, ss } = merged(left, after[i]!)
    left = withValue(left, value)
    return n < 1 ? null : { mean, std: n > 1 ? Math.sqrt(ss / (n - 1)) : 0 }
  })
}

export const peerVerdicts = (values: number[], opts: PeerOptions): PeerVerdict[] => {
  const { config, metric, tag = '' } = opts
  const method = config.method
  const minN = opts.minN ?? PEER_MIN_N[method]

  const insufficient = (): PeerVerdict => ({
    status: 'insufficient', severity: 'normal', method, score: NaN,
    reason: '표본 부족 — 미평가', metric, signal: 'peer',
    peerMean: null, peerStd: null
  })

  // Re-check N after dropping non-finite values (Codex #8): too few real points → none evaluated.
  const finiteCount = values.filter(Number.isFinite).length
  if (finiteCount < minN) return values.map(insufficient)

  const loo = looStats(values)
  return values.map((value, i) => {
    if (!Number.isFinite(value)) return insufficient()
    const stats = loo[i]
    if (!stats) return insufficient()
    const part = method === 'range'
      ? scoreByRange(value, stats.mean, config.range, tag)
      : scoreByStddev(value, stats.mean, stats.std, config.stddev, tag)
    return {
      ...part,
      method,
      metric,
      signal: 'peer' as const,
      peerMean: stats.mean,
      peerStd: stats.std
    }
  })
}
