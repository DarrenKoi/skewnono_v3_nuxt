// Chart rows for the AMAT H/W monitor trend (HwMonitorView). Pure so the
// band arithmetic and gap breaks are testable without a chart.

export const HW_MONITOR_SLOT_MS = 10 * 60 * 1000

export interface HwMonitorPointLike {
  ts: string
  avg: number | null
  min: number | null
  max: number | null
  changes: number | null
  n_bad: number | null
}

export type HwMonitorRow = [number, number | null]

export interface HwMonitorSeries {
  avg: HwMonitorRow[]
  // Band = stacked `low` + `width`. Values go negative (e.g. a -1500 V
  // chuck rail), so the chart must stack with stackStrategy 'all'.
  low: HwMonitorRow[]
  width: HwMonitorRow[]
  nBad: HwMonitorRow[]
  changes: HwMonitorRow[]
}

const KEYS = ['avg', 'low', 'width', 'nBad', 'changes'] as const

// `ts` is an offset-less KST wall clock; Date.parse reads it as browser-local
// time, which is KST on the office monitors.
export const buildHwMonitorSeries = (points: readonly HwMonitorPointLike[]): HwMonitorSeries => {
  const out: HwMonitorSeries = { avg: [], low: [], width: [], nBad: [], changes: [] }
  let prev: number | null = null
  for (const p of points) {
    const x = Date.parse(p.ts)
    // More than one missing slot = the tool was offline. A null row breaks
    // the line there instead of drawing a straight bridge across the hole.
    if (prev !== null && x - prev > 2 * HW_MONITOR_SLOT_MS) {
      for (const key of KEYS) out[key].push([prev + HW_MONITOR_SLOT_MS, null])
    }
    const banded = p.min !== null && p.max !== null
    out.avg.push([x, p.avg])
    out.low.push([x, banded ? p.min : null])
    out.width.push([x, banded ? p.max! - p.min! : null])
    out.nBad.push([x, p.n_bad])
    out.changes.push([x, p.changes])
    prev = x
  }
  return out
}
