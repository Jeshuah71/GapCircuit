import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, DEFAULT_ROUTE } from '../../src/data/defaultScenario'
import { firstStopAtOrAhead, initializeSimulation, stepSimulation } from '../../src/simulation/engine'
import {
  BUNCHING_THRESHOLD_FRACTION,
  addHeadway,
  bunchingThreshold,
  compareMetric,
  computeMetrics,
  emptyHeadwayAccumulator,
  mergeHeadways,
  summarizeHeadways,
} from '../../src/simulation/metrics'
import { passengerSummary } from '../../src/simulation/selectors'
import type { SimulationState } from '../../src/simulation/types'
import { SMALL_CONFIG, SMALL_ROUTE, handInputs, passenger, runToEnd, runUntil } from './helpers/scenario'

const at = (time: number) => (s: SimulationState) => s.currentTime >= time

function accumulate(values: number[], threshold = 0) {
  return values.reduce((acc, v) => addHeadway(acc, v, threshold), emptyHeadwayAccumulator())
}
function naive(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length)
  return { mean, sd }
}

describe('headway accumulator', () => {
  const values = [120, 30, 210, 95, 5, 160, 140, 88]

  it('matches a two-pass mean and population standard deviation', () => {
    const summary = summarizeHeadways(accumulate(values))
    const { mean, sd } = naive(values)
    expect(summary.samples).toBe(values.length)
    expect(summary.mean).toBeCloseTo(mean, 10)
    expect(summary.standardDeviation).toBeCloseTo(sd, 10)
    expect(summary.coefficientOfVariation).toBeCloseTo(sd / mean, 10)
  })

  it('counts headways strictly below the bunching threshold', () => {
    const summary = summarizeHeadways(accumulate(values, 30))
    expect(summary.bunchingCount).toBe(1) // only 5; 30 is not below 30
    expect(summary.bunchingRate).toBeCloseTo(1 / 8, 12)
  })

  it('merges partial accumulators exactly', () => {
    const merged = mergeHeadways([accumulate(values.slice(0, 3), 50), emptyHeadwayAccumulator(), accumulate(values.slice(3), 50)])
    const whole = accumulate(values, 50)
    expect(merged.count).toBe(whole.count)
    expect(merged.mean).toBeCloseTo(whole.mean, 10)
    expect(merged.m2).toBeCloseTo(whole.m2, 6)
    expect(merged.bunched).toBe(whole.bunched)
  })

  it('returns nulls for empty samples and no SD for a single sample', () => {
    expect(summarizeHeadways(emptyHeadwayAccumulator())).toEqual({
      samples: 0, mean: null, standardDeviation: null, coefficientOfVariation: null, bunchingCount: 0, bunchingRate: null,
    })
    expect(summarizeHeadways(accumulate([42]))).toMatchObject({ samples: 1, mean: 42, standardDeviation: null, coefficientOfVariation: null })
    expect(mergeHeadways([])).toEqual(emptyHeadwayAccumulator())
  })

  it('avoids division by zero when the mean headway is 0', () => {
    expect(summarizeHeadways(accumulate([0, 0])).coefficientOfVariation).toBeNull()
  })
})

describe('bunching threshold', () => {
  it('is a documented fraction of the scheduled headway', () => {
    expect(BUNCHING_THRESHOLD_FRACTION).toBe(0.25)
    expect(bunchingThreshold(DEFAULT_CONFIG, 8000)).toBeCloseTo(0.25 * (8000 / 8 / 6), 10)
  })
})

