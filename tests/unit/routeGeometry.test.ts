import { describe, expect, it } from 'vitest'
import {
  ROUTE_LAYOUT as L,
  loopPerimeter,
  outwardNormal,
  pointOnLoop,
  routePoint,
  segmentPoints,
} from '../../src/components/routeGeometry'

const samples = Array.from({ length: 400 }, (_, i) => i / 400)

describe('route geometry', () => {
  it('computes the rounded-rectangle perimeter', () => {
    const r = L.radius
    const expected = 2 * (L.right - L.left - 2 * r) + 2 * (L.bottom - L.top - 2 * r) + 2 * Math.PI * r
    expect(loopPerimeter(L)).toBeCloseTo(expected, 9)
  })

  it('closes the loop: fraction 0 and 1 are the same point', () => {
    const a = pointOnLoop(L, 0)
    const b = pointOnLoop(L, 1)
    expect(b.x).toBeCloseTo(a.x, 9)
    expect(b.y).toBeCloseTo(a.y, 9)
    expect(a).toMatchObject({ x: L.left + L.radius, y: L.top })
  })

  it('wraps fractions outside [0, 1)', () => {
    expect(pointOnLoop(L, 1.25)).toEqual(pointOnLoop(L, 0.25))
    expect(pointOnLoop(L, -0.25)).toEqual(pointOnLoop(L, 0.75))
  })

  it('is continuous with arc-length spacing', () => {
    const step = loopPerimeter(L) / samples.length
    for (let i = 0; i < samples.length; i++) {
      const a = pointOnLoop(L, samples[i])
      const b = pointOnLoop(L, (i + 1) / samples.length)
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThanOrEqual(step + 1e-6)
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(step * 0.95)
    }
  })

  it('keeps every point within the layout bounds', () => {
    for (const f of samples) {
      const p = pointOnLoop(L, f)
      expect(p.x).toBeGreaterThanOrEqual(L.left - 1e-9)
      expect(p.x).toBeLessThanOrEqual(L.right + 1e-9)
      expect(p.y).toBeGreaterThanOrEqual(L.top - 1e-9)
      expect(p.y).toBeLessThanOrEqual(L.bottom + 1e-9)
    }
  })

  it('travels clockwise on screen', () => {
    const perimeter = loopPerimeter(L)
    const topMid = (L.right - L.left - 2 * L.radius) / 2 / perimeter
    expect(pointOnLoop(L, topMid).heading).toBe(0)
    expect(pointOnLoop(L, 0.5 + topMid).heading).toBe(180)
  })

  it('outward normals point away from the loop centre', () => {
    const cx = (L.left + L.right) / 2
    const cy = (L.top + L.bottom) / 2
    for (const f of samples) {
      const p = pointOnLoop(L, f)
      const n = outwardNormal(p.heading)
      expect(n.x * (p.x - cx) + n.y * (p.y - cy)).toBeGreaterThan(0)
    }
  })

  it('maps route metres onto lap fractions', () => {
    expect(routePoint(L, 2000, 8000)).toEqual(pointOnLoop(L, 0.25))
    expect(routePoint(L, 0, 8000)).toEqual(pointOnLoop(L, 0))
  })
})

describe('segmentPoints', () => {
  it('starts and ends at the segment endpoints, wrapping past the route end', () => {
    const pts = segmentPoints(L, 7000, 1000, 8000, 10).split(' ').map((p) => p.split(',').map(Number))
    expect(pts).toHaveLength(11)
    const start = routePoint(L, 7000, 8000)
    const end = routePoint(L, 1000, 8000)
    expect(pts[0][0]).toBeCloseTo(start.x, 1)
    expect(pts[0][1]).toBeCloseTo(start.y, 1)
    expect(pts[10][0]).toBeCloseTo(end.x, 1)
    expect(pts[10][1]).toBeCloseTo(end.y, 1)
  })
})
