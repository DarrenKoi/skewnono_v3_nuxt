// Pure logic for AFM 가동 현황: one tool's measurement list, read along time —
// how much it measured each day, at which hours, and how much of it was left
// not completed or invalid.
// No DOM/Nuxt imports so it runs under `node --test`. A day is `formatted_date`
// and an hour the head of a time code, as text, so no timezone can move a
// measurement to another day.
import { inclusiveDayCount, shiftIsoDate } from './dateTime.ts'
import { clockOf } from './afmSearch.ts'
import type { AfmFileRow } from '~/composables/useAfmDetailApi'

export interface UsageRow {
  // The backend row, for opening the measurement.
  row: AfmFileRow
  // null: the measurement belongs to no day.
  day: string | null
  // 0–23 of the measurement's own start; null where the list has none.
  hour: number | null
  // "HH:MM:SS" of that start, else of the session; '' with neither.
  clock: string
  // `clock` is the session's. MAP608 gives every measurement of a session one
  // `time`, and leaves `measured_time` out on some (office 확인 2026-10-07).
  session: boolean
  // '' where the list names none.
  recipe: string
  lot: string
  points: number | null
  notCompleted: number | null
  invalid: number | null
}

export const hourOf = (time: string | null | undefined): number | null => {
  const clock = clockOf(time)
  return clock ? Number(clock.slice(0, 2)) : null
}

export const usageRows = (rows: AfmFileRow[]): UsageRow[] =>
  rows.map(row => ({
    row,
    day: (row.formatted_date ?? '').slice(0, 10) || null,
    hour: hourOf(row.measured_time),
    clock: clockOf(row.measured_time) || clockOf(row.time),
    session: !clockOf(row.measured_time) && !!clockOf(row.time),
    recipe: row.recipe_name ?? '',
    lot: row.lot_id ?? '',
    points: row.point_count ?? null,
    notCompleted: row.not_completed_count ?? null,
    invalid: row.invalid_count ?? null
  }))

// `12/27 (일)`.
export const dayLabel = (day: string): string =>
  `${day.slice(5).replace('-', '/')} (${'일월화수목금토'[new Date(`${day}T00:00:00Z`).getUTCDay()]})`

// [first day, last day] of a 기간: the last N days ending today, as 측정 검색 counts
// them, or with no preset the span of the dated measurements.
export const usageWindow = (rows: UsageRow[], days: number | null, today: string): [string, string] | null => {
  if (days) return [shiftIsoDate(today, days - 1), today]
  const dated = rows.flatMap(r => r.day ?? []).sort()
  return dated.length ? [dated[0]!, dated.at(-1)!] : null
}

// Every calendar day of a window, oldest first — idle days included.
export const usageDays = ([from, to]: [string, string]): string[] => {
  const n = inclusiveDayCount(from, to)
  return Array.from({ length: n }, (_, i) => shiftIsoDate(to, n - 1 - i))
}

// A measurement with no day is in no window.
export const inWindow = (rows: UsageRow[], [from, to]: [string, string]): UsageRow[] =>
  rows.filter(r => r.day !== null && r.day >= from && r.day <= to)

export interface UsagePeriods {
  now: UsageRow[]
  before: UsageRow[]
}

// A window's rows and those of the same number of days just before it, to hold
// against each other. The window ends in a day that is not over, so on the last
// day of both only what had started by `clock` counts; a measurement whose start
// nobody recorded could be on either side of it, and is left out of both. Null
// where the list begins later than the days before do.
export const comparePeriods = (rows: UsageRow[], [from, to]: [string, string], clock: string): UsagePeriods | null => {
  const n = inclusiveDayCount(from, to)
  const [first, last] = [shiftIsoDate(from, n), shiftIsoDate(to, n)]
  if (!rows.some(r => r.day !== null && r.day <= first)) return null
  const upTo = (window: [string, string]) =>
    inWindow(rows, window).filter(r => r.day !== window[1] || (r.hour !== null && r.clock <= clock))
  return { now: upTo([from, to]), before: upTo([first, last]) }
}

// `known` measurements carry the value, `hit` of them have it above zero.
export interface UsageShare {
  hit: number
  known: number
}
const shareOf = (rows: UsageRow[], key: 'notCompleted' | 'invalid'): UsageShare => {
  const known = rows.filter(r => r[key] !== null)
  return { hit: known.filter(r => r[key]! > 0).length, known: known.length }
}

