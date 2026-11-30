// Rule-less tool families (HV-SEM / VeritySEM / Provision): tables A–D of
// backend/ebeam/device_statistics/contracts.py (Family*Row). The step route adds
// the two bucket flags (`normal`, `sample`) so the rules stay in family_rules.py.

export type FamilyToolType = 'hv-sem' | 'veritysem' | 'provision'

/** 표 A — one step of one device. M fab rows have no prod_id / seq / skip_yn / chg_tm. */
export interface FamilyStep {
  tool_type: FamilyToolType
  fab_name: string
  prod_id: string
  lot_cd: string
  oper_id: string
  oper_desc: string
  oper_seq: number | null
  samp_seq: number | null
  recipe_id: string
  eqp_id: string
  skip_yn: string
  chg_tm: string
  normal: boolean
  sample: boolean
  /** Route-added: lot_cd is in r3_device_grp ∪ device_desc (Q11 — some are not). */
  in_catalog: boolean
}

/** 표 B — one parameter of one recipe in one fab, in measurement order. */
export interface FamilyParam {
  tool_type: FamilyToolType
  recipe_id: string
  fab_name: string
  param_seq: number
  param_name: string
  param_type: string
  /** null = 미확인 (blank / duplicated name, or absent from the parameters blob). */
  point_count: number | null
  mother: boolean | null
  region: number | null
  /** The document this row came from — fabs can carry different versions. */
  source_ref: string
  source_tm: string
}

export type FamilyRecipeStatusValue = 'ok' | 'empty' | 'not_found' | 'failed'

/** 표 C — one row per distinct step recipe. */
export interface FamilyRecipeStatus {
  tool_type: FamilyToolType
  recipe_id: string
  status: FamilyRecipeStatusValue
  source_kind: 'idp' | 'measurement'
  source_ref: string
  source_tm: string
  note: string
}

/** 표 D — recent measurement count of one device in one fab. */
export interface FamilyActivity {
  tool_type: FamilyToolType
  fac_id: string
  lot_cd: string
  meas_count: number
  window_days: number
  as_of: string
  in_catalog: boolean
}

export interface FamilyDeviceRow {
  lot_cd: string
  fab_names: string[]
  steps: number
  normal: number
  sample: number
  recipes: number
  recipes_ok: number
  /** Sum over 표 D fabs; null = no measurement in the window. */
  meas_count: number | null
  has_steps: boolean
  in_catalog: boolean
}

/**
 * One row per device across 표 A and 표 D. The two join on lot_cd ALONE: 표 A's
 * fab is the tool's fab_name and 표 D's is lot_hist's fac-level fab_id, so
 * R7QA / R7QC are "R4" in one and "R3" in the other (office 확인 2026-11-04).
 * Sorted by meas_count desc (no activity last), then lot_cd.
 */
export const summarizeFamilyDevices = (
  steps: FamilyStep[],
  statuses: FamilyRecipeStatus[],
  activity: FamilyActivity[]
): FamilyDeviceRow[] => {
  const ok = new Set(statuses.filter(s => s.status === 'ok').map(s => s.recipe_id))
  const byLot = new Map<string, { fabs: Set<string>, recipes: Set<string>, steps: number, normal: number, sample: number, meas: number | null, catalog: boolean }>()
  const entry = (lot: string) => {
    let found = byLot.get(lot)
    if (!found) {
      found = { fabs: new Set(), recipes: new Set(), steps: 0, normal: 0, sample: 0, meas: null, catalog: false }
      byLot.set(lot, found)
    }
    return found
  }
  for (const s of steps) {
    const e = entry(s.lot_cd)
    e.catalog ||= s.in_catalog
    e.steps += 1
    if (s.normal) e.normal += 1
    if (s.sample) e.sample += 1
    if (s.fab_name) e.fabs.add(s.fab_name)
    if (s.recipe_id) e.recipes.add(s.recipe_id)
  }
  for (const a of activity) {
    const e = entry(a.lot_cd)
    e.catalog ||= a.in_catalog
    e.meas = (e.meas ?? 0) + a.meas_count
  }
  return [...byLot.entries()]
    .map(([lot_cd, e]) => ({
      lot_cd,
      fab_names: [...e.fabs].sort(),
      steps: e.steps,
      normal: e.normal,
      sample: e.sample,
      recipes: e.recipes.size,
      recipes_ok: [...e.recipes].filter(r => ok.has(r)).length,
      meas_count: e.meas,
      has_steps: e.steps > 0,
      in_catalog: e.catalog
    }))
    .sort((a, b) => (b.meas_count ?? -1) - (a.meas_count ?? -1) || a.lot_cd.localeCompare(b.lot_cd))
}

/**
 * 표 B rows for one step: the join is (recipe_id, fab_name), never recipe_id
 * alone — the same recipe can carry a different version per fab, and a fab
 * with no document must show as missing rather than borrow another fab's rows.
 */
export const paramsForStep = (params: FamilyParam[], fabName: string): FamilyParam[] =>
  params.filter(p => p.fab_name === fabName)

/** Fabs that DO have a document for the recipe, for the "이 fab 문서 없음" note. */
export const otherFabs = (params: FamilyParam[], fabName: string): string[] =>
  [...new Set(params.map(p => p.fab_name).filter(f => f !== fabName))].sort()
