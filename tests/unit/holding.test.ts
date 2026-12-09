import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, DEFAULT_ROUTE } from '../../src/data/defaultScenario'
import {
  CONTROL_STOP_INDEX,
  HOLDING_ALPHA,
  MAX_HOLD_FRACTION,
  headwayHolding,
  headwayHoldingV1,
  headwayReference,
  holdingPolicyFor,
  noHolding,
  targetHeadway,
  type HoldingContext,
  type HoldingPolicy,
} from '../../src/simulation/holding'
import { initializeBuses, initializeSimulation, stepSimulation } from '../../src/simulation/engine'
import type { StopDeparture } from '../../src/simulation/types'

/**
 * headwayHolding (human-written) as specified:
 *   control stop = stop index 0
 *   hold = min(0.5 × T, max(0, 0.8 × T − headway)),  headway = time − previousDeparture.time
 */
const T = 100
const bus = initializeBuses(DEFAULT_ROUTE, DEFAULT_CONFIG)[0]

function context(
  headway: number | null,
  patch: Partial<HoldingContext> = {},
): HoldingContext {
  const time = 1000
  const previousDeparture: StopDeparture | null = headway === null ? null : { busId: 9, time: time - headway }
  return {
    time,
    bus,
    stop: DEFAULT_ROUTE.stops[0],
    stopIndex: 0,
    previousDeparture,
    leader: null,
    targetHeadway: T,
    routeLength: DEFAULT_ROUTE.length,
    config: DEFAULT_CONFIG,
    ...patch,
  }
}

describe('headwayHolding', () => {
  it('never holds at non-control stops, however short the headway', () => {
    for (let stopIndex = 1; stopIndex < DEFAULT_ROUTE.stops.length; stopIndex++) {
      expect(headwayHolding(context(0, { stopIndex, stop: DEFAULT_ROUTE.stops[stopIndex] }))).toBe(0)
      expect(headwayHolding(context(5, { stopIndex, stop: DEFAULT_ROUTE.stops[stopIndex] }))).toBe(0)
    }
  })

  it('does not hold when there is no previous departure', () => {
    expect(headwayHolding(context(null))).toBe(0)
  })

  it('holds an early bus until the minimum headway (0.8 × T) would be reached', () => {
    expect(headwayHolding(context(50))).toBe(30)
    expect(headwayHolding(context(79))).toBeCloseTo(1, 10)
  })

  it('does not hold an on-time or late bus', () => {
    expect(headwayHolding(context(80))).toBe(0) // exactly at the threshold
    expect(headwayHolding(context(100))).toBe(0) // on schedule
    expect(headwayHolding(context(400))).toBe(0) // very late
  })

  it('caps the hold at 0.5 × T', () => {
    expect(headwayHolding(context(30))).toBe(50) // 0.8T − 30 = 50 → exactly the cap
    expect(headwayHolding(context(10))).toBe(50) // 70 → capped
    expect(headwayHolding(context(0))).toBe(50) // fully bunched → capped
  })

  it('scales with the target headway', () => {
    expect(headwayHolding(context(20, { targetHeadway: 200 }))).toBe(100) // 160 − 20 = 140 → cap 100
    expect(headwayHolding(context(100, { targetHeadway: 200 }))).toBe(60)
  })

  it('always returns a finite value in [0, 0.5 × T], non-increasing in headway', () => {
    for (const target of [10, 100, 166.67, 1000]) {
      let previous = Infinity
      for (let h = 0; h <= 3 * target; h += target / 50) {
        const hold = headwayHolding(context(h, { targetHeadway: target }))
        expect(Number.isFinite(hold)).toBe(true)
        expect(hold).toBeGreaterThanOrEqual(0)
        expect(hold).toBeLessThanOrEqual(0.5 * target + 1e-9)
        expect(hold).toBeLessThanOrEqual(previous + 1e-9)
        previous = hold
      }
    }
  })

  it('is pure: same context gives the same answer, and the context is not mutated', () => {
    const c = Object.freeze(context(40))
    expect(headwayHolding(c)).toBe(headwayHolding(c))
    expect(headwayHolding(c)).toBe(40)
  })
})

