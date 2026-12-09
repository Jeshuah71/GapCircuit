import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, DEFAULT_ROUTE } from '../../src/data/defaultScenario'
import { forwardDistance, initializeSimulation, stepSimulation } from '../../src/simulation/engine'
import { createRandom, deriveSeed } from '../../src/simulation/random'
import { TRAFFIC_STREAM, freeFlowTraffic, generateTrafficConditions, trafficFactorAt, trafficWindowAt } from '../../src/simulation/traffic'
import type { Route, SimulationConfig, SimulationState } from '../../src/simulation/types'
import { SMALL_CONFIG, SMALL_ROUTE, runToEnd } from './helpers/scenario'

const config: SimulationConfig = { ...DEFAULT_CONFIG, duration: 3600 }

describe('generateTrafficConditions', () => {
  const traffic = generateTrafficConditions(DEFAULT_ROUTE, config)

  it('is deterministic for the same seed and differs for another seed', () => {
    expect(generateTrafficConditions(DEFAULT_ROUTE, config)).toEqual(traffic)
    expect(generateTrafficConditions(DEFAULT_ROUTE, { ...config, seed: 99 })).not.toEqual(traffic)
  })

  it('covers every time window and route segment', () => {
    expect(traffic.segmentCount).toBe(8)
    expect(traffic.windowLength).toBe(300)
    expect(traffic.factors).toHaveLength(Math.ceil(3600 / 300))
    for (const row of traffic.factors) expect(row).toHaveLength(8)
  })

  it('keeps factors within [1 − variability, 1]', () => {
    for (const row of traffic.factors) {
      for (const f of row) {
        expect(f).toBeGreaterThanOrEqual(1 - config.traffic.variability - 1e-12)
        expect(f).toBeLessThanOrEqual(1)
      }
    }
  })

  it('varies across both time and segments (conditions are not constant)', () => {
    const flat = traffic.factors.flat()
    expect(new Set(flat.map((f) => f.toFixed(6))).size).toBeGreaterThan(flat.length / 2)
    expect(Math.min(...flat)).toBeLessThan(1 - config.traffic.variability / 2) // some congestion occurs
  })

  it('is free flow when variability is 0', () => {
    const calm = generateTrafficConditions(DEFAULT_ROUTE, { ...config, traffic: { variability: 0, windowLength: 300 } })
    expect(calm.factors.flat().every((f) => f === 1)).toBe(true)
  })

  it('uses its own random stream, separate from passenger demand', () => {
    expect(deriveSeed(config.seed, TRAFFIC_STREAM)).not.toBe(config.seed >>> 0)
    const passengerStream = createRandom(config.seed)
    const trafficStream = createRandom(deriveSeed(config.seed, TRAFFIC_STREAM))
    expect([passengerStream(), passengerStream()]).not.toEqual([trafficStream(), trafficStream()])
  })

  it('always has at least one window, even for a zero-length run', () => {
    expect(generateTrafficConditions(DEFAULT_ROUTE, { ...config, duration: 0 }).factors).toHaveLength(1)
  })
})

describe('trafficFactorAt', () => {
  const traffic = { windowLength: 10, segmentCount: 2, factors: [[0.9, 0.8], [0.7, 0.6]] }

  it('selects the window by time and the factor by segment', () => {
    expect(trafficFactorAt(traffic, 0, 0)).toBe(0.9)
    expect(trafficFactorAt(traffic, 9.99, 1)).toBe(0.8)
    expect(trafficFactorAt(traffic, 10, 0)).toBe(0.7)
  })

  it('extends the last window past the end and clamps negative time', () => {
    expect(trafficFactorAt(traffic, 1e6, 1)).toBe(0.6)
    expect(trafficFactorAt(traffic, -5, 1)).toBe(0.8)
  })
})