export interface UsageSummary {
  count: number
  activeDays: number
  // null with no active day: there is nothing to average over.
  perActiveDay: number | null
  recipes: number
  lots: number
  // Summed over the measurements that have a count; the rest are `pointsMissing`.
  points: number
  pointsMissing: number
  notCompleted: UsageShare
  invalid: UsageShare
}

export const usageSummary = (rows: UsageRow[]): UsageSummary => {
  const activeDays = new Set(rows.map(r => r.day)).size
  const counted = rows.filter(r => r.points !== null)
  return {
    count: rows.length,
    activeDays,
    perActiveDay: activeDays ? rows.length / activeDays : null,
    recipes: new Set(rows.map(r => r.recipe).filter(Boolean)).size,
    lots: new Set(rows.map(r => r.lot).filter(Boolean)).size,
    points: counted.reduce((sum, r) => sum + r.points!, 0),
    pointsMissing: rows.length - counted.length,
    notCompleted: shareOf(rows, 'notCompleted'),
    invalid: shareOf(rows, 'invalid')
  }
}

export interface UsageDay {
  count: number
  notCompleted: UsageShare
  invalid: UsageShare
}

export const dailyUsage = (rows: UsageRow[], days: string[]): UsageDay[] => {
  const byDay = Map.groupBy(rows, r => r.day)
  return days.map((day) => {
    const own = byDay.get(day) ?? []
    return { count: own.length, notCompleted: shareOf(own, 'notCompleted'), invalid: shareOf(own, 'invalid') }
  })
}

export interface RecipeRank {
  // '' for the measurements that name none.
  recipe: string
  count: number
  // Between the two periods; null with none to compare.
  change: number | null
}

// Most measured first, equal counts by name.
export const recipeRank = (rows: UsageRow[], periods: UsagePeriods | null): RecipeRank[] => {
  const countsOf = (of: UsageRow[]) => new Map([...Map.groupBy(of, r => r.recipe)].map(([recipe, own]) => [recipe, own.length]))
  const [now, before] = [countsOf(periods?.now ?? []), countsOf(periods?.before ?? [])]
  return [...countsOf(rows)]
    .map(([recipe, count]) => ({ recipe, count, change: periods && (now.get(recipe) ?? 0) - (before.get(recipe) ?? 0) }))
    .sort((a, b) => b.count - a.count || (a.recipe < b.recipe ? -1 : 1))
}

export interface HourGrid {
  // [day index, hour, count], only where count > 0.
  cells: [number, number, number][]
  max: number
  // Measurements with no start of their own, left out of every cell.
  missing: number
}

export const hourGrid = (rows: UsageRow[], days: string[]): HourGrid => {
  const index = new Map(days.map((day, i) => [day, i]))
  const counts = new Map<number, number>()
  let missing = 0
  for (const r of rows) {
    const at = index.get(r.day ?? '')
    if (at === undefined) continue
    if (r.hour === null) missing += 1
    else counts.set(at * 24 + r.hour, (counts.get(at * 24 + r.hour) ?? 0) + 1)
  }
  const cells = [...counts.entries()].map(([key, count]): [number, number, number] => [Math.floor(key / 24), key % 24, count])
  return { cells, max: Math.max(0, ...counts.values()), missing }
}

// Where a day's column sits in a chart whose plot is inset by `grid` px, as
// CSS for an absolutely positioned box over the chart: a category axis gives
// every day an equal share of the plot's width. null when the day is not drawn.
export const dayBand = (
  days: string[],
  day: string | null,
  grid: { left: number, right: number, top: number, bottom: number }
): Record<string, string> | null => {
  const at = day === null ? -1 : days.indexOf(day)
  if (at < 0) return null
  const plot = `(100% - ${grid.left + grid.right}px)`
  return {
    left: `calc(${grid.left}px + ${plot} * ${at} / ${days.length})`,
    width: `calc(${plot} / ${days.length})`,
    top: `${grid.top}px`,
    bottom: `${grid.bottom}px`
  }
}

// The latest day with a measurement; null with none.
export const latestDay = (rows: UsageRow[]): string | null =>
  rows.reduce<string | null>((latest, r) => r.day !== null && (latest === null || r.day > latest) ? r.day : latest, null)

// One day's measurements, newest first; those with no time last. The filename
// settles a shared time (a MAP608 session), so the order is stable.
export const dayRows = (rows: UsageRow[], day: string): UsageRow[] =>
  rows.filter(r => r.day === day).sort((a, b) =>
    (a.clock === b.clock ? 0 : !a.clock ? 1 : !b.clock ? -1 : a.clock < b.clock ? 1 : -1)
    || (a.row.filename < b.row.filename ? -1 : 1))
