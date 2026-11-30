import { joinApiPath } from '~/utils/apiPath'
import type { SEM_TOOL_TYPES } from '~/utils/toolType'

// The hardware SERVICES (fdc, bsm, ...) are Hitachi-only, so this stays
// narrower than the full ToolType registry on purpose. AMAT tools get the
// separate hw-monitor endpoint below. @deprecated name kept for call sites.
export type HardwareToolType = (typeof SEM_TOOL_TYPES)[number]
export type HardwareServiceKey = 'bsm' | 'reso-center' | 'fdc' | 'fdc-fleet' | 'mdc' | 'sce' | 'bm-pm' | 'sharpness'
export type HardwareMetricTone = 'neutral' | 'ok' | 'warning' | 'bad'
export type HardwareMetricValue = string | number | boolean | null

export interface HardwareMetricCard {
  key: string
  label: string
  value: HardwareMetricValue
  unit?: string
  tone?: HardwareMetricTone
}

export interface HardwareTableColumn {
  key: string
  label: string
  // Long free-text columns (e.g. note_comment). BmPmPanel.vue renders these
  // as the detail pane's note blocks, and shows the first one truncated as
  // the master row's summary line.
  expandable?: boolean
}

export interface HardwareTableSection {
  key: string
  title: string
  columns: HardwareTableColumn[]
  rows: Record<string, HardwareMetricValue>[]
}

export interface FdcFleetTool {
  eqp_id: string
  eqp_model_cd: string | null
  temp_c: number | null
  temp_days: { day: string, temp_c: number }[]
  laser_x1: number | null
  laser_y1: number | null
  pin_counts: Record<string, number>
  counter_rates: { channel: string, per_day: number | null }[]
  spread_bins: { judgment: string, lo: number, count: number }[]
}

export interface FdcFleet {
  tools: FdcFleetTool[]
  spread_bin_width: number
}

export interface HardwarePayload {
  tool_slug: 'cdsem' | 'hvsem'
  service: HardwareServiceKey
  eqp_id: string | null
  fab_name: string | null
  available: boolean
  fetched_at: string
  summary: string
  cards: HardwareMetricCard[]
  tables: HardwareTableSection[]
  // bsm / reso-center / fdc → faithful raw docs (ascending time).
  docs?: Record<string, unknown>[]
  // mdc / sce → dict-of-dict keyed by eqp_id (selected eqp + in-fab siblings).
  settings?: Record<string, Record<string, unknown>>
  raw?: Record<string, HardwareMetricValue>
  fleet?: FdcFleet
}

export interface HardwareQuery {
  toolType: HardwareToolType
  service: HardwareServiceKey
  eqpId?: string
  fabName?: string
  start?: string
  end?: string
}

// AMAT H/W monitor — GET /api/<slug>/hardware/<eqp_id>/hw-monitor.
// One call returns the family/param catalog plus one param's series.
export type HwMonitorToolType = 'veritysem' | 'provision'

export interface HwMonitorParam {
  name: string
  kind: 'numeric' | 'state'
}

export interface HwMonitorFamily {
  family: string
  params: HwMonitorParam[]
}

export interface HwMonitorPoint {
  ts: string
  avg: number | null
  min: number | null
  max: number | null
  last: string | null
  changes: number | null
  n_lines: number | null
  n_bad: number | null
}

export interface HwMonitorPayload {
  tool_slug: HwMonitorToolType
  eqp_id: string | null
  fab_name: string | null
  available: boolean
  fetched_at: string
  summary: string
  families: HwMonitorFamily[]
  // What was served; an unknown request falls back to the first.
  family: string | null
  param: string | null
  points: HwMonitorPoint[]
  truncated: boolean
}

export interface HwMonitorQuery {
  toolType: HwMonitorToolType
  eqpId?: string
  family?: string | null
  param?: string | null
  start: string
  end: string
}

// toolSlug now comes from ~/utils/toolType via Nuxt auto-import.

export const useHardwareApi = () => {
  const config = useRuntimeConfig()
  const base = config.public.apiBase

  const fetchService = async (params: HardwareQuery): Promise<HardwarePayload> => {
    const query: Record<string, string> = {}
    if (params.fabName) query.fab_name = params.fabName
    if (params.start) query.start = params.start
    if (params.end) query.end = params.end

    const eqpSegment = params.eqpId ?? '_'
    return await $fetch<HardwarePayload>(
      joinApiPath(base, `/${toolSlug(params.toolType)}/hardware/${eqpSegment}/${params.service}`),
      { query }
    )
  }

  const fetchHwMonitor = async (params: HwMonitorQuery): Promise<HwMonitorPayload> => {
    const query: Record<string, string> = { start: params.start, end: params.end }
    if (params.family) query.family = params.family
    if (params.param) query.param = params.param
    return await $fetch<HwMonitorPayload>(
      joinApiPath(base, `/${toolSlug(params.toolType)}/hardware/${params.eqpId || '_'}/hw-monitor`),
      { query }
    )
  }

  return { fetchService, fetchHwMonitor }
}