describe('headway reference (corrected policy)', () => {
  const withLeader = (projectedDeparture: number, recordedHeadway: number | null = 300) =>
    context(recordedHeadway, { leader: { busId: 4, projectedDeparture } })

  it('keeps the human-chosen parameters', () => {
    expect(HOLDING_ALPHA).toBe(0.8)
    expect(MAX_HOLD_FRACTION).toBe(0.5)
    expect(CONTROL_STOP_INDEX).toBe(0)
  })

  it('prefers the bus still at the stop over the last recorded departure', () => {
    expect(headwayReference(withLeader(1010))).toEqual({ busId: 4, time: 1010, kind: 'projected' })
    expect(headwayReference(context(40))).toEqual({ busId: 9, time: 960, kind: 'recorded' })
    expect(headwayReference(context(null))).toBeNull()
  })

  it('holds relative to a leader that has already been projected to leave', () => {
    // Leader leaves 20 s before now → headway 20 → hold 80 − 20 = 60 → capped at 50.
    expect(headwayHolding(withLeader(980))).toBe(50)
    // Leader leaves 60 s before now → hold 20.
    expect(headwayHolding(withLeader(940))).toBe(20)
  })

  it('handles a leader that has not left yet (negative headway) within the cap', () => {
    expect(headwayHolding(withLeader(1030))).toBe(50)
    expect(headwayHolding(withLeader(1e9))).toBe(50)
  })

  it('differs from the original policy exactly when a leader is still at the stop', () => {
    const stale = withLeader(1010, 60) // recorded departure 60 s ago, leader still there
    expect(headwayHoldingV1(stale)).toBe(20) // 80 − 60
    expect(headwayHolding(stale)).toBe(50) // measured from the leader: capped
    for (const h of [null, 0, 30, 79, 100]) {
      expect(headwayHolding(context(h))).toBe(headwayHoldingV1(context(h)))
    }
  })

  it('stays within [0, cap] for any leader time', () => {
    for (let d = -1e4; d <= 1e4; d += 97) {
      const hold = headwayHolding(withLeader(1000 + d))
      expect(hold).toBeGreaterThanOrEqual(0)
      expect(hold).toBeLessThanOrEqual(50)
    }
  })

  it('still ignores non-control stops when a leader exists', () => {
    expect(headwayHolding(withLeader(1010, 0) && { ...withLeader(1010), stopIndex: 3 })).toBe(0)
  })
})

describe('strategy selection', () => {
  it('uses headwayHolding for optimized and never holds for baseline', () => {
    expect(holdingPolicyFor('optimized')).toBe(headwayHolding)
    expect(holdingPolicyFor('baseline')).toBe(noHolding)
    expect(noHolding(context(0))).toBe(0)
  })

  it('derives the target headway from free-flow running time', () => {
    expect(targetHeadway(DEFAULT_CONFIG, 8000)).toBeCloseTo(8000 / 8 / 6, 10)
  })
})

describe('departure projection scope (FIX-004)', () => {
  // A re-queue = a bus whose queue wait ended (stopEventTime ≤ now) but whose
  // leader was still at the stop, so it queued again: its leader's departure was
  // projected too early. Detected from state only, without engine hooks.
  function projectionReport(policy: HoldingPolicy) {
    let requeues = 0
    let queuedDepartures = 0
    for (const fleet of [{ busCount: 4, busCapacity: 60 }, { busCount: 6, busCapacity: 60 }, { busCount: 8, busCapacity: 40 }, { busCount: 10, busCapacity: 60 }]) {
      for (const seed of [1, 7, 42, 99, 2024]) {
        let s = initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, ...fleet, seed, duration: 10800 })
        for (;;) {
          const next = stepSimulation(s, policy)
          if (next === s) break
          next.buses.forEach((b, i) => {
            const before = s.buses[i]
            if (before.status !== 'waiting' || before.stopEventTime! > next.currentTime) return
            if (b.status === 'waiting' && b.currentStopIndex === before.currentStopIndex && b.stopEventTime! > before.stopEventTime!) requeues++
            else queuedDepartures++
          })
          s = next
        }
      }
    }
    return { requeues, queuedDepartures }
  }

  it.each([
    ['no holding (traditional)', noHolding],
    ['headwayHolding (corrected)', headwayHolding],
  ] as const)('is exact for %s: a queued bus never finds its leader still there', (_name, policy) => {
    const r = projectionReport(policy)
    expect(r.queuedDepartures).toBeGreaterThan(0) // precondition: queueing happens
    expect(r.requeues).toBe(0)
  })

  it('is only an estimate for headwayHoldingV1, and the engine absorbs the error by queueing again', () => {
    // V1 reads the recorded departure, which can change between projection and decision.
    const r = projectionReport(headwayHoldingV1)
    expect(r.requeues).toBeGreaterThan(0)
  })
})
