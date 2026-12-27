// Pure helpers for 측정 상세: how a point is named, which lap is read, what each
// point's reading is, and which image or section goes with it. No DOM/Nuxt
// imports so they run under `node --test`.
import type { AfmAnalysisImage, AfmDetailRow, AfmImageType, AfmProfilePoint } from '~/composables/useAfmDetailApi'
import { comparePoints, imagePoint } from './afmPoints.ts'
import { mean } from './stats.ts'
import { summaryNumber } from './afmSummary.ts'
import { isValidRow } from './afmTrend.ts'

// `Bottom_H (nm)` as a label: the unit is said once, beside the group.
export const columnLabel = (column: string): string => column.replace(' (nm)', '')

export interface PointName {
  no: string
  // `X-3 Y-1`, '' on a recipe that records no Site ID.
  site: string
}

// A position key is a 4-digit point number, or the Site ID plus the point's
// number within that site (`0028_X-003_Y-001_0001`), which is too long to read
// 36 times. The site number names the point; only where a site holds several is
// the inner number added, so no two points ever read the same.
export const pointNames = (points: string[]): Map<string, PointName> => {
  const parsed = points.map(key => ({ key, parts: /^(\d+)_X(-?\d+)_Y(-?\d+)_(\d+)$/.exec(key) }))
  const perSite = new Map<string, number>()
  for (const { parts } of parsed) {
    if (parts) perSite.set(parts[1]!, (perSite.get(parts[1]!) ?? 0) + 1)
  }
  return new Map(parsed.map(({ key, parts }) => {
    if (!parts) return [key, { no: key, site: '' }]
    const [, site, x, y, inner] = parts as unknown as [string, string, string, string, string]
    return [key, {
      no: perSite.get(site)! > 1 ? `${site}-${Number(inner)}` : site,
      site: `X${Number(x)} Y${Number(y)}`
    }]
  }))
}

const byPoint = (rows: AfmDetailRow[]): Map<string, AfmDetailRow[]> => {
  const map = new Map<string, AfmDetailRow[]>()
  for (const row of rows) {
    const list = map.get(row.measurement_point)
    if (list) list.push(row)
    else map.set(row.measurement_point, [row])
  }
  return map
}

// How many times one block went round its points. A point's n-th row is its n-th
// lap (see tagLaps).
export const lapCount = (rows: AfmDetailRow[]): number =>
  Math.max(0, ...[...byPoint(rows).values()].map(list => list.length))

// One row per point: that lap's, or with 0 each point's last one — the rule
// `siteGrid` and `measurementStats` read a repeat recipe by.
export const lapRows = (rows: AfmDetailRow[], lap: number): AfmDetailRow[] =>
  [...byPoint(rows).values()].flatMap(list => (lap ? list[lap - 1] : list.at(-1)) ?? [])

export interface PointReading {
  point: string
  // null: the block has no row for this point (it stopped before reaching it).
  row: AfmDetailRow | null
  // As recorded, also on a reading that is not valid.
  value: number | null
  // From the block's MEAN; null without either.
  delta: number | null
  // The State when it is not COMPLETED, 'Valid FALSE', or null.
  issue: string | null
}

export const pointReadings = (points: string[], rows: AfmDetailRow[], column: string, centre: number | null): PointReading[] => {
  const rowOf = new Map(rows.map(row => [row.measurement_point, row]))
  return points.map((point) => {
    const row = rowOf.get(point) ?? null
    const value = row && summaryNumber(row[column])
    return {
      point,
      row,
      value,
      delta: value !== null && centre !== null ? value - centre : null,
      issue: !row || isValidRow(row) ? null : row.State !== 'COMPLETED' ? row.State : 'Valid FALSE'
    }
  })
}

// Where to look first. An order, not a verdict: a good measurement has a
// farthest point too, so the readings with a stated problem are kept apart.
const distance = ({ delta }: PointReading) => delta === null ? -1 : Math.abs(delta)
export const reviewOrder = (readings: PointReading[]): { check: PointReading[], rest: PointReading[] } => ({
  check: readings.filter(reading => reading.issue),
  rest: readings.filter(reading => !reading.issue).sort((a, b) => distance(b) - distance(a))
})

export type AfmPointImage = AfmAnalysisImage & {
  // '' on an image whose name carries no point: Align, and the tip's C_Result.
  point: string
  // What the name ends in (`Height`, `PR`).
  kind: string
}

// Images with the point each shows, in point order and by name within a point:
// the list arrives in stored order.
export const pointImages = (images: AfmAnalysisImage[], points: string[]): AfmPointImage[] => images
  .map(image => ({
    ...image,
    point: imagePoint(image.name, points),
    kind: image.name.replace(/\.\w+$/, '').split('_').pop() ?? image.name
  }))
  .sort((a, b) => comparePoints(a.point, b.point) || comparePoints(a.name, b.name))

// The image the page shows: the one picked by name, else the point's first. A
// point without one gets nothing rather than a neighbour's image; only a list
// that names no point at all opens on its first.
export const shownImage = (images: AfmPointImage[], point: string, picked: string): AfmPointImage | undefined =>
  images.find(image => image.name === picked)
  ?? images.find(image => image.point && image.point === point)
  ?? (images.some(image => image.point) ? undefined : images[0])

// Result opens first; a recipe that writes none opens on what it does write.
// null: every list came back empty. Until a list has answered, nothing after it
// is opened, so the page never jumps from one type to another. A list that failed
// is not an empty one: Result stays open to be retried, the others are passed over.
const OPENING: AfmImageType[] = ['tiff', 'capture', 'tip', 'align']
export const openingType = (lists: Record<AfmImageType, { loaded: boolean, failed: boolean, images: unknown[] }>): AfmImageType | null => {
  for (const type of OPENING) {
    if (lists[type].images.length) return type
    if (!lists[type].loaded && (type === 'tiff' || !lists[type].failed)) return 'tiff'
  }
  return OPENING.some(type => lists[type].failed) ? 'tiff' : null
}

export interface ProfileSection {
  // The scan line it is centred on, and how many were averaged.
  y: number
  lines: number
  // [x, mean z], ascending x. An x with no height on any of the lines is absent.
  data: [number, number][]
}

// A cross-section of a 2D scan: the mean height of the `lines` scan lines around
// the one nearest `at`. `ys` are the lattice's positions, ascending (profileGrid).
export const profileSection = (points: AfmProfilePoint[], ys: number[], at: number, lines: number): ProfileSection => {
  let centre = 0
  ys.forEach((y, i) => {
    if (Math.abs(y - at) < Math.abs(ys[centre]! - at)) centre = i
  })
  const half = (lines - 1) / 2
  const near = new Set(ys.slice(Math.max(0, centre - half), centre + half + 1))
  const byX = new Map<number, number[]>()
  for (const { x, y, z } of points) {
    if (z === null || !near.has(y)) continue
    const list = byX.get(x)
    if (list) list.push(z)
    else byX.set(x, [z])
  }
  return {
    y: ys[centre] ?? at,
    lines: near.size,
    data: [...byX].sort(([a], [b]) => a - b).map(([x, zs]) => [x, mean(zs)])
  }
}
