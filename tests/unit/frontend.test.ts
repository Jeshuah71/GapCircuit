import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ComparisonCharts } from '../../src/components/ComparisonCharts'
import { DetailPanel } from '../../src/components/DetailPanel'
import { EventLog } from '../../src/components/EventLog'
import { FleetPanel } from '../../src/components/FleetPanel'
import { ComparisonTable } from '../../src/components/ComparisonTable'
import { comparisonRows } from '../../src/components/comparisonRows'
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
import { computeMetrics } from '../../src/simulation/metrics'
import { currentTrafficFactors } from '../../src/simulation/selectors'
import { advanceComparison, createComparison } from '../../src/hooks/comparison'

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

  it('has a compact side-by-side variant with queue counts and strategy tagging', () => {
    const state = advanceSteps(initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, strategy: 'optimized' }), 900)
    const html = renderToStaticMarkup(
      createElement(RouteMap, { state, trafficFactors: currentTrafficFactors(state), compact: true, label: 'Headway holding' }),
    )
    expect(html).toContain('class="route-map compact"')
    expect(html).toContain('data-strategy="optimized"')
    expect(html).toContain('aria-label="Headway holding: Meridian Loop')
    expect(html).not.toContain('map-stop-name')
    expect(count(html, 'data-testid="stop-waiting"')).toBe(8)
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
    // Exactly one native radio is checked, and it is the 10× segment.
    expect(count(html, 'checked=""')).toBe(1)
    expect(html).toMatch(/<label class="segment active"><input class="segment-input" type="radio" name="playback-speed" checked="" value="10"\/>10×<\/label>/)
  })

  it('uses native radio inputs in one named group, labelled by the visible heading (FIX-005)', () => {
    const html = renderToStaticMarkup(createElement(PlaybackControls, { ...base, status: 'ready' }))
    expect(count(html, 'type="radio" name="playback-speed"')).toBe(PLAYBACK_SPEEDS.length)
    expect(html).toContain('role="radiogroup" aria-labelledby="speed-label"')
    expect(html).toContain('id="speed-label"')
    expect(html).not.toContain('role="radio"') // no custom ARIA radios left
    expect(html).not.toContain('aria-checked')
  })

  it('offers Pause while running and disables Start/Step when finished', () => {
    expect(renderToStaticMarkup(createElement(PlaybackControls, { ...base, status: 'running' }))).toContain('Pause')
    const finished = renderToStaticMarkup(createElement(PlaybackControls, { ...base, status: 'finished' }))
    expect(count(finished, 'disabled=""')).toBe(2)
  })
})

describe('DetailPanel strategy switch (FIX-005)', () => {
  it('is a native radio group with an accessible name, Holding selected by default', () => {
    const c = createComparison(DEFAULT_ROUTE, DEFAULT_CONFIG)
    const html = renderToStaticMarkup(createElement(DetailPanel, { baseline: c.baseline, optimized: c.optimized }))
    expect(html).toContain('role="radiogroup" aria-label="Strategy details"')
    expect(count(html, 'type="radio" name="detail-strategy"')).toBe(2)
    expect(count(html, 'checked=""')).toBe(1)
    expect(html).toMatch(/checked="" value="optimized"/)
    expect(html).not.toContain('role="radio"')
    expect(html).toContain('data-strategy="optimized"')
  })
})