describe('computeMetrics', () => {
  it('reports nulls, not zeros or NaN, before anything happens', () => {
    const m = computeMetrics(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG))
    expect(m.averageBoardingWait).toBeNull()
    expect(m.averageElapsedWaitOfWaiting).toBeNull()
    expect(m.headway.mean).toBeNull()
    expect(m.headway.coefficientOfVariation).toBeNull()
    expect(m.holding).toEqual({ count: 0, totalTime: 0, passengerWeightedTime: 0, committedTime: 0, averageCommittedTime: null, queuedTime: 0 })
  })

  it('measures exact headways for a single bus (one lap = 100 s at every stop)', () => {
    const s = runUntil(initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, handInputs([])), at(450))
    const m = computeMetrics(s)
    // Passes by t=450: A 10…410 (5), B 30…430 (5), C 60…360 (4) → 4 + 4 + 3 headways.
    expect(m.headway.samples).toBe(11)
    expect(m.headway.mean).toBeCloseTo(100, 9)
    expect(m.headway.standardDeviation).toBeCloseTo(0, 9)
    expect(m.headway.bunchingCount).toBe(0)
    expect(m.controlStopHeadway.samples).toBe(4)
  })

  it('detects bunching when two buses run nose to tail', () => {
    const base = initializeSimulation(SMALL_ROUTE, { ...SMALL_CONFIG, busCount: 2 }, handInputs([]))
    const state = { ...base, buses: [base.buses[0], { ...base.buses[1], position: 990, nextStopIndex: firstStopAtOrAhead(SMALL_ROUTE, 990) }] }
    const m = computeMetrics(runUntil(state, at(500)))
    // At every stop the gaps are 1, 99, 1, 99, … (9 by t=500); 1 s < 0.25 × 50 s is bunched.
    const gaps = [1, 99, 1, 99, 1, 99, 1, 99, 1]
    const { mean, sd } = naive(gaps)
    expect(m.headway.samples).toBe(27)
    expect(m.headway.bunchingCount).toBe(15)
    expect(m.headway.mean).toBeCloseTo(mean, 9)
    expect(m.headway.coefficientOfVariation).toBeCloseTo(sd / mean, 9)
  })

  it('separates boarded passengers from those still waiting', () => {
    const late = passenger(3, 1, 200, 2)
    const s = runUntil(initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, handInputs([passenger(1, 2, 4, 1), late])), at(250))
    const m = computeMetrics(s)
    expect(m.passengers).toMatchObject({ generated: 2, boarded: 1, waiting: 1, delivered: 1, onboard: 0 })
    expect(m.averageBoardingWait).toBe(6) // boarded at 10, arrived at 4
    const waitingNow = s.route.stops.flatMap((st) => st.waitingPassengers)
    expect(m.averageElapsedWaitOfWaiting).toBe(250 - waitingNow[0].arrivalTime)
  })

  it('agrees with the passenger selectors and conservation over a full run', () => {
    const s = runToEnd(initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, strategy: 'optimized', duration: 3600 }))
    const m = computeMetrics(s)
    const summary = passengerSummary(s)
    expect(m.passengers.waiting).toBe(summary.waiting)
    expect(m.passengers.onboard).toBe(summary.onboard)
    expect(m.passengers.generated).toBe(m.passengers.waiting + m.passengers.onboard + m.passengers.delivered)
    expect(m.passengers.boarded).toBe(m.passengers.onboard + m.passengers.delivered)
    expect(m.holding.count).toBeGreaterThan(0)
    expect(m.holding.averageCommittedTime).toBeCloseTo(m.holding.committedTime / m.holding.count, 10)
    expect(m.holding.averageCommittedTime!).toBeLessThanOrEqual(0.5 * (8000 / 8 / 6) + 1e-9)
    expect(m.holding.totalTime).toBeLessThanOrEqual(m.holding.committedTime + 1e-9)
    expect(m.holding.passengerWeightedTime).toBeGreaterThanOrEqual(0)
  })

  it('totals holding time and passenger-weighted holding from the hold decisions', () => {
    // Small loop, 2 buses (T = 50 s): bus 1 passes A at 10. Bus 2 reaches A at 11,
    // boards a rider (arrived 10.5), dwell 6.5 → ready 17.5 → headway 7.5 →
    // hold min(25, 40 − 7.5) = 25 s with 1 rider on board.
    const base = initializeSimulation(
      SMALL_ROUTE,
      { ...SMALL_CONFIG, busCount: 2, strategy: 'optimized' },
      handInputs([passenger(1, 2, 10.5, 1)]),
    )
    const state = { ...base, buses: [base.buses[0], { ...base.buses[1], position: 990, nextStopIndex: 0 }] }
    const m = computeMetrics(runUntil(state, at(60)))
    expect(m.holding).toEqual({ count: 1, totalTime: 25, passengerWeightedTime: 25, committedTime: 25, averageCommittedTime: 25, queuedTime: 0 })
  })
})

