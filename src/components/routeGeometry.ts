/**
 * Pure layout geometry for drawing the route loop in SVG.
 *
 * Maps a 1-D route position (metres, owned by the engine) onto a 2-D
 * rounded-rectangle loop. This is presentation only — it never changes where a
 * bus is, it only decides where to draw it.
 */

export type LoopLayout = {
  left: number
  top: number
  right: number
  bottom: number
  radius: number
}

export type LoopPoint = {
  x: number
  y: number
  /** Direction of travel in degrees, SVG convention (0 = +x, 90 = +y / down). */
  heading: number
}

type Segment =
  | { kind: 'line'; x: number; y: number; heading: number; length: number }
  | { kind: 'arc'; cx: number; cy: number; startDeg: number; length: number }

export const MAP_WIDTH = 1000
export const MAP_HEIGHT = 640

export const ROUTE_LAYOUT: LoopLayout = {
  left: 200,
  top: 130,
  right: 800,
  bottom: 500,
  radius: 120,
}

const toRad = (deg: number) => (deg * Math.PI) / 180

/** Segments in travel order: clockwise on screen, starting at the top-left of the top edge. */
function segments(l: LoopLayout): Segment[] {
  const r = l.radius
  const w = l.right - l.left - 2 * r
  const h = l.bottom - l.top - 2 * r
  const quarter = (Math.PI * r) / 2
  return [
    { kind: 'line', x: l.left + r, y: l.top, heading: 0, length: w },
    { kind: 'arc', cx: l.right - r, cy: l.top + r, startDeg: -90, length: quarter },
    { kind: 'line', x: l.right, y: l.top + r, heading: 90, length: h },
    { kind: 'arc', cx: l.right - r, cy: l.bottom - r, startDeg: 0, length: quarter },
    { kind: 'line', x: l.right - r, y: l.bottom, heading: 180, length: w },
    { kind: 'arc', cx: l.left + r, cy: l.bottom - r, startDeg: 90, length: quarter },
    { kind: 'line', x: l.left, y: l.bottom - r, heading: 270, length: h },
    { kind: 'arc', cx: l.left + r, cy: l.top + r, startDeg: 180, length: quarter },
  ]
}

export function loopPerimeter(l: LoopLayout): number {
  return segments(l).reduce((sum, s) => sum + s.length, 0)
}

/** Point on the loop at `fraction` of a lap (wraps outside [0, 1)). */
export function pointOnLoop(l: LoopLayout, fraction: number): LoopPoint {
  const f = ((fraction % 1) + 1) % 1
  let remaining = f * loopPerimeter(l)
  const segs = segments(l)
  for (const s of segs) {
    if (remaining <= s.length) return pointOnSegment(s, remaining, l.radius)
    remaining -= s.length
  }
  const last = segs[segs.length - 1]
  return pointOnSegment(last, last.length, l.radius)
}

function pointOnSegment(s: Segment, d: number, r: number): LoopPoint {
  if (s.kind === 'line') {
    const a = toRad(s.heading)
    return { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, heading: s.heading }
  }
  const thetaDeg = s.startDeg + (d / r) * (180 / Math.PI)
  const t = toRad(thetaDeg)
  return { x: s.cx + r * Math.cos(t), y: s.cy + r * Math.sin(t), heading: thetaDeg + 90 }
}

/** Where a route position (metres) is drawn. */
export function routePoint(l: LoopLayout, position: number, routeLength: number): LoopPoint {
  return pointOnLoop(l, position / routeLength)
}

/** Unit vector pointing away from the loop's interior (left of travel for a clockwise loop). */
export function outwardNormal(heading: number): { x: number; y: number } {
  const a = toRad(heading)
  return { x: Math.sin(a), y: -Math.cos(a) }
}

export function loopPathD(l: LoopLayout): string {
  const { left, top, right, bottom, radius: r } = l
  return [
    `M ${left + r} ${top}`,
    `H ${right - r}`,
    `A ${r} ${r} 0 0 1 ${right} ${top + r}`,
    `V ${bottom - r}`,
    `A ${r} ${r} 0 0 1 ${right - r} ${bottom}`,
    `H ${left + r}`,
    `A ${r} ${r} 0 0 1 ${left} ${bottom - r}`,
    `V ${top + r}`,
    `A ${r} ${r} 0 0 1 ${left + r} ${top}`,
    'Z',
  ].join(' ')
}

/** SVG polyline points tracing the route forward from `from` to `to` metres (wrapping). */
export function segmentPoints(
  l: LoopLayout,
  from: number,
  to: number,
  routeLength: number,
  samples = 48,
): string {
  const span = (((to - from) % routeLength) + routeLength) % routeLength || routeLength
  const pts: string[] = []
  for (let i = 0; i <= samples; i++) {
    const p = routePoint(l, from + (span * i) / samples, routeLength)
    pts.push(`${p.x.toFixed(2)},${p.y.toFixed(2)}`)
  }
  return pts.join(' ')
}
