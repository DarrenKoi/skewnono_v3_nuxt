// Pure logic for AFM 팁 모니터링: one tool's measurement list, read as what each
// measurement says about the tip that made it. No DOM/Nuxt imports so it runs
// under `node --test`. A tip is judged against the other measurements of its
// own TYPE (`Tip ID`) — there is no spec yet, so the limits are statistical.
// Two values are not judged that way (office 확인 2026-10-07): Mileage is a
// counter that only runs up until the tip is changed, so it has no limits at
// all, and an MCNT tip's Tip Width is held against that one tip's own readings.
import type { AfmFileRow } from '~/composables/useAfmDetailApi'
import { tipLabel } from './afmInfo.ts'
import { NO_RECIPE_NAME, measuredAt } from './afmSearch.ts'
import { isOutside, robustSd, tipRuns, type ControlLimits } from './afmTrend.ts'
import { median } from './stats.ts'

export const TIP_PARAMS = ['tipWidth', 'mileage', 'approach', 'notCompleted'] as const
export type TipParam = typeof TIP_PARAMS[number]

export const TIP_PARAM_LABEL: Record<TipParam, string> = {
  tipWidth: 'Tip Width',
  mileage: 'Mileage',
  approach: 'Approach Count',
  notCompleted: '미완료 행'
}

// One value as every part of the page prints it.
export const tipValue = (param: TipParam, value: number | null): string =>
  value === null ? '–' : param === 'notCompleted' ? String(value) : param === 'mileage' ? Math.round(value).toLocaleString() : value.toFixed(2)

// Limits in the same digits. A count is whole, so its limits are the whole
// numbers inside them.
export const tipRange = (param: TipParam, limits: ControlLimits | null): string =>
  !limits
    ? '기준 범위 없음'
    : param === 'notCompleted'
      ? `${Math.ceil(limits.lcl)} – ${Math.floor(limits.ucl)}`
      : `${tipValue(param, limits.lcl)} – ${tipValue(param, limits.ucl)}`

export interface TipPoint extends Record<TipParam, number | null> {
  // The filename.
  key: string
  time: number
  recipe: string
  lot: string
  slot: string
  // `Tip ID`: the tip's type, which its limits are drawn over.
  type: string
  // The one physical tip: the ID and where it sits (cassette/port/slot).
  tip: string
  // When that tip was last picked up; a new value in the same seat is a new tip.
  pickUp: string | null
}

// Newest last, and a time nobody could read before them all: the last few speak
// for a tip, and it must not.
const when = (time: number) => Number.isNaN(time) ? -Infinity : time

// The measurements that name their tip, oldest first.
export const tipPoints = (rows: AfmFileRow[]): TipPoint[] =>
  rows.flatMap((row) => {
    const type = (row.tip_id ?? '').trim()
    const tip = tipLabel([type, row.tip_cassette_id, row.tip_port_no, row.tip_slot_no])
    if (!tip) return []
    return [{
      key: row.filename,
      time: Date.parse(measuredAt(row)),
      recipe: row.recipe_name || NO_RECIPE_NAME,
      lot: row.lot_id ?? '',
      slot: String(row.slot_number ?? ''),
      type,
      tip,
      pickUp: (row.last_pick_up_time ?? '').trim() || null,
      tipWidth: row.tip_width ?? null,
      approach: row.approach_count_mean ?? null,
      mileage: row.mileage_mean ?? null,
      notCompleted: row.not_completed_count ?? null
    }]
  }).sort((a, b) => when(a.time) - when(b.time) || 0)

// Fewer measurements than this say too little about a type's spread to call
// one of them an outlier.
export const TIP_MIN_SAMPLES = 5

export type TipState = 'bad' | 'warn' | 'ok' | 'hold'

// In the order to look at them.
export const TIP_STATE_LABEL: Record<TipState, string> = { bad: '이상', warn: '주의', ok: '정상', hold: '보류' }

// A tip's state speaks for now, so it reads this many of its latest
// measurements: two or more outside a limit is 이상, one is 주의.
export const TIP_RECENT = 5

export interface TipUnit {
  tip: string
  type: string
  // Its measurements, oldest first.
  points: TipPoint[]
  // What each value is held against: the type's limits, or its own for an MCNT
  // tip's width. Null where the value is not judged.
  limits: Record<TipParam, ControlLimits | null>
  // Measurement → its values outside those limits.
  outside: Map<string, TipParam[]>
  // Of its last TIP_RECENT: how many had a value to hold against a range, how
  // many were outside, and with which values.
  recentJudged: number
  recentOut: number
  recentParams: TipParam[]
  // 'hold' where none of those could be judged: too few measurements to draw a
  // range, or no value to hold against it.
  state: TipState
}

// Median ± 3σ, σ from the MAD. Not 시계열 비교's controlLimits, whose centre is
// the mean: a tip going bad drags a mean towards itself and puts the healthy
// measurements outside instead. Here the excursions are what is being looked for.
const tipLimits = (values: number[]): ControlLimits => {
  const mu = median(values)
  const sigma = robustSd(values)
  // A width, a count and a mean of counts cannot go below zero, so neither
  // does the band: a wide spread would otherwise print "-105.21 – 190".
  return { mu, sigma, ucl: mu + 3 * sigma, lcl: Math.max(0, mu - 3 * sigma) }
}

