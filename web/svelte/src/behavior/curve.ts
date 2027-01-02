// The curve of a movement that takes a fixed time. Its cases stand in design/vectors/curves.json.

/** The four numbers of a cubic bezier curve from 0 to 1. `x1` and `x2` lie between 0 and 1. */
export type Cubic = readonly [x1: number, y1: number, x2: number, y2: number]

/** One coordinate of the curve at `u`, its own parameter, for the control points `first` and `second`. */
function coordinate(first: number, second: number, u: number): number {
  const rest = 1 - u
  return 3 * rest * rest * u * first + 3 * rest * u * u * second + u * u * u
}

/** How fast `coordinate` grows with `u`. */
function growth(first: number, second: number, u: number): number {
  const rest = 1 - u
  return 3 * rest * rest * first + 6 * rest * u * (second - first) + 3 * u * u * (1 - second)
}

/** The parameter at which the curve has the x of `share`, found by halving the interval 50 times. */
function parameterAt(points: Cubic, share: number): number {
  let low = 0
  let high = 1
  for (let step = 0; step < 50; step++) {
    const middle = (low + high) / 2
    if (coordinate(points[0], points[2], middle) < share) low = middle
    else high = middle
  }
  return (low + high) / 2
}

/** The parameter at which the curve has the x of `share`, found by halving the interval 50 times. */
function parameterOf(points: Cubic, share: number): number {
  let low = 0
  let high = 1
  for (let step = 0; step < 50; step++) {
    const middle = (low + high) / 2
    if (coordinate(points[0], points[2], middle) < share) low = middle
    else high = middle
  }
  return (low + high) / 2
}

/** The value of a curve at a share of its duration: exactly 0 up to the start, exactly 1 from the end on. */
export function curveAt(points: Cubic, share: number): number {
  if (share <= 0) return 0
  if (share >= 1) return 1
  return coordinate(points[1], points[3], parameterAt(points, share))
}

/** How fast the value of a curve grows with the share. Where the curve stands upright, 0, not infinite. */
export function curveSlopeAt(points: Cubic, share: number): number {
  const u = parameterOf(points, Math.min(1, Math.max(0, share)))
  const across = growth(points[0], points[2], u)
  return across > 1e-6 ? growth(points[1], points[3], u) / across : 0
}
