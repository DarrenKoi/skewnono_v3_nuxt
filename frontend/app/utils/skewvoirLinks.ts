// Deep links INTO 스큐보아 from other pages (장비 리스트,
// Recipe 현황 / 검색, 디바이스 통계). The link carries the search-bar text the
// user would have typed (`eq:` / `recipe:` tokens, see utils/measHistQuery.ts)
// plus an optional FAB filter; SearchLanding applies both once and runs the
// search. Pure, so it is unit-tested under raw `node --test`.
import type { MeasHistRow } from '../composables/useMeasHistApi.ts'
import type { SkewvoirSelection } from '../composables/useSkewvoirWorkspace.ts'
import { hasMsrIdentity } from './measHistSelection.ts'
import { toAnalysisQuery } from './skewvoirAnalysis/routeQuery.ts'

export const SKEWVOIR_TOOL_TYPES = ['cd-sem', 'hv-sem', 'veritysem', 'provision'] as const
export type SkewvoirToolType = typeof SKEWVOIR_TOOL_TYPES[number]

/** 스큐보아 exists for every family that has a measurement-history index:
 *  the two Hitachi SEMs and, since the AMAT loader (2026-12), VeritySEM and
 *  Provision. Anything else gets no link. */
export const hasSkewvoir = (toolType: string): toolType is SkewvoirToolType =>
  (SKEWVOIR_TOOL_TYPES as readonly string[]).includes(toolType)

/** The one place the 스큐보아 route prefix is spelled; search and analysis hang off it. */
export const skewvoirBasePath = (toolType: SkewvoirToolType): string => `/ebeam/${toolType}/skewvoir`

export interface SkewvoirSearchTarget {
  eq?: string
  /** The class-qualified recipe name (`full_name`) — see recipeDetailId. */
  recipe?: string
  fab?: string
}

export const skewvoirSearchRoute = (toolType: SkewvoirToolType, target: SkewvoirSearchTarget) => {
  const tokens: string[] = []
  if (target.eq?.trim()) tokens.push(`eq:${target.eq.trim()}`)
  if (target.recipe?.trim()) tokens.push(`recipe:${target.recipe.trim()}`)
  const fab = target.fab?.trim().toUpperCase()
  return {
    path: skewvoirBasePath(toolType),
    query: { ...(tokens.length ? { q: tokens.join(' ') } : {}), ...(fab ? { fab } : {}) }
  }
}

export const measHistRowToSelection = (row: MeasHistRow): SkewvoirSelection => ({
  lot: row.lot_id,
  recipe: row.recipe_name,
  eq: row.eqp_id,
  mp: 'WAFER',
  msr: row.msr,
  capturedAt: row.timestamp
})

/** The analysis screen of the family that measured it: one measurement, or the
 *  Time-Series set `msrs` with `focus` as its focus. */
export const skewvoirAnalysisRoute = (toolType: SkewvoirToolType, focus: SkewvoirSelection, msrs?: string[]) => ({
  path: `${skewvoirBasePath(toolType)}/analysis`,
  query: msrs ? toAnalysisQuery(focus, 'time-series', msrs, 'set') : toAnalysisQuery(focus)
})

export const skewvoirAnalysisRouteForRow = (
  toolType: string,
  row: MeasHistRow
): { path: string, query: Record<string, string> } | null => {
  if (!hasMsrIdentity(row) || !hasSkewvoir(toolType)) return null
  return skewvoirAnalysisRoute(toolType, measHistRowToSelection(row))
}
