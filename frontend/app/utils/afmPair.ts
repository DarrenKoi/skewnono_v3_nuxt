// Pure helpers for 시계열 비교's 두 건 대조: which two measurements stand against
// each other, and how far each point moved. No DOM/Nuxt imports so they run under
// `node --test`.
import { comparePoints } from './afmPoints.ts'

export interface PointPair {
  point: string
  base: number
  target: number
  delta: number
}

// Of the points either measurement went to, those both have a value for, largest
// change first; the rest are named, so a point one side lost is never read as
// unchanged.
export const pairPoints = (points: string[], base: Map<string, number>, target: Map<string, number>): { pairs: PointPair[], missing: string[] } => {
  const pairs: PointPair[] = []
  const missing: string[] = []
  for (const point of [...points].sort(comparePoints)) {
    const a = base.get(point)
    const b = target.get(point)
    if (a === undefined || b === undefined) missing.push(point)
    else pairs.push({ point, base: a, target: b, delta: b - a })
  }
  return { pairs: pairs.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)), missing }
}

// What the target is compared with: the pick while it stands in the group, is of
// the target's recipe (a column of the same name may not be the same quantity in
// another) and is not the target itself; else the one measured just before it, or
// just after the first. `list` is in time order. Null when nothing qualifies.
export const pairBase = (list: { key: string, recipe: string }[], target: string | null, picked: string): string | null => {
  const recipe = list.find(item => item.key === target)?.recipe
  const same = list.filter(item => item.recipe === recipe)
  const at = same.findIndex(item => item.key === target)
  if (at < 0) return null
  if (picked !== target && same.some(item => item.key === picked)) return picked
  return (same[at - 1] ?? same[at + 1])?.key ?? null
}
