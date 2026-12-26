// Where a scatter label goes when its neighbours are close: the nearest spot
// around its point that covers neither an earlier label nor an earlier point.
// ECharts' own `moveOverlap` + `hideOverlap` left a third of the tools on the
// 장비 그룹 배치도 without a name.

export interface Rect { x: number, y: number, width: number, height: number }

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/**
 * Pushes what it places onto `taken`; clear it before the first point.
 *
 * @param size  side of the square canvas a label must stay inside.
 */
export const placeLabel = (
  point: Rect,
  label: Rect,
  taken: Rect[],
  size = Infinity
): { x: number, y: number } => {
  const { width, height } = label
  const cx = point.x + point.width / 2
  const cy = point.y + point.height / 2
  const spots = [6, 16, 28, 42, 58, 76].flatMap((gap) => {
    const right = point.x + point.width + gap
    const left = point.x - gap - width
    const below = point.y + point.height + gap - 3
    const above = point.y - gap + 3 - height
    return [
      [right, cy - height / 2], [left, cy - height / 2],
      [cx - width / 2, below], [cx - width / 2, above],
      [right, below], [right, above], [left, below], [left, above]
    ].map(([x, y]) => ({ x: x!, y: y!, width, height }))
  })
  const inside = spots.filter(s =>
    s.x >= 0 && s.y >= 0 && s.x + width <= size && s.y + height <= size)
  // Everything taken: an overlapping name rather than a cut or missing one.
  const spot = inside.find(s => !taken.some(t => overlaps(s, t))) ?? inside[0] ?? spots[0]!
  taken.push(point, spot)
  return { x: spot.x, y: spot.y }
}
