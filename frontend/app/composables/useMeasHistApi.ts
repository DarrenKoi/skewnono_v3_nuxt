import { joinApiPath } from '~/utils/apiPath'
import { normalizeFab } from '~/utils/fab'
import type { ToolType } from '~/utils/toolType'

/** @deprecated 이름만 유지. 새 코드는 ToolType 을 직접 씁니다. */
export type MeasHistToolType = ToolType

export interface MeasHistRow {
  id: string
  fac_id: string
  fab_name: string
  vendor_nm: 'HITACHI' | 'AMAT'
  eqp_id: string
  eqp_ip: string
  eqp_model_cd: string
  tool_type: MeasHistToolType
  lot_cd: string
  lot_id: string
  class_name: string
  recipe_name: string
  full_name: string
  timestamp: string
  start_time: string
  end_time: string
  meastime: number
  msr: string
  msr_check: 'Yes' | 'No'
  align_fail: 'Pass' | 'Fail' | 'NA'
  total_images: number
  fail_images: number
  /** Percent, 0..100 (4.57 means 4.57%). Computed upstream — never multiply by 100. */
  fail_ratio: number
  idp_name: string
  idw_name: string
}

export interface MeasHistResponse {
  tool_type: MeasHistToolType | null
  fab_name: string | null
  recipe_name: string | null
  total: number
  rows: MeasHistRow[]
}

export interface MeasHistParams {
  toolType?: MeasHistToolType
  fabName?: string
  recipeName?: string
}

export interface MeasHistFacetValue {
  value: string
  count: number
}

export interface MeasHistFacets {
  tool_type: MeasHistToolType | null
  // The clock the retention window is measured from. Phase 1 pins this to the
  // mock's frozen NOW; never substitute wall-clock today.
  anchor: string
  // First day still searched; earlier than anchor - retention_days when one
  // family's data stopped before the others'.
  floor: string
  retention_days: number
  fab: MeasHistFacetValue[]
  model: MeasHistFacetValue[]
  eq: MeasHistFacetValue[]
  // No `recipe` facet: the office index has hundreds of recipes, and
  // aggregating them all server-side just to populate a dropdown (or throw
  // most of them away) is exactly the cost this type must not invite.
  // Recipes are found via the search bar's free-text substring match only.
}

export interface MeasHistSearchParams {
  // Several families are searched together, each row tagged with its own.
  // Absent = the Hitachi pair, so name the AMAT families to see them.
  toolType?: MeasHistToolType | readonly MeasHistToolType[]
  fab?: string[]
  model?: string[]
  eq?: string[]
  recipe?: string[]
  lot?: string[]
  msr?: string[]
  q?: string[]
  from?: string
  to?: string
  offset?: number
  limit?: number
}

export interface MeasHistSearchResponse {
  total: number
  capped: boolean
  /** `{full_name, fab_name}` pairs from the current backend (bare strings
   * from a stale office adapter). Deliberately `unknown`: the shape is
   * validated client-side by `normalizeRecipeNameSnapshot`. */
  recipe_names?: unknown
  recipe_names_complete?: unknown
  offset: number
  limit: number
  range: { from: string, to: string, anchor: string }
  out_of_retention: boolean
  rows: MeasHistRow[]
}

/** Measurements of one tool whose start-end span overlaps `at` +-30 min.
 * All three times are offset-less KST wall clock. */
export interface MeasHistWindowResponse {
  eqp_id: string
  at: string
  start: string
  end: string
  rows: MeasHistRow[]
  /** More measurements matched than were returned. */
  capped: boolean
}

const inFlight = new Map<string, Promise<MeasHistResponse>>()

export const useMeasHistApi = () => {
  const config = useRuntimeConfig()
  const base = config.public.apiBase

  const fetchMeasHist = async (params: MeasHistParams = {}): Promise<MeasHistResponse> => {
    const toolType = params.toolType
    const fabName = normalizeFab(params.fabName)
    const recipeName = params.recipeName?.trim()
    const cacheKey = `${toolType || 'ALL'}:${fabName || 'ALL'}:${recipeName || 'ALL'}`
    const existing = inFlight.get(cacheKey)

    if (existing) {
      return await existing
    }

    const query: Record<string, string> = {}
    if (toolType) query.tool_type = toolType
    if (fabName) query.fab_name = fabName
    if (recipeName) query.recipe_name = recipeName

    const request = $fetch<MeasHistResponse>(
      joinApiPath(base, '/meas-hist'),
      { query: Object.keys(query).length ? query : undefined }
    ).finally(() => {
      inFlight.delete(cacheKey)
    })

    inFlight.set(cacheKey, request)
    return await request
  }

  const fetchMeasHistWindow = (eqpId: string, at: string): Promise<MeasHistWindowResponse> =>
    $fetch<MeasHistWindowResponse>(joinApiPath(base, '/meas-hist/window'), { query: { eqp_id: eqpId, at } })

  const searchMeasHist = async (params: MeasHistSearchParams): Promise<MeasHistSearchResponse> => {
    // Repeated params (?eq=A&eq=B) are how a field ORs its values.
    const query: Record<string, string | string[] | number> = {}
    if (params.toolType?.length) query.tool_type = [params.toolType].flat()

    for (const key of ['fab', 'model', 'eq', 'recipe', 'lot', 'msr', 'q'] as const) {
      const values = params[key]
      if (values?.length) query[key] = values
    }
    if (params.from) query.from = params.from
    if (params.to) query.to = params.to
    if (params.offset) query.offset = params.offset
    if (params.limit) query.limit = params.limit

    return await $fetch<MeasHistSearchResponse>(joinApiPath(base, '/meas-hist/search'), { query })
  }

  const fetchMeasHistFacets = async (toolTypes: readonly MeasHistToolType[]): Promise<MeasHistFacets> =>
    await $fetch<MeasHistFacets>(joinApiPath(base, '/meas-hist/facets'), {
      query: { tool_type: [...toolTypes] }
    })

  return { fetchMeasHist, fetchMeasHistWindow, searchMeasHist, fetchMeasHistFacets }
}