describe('comparison charts bundle and re-rendering (FIX-007)', () => {
  const srcDir = join(process.cwd(), 'src')
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : [],
    )

  it('imports Recharts only from the lazily loaded chart grid', () => {
    const importers = files(srcDir).filter((f) => /from ['"]recharts['"]/.test(readFileSync(f, 'utf8')))
    expect(importers.map((f) => relative(srcDir, f))).toEqual([join('components', 'ComparisonChartGrid.tsx')])
    // Nobody imports the grid statically; the shell uses a dynamic import().
    for (const f of files(srcDir)) {
      const text = readFileSync(f, 'utf8')
      expect(text).not.toMatch(/^import[^\n]*from ['"]\.\/ComparisonChartGrid['"]/m)
    }
    expect(readFileSync(join(srcDir, 'components', 'ComparisonCharts.tsx'), 'utf8')).toContain("import('./ComparisonChartGrid')")
  })

  it('memoises the chart shell, and history keeps its identity between samples', () => {
    expect((ComparisonCharts as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for('react.memo'))
    const c = advanceComparison(createComparison(DEFAULT_ROUTE, DEFAULT_CONFIG), 61)
    expect(c.history).toHaveLength(1)
    const next = advanceComparison(c, 30) // no new sample before t = 120
    expect(next).not.toBe(c)
    expect(next.history).toBe(c.history) // same array ⇒ memoised charts skip the render
    expect(advanceComparison(next, 30).history).not.toBe(c.history)
  })

  it('shows the empty state before two samples and a loading state while the chart chunk loads', () => {
    expect(renderToStaticMarkup(createElement(ComparisonCharts, { history: [] }))).toContain('data-testid="charts-empty"')
    const c = advanceComparison(createComparison(DEFAULT_ROUTE, DEFAULT_CONFIG), 120)
    const html = renderToStaticMarkup(createElement(ComparisonCharts, { history: c.history }))
    expect(html).toContain('data-testid="charts-loading"')
    expect(html).not.toContain('data-testid="charts-empty"')
  })
})

describe('comparison runner', () => {
  it('builds both strategies from one set of external inputs and identical fleets', () => {
    const c = createComparison(DEFAULT_ROUTE, DEFAULT_CONFIG)
    expect(c.optimized.inputs).toBe(c.baseline.inputs)
    expect(c.baseline.config.strategy).toBe('baseline')
    expect(c.optimized.config.strategy).toBe('optimized')
    expect(c.optimized.buses).toEqual(c.baseline.buses)
    expect({ ...c.optimized.config, strategy: 'baseline' }).toEqual(c.baseline.config)
  })

  it('keeps the two simulations on the same clock and samples history each minute', () => {
    const c = advanceComparison(createComparison(DEFAULT_ROUTE, DEFAULT_CONFIG), 185)
    expect(c.optimized.currentTime).toBe(c.baseline.currentTime)
    expect(c.baseline.currentTime).toBe(185)
    expect(c.history.map((h) => h.time)).toEqual([60, 120, 180])
    const last = c.history[2]
    expect(last.baselineWaiting).toBeGreaterThanOrEqual(0)
  })

  it('matches running each strategy on its own', () => {
    const c = advanceComparison(createComparison(DEFAULT_ROUTE, DEFAULT_CONFIG), 1500)
    const solo = advanceSteps(initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, strategy: 'optimized' }), 1500)
    expect(c.optimized.buses).toEqual(solo.buses)
    expect(c.optimized.totalPassengersBoarded).toBe(solo.totalPassengersBoarded)
  })

  it('stops at the end of the run and adds a final sample', () => {
    const short = { ...DEFAULT_CONFIG, duration: 90 }
    const c = advanceComparison(createComparison(DEFAULT_ROUTE, short), 500)
    expect(c.baseline.currentTime).toBe(90)
    expect(c.history.map((h) => h.time)).toEqual([60, 90])
    expect(advanceComparison(c, 10)).toBe(c)
  })
})

describe('comparison table', () => {
  it('shows dashes and no verdicts before there is data', () => {
    const c = createComparison(DEFAULT_ROUTE, DEFAULT_CONFIG)
    const html = renderToStaticMarkup(
      createElement(ComparisonTable, { baseline: computeMetrics(c.baseline), optimized: computeMetrics(c.optimized) }),
    )
    expect(html).toContain('Run the simulation to compare')
    expect(html).not.toContain('verdict-better')
  })

  it('reports real values, differences, and verdicts from the metrics module', () => {
    const c = advanceComparison(createComparison(DEFAULT_ROUTE, DEFAULT_CONFIG), 3600)
    const b = computeMetrics(c.baseline)
    const o = computeMetrics(c.optimized)
    const rows = comparisonRows(b, o)
    const wait = rows.find((r) => r.id === 'avg-wait')!
    expect(wait.diff.baseline).toBe(b.averageBoardingWait)
    expect(wait.diff.optimized).toBe(o.averageBoardingWait)
    expect(wait.diff.difference).toBeCloseTo(o.averageBoardingWait! - b.averageBoardingWait!, 10)
    const holding = rows.find((r) => r.id === 'holding')!
    expect(holding.diff.baseline).toBe(0)
    expect(holding.diff.verdict).toBe(o.holding.totalTime > 0 ? 'worse' : 'same') // a cost, never "better"
    expect(rows.find((r) => r.id === 'onboard')!.direction).toBeNull()

    const html = renderToStaticMarkup(createElement(ComparisonTable, { baseline: b, optimized: o }))
    for (const r of rows) expect(html).toContain(`data-testid="row-${r.id}" data-verdict="${r.direction === null ? 'n/a' : r.diff.verdict}"`)
    expect(html).toContain('data-testid="comparison-summary"')
  })
})
