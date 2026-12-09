import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, DEFAULT_ROUTE } from '../../src/data/defaultScenario'
import { initializeSimulation, stepSimulation } from '../../src/simulation/engine'
import { createRandom, deriveSeed } from '../../src/simulation/random'
import { TRAFFIC_STREAM, freeFlowTraffic, generateTrafficConditions, trafficFactorAt } from '../../src/simulation/traffic'
import type { SimulationConfig } from '../../src/simulation/types'
import { SMALL_CONFIG, SMALL_ROUTE } from './helpers/scenario'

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