// MCNT widths run 33.96–39.11 across slots and move both ways within one, so a
// type-wide band would flag healthy tips. Every other type's width is in effect
// one value. ponytail: told by the name — a list per tool if an ID proves otherwise.
export const widthIsPerTip = (type: string): boolean => /MCNT/i.test(type)

const limitsOf = (values: number[]): ControlLimits | null =>
  values.length < TIP_MIN_SAMPLES ? null : tipLimits(values)

const STATE_RANK: Record<TipState, number> = { bad: 0, warn: 1, ok: 2, hold: 3 }

// The recipes a set of measurements ran, most used first.
export const tipRecipes = (points: TipPoint[]): { recipe: string, count: number }[] => {
  const counts = new Map<string, number>()
  for (const point of points) counts.set(point.recipe, (counts.get(point.recipe) ?? 0) + 1)
  return [...counts.entries()]
    .map(([recipe, count]) => ({ recipe, count }))
    .sort((a, b) => b.count - a.count || a.recipe.localeCompare(b.recipe))
}

// The recipes one tip measured, all of its measurements counted: where the ones
// outside its limits fall, the most first.
export const recipeSpread = ({ points, outside }: TipUnit): { recipe: string, count: number, out: number }[] => {
  const out = new Map(tipRecipes(points.filter(p => outside.has(p.key))).map(r => [r.recipe, r.count]))
  return tipRecipes(points)
    .map(r => ({ ...r, out: out.get(r.recipe) ?? 0 }))
    .sort((a, b) => b.out - a.out)
}

// The tip that made the tool's latest measurement; null when that one names none.
// Nothing records what is mounted now.
export const lastTip = (rows: AfmFileRow[]): string | null => {
  const latest = rows.reduce<AfmFileRow | null>((last, row) => {
    const time = Date.parse(measuredAt(row))
    return Number.isNaN(time) || (last && Date.parse(measuredAt(last)) >= time) ? last : row
  }, null)
  return latest && tipLabel([latest.tip_id, latest.tip_cassette_id, latest.tip_port_no, latest.tip_slot_no])
}

// Where its measurements pass to a new tip in the same seat, as indexes into its
// `points`: one ID and seat can name one tip after another. Read from `all` of
// the tool's: a unit narrowed to a recipe misses the measurements in between.
export const tipReseats = ({ tip, points }: TipUnit, all: TipPoint[]): number[] => {
  const own = all.filter(p => p.tip === tip)
  const place = new Map(own.map((p, i) => [p.key, i]))
  const at = tipRuns(own).slice(1).map(run => points.filter(p => place.get(p.key)! < run.from).length)
  return [...new Set(at)].filter(i => i > 0 && i < points.length)
}

// The value to open a tip on: one outside among its latest, else one outside
// before that, else the first it has a reading of.
export const leadParam = ({ recentParams, outside, points }: TipUnit): TipParam => {
  const judged = ['approach', 'tipWidth', 'notCompleted'] as const
  return recentParams[0]
    ?? judged.find(param => [...outside.values()].some(params => params.includes(param)))
    ?? [...judged, 'mileage' as const].find(param => points.some(p => p[param] !== null))
    ?? 'approach'
}

// Every tip, judged: the worst state first, then the one used last.
export const tipUnits = (points: TipPoint[]): TipUnit[] => {
  const byType = Map.groupBy(points, p => p.type)
  return [...byType].flatMap(([type, group]) => {
    const readings = (of: TipPoint[], param: TipParam) => limitsOf(of.flatMap(p => p[param] ?? []))
    const typeLimits = {
      tipWidth: widthIsPerTip(type) ? null : readings(group, 'tipWidth'),
      mileage: null,
      approach: readings(group, 'approach'),
      notCompleted: readings(group, 'notCompleted')
    }
    return [...Map.groupBy(group, p => p.tip)].map(([tip, own]): TipUnit => {
      const limits = widthIsPerTip(type) ? { ...typeLimits, tipWidth: readings(own, 'tipWidth') } : typeLimits
      const outside = new Map(own.flatMap((point): [string, TipParam[]][] => {
        const params = TIP_PARAMS.filter(param => point[param] !== null && isOutside(point[param], limits[param]))
        return params.length ? [[point.key, params]] : []
      }))
      const latest = own.slice(-TIP_RECENT)
      const recentJudged = latest.filter(p => TIP_PARAMS.some(param => limits[param] && p[param] !== null)).length
      const recent = latest.flatMap(p => outside.get(p.key) ? [outside.get(p.key)!] : [])
      return {
        tip,
        type,
        points: own,
        limits,
        outside,
        recentJudged,
        recentOut: recent.length,
        recentParams: TIP_PARAMS.filter(param => recent.some(params => params.includes(param))),
        state: !recentJudged ? 'hold' : recent.length >= 2 ? 'bad' : recent.length === 1 ? 'warn' : 'ok'
      }
    })
  }).sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || (when(b.points.at(-1)!.time) - when(a.points.at(-1)!.time) || 0))
}
