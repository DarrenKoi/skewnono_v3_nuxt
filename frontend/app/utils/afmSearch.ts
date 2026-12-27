// Pure logic for the AFM 측정 검색 list: turning a backend row into the row the
// pages use, and filtering the list. No DOM/Nuxt imports so it runs under
// `node --test`.
import { shiftIsoDate } from './dateTime.ts'
import { tipLabel } from './afmInfo.ts'
import { slotKey } from './afmLotHistory.ts'
import type { AfmMeasurement } from '~/composables/useAfmCart'
import type { AfmFileRow } from '~/composables/useAfmDetailApi'

// "HH:MM:SS" of a HHMM or HHMMSS code; '' for anything else (the office writes a
// missing time as null or `NA`).
export const clockOf = (code: string | null | undefined): string => {
  const [, hour, minute, second = '00'] = /^(\d\d)(\d\d)(\d\d)?$/.exec(code ?? '') ?? []
  return hour && hour < '24' && minute! < '60' && second < '60' ? `${hour}:${minute}:${second}` : ''
}

// Backend rows carry the measurement time as a code separate from formatted_date;
// fold it into the display date so lists show "YYYY-MM-DD HH:MM:SS". A row with no
// date stays '' rather than a bare time. The measurement's own start where the list
// has it: `time` is the session's on MAP608, shared by every measurement of it.
export const measuredAt = (row: AfmFileRow): string => {
  const day = row.formatted_date ?? ''
  const clock = clockOf(row.measured_time) || clockOf(row.time)
  return day && clock ? `${day} ${clock}` : day
}

// The time measuredAt gives is the session's, not the measurement's own start.
export const isSessionTime = (row: AfmFileRow): boolean => !clockOf(row.measured_time) && !!clockOf(row.time)

// The one place a backend list row becomes an AfmMeasurement. The row type
// says every text cell is a string, but nobody has seen an office response at
// home: a missing cell becomes '' here, so the list, the cart and 시계열 비교
// never meet a null.
export const toMeasurement = (row: AfmFileRow): AfmMeasurement => ({
  filename: row.filename,
  recipeName: row.recipe_name ?? '',
  lotId: row.lot_id ?? '',
  slotNumber: row.slot_number ?? '',
  measuredInfo: row.measured_info ?? '',
  formattedDate: measuredAt(row),
  hasProfile: row.has_profile,
  hasData: row.has_data,
  hasImage: row.has_image,
  hasAlign: row.has_align,
  hasTip: row.has_tip,
  notCompleted: row.not_completed_count ?? null,
  invalid: row.invalid_count ?? null,
  points: row.point_count ?? null,
  tip: tipLabel([row.tip_id, row.tip_cassette_id, row.tip_port_no, row.tip_slot_no]) ?? ''
})

// The pages key and count by file name, so one the response repeats is kept
// once, as the first: the one the measurement's own page reads.
export const uniqueFiles = (rows: AfmFileRow[]): AfmFileRow[] => {
  const seen = new Set<string>()
  return rows.filter(row => !seen.has(row.filename) && seen.add(row.filename))
}

// What a recipe is called on screen and in the filter: a menu item cannot have
// an empty value.
export const NO_RECIPE_NAME = '이름 없음'
export const recipeNameOf = (row: AfmMeasurement): string => row.recipeName || NO_RECIPE_NAME

export interface AfmSearchFilters {
  // What the box holds: every word of it must be somewhere in the row.
  query: string
  // As recipeNameOf spells them. Empty = every recipe.
  recipes: string[]
  // How many days to keep, counted back from `today` inclusive. null = all.
  days: number | null
  // The viewer's local date, "YYYY-MM-DD".
  today: string
}

// formattedDate is "YYYY-MM-DD" or "YYYY-MM-DD HH:MM:SS"; '' when unknown.
const dayOf = (row: AfmMeasurement) => row.formattedDate.slice(0, 10)

const matchesTerm = (row: AfmMeasurement, term: string) =>
  [row.filename, row.recipeName, row.lotId, row.formattedDate, String(row.slotNumber), row.measuredInfo]
    .some(value => value.toLowerCase().includes(term))

// The first day a 기간 preset keeps: the last `days` days ending today, so
// "오늘" on a tool that has not measured today is empty rather than quietly
// showing an older day.
const windowStart = (today: string, days: number) => shiftIsoDate(today, days - 1)

// What the range label shows, as [from, to] day strings: the preset's window,
// or with no preset the span of the dated rows in the list.
export const dateWindow = (rows: AfmMeasurement[], days: number | null, today: string): [string, string] | null => {
  if (days) return [windowStart(today, days), today]
  const sorted = rows.map(dayOf).filter(Boolean).sort()
  if (!sorted.length) return null
  return [sorted[0]!, sorted[sorted.length - 1]!]
}

// A row with no date stays in 전체 and leaves every dated window.
export const filterMeasurements = (rows: AfmMeasurement[], filters: AfmSearchFilters): AfmMeasurement[] => {
  const terms = filters.query.toLowerCase().split(/\s+/).filter(Boolean)
  const from = filters.days ? windowStart(filters.today, filters.days) : ''
  return rows.filter(row =>
    (!filters.recipes.length || filters.recipes.includes(recipeNameOf(row)))
    && (!from || (dayOf(row) >= from && dayOf(row) <= filters.today))
    && terms.every(term => matchesTerm(row, term))
  )
}

// Lot and Slot as one key; '' where either is unknown, which names no wafer.
export const waferKey = (row: Pick<AfmMeasurement, 'lotId' | 'slotNumber'>): string => {
  const [lot, slot] = [row.lotId.trim(), slotKey(row.slotNumber)]
  return lot && slot ? `${lot}|${slot}` : ''
}

// How many of the list's measurements each Lot and Slot has. Whether they are
// one wafer is for 측정 상세's Sample ID to say.
export const repeatCounts = (rows: AfmMeasurement[]): Map<string, number> => {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = waferKey(row)
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export type AfmSortKey = 'time' | 'recipe' | 'lot' | 'points' | 'notCompleted' | 'invalid'

const SORT_VALUE: Record<AfmSortKey, (row: AfmMeasurement) => string | number | null> = {
  time: row => row.formattedDate || null,
  recipe: row => row.recipeName || null,
  lot: row => row.lotId || null,
  points: row => row.points ?? null,
  notCompleted: row => row.notCompleted ?? null,
  invalid: row => row.invalid ?? null
}

const compare = (a: string | number, b: string | number) => a < b ? -1 : a > b ? 1 : 0

// Equal values keep the newest first, and a value the list does not have goes
// last whichever way the column is sorted.
export const sortMeasurements = (rows: AfmMeasurement[], key: AfmSortKey, desc: boolean): AfmMeasurement[] => {
  const value = SORT_VALUE[key]
  return [...rows].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    if (x === null || y === null) return Number(x === null) - Number(y === null) || compare(b.formattedDate, a.formattedDate)
    return compare(x, y) * (desc ? -1 : 1) || compare(b.formattedDate, a.formattedDate)
  })
}

// What 더 담기 puts in: the first of `newestFirst` that are not in the group yet,
// up to the room left. The table's own order does not change what is picked.
export const latestToAdd = (newestFirst: AfmMeasurement[], isInGroup: (filename: string) => boolean, room: number): AfmMeasurement[] => {
  const add: AfmMeasurement[] = []
  for (const row of newestFirst) {
    if (add.length >= room) break
    if (!isInGroup(row.filename)) add.push(row)
  }
  return add
}