describe('traffic in the engine', () => {
  it('slows a bus by exactly the factor of the segment it is on', () => {
    // Single bus at 0 → heading to stop A@100, i.e. on segment C→A (index 2).
    const traffic = { ...freeFlowTraffic(3), factors: [[1, 1, 0.5]] }
    const state = initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, { passengers: [], traffic })
    expect(stepSimulation(state).buses[0].position).toBe(5)
  })

  it('changes speed exactly at the segment boundary (stop)', () => {
    // Segment C→A at 0.5 (10 m/s → 5 m/s), segment A→B at 1. Bus starts at 0.
    // Reaches A@100 at t=20, then 10 m/s: at t=21 it is at 110.
    const traffic = { ...freeFlowTraffic(3), factors: [[1, 1, 0.5]] }
    let state = initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, { passengers: [], traffic })
    for (let i = 0; i < 21; i++) state = stepSimulation(state)
    expect(state.buses[0].position).toBeCloseTo(110, 9)
  })
})

describe('trafficWindowAt', () => {
  const traffic = { windowLength: 10, segmentCount: 1, factors: [[1], [1], [1]] }

  it('uses half-open windows: a boundary belongs to the next window', () => {
    expect(trafficWindowAt(traffic, 0)).toEqual({ index: 0, end: 10 })
    expect(trafficWindowAt(traffic, 9.999)).toEqual({ index: 0, end: 10 })
    expect(trafficWindowAt(traffic, 10)).toEqual({ index: 1, end: 20 })
  })

  it('never ends: the last window extends past the run', () => {
    expect(trafficWindowAt(traffic, 20)).toEqual({ index: 2, end: Infinity })
    expect(trafficWindowAt(traffic, 1e9)).toEqual({ index: 2, end: Infinity })
  })

  it('always ends strictly after the given time, despite floating-point boundaries', () => {
    const fine = { windowLength: 0.1, segmentCount: 1, factors: Array.from({ length: 200 }, () => [1]) }
    let t = 0
    for (let i = 0; i < 150; i++) {
      const w = trafficWindowAt(fine, t)
      expect(w.end).toBeGreaterThan(t)
      expect(w.index * fine.windowLength).toBeLessThanOrEqual(t)
      t = w.end // walking boundary to boundary must make progress
    }
  })
})

