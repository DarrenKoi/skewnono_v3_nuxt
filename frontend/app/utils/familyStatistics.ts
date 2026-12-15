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
  /** Route-added; null = the catalog could not be read (unknown, not "missing"). */
  in_catalog: boolean | null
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
  /** One verdict per fab that HAS a document — lets the screen tell empty / failed from missing. */
  fabs: { fab_name: string, status: 'ok' | 'empty' | 'failed', note: string }[]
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
  /** true if any row says so; null when every row is unknown. */
  in_catalog: boolean | null
}

const mergeCatalog = (a: boolean | null, b: boolean | null): boolean | null =>
  a === true || b === true ? true : a === null ? b : a

export const STATUS_LABELS: Record<FamilyRecipeStatusValue, string> = {
  ok: '파라미터 확보',
  empty: '파라미터 0개',
  not_found: '파라미터 원천 없음',
  failed: '읽기 실패'
}

/** JSON so no fab or recipe name can collide with the separator. */
const recipeFabKey = (recipe: string, fab: string) => JSON.stringify([recipe, fab])

const okPairs = (statuses: FamilyRecipeStatus[]) => new Set(statuses.flatMap(s =>
  s.fabs.filter(f => f.status === 'ok').map(f => recipeFabKey(s.recipe_id, f.fab_name))))

/**
 * Recipes whose parameters exist in the fab of at least one of `steps`. The
 * recipe-level status is ok when ANY fab is, so counting by it would promise
 * parameters the step's own fab does not have (표 B joins on recipe and fab).
 */
export const okRecipes = (steps: FamilyStep[], statuses: FamilyRecipeStatus[]): Set<string> => {
  const ok = okPairs(statuses)
  return new Set(steps.filter(s => ok.has(recipeFabKey(s.recipe_id, s.fab_name))).map(s => s.recipe_id))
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
  const ok = okPairs(statuses)
  const byLot = new Map<string, { fabs: Set<string>, recipes: Set<string>, ok: Set<string>, steps: number, normal: number, sample: number, meas: number | null, catalog: boolean | null }>()
  const entry = (lot: string) => {
    let found = byLot.get(lot)
    if (!found) {
      found = { fabs: new Set(), recipes: new Set(), ok: new Set(), steps: 0, normal: 0, sample: 0, meas: null, catalog: null }
      byLot.set(lot, found)
    }
    return found
  }
  for (const s of steps) {
    const e = entry(s.lot_cd)
    e.catalog = mergeCatalog(e.catalog, s.in_catalog)
    e.steps += 1
    if (s.normal) e.normal += 1
    if (s.sample) e.sample += 1
    if (s.fab_name) e.fabs.add(s.fab_name)
    if (s.recipe_id) e.recipes.add(s.recipe_id)
    if (ok.has(recipeFabKey(s.recipe_id, s.fab_name))) e.ok.add(s.recipe_id)
  }
  for (const a of activity) {
    const e = entry(a.lot_cd)
    e.catalog = mergeCatalog(e.catalog, a.in_catalog)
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
      recipes_ok: e.ok.size,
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

/**
 * Why a step's (recipe, fab) shows no 표 B rows. The recipe-level status can be
 * ok while THIS fab's document is empty or failed — those must not read as
 * "no document".
 */
export const missingParamsMessage = (status: FamilyRecipeStatus | null, fabName: string): string => {
  if (!status || status.status === 'not_found') return `${STATUS_LABELS.not_found} — 표시할 파라미터가 없습니다.`
  const fab = status.fabs.find(f => f.fab_name === fabName)
  if (fab && fab.status !== 'ok') {
    return `${fabName}: ${STATUS_LABELS[fab.status]}${fab.note ? ` — ${fab.note}` : ''}`
  }
  if (!fab) {
    const others = status.fabs.map(f => f.fab_name).sort()
    return `${fabName} 의 원천 문서가 없습니다.${others.length ? ` 문서가 있는 fab: ${others.join(', ')}` : ''}`
  }
  return '표시할 파라미터가 없습니다.'
}

/**
 * The fac-level fab a 표 A `fab_name` or 표 D `fac_id` belongs to — the unit the
 * fab selector offers. Every R fab folds into R3 (user-confirmed 2026-12-16: on
 * 디바이스 통계, R3 and R4 are both under R3): R7QA / R7QC are "R4" in 표 A
 * and "R3" in 표 D, so keeping R4 apart would split one device's two halves.
 */
export const familyFac = (fab: string): string => {
  const name = fab.trim().toUpperCase()
  return name.startsWith('R') ? 'R3' : name.replace(/^(M\d+)[A-Z]$/, '$1')
}

/** What the device catalogs (r3_device_grp / device_desc) say about one lot_cd. */
export interface FamilyDeviceInfo {
  /** prod_catg_cd — R3 only, '' for M fabs. */
  category: string
  tech: string
  desc: string
}

export interface FamilyDeviceFilter {
  /** Keep the N most-measured devices; null = no limit. */
  topN: number | null
  categories: string[]
  techs: string[]
  lots: string[]
  search: string
}

/**
 * 빠른 필터 + 표 검색. `devices` must be in summarizeFamilyDevices order (most
 * measured first). The top-N set is cut before the other filters, as on the
 * CD-SEM screen: "상위 10" means the fab's top 10, not the top 10 of what is left.
 * A device outside the catalog has no category / tech, so those filters drop it.
 */
export const filterFamilyDevices = (
  devices: FamilyDeviceRow[],
  info: Map<string, FamilyDeviceInfo>,
  filter: FamilyDeviceFilter
): FamilyDeviceRow[] => {
  const top = filter.topN === null
    ? devices
    : devices.filter(d => d.meas_count !== null).slice(0, filter.topN)
  const term = filter.search.trim().toLowerCase()
  return top.filter((d) => {
    const about = info.get(d.lot_cd)
    if (filter.categories.length && !filter.categories.includes(about?.category ?? '')) return false
    if (filter.techs.length && !filter.techs.includes(about?.tech ?? '')) return false
    if (filter.lots.length && !filter.lots.includes(d.lot_cd)) return false
    return !term || [d.lot_cd, ...d.fab_names, about?.category, about?.tech, about?.desc]
      .some(value => value?.toLowerCase().includes(term))
  })
}
