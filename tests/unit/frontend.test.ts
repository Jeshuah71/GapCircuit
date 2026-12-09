import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EventLog } from '../../src/components/EventLog'
import { FleetPanel } from '../../src/components/FleetPanel'
import { PassengerStats } from '../../src/components/PassengerStats'
import { PendingPanel } from '../../src/components/PendingPanel'
import { PlaybackControls } from '../../src/components/PlaybackControls'
import { RouteMap } from '../../src/components/RouteMap'
import { TrafficPanel } from '../../src/components/TrafficPanel'
import {
  busColor,
  formatClock,
  formatMeters,
  formatWait,
  metersPerSecondToKmh,
  trafficLevel,
} from '../../src/components/format'
import { DEFAULT_CONFIG, DEFAULT_ROUTE, PARAM_LIMITS, PLAYBACK_SPEEDS } from '../../src/data/defaultScenario'
import { advanceSteps } from '../../src/hooks/playback'
import { initializeSimulation } from '../../src/simulation/engine'
import { currentTrafficFactors, passengerSummary } from '../../src/simulation/selectors'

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
    expect(DEFAULT_CONFIG.traffic.variability).toBeGreaterThanOrEqual(PARAM_LIMITS.trafficVariability.min)
    expect(DEFAULT_CONFIG.traffic.variability).toBeLessThanOrEqual(PARAM_LIMITS.trafficVariability.max)
    expect(DEFAULT_CONFIG.strategy).toBe('baseline')
  })

  it('is a valid engine configuration', () => {
    expect(() => initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG)).not.toThrow()
  })
})

describe('format helpers', () => {
  it('formats simulation time as HH:MM:SS', () => {
    expect(formatClock(0)).toBe('00:00:00')
    expect(formatClock(59.9)).toBe('00:00:59')
    expect(formatClock(3 * 3600 + 7 * 60 + 5)).toBe('03:07:05')
  })

  it('formats distances, speeds, and waits', () => {
    expect(formatMeters(8000)).toBe('8,000 m')
    expect(metersPerSecondToKmh(10)).toBeCloseTo(36, 10)
    expect(formatWait(42.4)).toBe('42 s')
    expect(formatWait(185)).toBe('3 min 05 s')
  })

  it('buckets traffic factors into display levels', () => {
    expect(trafficLevel(1)).toBe('free')
    expect(trafficLevel(0.9)).toBe('free')
    expect(trafficLevel(0.85)).toBe('slowed')
    expect(trafficLevel(0.7)).toBe('congested')
  })

  it('gives each bus in the largest fleet a distinct colour', () => {
    const colors = Array.from({ length: PARAM_LIMITS.busCount.max }, (_, i) => busColor(i + 1))
    expect(new Set(colors).size).toBe(colors.length)
  })
})

const renderMap = (state: ReturnType<typeof initializeSimulation>) =>
  renderToStaticMarkup(createElement(RouteMap, { state, trafficFactors: currentTrafficFactors(state) }))

describe('RouteMap', () => {
  it('renders all eight labelled stops and one marker per bus', () => {
    const state = initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, busCount: 5 })
    const html = renderMap(state)
    expect(count(html, 'data-testid="stop-marker"')).toBe(8)
    expect(count(html, 'data-testid="bus"')).toBe(5)
    for (const stop of DEFAULT_ROUTE.stops) expect(html).toContain(stop.name)
  })

  it('draws buses at the positions and statuses held in engine state', () => {
    const state = advanceSteps(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG), 123)
    const html = renderMap(state)
    for (const bus of state.buses) {
      expect(html).toContain(`data-bus-id="${bus.id}" data-position="${bus.position.toFixed(2)}" data-status="${bus.status}"`)
    }
  })

  it('shows each stop’s real queue length', () => {
    const state = advanceSteps(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG), 900)
    const html = renderMap(state)
    for (const stop of state.route.stops) {
      expect(html).toContain(`data-stop-id="${stop.id}" data-waiting="${stop.waitingPassengers.length}"`)
    }
    expect(state.route.stops.some((s) => s.waitingPassengers.length > 0)).toBe(true)
  })

  it('colours one traffic segment per stop pair from the current factors', () => {
    const state = initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG)
    const html = renderMap(state)
    expect(count(html, 'data-testid="traffic-segment"')).toBe(8)
    currentTrafficFactors(state).forEach((f, i) => {
      expect(html).toContain(`data-segment="${i}" data-factor="${f.toFixed(4)}" data-level="${trafficLevel(f)}"`)
    })
  })
})

describe('FleetPanel', () => {
  it('shows real occupancy (passengers / capacity) and status for every bus', () => {
    const state = advanceSteps(initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, busCount: 3, busCapacity: 45 }), 600)
    const html = renderToStaticMarkup(createElement(FleetPanel, { buses: state.buses, stops: state.route.stops }))
    expect(count(html, 'data-testid="fleet-row"')).toBe(3)
    for (const bus of state.buses) {
      expect(html).toContain(`${bus.passengers.length} / 45`)
      const where = bus.currentStopIndex !== null ? `At ${state.route.stops[bus.currentStopIndex].name}` : `Next: ${state.route.stops[bus.nextStopIndex].name}`
      expect(html).toContain(where)
    }
    expect(state.buses.some((b) => b.passengers.length > 0)).toBe(true)
  })
})

describe('PassengerStats', () => {
  it('renders the engine counters and a dash before anyone boards', () => {
    const initial = passengerSummary(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG))
    expect(renderToStaticMarkup(createElement(PassengerStats, { summary: initial }))).toMatch(/data-testid="stat-avg-wait">—</)

    const summary = passengerSummary(advanceSteps(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG), 1200))
    const html = renderToStaticMarkup(createElement(PassengerStats, { summary }))
    expect(html).toContain(`data-testid="stat-generated">${summary.generated.toLocaleString('en-US')}<`)
    expect(html).toContain(`data-testid="stat-waiting">${summary.waiting}<`)
    expect(html).toContain(`data-testid="stat-onboard">${summary.onboard}<`)
    expect(html).toContain(`data-testid="stat-delivered">${summary.delivered}<`)
    expect(html).toContain(`data-testid="stat-avg-wait">${formatWait(summary.averageBoardingWait!)}<`)
  })
})

describe('TrafficPanel', () => {
  it('lists every segment with its current speed share', () => {
    const state = initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG)
    const factors = currentTrafficFactors(state)
    const html = renderToStaticMarkup(
      createElement(TrafficPanel, {
        stops: state.route.stops,
        factors,
        currentTime: 610,
        windowLength: 300,
        variability: 0.35,
      }),
    )
    expect(count(html, 'data-testid="traffic-row"')).toBe(8)
    expect(html).toContain('00:10:00–00:15:00')
    for (const f of factors) expect(html).toContain(`>${Math.round(f * 100)}%<`)
  })
})

describe('EventLog', () => {
  it('shows recent stop activity from the engine, or an empty state', () => {
    const empty = renderToStaticMarkup(createElement(EventLog, { events: [], stops: DEFAULT_ROUTE.stops }))
    expect(empty).toContain('No stop activity yet')

    const state = advanceSteps(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG), 900)
    const html = renderToStaticMarkup(createElement(EventLog, { events: state.recentEvents, stops: state.route.stops }))
    expect(count(html, 'data-testid="event-row"')).toBe(Math.min(8, state.recentEvents.length))
    const first = state.recentEvents[0]
    expect(html).toContain(formatClock(first.time))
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
    expect(values).toEqual(['—', '—', '—', '—'])
  })
})
