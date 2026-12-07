// Pure: cascade the skewvoir search dropdowns — FAB → 카테고리 → 장비 모델 → EQ.
//
// Facets give the option universe (values that actually have documents in
// retention, with doc counts); sem_list gives the fleet join table that links
// the levels together (which models live in which fab, which eqp_id runs which
// model). Narrowing therefore happens client-side against data both dropdown
// sources already have — no extra facets round-trip per pick.
//
// Degradation rule: every constraint that needs the sem_list mapping is
// SKIPPED while sem_list is empty (still loading, or the fetch failed) rather
// than emptying the dropdowns. The static model→category rule keeps working
// regardless. Likewise a facet value missing from sem_list (a retired tool
// still inside retention) stays offered until a pick requires mapping it.

import type { MeasHistFacetValue, MeasHistToolType } from '~/composables/useMeasHistApi'
import type { SemListRow } from '~/composables/useSemListApi'
// Import-free util, so it does not break this module's node:test-runnability.
import { normalizeFab } from './fab.ts'

// Display labels are the filter values ('CD-SEM'), tool types are the wire
// values ('cd-sem'). On a Hitachi landing exactly one picked category scopes
// the search to one index; zero (or both) means the backend searches both
// Hitachi aliases. An AMAT landing is its own family: its search is pinned to
// that family's index whatever is picked (landingToolType).
export const SKEWVOIR_CATEGORIES = ['CD-SEM', 'HV-SEM', 'VeritySEM', 'Provision'] as const
export type SkewvoirCategory = (typeof SKEWVOIR_CATEGORIES)[number]

export const CATEGORY_TO_TOOL_TYPE: Record<SkewvoirCategory, MeasHistToolType> = {
  'CD-SEM': 'cd-sem',
  'HV-SEM': 'hv-sem',
  'VeritySEM': 'veritysem',
  'Provision': 'provision'
}

const HITACHI_CATEGORIES: readonly SkewvoirCategory[] = ['CD-SEM', 'HV-SEM']

/** The categories a landing offers. The CD-SEM and HV-SEM landings share one
 *  search across both Hitachi families; an AMAT landing offers only itself. */
export const landingCategories = (toolType: MeasHistToolType): readonly SkewvoirCategory[] => {
  if (toolType === 'veritysem') return ['VeritySEM']
  if (toolType === 'provision') return ['Provision']
  return HITACHI_CATEGORIES
}

/** The tool_type a landing's search is pinned to regardless of picks: the AMAT
 *  family itself, or undefined on a Hitachi landing (the picks decide there). */
export const landingToolType = (toolType: MeasHistToolType): MeasHistToolType | undefined =>
  toolType === 'veritysem' || toolType === 'provision' ? toolType : undefined

// Mirrors classifyToolType (utils/toolType.ts) / TOOL_SPECS (_tool_specs.py).
// Local copy because the return type is the display category, not the wire
// tool type. A model is only ever seen on its own family's landing (the
// facets come from that landing's indices), so an AMAT category here cannot
// leak into a Hitachi landing's options.
export const categoryOfModel = (eqpModelCd: string): SkewvoirCategory | null => {
  if (eqpModelCd.startsWith('CG') || eqpModelCd.startsWith('GT')) return 'CD-SEM'
  if (eqpModelCd.startsWith('TP')) return 'HV-SEM'
  if (eqpModelCd.startsWith('VERITY')) return 'VeritySEM'
  if (eqpModelCd.startsWith('PROVISION')) return 'Provision'
  return null
}

export interface CascadeSelections {
  fab: string[]
  category: string[]
  model: string[]
}

export interface CascadedOptions {
  category: MeasHistFacetValue[]
  model: MeasHistFacetValue[]
  eq: MeasHistFacetValue[]
}

const pickedCategories = (values: string[]): Set<SkewvoirCategory> =>
  new Set(values.filter((v): v is SkewvoirCategory => (SKEWVOIR_CATEGORIES as readonly string[]).includes(v)))