describe('traffic window boundaries in the engine (regression for FIX-003)', () => {
  // Codex reproduction: 100 m loop, stops at 0 and 50 m, one bus at 10 m/s,
  // 4 s steps, 2 s traffic windows. Factors per window: [segment 0→50, segment 50→0].
  const route: Route = {
    id: 3,
    name: 'Tiny loop',
    length: 100,
    stops: [
      { id: 1, name: 'A', position: 0, waitingPassengers: [] },
      { id: 2, name: 'B', position: 50, waitingPassengers: [] },
    ],
  }
  const traffic = { windowLength: 2, segmentCount: 2, factors: [[0.5, 1], [1, 1], [0.25, 1], [1, 0.5]] }
  const tiny = (timeStep: number) =>
    initializeSimulation(
      route,
      { ...SMALL_CONFIG, busCount: 1, busSpeed: 10, timeStep, duration: 8, traffic: { variability: 0, windowLength: 2 } },
      { passengers: [], traffic },
    )

  it('reproduces the Codex report exactly: factors 1.0 then 0.5 give 30 m, not 40 m', () => {
    // Old engine sampled the factor once at t=0 (1.0) for the whole 4 s step → 40 m.
    // Correct: [0,2) ×1.0 → 20 m, then [2,4) ×0.5 → 10 m more = 30 m.
    const codex = { windowLength: 2, segmentCount: 2, factors: [[1, 1], [0.5, 0.5]] }
    const s = initializeSimulation(
      route,
      { ...SMALL_CONFIG, busCount: 1, busSpeed: 10, timeStep: 4, duration: 8, traffic: { variability: 0, windowLength: 2 } },
      { passengers: [], traffic: codex },
    )
    expect(stepSimulation(s).buses[0].position).toBeCloseTo(30, 9)
  })

  it('never lets a follower that departs after traffic speeds up overtake the bus ahead mid-step', () => {
    // Window 0 slow (×0.1), window 1 fast (×1). Leader starts 1 m past A, heading to B.
    // Follower at A boards one rider (dwell 2 s) and departs at t=2, just as traffic speeds up.
    // Old engine: the leader kept ×0.1 for the whole step (5 m) while the follower ran
    // at ×1 from t=2 (20 m), passing it. Correct: leader 1 + 2×1 + 2×10 = 23 m, follower 20 m.
    const speedUp = { windowLength: 2, segmentCount: 2, factors: [[0.1, 0.1], [1, 1]] }
    const base = initializeSimulation(
      route,
      {
        ...SMALL_CONFIG,
        busCount: 2,
        busSpeed: 10,
        timeStep: 4,
        duration: 8,
        dwell: { deadTime: 0, boardingTimePerPassenger: 2, alightingTimePerPassenger: 0 },
        traffic: { variability: 0, windowLength: 2 },
      },
      { passengers: [{ id: 1, originStopId: 1, destinationStopId: 2, arrivalTime: 0 }], traffic: speedUp },
    )
    let s: SimulationState = {
      ...base,
      buses: [
        { ...base.buses[0], position: 0, nextStopIndex: 0 },
        { ...base.buses[1], position: 1, nextStopIndex: 1 },
      ],
    }
    s = stepSimulation(s)
    expect(s.lastDepartures[0]).toEqual({ busId: 1, time: 2 })
    const [follower, leader] = s.buses
    expect(follower.position).toBeCloseTo(20, 9)
    expect(leader.position).toBeCloseTo(23, 9)
    // Order is preserved through the next step as well (same segment, same factor ⇒ same speed).
    s = stepSimulation(s)
    const gap = forwardDistance(s.buses[0].position, s.buses[1].position, route.length)
    expect(gap).toBeGreaterThan(0)
    expect(gap).toBeLessThan(route.length / 2)
  })

  it('applies each window’s factor for exactly the time spent in that window within one step', () => {
    // [0,2) ×0.5 → 10 m; [2,4) ×1 → 30 m. The old engine used 0.5 for all 4 s (20 m).
    let s = stepSimulation(tiny(4))
    expect(s.currentTime).toBe(4)
    expect(s.buses[0].position).toBeCloseTo(30, 9)
    // [4,6) ×0.25 → 35 m; [6,8) ×1 → reaches B@50 at 7.5; then segment B→A ×0.5 → 52.5 m.
    s = stepSimulation(s)
    expect(s.lastDepartures[1]).toEqual({ busId: 1, time: 7.5 })
    expect(s.buses[0].position).toBeCloseTo(52.5, 9)
  })

  it('gives the same trajectory whatever the step size', () => {
    const trace = (timeStep: number) => {
      const end = runToEnd(tiny(timeStep))
      return { position: end.buses[0].position, departures: end.lastDepartures }
    }
    const reference = trace(0.5)
    for (const step of [1, 2, 3, 4, 8]) {
      const t = trace(step)
      expect(t.position).toBeCloseTo(reference.position, 9)
      expect(t.departures).toEqual(reference.departures)
    }
  })

  it('makes the default scenario independent of step size when steps straddle windows', () => {
    // 300 s windows; a 7 s step crosses most window boundaries mid-step.
    const run = (timeStep: number): SimulationState =>
      runToEnd(initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, duration: 3600, strategy: 'optimized', timeStep }))
    const a = run(1)
    const b = run(7)
    expect(b.totalPassengersDelivered).toBe(a.totalPassengersDelivered)
    expect(b.totalPassengersBoarded).toBe(a.totalPassengersBoarded)
    expect(b.holdCount).toBe(a.holdCount)
    expect(b.totalWaitingTime).toBeCloseTo(a.totalWaitingTime, 3)
    b.buses.forEach((bus, i) => expect(bus.position).toBeCloseTo(a.buses[i].position, 3))
  })
})
