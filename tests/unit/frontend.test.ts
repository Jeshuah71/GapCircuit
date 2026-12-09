import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FleetPanel } from '../../src/components/FleetPanel'
import { PendingPanel } from '../../src/components/PendingPanel'
import { PlaybackControls } from '../../src/components/PlaybackControls'
import { RouteMap } from '../../src/components/RouteMap'
import { busColor, formatClock, formatMeters, metersPerSecondToKmh } from '../../src/components/format'
import { DEFAULT_CONFIG, DEFAULT_ROUTE, PARAM_LIMITS, PLAYBACK_SPEEDS } from '../../src/data/defaultScenario'
import { advanceSteps } from '../../src/hooks/playback'
import { initializeSimulation } from '../../src/simulation/engine'

const count = (html: string, needle: string) => html.split(needle).length - 1
const noop = () => {}

describe('default scenario', () => {
  it('is an 8,000 m loop with eight uniquely identified stops', () => {
    expect(DEFAULT_ROUTE.length).toBe(8000)
    expect(DEFAULT_ROUTE.stops).toHaveLength(8)
    expect(new Set(DEFAULT_ROUTE.stops.map((s) => s.id)).size).toBe(8)
    expect(new Set(DEFAULT_ROUTE.stops.map((s) => s.name)).size).toBe(8)
  })

  it('orders stops along the route within its length', () => {
    const positions = DEFAULT_ROUTE.stops.map((s) => s.position)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    for (const p of positions) {
      expect(p).toBeGreaterThanOrEqual(0)
      expect(p).toBeLessThan(DEFAULT_ROUTE.length)
    }
  })

  it('uses defaults inside the adjustable parameter limits', () => {
    for (const key of ['busCount', 'busSpeed', 'busCapacity'] as const) {
      expect(DEFAULT_CONFIG[key]).toBeGreaterThanOrEqual(PARAM_LIMITS[key].min)
      expect(DEFAULT_CONFIG[key]).toBeLessThanOrEqual(PARAM_LIMITS[key].max)
    }
    expect(DEFAULT_CONFIG.strategy).toBe('baseline')
  })
})

describe('format helpers', () => {
  it('formats simulation time as HH:MM:SS', () => {
    expect(formatClock(0)).toBe('00:00:00')
    expect(formatClock(59.9)).toBe('00:00:59')
    expect(formatClock(3 * 3600 + 7 * 60 + 5)).toBe('03:07:05')
  })

  it('formats distances and speeds', () => {
    expect(formatMeters(8000)).toBe('8,000 m')
    expect(metersPerSecondToKmh(10)).toBeCloseTo(36, 10)
  })

  it('gives each bus in the largest fleet a distinct colour', () => {
    const colors = Array.from({ length: PARAM_LIMITS.busCount.max }, (_, i) => busColor(i + 1))
    expect(new Set(colors).size).toBe(colors.length)
  })
})

describe('RouteMap', () => {
  it('renders all eight labelled stops and one marker per bus', () => {
    const state = initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, busCount: 5 })
    const html = renderToStaticMarkup(createElement(RouteMap, { state }))
    expect(count(html, 'data-testid="stop-marker"')).toBe(8)
    expect(count(html, 'data-testid="bus"')).toBe(5)
    for (const stop of DEFAULT_ROUTE.stops) expect(html).toContain(stop.name)
  })

  it('draws buses at the positions held in engine state', () => {
    const state = advanceSteps(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG), 123)
    const html = renderToStaticMarkup(createElement(RouteMap, { state }))
    for (const bus of state.buses) {
      expect(html).toContain(`data-bus-id="${bus.id}" data-position="${bus.position.toFixed(2)}"`)
    }
  })
})

describe('FleetPanel', () => {
  it('shows real occupancy (passengers / capacity) for every bus', () => {
    const state = initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, busCount: 3, busCapacity: 45 })
    const html = renderToStaticMarkup(
      createElement(FleetPanel, { buses: state.buses, routeLength: state.route.length }),
    )
    expect(count(html, 'data-testid="fleet-row"')).toBe(3)
    expect(count(html, '0 / 45')).toBe(3)
    expect(html).toContain('not implemented')
  })
})

describe('PlaybackControls', () => {
  const base = {
    currentTime: 0,
    duration: 10800,
    timeStep: 1,
    speed: 10,
    speeds: PLAYBACK_SPEEDS,
    onStart: noop,
    onPause: noop,
    onStep: noop,
    onReset: noop,
    onSpeedChange: noop,
  }

  it('shows elapsed time and the selected speed', () => {
    const html = renderToStaticMarkup(createElement(PlaybackControls, { ...base, status: 'paused', currentTime: 3725 }))
    expect(html).toContain('01:02:05')
    expect(html).toContain('Resume')
    expect(html).toMatch(/aria-checked="true"[^>]*>10×/)
  })

  it('offers Pause while running and disables Start/Step when finished', () => {
    expect(renderToStaticMarkup(createElement(PlaybackControls, { ...base, status: 'running' }))).toContain('Pause')
    const finished = renderToStaticMarkup(createElement(PlaybackControls, { ...base, status: 'finished' }))
    expect(count(finished, 'disabled=""')).toBe(2)
  })
})

describe('PendingPanel', () => {
  it('labels comparison metrics as not implemented and shows no numbers', () => {
    const html = renderToStaticMarkup(createElement(PendingPanel))
    expect(html).toContain('Not implemented')
    const values = [...html.matchAll(/class="metric-value"[^>]*>([^<]*)</g)].map((m) => m[1])
    expect(values).toEqual(['—', '—', '—'])
  })
})
