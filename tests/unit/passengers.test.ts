import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, DEFAULT_ROUTE } from '../../src/data/defaultScenario'
import { generateExternalInputs } from '../../src/simulation/inputs'
import { generatePassengers } from '../../src/simulation/passengers'
import type { SimulationConfig } from '../../src/simulation/types'

const config: SimulationConfig = { ...DEFAULT_CONFIG, duration: 3600 }
const passengers = generatePassengers(DEFAULT_ROUTE, config)
const stopIds = new Set(DEFAULT_ROUTE.stops.map((s) => s.id))

describe('generatePassengers', () => {
  it('is reproducible for the same seed', () => {
    expect(generatePassengers(DEFAULT_ROUTE, config)).toEqual(passengers)
  })

  it('differs for different seeds', () => {
    expect(generatePassengers(DEFAULT_ROUTE, { ...config, seed: 43 })).not.toEqual(passengers)
  })

  it('produces a realistic, non-empty schedule', () => {
    // 8 stops × 3600 s × 2.5 % ≈ 720 expected arrivals.
    expect(passengers.length).toBeGreaterThan(600)
    expect(passengers.length).toBeLessThan(850)
  })

  it('assigns unique, sequential ids', () => {
    expect(passengers.map((p) => p.id)).toEqual(passengers.map((_, i) => i + 1))
  })

  it('uses only valid origin and destination stops, never the same one', () => {
    for (const p of passengers) {
      expect(stopIds.has(p.originStopId)).toBe(true)
      expect(stopIds.has(p.destinationStopId)).toBe(true)
      expect(p.destinationStopId).not.toBe(p.originStopId)
    }
  })

  it('schedules arrivals in non-decreasing time within (0, duration]', () => {
    passengers.forEach((p, i) => {
      expect(p.arrivalTime).toBeGreaterThanOrEqual(1)
      expect(p.arrivalTime).toBeLessThanOrEqual(config.duration)
      if (i > 0) expect(p.arrivalTime).toBeGreaterThanOrEqual(passengers[i - 1].arrivalTime)
    })
  })

  it('generates demand at every stop and to every other stop', () => {
    expect(new Set(passengers.map((p) => p.originStopId)).size).toBe(8)
    expect(new Set(passengers.map((p) => p.destinationStopId)).size).toBe(8)
  })
})

describe('external inputs parity across strategies', () => {
  it('are identical for baseline and optimized runs', () => {
    const baseline = generateExternalInputs(DEFAULT_ROUTE, { ...config, strategy: 'baseline' })
    const optimized = generateExternalInputs(DEFAULT_ROUTE, { ...config, strategy: 'optimized' })
    expect(optimized).toEqual(baseline)
  })

  it('do not depend on fleet size, speed, capacity, or dwell settings', () => {
    const base = generateExternalInputs(DEFAULT_ROUTE, config)
    const changed = generateExternalInputs(DEFAULT_ROUTE, {
      ...config,
      busCount: 11,
      busSpeed: 15,
      busCapacity: 25,
      dwell: { deadTime: 9, boardingTimePerPassenger: 5, alightingTimePerPassenger: 4 },
    })
    expect(changed).toEqual(base)
  })

  it('keep passenger demand independent of traffic settings', () => {
    const calm = generateExternalInputs(DEFAULT_ROUTE, { ...config, traffic: { variability: 0, windowLength: 60 } })
    const busy = generateExternalInputs(DEFAULT_ROUTE, { ...config, traffic: { variability: 0.8, windowLength: 900 } })
    expect(busy.passengers).toEqual(calm.passengers)
    expect(busy.traffic).not.toEqual(calm.traffic)
  })
})