describe('elapsed delay accounting (regression for FIX-002)', () => {
  // Small loop, 2 buses (T = 50 s). Bus 1 passes A at 10. Bus 2 reaches A at 11 and
  // boards `riders` (arriving just after 10). With one rider: dwell 6.5 → ready 17.5 →
  // headway 7.5 → hold min(25, 40 − 7.5) = 25 s, i.e. holding during [17.5, 42.5].
  function heldFollower(riders = 1, patch: Partial<typeof SMALL_CONFIG> = {}) {
    const pax = Array.from({ length: riders }, (_, i) => passenger(1, 2, 10.5 + i / 10, 900 + i))
    const base = initializeSimulation(SMALL_ROUTE, { ...SMALL_CONFIG, busCount: 2, strategy: 'optimized', ...patch }, handInputs(pax))
    return { ...base, buses: [base.buses[0], { ...base.buses[1], position: 990, nextStopIndex: 0 }] }
  }

  it('counts only the elapsed part of a hold still in progress when the run ends', () => {
    const end = runToEnd(heldFollower(1, { duration: 30 }))
    expect(end.currentTime).toBe(30)
    expect(end.buses[1]).toMatchObject({ status: 'holding', remainingStopTime: 12.5 })
    const m = computeMetrics(end)
    expect(m.holding.count).toBe(1)
    expect(m.holding.totalTime).toBeCloseTo(12.5, 9) // 17.5 → 30, not the committed 25
    expect(m.holding.passengerWeightedTime).toBeCloseTo(12.5, 9)
    expect(m.holding.committedTime).toBe(25) // labelled separately as committed
    expect(m.holding.averageCommittedTime).toBe(25)
    // Nothing accrues beyond the cutoff.
    expect(stepSimulation(end)).toBe(end)
  })

  it('tracks elapsed holding live, second by second, and keeps the full total once complete', () => {
    let s = heldFollower()
    const seen: Array<[number, number]> = []
    s = runUntil(s, (x) => {
      seen.push([x.currentTime, x.totalHoldingTime])
      return x.currentTime >= 60
    })
    for (const [t, held] of seen) {
      expect(held).toBeCloseTo(Math.min(25, Math.max(0, t - 17.5)), 9)
    }
    expect(computeMetrics(s).holding).toMatchObject({ totalTime: 25, committedTime: 25, passengerWeightedTime: 25 })
  })

  it('weights elapsed holding by the riders actually on board while held', () => {
    // Three riders: dwell 4 + 3 × 2.5 = 11.5 → ready 22.5 → headway 12.5 → hold 25 s.
    const s = runUntil(heldFollower(3), at(30))
    expect(s.buses[1]).toMatchObject({ status: 'holding' })
    expect(s.buses[1].passengers).toHaveLength(3)
    expect(s.totalHoldingTime).toBeCloseTo(7.5, 9)
    expect(s.totalPassengerHoldingTime).toBeCloseTo(3 * 7.5, 9)
    expect(s.totalCommittedHoldingTime).toBe(25)
  })

  it('does not depend on how the time steps fall across the hold', () => {
    for (const timeStep of [0.25, 1, 3, 7, 60]) {
      const m = computeMetrics(runToEnd(heldFollower(1, { timeStep, duration: 120 })))
      expect(m.holding.totalTime).toBeCloseTo(25, 9)
      expect(m.holding.passengerWeightedTime).toBeCloseTo(25, 9)
    }
    const cut = computeMetrics(runToEnd(heldFollower(1, { timeStep: 7, duration: 30 })))
    expect(cut.holding.totalTime).toBeCloseTo(12.5, 9)
  })

  // Whole runs that end with a bus mid-hold (seed 18, holding) and mid-queue (seed 12, baseline).
  const endings: Array<[string, number, 'baseline' | 'optimized', 'holding' | 'waiting']> = [
    ['ends while holding', 18, 'optimized', 'holding'],
    ['ends while queued', 12, 'baseline', 'waiting'],
  ]
  it.each(endings)('%s: elapsed = committed − remaining, with holding and queueing kept apart', (_n, seed, strategy, endStatus) => {
    const queueEventTotal = { value: 0 }
    const start = initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, seed, strategy, duration: 3600 })
    const end = runToEnd(start, (next, prev) => {
      const fresh = prev.recentEvents.length === 0 ? next.recentEvents.length : next.recentEvents.indexOf(prev.recentEvents[0])
      expect(fresh).toBeGreaterThanOrEqual(0)
      for (const e of next.recentEvents.slice(0, fresh)) if (e.kind === 'queued') queueEventTotal.value += e.waitTime
      const dt = next.currentTime - prev.currentTime
      const dHold = next.totalHoldingTime - prev.totalHoldingTime
      const dQueue = next.totalQueuedTime - prev.totalQueuedTime
      expect(dHold).toBeGreaterThanOrEqual(-1e-9)
      expect(dQueue).toBeGreaterThanOrEqual(-1e-9)
      // A bus is never holding and queued at the same time: together ≤ fleet × dt.
      expect(dHold + dQueue).toBeLessThanOrEqual(next.buses.length * dt + 1e-9)
      expect(next.totalPassengerHoldingTime - prev.totalPassengerHoldingTime).toBeLessThanOrEqual(dHold * DEFAULT_CONFIG.busCapacity + 1e-9)
    })
    expect(end.buses.some((b) => b.status === endStatus && b.remainingStopTime > 0)).toBe(true) // precondition
    const remaining = (status: string) =>
      end.buses.filter((b) => b.status === status).reduce((sum, b) => sum + b.remainingStopTime, 0)
    expect(end.totalHoldingTime).toBeCloseTo(end.totalCommittedHoldingTime - remaining('holding'), 6)
    expect(end.totalQueuedTime).toBeCloseTo(queueEventTotal.value - remaining('waiting'), 6)
    if (strategy === 'baseline') expect(end.totalHoldingTime).toBe(0)
    if (endStatus === 'holding') expect(end.totalHoldingTime).toBeLessThan(end.totalCommittedHoldingTime)
    if (endStatus === 'waiting') expect(end.totalQueuedTime).toBeLessThan(queueEventTotal.value)
  })
})

describe('compareMetric', () => {
  it('labels improvements and regressions by direction', () => {
    expect(compareMetric(300, 240, 'lower-is-better')).toEqual({ baseline: 300, optimized: 240, difference: -60, relativeChange: -0.2, verdict: 'better' })
    expect(compareMetric(300, 330, 'lower-is-better').verdict).toBe('worse')
    expect(compareMetric(100, 90, 'higher-is-better')).toMatchObject({ difference: -10, relativeChange: -0.1, verdict: 'worse' })
    expect(compareMetric(0, 50, 'cost')).toMatchObject({ difference: 50, relativeChange: null, verdict: 'worse' })
    expect(compareMetric(5, 5, 'lower-is-better').verdict).toBe('same')
  })

  it('returns n/a when either side is missing', () => {
    expect(compareMetric(null, 3, 'lower-is-better')).toEqual({ baseline: null, optimized: 3, difference: null, relativeChange: null, verdict: 'n/a' })
  })
})