export const buildCascadedOptions = (
  facets: { model: MeasHistFacetValue[], eq: MeasHistFacetValue[] },
  semRows: SemListRow[],
  picked: CascadeSelections,
  offered: readonly SkewvoirCategory[] = HITACHI_CATEGORIES
): CascadedOptions => {
  // The FAB picks come from the facets endpoint and fab_name from sem_list — different DBs,
  // which report casing differently. Both sides are canonicalized so the join still matches.
  const fabs = new Set(picked.fab.map(normalizeFab))
  const categories = pickedCategories(picked.category)
  const models = new Set(picked.model)
  const hasFleet = semRows.length > 0

  // 카테고리 counts are DOC counts (sum of the model facet per family), so the
  // number means the same thing it does on every other dropdown. They are not
  // narrowed by the FAB pick — facets carry no fab×model breakdown, and a
  // count that silently changed meaning would be worse than one that is
  // simply global.
  const docCount = new Map<SkewvoirCategory, number>()
  for (const opt of facets.model) {
    const category = categoryOfModel(opt.value)
    if (category) docCount.set(category, (docCount.get(category) ?? 0) + opt.count)
  }
  // Every offered family is always listed: hiding one because the fleet table
  // has no current tool for it would also hide retired-tool history.
  const category: MeasHistFacetValue[] = offered.map(value => ({
    value,
    count: docCount.get(value) ?? 0
  }))

  // Fleet joins: which fabs a model runs in, and each eqp_id's row.
  const modelFabs = new Map<string, Set<string>>()
  const byEqpId = new Map<string, SemListRow>()
  for (const row of semRows) {
    byEqpId.set(row.eqp_id, row)
    let set = modelFabs.get(row.eqp_model_cd)
    if (!set) modelFabs.set(row.eqp_model_cd, set = new Set())
    set.add(normalizeFab(row.fab_name))
  }

  const model = facets.model.filter((opt) => {
    if (categories.size) {
      const family = categoryOfModel(opt.value)
      if (!family || !categories.has(family)) return false
    }
    if (fabs.size && hasFleet) {
      const inFabs = modelFabs.get(opt.value)
      if (!inFabs || ![...inFabs].some(fab => fabs.has(fab))) return false
    }
    return true
  })

  const eqNeedsMapping = fabs.size > 0 || categories.size > 0 || models.size > 0
  const eq = facets.eq.filter((opt) => {
    if (!eqNeedsMapping || !hasFleet) return true
    const row = byEqpId.get(opt.value)
    if (!row) return false
    if (fabs.size && !fabs.has(normalizeFab(row.fab_name))) return false
    if (categories.size) {
      const family = categoryOfModel(row.eqp_model_cd)
      if (!family || !categories.has(family)) return false
    }
    if (models.size && !models.has(row.eqp_model_cd)) return false
    return true
  })

  return { category, model, eq }
}

// Drop downstream picks the narrowed options no longer offer (e.g. a CD-SEM
// model pick surviving a switch to HV-SEM would silently zero every search).
// Returns null when nothing changed so callers can tell a real prune from a
// no-op and avoid re-triggering their own watchers.
export const pruneCascadedFilters = <T extends { model: string[], eq: string[] }>(
  filters: T,
  options: CascadedOptions
): T | null => {
  const offeredModels = new Set(options.model.map(o => o.value))
  const offeredEqs = new Set(options.eq.map(o => o.value))
  const model = filters.model.filter(v => offeredModels.has(v))
  const eq = filters.eq.filter(v => offeredEqs.has(v))
  if (model.length === filters.model.length && eq.length === filters.eq.length) return null
  return { ...filters, model, eq }
}

// Same job as pruneCascadedFilters, but walking the cascade top-down instead of
// judging every level against one snapshot of the options.
//
// The difference only shows when picks at TWO levels are stale at once, which
// a live dropdown session cannot produce (each edit leaves the level above it
// valid) but RESTORED picks can: a 장비 모델 that has aged out of the retention
// window narrows the EQ list to nothing, so a single pass deletes the user's
// still-perfectly-good EQ pick as collateral. Dropping the dead model first and
// rebuilding the options judges the EQ against the list it actually belongs to.
//
// Returns null when nothing changed, same contract as the single-pass prune.
export const reconcileCascadedFilters = <T extends CascadeSelections & { eq: string[] }>(
  filters: T,
  facets: { model: MeasHistFacetValue[], eq: MeasHistFacetValue[] },
  semRows: SemListRow[]
): T | null => {
  const asPicked = buildCascadedOptions(facets, semRows, filters)
  const offeredModels = new Set(asPicked.model.map(o => o.value))
  const model = filters.model.filter(value => offeredModels.has(value))

  // Rebuild only when the model pick actually moved. The common case — every
  // pick still valid — must stay a single cascade build.
  const modelChanged = model.length !== filters.model.length
  const withLiveModels = modelChanged
    ? buildCascadedOptions(facets, semRows, { ...filters, model })
    : asPicked
  const offeredEqs = new Set(withLiveModels.eq.map(o => o.value))
  const eq = filters.eq.filter(value => offeredEqs.has(value))

  if (!modelChanged && eq.length === filters.eq.length) return null
  return { ...filters, model, eq }
}
