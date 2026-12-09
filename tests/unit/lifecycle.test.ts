import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, DEFAULT_ROUTE } from '../../src/data/defaultScenario'
import {
  MAX_RECENT_EVENTS,
  firstStopAtOrAhead,
  forwardDistance,
  initializeSimulation,
  stepSimulation,
} from '../../src/simulation/engine'
import { headwayHolding, headwayHoldingV1, type HoldingContext, type HoldingPolicy } from '../../src/simulation/holding'
import { passengerSummary } from '../../src/simulation/selectors'
import type { Passenger, SimulationConfig, SimulationState, StopServiceEvent } from '../../src/simulation/types'
import {
  SMALL_CONFIG,
  SMALL_ROUTE,
  deepFreeze,
  handInputs,
  passenger,
  runToEnd,
  runUntil,
} from './helpers/scenario'

const A = 1
const B = 2
const C = 3
const at = (time: number) => (s: SimulationState) => s.currentTime >= time
const ids = (ps: Passenger[]) => ps.map((p) => p.id)
const serviceEvents = (s: SimulationState) =>
  s.recentEvents.filter((e): e is StopServiceEvent => e.kind === 'stop-service')

function small(passengers: Passenger[], patch: Partial<SimulationConfig> = {}) {
  return initializeSimulation(SMALL_ROUTE, { ...SMALL_CONFIG, ...patch }, handInputs(passengers))
}

// Shared hand-computed scenario (1 bus, 10 m/s, free flow, starts at 0):
//   t=10  reach A: board p1 (arr 2), p2 (arr 5)        dwell 4 + 2×2.5        = 9    → depart 19
//   t=39  reach B: alight p1,p2; board p3,p4,p5         dwell 4 + 2×1.5 + 3×2.5 = 14.5 → depart 53.5
//   t=83.5 reach C: alight p3,p4,p5                     dwell 4 + 3×1.5        = 8.5  → depart 92
const p1 = passenger(A, B, 2, 1)
const p2 = passenger(A, B, 5, 2)
const p3 = passenger(B, C, 3, 3)
const p4 = passenger(B, C, 4, 4)
const p5 = passenger(B, C, 6, 5)
const scenario = () => small([p1, p2, p3, p4, p5])

describe('stop detection', () => {
  it('measures forward distance with route wrap-around', () => {
    expect(forwardDistance(100, 300, 1000)).toBe(200)
    expect(forwardDistance(900, 100, 1000)).toBe(200)
    expect(forwardDistance(300, 300, 1000)).toBe(0)
    expect(forwardDistance(300.0000000001, 300, 1000)).toBe(0) // rounding past an unserved stop
  })

  it('finds the first stop at or ahead of a position, wrapping to the first stop', () => {
    expect(firstStopAtOrAhead(SMALL_ROUTE, 0)).toBe(0)
    expect(firstStopAtOrAhead(SMALL_ROUTE, 100)).toBe(0)
    expect(firstStopAtOrAhead(SMALL_ROUTE, 101)).toBe(1)
    expect(firstStopAtOrAhead(SMALL_ROUTE, 601)).toBe(0)
  })

  it('stops exactly at the stop position when it is reached mid-step', () => {
    const s = runUntil(scenario(), at(10))
    expect(s.buses[0]).toMatchObject({ position: 100, status: 'boarding', currentStopIndex: 0 })
  })

  it('services stops after wrapping past the end of the route', () => {
    const late = passenger(A, B, 100, 6)
    const s = runUntil(small([p1, p2, p3, p4, p5, late]), at(143))
    // Depart C at 92, 500 m across the 1000→0 boundary → reach A at 142.
    const event = serviceEvents(s).find((e) => e.stopId === A && e.time > 100)
    expect(event).toMatchObject({ time: 142, boarded: 1 })
  })

  it('makes exactly one departure decision per stop visit, even with multi-step dwell', () => {
    const calls: Array<{ stop: number; time: number }> = []
    const spy = (c: HoldingContext) => {
      calls.push({ stop: c.stopIndex, time: c.time })
      return 0
    }
    const many = Array.from({ length: 30 }, (_, i) => passenger(A, C, 1 + i, 500 + i))
    runUntil(small(many, { busCapacity: 40 }), at(600), spy)
    for (const stop of [0, 1, 2]) {
      const times = calls.filter((c) => c.stop === stop).map((c) => c.time)
      expect(times.length).toBeGreaterThanOrEqual(4)
      // Consecutive visits to the same stop are at least one free-flow lap (100 s) apart.
      times.slice(1).forEach((t, i) => expect(t - times[i]).toBeGreaterThanOrEqual(100))
    }
  })

  it('passes a stop without dwelling when nobody alights or boards', () => {
    const s = runUntil(small([]), at(11))
    expect(s.buses[0]).toMatchObject({ status: 'moving', position: 110, nextStopIndex: 1 })
    expect(s.lastDepartures[0]).toEqual({ busId: 1, time: 10 })
    expect(s.recentEvents).toEqual([])
  })
})

describe('passenger lifecycle', () => {
  it('boards waiting passengers and records their exact waiting time', () => {
    const s = runUntil(scenario(), at(10))
    expect(ids(s.buses[0].passengers)).toEqual([1, 2])
    expect(s.totalPassengersBoarded).toBe(2)
    expect(s.totalWaitingTime).toBe(8 + 5)
    expect(s.buses[0].remainingStopTime).toBe(9)
  })

  it('dwells for deadTime + alighting + boarding time, then resumes moving', () => {
    let s = runUntil(scenario(), at(18))
    expect(s.buses[0]).toMatchObject({ status: 'boarding', remainingStopTime: 1, position: 100 })
    s = runUntil(s, at(19))
    expect(s.buses[0]).toMatchObject({ status: 'moving', remainingStopTime: 0, currentStopIndex: null, nextStopIndex: 1 })
    expect(s.lastDepartures[0]).toEqual({ busId: 1, time: 19 })
  })

  it('unloads at the destination, then boards, with combined dwell', () => {
    const s = runUntil(scenario(), at(40))
    expect(serviceEvents(s)[0]).toEqual({
      kind: 'stop-service', time: 39, busId: 1, stopId: B, alighted: 2, boarded: 3, leftBehind: 0, dwellTime: 14.5,
    })
    expect(ids(s.buses[0].passengers)).toEqual([3, 4, 5])
    expect(s.totalPassengersDelivered).toBe(2)
    expect(s.totalWaitingTime).toBe(13 + (39 - 3) + (39 - 4) + (39 - 6))
    expect(runUntil(s, at(54)).lastDepartures[1]).toEqual({ busId: 1, time: 53.5 })
  })

  it('delivers everyone to the correct destination', () => {
    const s = runUntil(scenario(), at(100))
    expect(s.totalPassengersDelivered).toBe(5)
    expect(serviceEvents(s).find((e) => e.stopId === C)).toMatchObject({ time: 83.5, alighted: 3, boarded: 0, dwellTime: 8.5 })
    expect(passengerSummary(s)).toMatchObject({ generated: 5, waiting: 0, onboard: 0, delivered: 5, boarded: 5 })
  })

  it('frees seats by unloading before boarding, then enforces capacity', () => {
    const s = runUntil(small([p1, p2, p3, p4, p5], { busCapacity: 2 }), at(40))
    // Full bus (2) reaches B: 2 alight → 2 seats → p3, p4 board; p5 is left behind.
    expect(serviceEvents(s)[0]).toMatchObject({ stopId: B, alighted: 2, boarded: 2, leftBehind: 1, dwellTime: 12 })
    expect(ids(s.buses[0].passengers)).toEqual([3, 4])
    expect(ids(s.route.stops[1].waitingPassengers)).toEqual([5])
    expect(s.totalDeniedBoardings).toBe(1)
  })

  it('boards first-come, first-served', () => {
    const queue = [5, 1, 4, 2, 3].map((arr, i) => passenger(A, B, arr, 100 + i))
    const s = runUntil(small(queue, { busCapacity: 3 }), at(10))
    // Arrival order: 101 (t1), 103 (t2), 104 (t3), 102 (t4), 100 (t5)
    expect(ids(s.buses[0].passengers)).toEqual([101, 103, 104])
    expect(ids(s.route.stops[0].waitingPassengers)).toEqual([102, 100])
  })

  it('boards a passenger arriving exactly when the bus arrives, but not one arriving during dwell', () => {
    const onTime = passenger(A, B, 10, 201)
    const duringDwell = passenger(A, B, 12, 202)
    const s = runUntil(small([onTime, duringDwell]), at(20))
    expect(ids(s.buses[0].passengers)).toEqual([201])
    expect(ids(s.route.stops[0].waitingPassengers)).toEqual([202])
  })

  it('serves stops in chronological order when buses arrive in the same step', () => {
    const base = small([passenger(A, B, 0, 301)], { busCount: 2 })
    // Bus index 0 reaches A at t=0.5, bus index 1 at t=0.2: bus index 1 must get the passenger.
    const state: SimulationState = {
      ...base,
      buses: [
        { ...base.buses[0], position: 95, nextStopIndex: 0 },
        { ...base.buses[1], position: 98, nextStopIndex: 0 },
      ],
    }
    const s = stepSimulation(state)
    expect(ids(s.buses[1].passengers)).toEqual([301])
    expect(s.buses[0].passengers).toEqual([])
    expect(s.totalWaitingTime).toBeCloseTo(0.2, 9)
  })

  it('releases every scheduled arrival exactly once, at its arrival time', () => {
    const state = initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, duration: 1800 })
    const schedule = state.inputs.passengers
    runToEnd(state, (s) => {
      const due = schedule.filter((p) => p.arrivalTime <= s.currentTime).length
      expect(s.totalPassengersGenerated).toBe(due)
      expect(s.nextArrivalIndex).toBe(due)
    })
  })
})

describe('holding integration point', () => {
  it('holds when the policy asks, then departs without asking again', () => {
    const contexts: HoldingContext[] = []
    const holdAtB = (c: HoldingContext) => {
      contexts.push(c)
      return c.stopIndex === 1 ? 7 : 0
    }
    let s = runUntil(small([]), at(31), holdAtB)
    expect(s.buses[0]).toMatchObject({ status: 'holding', remainingStopTime: 6, position: 300 })
    expect(s.recentEvents[0]).toEqual({
      kind: 'hold', time: 30, busId: 1, stopId: B, holdTime: 7,
      reference: 'none', referenceBusId: null, headway: null, passengersOnBoard: 0,
    })

    // Depart B 37 → C 67 → (wrap) A 117 → B 137, hold 7 → depart 144.
    s = runUntil(s, at(145), holdAtB)
    expect(s.lastDepartures[1]).toEqual({ busId: 1, time: 144 })
    const atB = contexts.filter((c) => c.stopIndex === 1)
    expect(atB.map((c) => c.time)).toEqual([30, 137])
    expect(atB[0].previousDeparture).toBeNull()
    expect(atB[1].previousDeparture).toEqual({ busId: 1, time: 37 })
    expect(atB[0].targetHeadway).toBe(100)
  })

})

describe('optimized strategy (headway holding) in the engine', () => {
  // Small loop, 2 buses at 10 m/s → T = 1000 / 10 / 2 = 50 s; threshold 40 s; cap 25 s.
  // Bus index 0 starts at 0 m and passes control stop A@100 at t=10 (first departure, no hold).
  function twoBuses(followerPosition: number) {
    const base = small([], { busCount: 2, strategy: 'optimized' })
    return {
      ...base,
      buses: [base.buses[0], { ...base.buses[1], position: followerPosition, nextStopIndex: firstStopAtOrAhead(SMALL_ROUTE, followerPosition) }],
    }
  }

  it('holds a bunched follower at the control stop and records its departure after the hold', () => {
    // Follower at 980 m reaches A at t=12: headway 2 s → hold min(25, 40 − 2) = 25 → departs 37.
    let s = runUntil(twoBuses(980), at(13))
    expect(s.lastDepartures[0]).toEqual({ busId: 1, time: 10 })
    expect(s.buses[1]).toMatchObject({ status: 'holding', currentStopIndex: 0, position: 100, remainingStopTime: 24 })
    expect(s.recentEvents[0]).toEqual({
      kind: 'hold', time: 12, busId: 2, stopId: A, holdTime: 25,
      reference: 'recorded', referenceBusId: 1, headway: 2, passengersOnBoard: 0,
    })

    s = runUntil(s, at(37))
    expect(s.buses[1]).toMatchObject({ status: 'moving', currentStopIndex: null, nextStopIndex: 1 })
    expect(s.lastDepartures[0]).toEqual({ busId: 2, time: 37 })
  })

  it('holds only up to the minimum headway when that is below the cap', () => {
    // Follower at 700 m reaches A at t=40: headway 30 → hold 10 → departs 50.
    const s = runUntil(twoBuses(700), at(50))
    expect(s.recentEvents.find((e) => e.kind === 'hold')).toMatchObject({ busId: 2, time: 40, holdTime: 10 })
    expect(s.lastDepartures[0]).toEqual({ busId: 2, time: 50 })
  })

  it('does not hold an evenly spaced follower', () => {
    // Default spacing (0 m, 500 m): follower reaches A at t=60, headway 50 ≥ 40.
    const s = runUntil(small([], { busCount: 2, strategy: 'optimized' }), at(61))
    expect(s.recentEvents.filter((e) => e.kind === 'hold')).toEqual([])
    expect(s.lastDepartures[0]).toEqual({ busId: 2, time: 60 })
  })

  it('holds only at the control stop, within the cap, on the default scenario', () => {
    const cfg = { ...DEFAULT_CONFIG, strategy: 'optimized' as const }
    const cap = 0.5 * (DEFAULT_ROUTE.length / cfg.busSpeed / cfg.busCount)
    const holds = new Map<string, { stopId: number; holdTime: number }>()
    const projections = new Map<string, number>()
    let verified = 0
    runToEnd(initializeSimulation(DEFAULT_ROUTE, cfg), (s) => {
      for (const e of s.recentEvents) if (e.kind === 'hold') holds.set(`${e.busId}@${e.time}`, e)
      for (const b of s.buses) {
        if (b.status === 'holding') {
          expect(b.currentStopIndex).toBe(0)
          expect(b.remainingStopTime).toBeLessThanOrEqual(cap + 1e-9)
        }
      }
      // Projections must equal the leader's real departure when we observe it.
      for (const e of s.recentEvents) {
        if (e.kind === 'hold' && e.reference === 'projected') projections.set(`${e.referenceBusId}`, e.time - e.headway!)
      }
      const dep = s.lastDepartures[0]
      if (dep && projections.has(`${dep.busId}`) && s.buses.find((b) => b.id === dep.busId)!.currentStopIndex !== 0) {
        expect(dep.time).toBeCloseTo(projections.get(`${dep.busId}`)!, 9)
        verified++
      }
      // Forget projections for buses that have left stop 0 (verified, or overwritten within one step).
      for (const key of [...projections.keys()]) {
        if (s.buses.find((b) => b.id === Number(key))!.currentStopIndex !== 0) projections.delete(key)
      }
    })
    expect(verified).toBeGreaterThan(0)
    expect(holds.size).toBeGreaterThan(0)
    for (const h of holds.values()) {
      expect(h.stopId).toBe(DEFAULT_ROUTE.stops[0].id)
      expect(h.holdTime).toBeGreaterThan(0)
      expect(h.holdTime).toBeLessThanOrEqual(cap + 1e-9)
    }
  })

  it('runs on exactly the same external inputs as baseline and diverges only through holding', () => {
    const baseline = initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG)
    const optimized = initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, strategy: 'optimized' })
    expect(optimized.inputs).toEqual(baseline.inputs)

    const b = runToEnd(baseline)
    const o = runToEnd(initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, strategy: 'optimized' }, baseline.inputs))
    expect(o.inputs).toBe(b.inputs)
    expect(o.totalPassengersGenerated).toBe(b.totalPassengersGenerated) // same demand released
    expect(b.recentEvents.some((e) => e.kind === 'hold')).toBe(false)
    expect(o).not.toEqual(b)
  })

  it('is deterministic', () => {
    const cfg = { ...DEFAULT_CONFIG, strategy: 'optimized' as const, duration: 3600 }
    expect(runToEnd(initializeSimulation(DEFAULT_ROUTE, cfg))).toEqual(runToEnd(initializeSimulation(DEFAULT_ROUTE, cfg)))
  })
})

describe('stale headway reference (regression for review finding 1)', () => {
  // Small loop, 3 buses, 10 m/s → T = 33.33 s, alpha·T = 26.67 s, cap = 16.67 s.
  // Bus 1 passes control stop A at t=10 (first departure, recorded).
  // Bus 2 reaches A at 10.5: headway 0.5 → held to the cap → leaves at 27.1667.
  // Bus 3 reaches A at 25 while bus 2 is still held.
  const T = 1000 / 10 / 3
  const cap = T / 2
  const bus2Departs = 10.5 + cap

  function threeBuses(passengers: Passenger[] = [], positions = [0, 995, 850]) {
    const base = small(passengers, { busCount: 3, strategy: 'optimized' })
    return {
      ...base,
      buses: base.buses.map((b, i) => ({
        ...b,
        position: positions[i],
        nextStopIndex: firstStopAtOrAhead(SMALL_ROUTE, positions[i]),
      })),
    }
  }
  const holdOf = (s: SimulationState, busId: number) =>
    s.recentEvents.find((e) => e.kind === 'hold' && e.busId === busId)

  it('reproduces the defect with the original policy: headway measured from the stale departure', () => {
    const s = runUntil(threeBuses(), at(40), headwayHoldingV1)
    // v1: headway 25 − 10 = 15 → hold 26.67 − 15 = 11.67 → leaves 36.67, only 9.5 s behind bus 2.
    expect(holdOf(s, 3)).toMatchObject({ time: 25, reference: 'projected', referenceBusId: 2 })
    expect((holdOf(s, 3) as { holdTime: number }).holdTime).toBeCloseTo(0.8 * T - 15, 9)
    expect(s.lastDepartures[0]!.time - bus2Departs).toBeCloseTo(0.8 * T - 15 + 25 - bus2Departs, 9)
    expect(s.lastDepartures[0]!.time - bus2Departs).toBeLessThan(10)
  })

  it('measures from the projected departure of the bus still at the stop', () => {
    const s = runUntil(threeBuses(), at(43))
    const hold = holdOf(s, 3) as { holdTime: number; headway: number; reference: string; referenceBusId: number }
    expect(hold.reference).toBe('projected')
    expect(hold.referenceBusId).toBe(2)
    expect(hold.headway).toBeCloseTo(25 - bus2Departs, 9) // negative: bus 2 has not left yet
    expect(hold.holdTime).toBeCloseTo(cap, 9) // 26.67 + 2.17 → capped
    expect(s.lastDepartures[0]).toMatchObject({ busId: 3 })
    expect(s.lastDepartures[0]!.time).toBeCloseTo(25 + cap, 9)
    expect(s.lastDepartures[0]!.time - bus2Departs).toBeGreaterThan(14) // 14.5 s vs 9.5 s before
  })

  it('projects a still-boarding leader’s departure exactly, including its own future hold', () => {
    // Riders reach A at 10.1–10.4 (after bus 1 passed at 10). Bus 2 boards all 4 at 10.5
    // (dwell 4 + 4×2.5 = 14 → ready 24.5), then holds 26.67 − 14.5 = 12.17 → leaves 36.67.
    // Bus 3 arrives at 11 (no riders): projected reference 36.67 → hold capped (16.67) → ready 27.67
    // → must queue behind bus 2 until 36.67 (no overtaking) → leaves right after it.
    const riders = [1, 2, 3, 4].map((i) => passenger(A, B, 10 + i / 10, 600 + i))
    let s = runUntil(threeBuses(riders, [0, 995, 990]), at(28))
    const hold3 = holdOf(s, 3) as { headway: number; reference: string }
    expect(hold3.reference).toBe('projected')
    const projected = 11 - hold3.headway
    expect(projected).toBeCloseTo(24.5 + (0.8 * T - 14.5), 9)
    expect(s.buses[2]).toMatchObject({ status: 'waiting', currentStopIndex: 0 })

    s = runUntil(s, at(37))
    const queued = s.recentEvents.find((e) => e.kind === 'queued')
    expect(queued).toMatchObject({ busId: 3, stopId: A })
    expect((queued as { waitTime: number }).waitTime).toBeCloseTo(projected - (11 + cap), 9)
    // Bus 2 really left at the projected time, and bus 3 left after it, not before.
    expect(s.lastDepartures[0]).toMatchObject({ busId: 3 })
    expect(s.lastDepartures[0]!.time).toBe(projected)
    expect(s.headwayStats[0].count).toBe(2) // 1→2 and 2→3
  })

  it('never lets a bus leave a stop before a bus that arrived earlier (baseline too)', () => {
    // Baseline: bus 2 dwells 14 s at A; bus 3 arrives at 11 with nothing to do and must queue.
    const riders = [1, 2, 3, 4].map((i) => passenger(A, B, 10 + i / 10, 700 + i))
    const base = threeBuses(riders, [0, 995, 990])
    const s = runUntil({ ...base, config: { ...base.config, strategy: 'baseline' } }, at(30))
    expect(s.lastDepartures[0]).toEqual({ busId: 3, time: 24.5 })
    expect(s.recentEvents.find((e) => e.kind === 'queued')).toMatchObject({ busId: 3, time: 11, waitTime: 13.5 })
    expect(s.totalQueuedTime).toBe(13.5)
  })

  it('charges only elapsed queueing when the run ends mid-queue, and the full wait once it is over', () => {
    // Same baseline queue as above: bus 3 queues during [11, 24.5].
    const riders = [1, 2, 3, 4].map((i) => passenger(A, B, 10 + i / 10, 750 + i))
    const base = threeBuses(riders, [0, 995, 990])
    const baseline = { ...base, config: { ...base.config, strategy: 'baseline' as const } }

    const live = runUntil(baseline, at(15))
    expect(live.totalQueuedTime).toBeCloseTo(4, 9)

    const cut = runToEnd({ ...baseline, config: { ...baseline.config, duration: 20 } })
    expect(cut.currentTime).toBe(20)
    expect(cut.buses[2]).toMatchObject({ status: 'waiting', remainingStopTime: 4.5 })
    expect(cut.totalQueuedTime).toBeCloseTo(9, 9) // 11 → 20, not the committed 13.5
    expect(cut.totalHoldingTime).toBe(0) // queueing is never holding
    expect(stepSimulation(cut)).toBe(cut)

    expect(runUntil(baseline, at(40)).totalQueuedTime).toBeCloseTo(13.5, 9)
  })

  it('asks the policy once per visit even when the bus queues', () => {
    const calls: Array<{ bus: number; stop: number; time: number }> = []
    const spy: HoldingPolicy = (c) => {
      calls.push({ bus: c.bus.id, stop: c.stopIndex, time: c.time })
      return headwayHolding(c)
    }
    const riders = [1, 2, 3, 4].map((i) => passenger(A, B, 10 + i / 10, 800 + i))
    const s = runUntil(threeBuses(riders, [0, 995, 990]), at(45), spy)
    // Projections may evaluate a leader's future decision early (same inputs, same answer),
    // but every bus is decided at exactly one moment per visit: no repeated decisions.
    for (const bus of [1, 2, 3]) {
      const times = new Set(calls.filter((c) => c.bus === bus && c.stop === 0).map((c) => c.time))
      expect([...times]).toEqual([[10, 24.5, 11][bus - 1]])
    }
    const holds = s.recentEvents.filter((e) => e.kind === 'hold' && e.stopId === A).map((e) => e.busId)
    expect(holds.sort()).toEqual([2, 3])
  })

  it('rejects non-finite holds and treats negative holds as zero', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => runUntil(small([]), at(11), () => bad)).toThrow(RangeError)
    }
    const s = runUntil(small([]), at(11), () => -50)
    expect(s.lastDepartures[0]).toEqual({ busId: 1, time: 10 })
    expect(s.holdCount).toBe(0)
  })
})

describe('duration boundaries', () => {
  it('releases arrivals at exactly the duration, in a shortened final step', () => {
    const last = passenger(C, A, 50, 401)
    const s = runToEnd(small([last], { duration: 50, timeStep: 7 }))
    expect(s.currentTime).toBe(50)
    expect(s.totalPassengersGenerated).toBe(1)
    expect(stepSimulation(s)).toBe(s)
  })

  it('never releases passengers scheduled after the run ends', () => {
    const s = runToEnd(small([passenger(C, A, 60, 402)], { duration: 50 }))
    expect(s.totalPassengersGenerated).toBe(0)
  })
})

describe('determinism and independence', () => {
  it('produces identical runs for identical inputs', () => {
    const cfg = { ...DEFAULT_CONFIG, duration: 1200 }
    expect(runToEnd(initializeSimulation(DEFAULT_ROUTE, cfg))).toEqual(runToEnd(initializeSimulation(DEFAULT_ROUTE, cfg)))
  })

  it('never mutates earlier states', () => {
    let s = deepFreeze(initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, duration: 900 }))
    expect(() => {
      for (let i = 0; i < 900; i++) s = deepFreeze(stepSimulation(s))
    }).not.toThrow()
    expect(s.totalPassengersBoarded).toBeGreaterThan(0)
  })

  it('keeps simulation states independent', () => {
    const a = initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG)
    const b = initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG)
    const advanced = runUntil(a, at(600))
    expect(advanced.totalPassengersBoarded).toBeGreaterThan(0)
    expect(b.currentTime).toBe(0)
    expect(b.route.stops.every((stop) => stop.waitingPassengers.length === 0)).toBe(true)
    expect(a.route.stops.every((stop) => stop.waitingPassengers.length === 0)).toBe(true)
  })

  it('runs different strategies on the same shared inputs object', () => {
    const baseline = initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG)
    const optimized = initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, strategy: 'optimized' }, baseline.inputs)
    expect(optimized.inputs).toBe(baseline.inputs)
  })

  it('keeps a capped, newest-first event log', () => {
    const s = runUntil(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG), at(1800))
    expect(s.recentEvents).toHaveLength(MAX_RECENT_EVENTS)
    s.recentEvents.slice(1).forEach((e, i) => expect(e.time).toBeLessThanOrEqual(s.recentEvents[i].time))
  })
})

describe('invariants over full runs', () => {
  const scenarios: Array<[string, SimulationConfig]> = [
    ['default', DEFAULT_CONFIG],
    ['crowded: few small buses, heavy traffic', { ...DEFAULT_CONFIG, duration: 3600, busCount: 3, busCapacity: 20, traffic: { variability: 0.6, windowLength: 120 } }],
    ['large fleet, coarse 5 s steps', { ...DEFAULT_CONFIG, busCount: 12, busSpeed: 15, timeStep: 5 }],
    ['optimized (headway holding)', { ...DEFAULT_CONFIG, strategy: 'optimized' }],
    ['optimized, crowded, coarse 5 s steps', { ...DEFAULT_CONFIG, strategy: 'optimized', busCount: 4, busCapacity: 25, timeStep: 5, traffic: { variability: 0.6, windowLength: 120 } }],
  ]

  it.each(scenarios)('%s', (_name, cfg) => {
    const initial = initializeSimulation(DEFAULT_ROUTE, cfg)
    const destinationById = new Map(initial.inputs.passengers.map((p) => [p.id, p.destinationStopId]))
    const delivered = new Set<number>()
    let lastWaitingTotal = 0
    let step = 0

    const final = runToEnd(initial, (s, prev) => {
      step++
      const summary = passengerSummary(s)
      // Conservation.
      expect(summary.generated).toBe(summary.waiting + summary.onboard + summary.delivered)
      expect(summary.boarded).toBe(summary.onboard + summary.delivered)
      expect(s.totalWaitingTime).toBeGreaterThanOrEqual(lastWaitingTotal)
      lastWaitingTotal = s.totalWaitingTime

      // Full-system scans are O(waiting); run them every 15 steps to keep the suite fast.
      if (step % 15 === 0) {
        // No duplicates anywhere in the system; nobody delivered reappears.
        const inSystem = [...s.route.stops.flatMap((st) => ids(st.waitingPassengers)), ...s.buses.flatMap((b) => ids(b.passengers))]
        expect(new Set(inSystem).size).toBe(inSystem.length)
        for (const id of inSystem) expect(delivered.has(id)).toBe(false)

        // Queues are FIFO and only hold passengers at their origin.
        s.route.stops.forEach((stop) => {
          stop.waitingPassengers.forEach((p, i) => {
            expect(p.originStopId).toBe(stop.id)
            if (i > 0) expect(p.arrivalTime).toBeGreaterThanOrEqual(stop.waitingPassengers[i - 1].arrivalTime)
          })
        })
      }

      // Buses: capacity, position, and status consistency.
      for (const bus of s.buses) {
        expect(bus.passengers.length).toBeLessThanOrEqual(bus.capacity)
        expect(bus.position).toBeGreaterThanOrEqual(0)
        expect(bus.position).toBeLessThan(DEFAULT_ROUTE.length)
        if (bus.status === 'moving') {
          expect(bus.currentStopIndex).toBeNull()
          expect(bus.remainingStopTime).toBe(0)
        } else {
          expect(bus.currentStopIndex).not.toBeNull()
          expect(bus.remainingStopTime).toBeGreaterThan(0)
          const stop = DEFAULT_ROUTE.stops[bus.currentStopIndex!]
          expect(bus.position).toBe(stop.position)
          expect(bus.passengers.some((p) => p.destinationStopId === stop.id)).toBe(false)
        }
      }

      // Anyone who left a bus this step alighted at their own destination.
      const stepEvents = serviceEvents(s).filter((e) => e.time > prev.currentTime || (prev.currentTime === 0 && e.time === 0))
      for (const before of prev.buses) {
        const after = s.buses.find((b) => b.id === before.id)!
        const stillOn = new Set(ids(after.passengers))
        for (const p of before.passengers) {
          if (stillOn.has(p.id)) continue
          delivered.add(p.id)
          expect(stepEvents.some((e) => e.busId === before.id && e.stopId === destinationById.get(p.id) && e.alighted > 0)).toBe(true)
        }
      }
    })

    expect(final.totalPassengersDelivered).toBe(delivered.size)
    expect(final.totalPassengersDelivered).toBeGreaterThan(0)
  })

  it('denies boardings when demand exceeds capacity, never overfilling', () => {
    const cfg = { ...DEFAULT_CONFIG, busCount: 2, busCapacity: 20, duration: 3600 }
    const s = runToEnd(initializeSimulation(DEFAULT_ROUTE, cfg))
    expect(s.totalDeniedBoardings).toBeGreaterThan(0)
  })

  it('develops uneven spacing from demand and traffic alone (no forced bunching)', () => {
    const s = runUntil(initializeSimulation(DEFAULT_ROUTE, DEFAULT_CONFIG), at(5400))
    const positions = s.buses.map((b) => b.position).sort((x, y) => x - y)
    const gaps = positions.map((p, i) => (positions[(i + 1) % positions.length] - p + DEFAULT_ROUTE.length) % DEFAULT_ROUTE.length)
    const even = DEFAULT_ROUTE.length / s.buses.length
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(even)
  })
})

describe('invalid configuration', () => {
  const bad: Array<[string, Partial<SimulationConfig>]> = [
    ['zero buses', { busCount: 0 }],
    ['fractional bus count', { busCount: 2.5 }],
    ['zero capacity', { busCapacity: 0 }],
    ['non-positive speed', { busSpeed: 0 }],
    ['NaN speed', { busSpeed: Number.NaN }],
    ['negative duration', { duration: -1 }],
    ['zero time step', { timeStep: 0 }],
    ['non-integer seed', { seed: 1.5 }],
    ['negative seed', { seed: -1 }],
    ['seed above 2^32 − 1', { seed: 2 ** 32 }],
    ['NaN seed', { seed: Number.NaN }],
    ['unknown strategy', { strategy: 'magic' as SimulationConfig['strategy'] }],
    ['negative dwell', { dwell: { deadTime: -1, boardingTimePerPassenger: 1, alightingTimePerPassenger: 1 } }],
    ['excessive traffic', { traffic: { variability: 0.95, windowLength: 300 } }],
    ['zero traffic window', { traffic: { variability: 0.2, windowLength: 0 } }],
  ]

  it.each(bad)('rejects %s', (_name, patch) => {
    expect(() => initializeSimulation(SMALL_ROUTE, { ...SMALL_CONFIG, ...patch })).toThrow(RangeError)
  })

  it('rejects malformed routes', () => {
    const one = { ...SMALL_ROUTE, stops: SMALL_ROUTE.stops.slice(0, 1) }
    const unsorted = { ...SMALL_ROUTE, stops: [...SMALL_ROUTE.stops].reverse() }
    const outside = { ...SMALL_ROUTE, stops: [...SMALL_ROUTE.stops.slice(0, 2), { ...SMALL_ROUTE.stops[2], position: 1000 }] }
    const duplicateId = { ...SMALL_ROUTE, stops: SMALL_ROUTE.stops.map((s) => ({ ...s, id: 1 })) }
    for (const route of [one, unsorted, outside, duplicateId, { ...SMALL_ROUTE, length: 0 }]) {
      expect(() => initializeSimulation(route, SMALL_CONFIG)).toThrow(RangeError)
    }
  })

  it('rejects malformed external inputs', () => {
    const cases = [
      handInputs([passenger(A, 99, 1)]),
      handInputs([passenger(A, A, 1)]),
      handInputs([passenger(A, B, 1, 7), passenger(B, C, 2, 7)]),
      { ...handInputs([]), passengers: [passenger(A, B, 5), passenger(A, B, 1)] },
      { ...handInputs([]), traffic: { windowLength: 300, segmentCount: 3, factors: [[1, 0, 1]] } },
      { ...handInputs([]), traffic: { windowLength: 300, segmentCount: 2, factors: [[1, 1]] } },
    ]
    for (const inputs of cases) {
      expect(() => initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, inputs)).toThrow(RangeError)
    }
  })

  it('rejects negative and non-finite arrival times (regression for FIX-006)', () => {
    for (const arrivalTime of [-1, -0.001, Number.NaN, Number.POSITIVE_INFINITY]) {
      const inputs = { ...handInputs([]), passengers: [passenger(A, B, arrivalTime, 1)] }
      expect(() => initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, inputs)).toThrow(/arrivalTime must be a finite number >= 0/)
    }
    // 0 is a valid arrival time.
    expect(() => initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, handInputs([passenger(A, B, 0, 1)]))).not.toThrow()
  })

  it('rejects equal-time passengers that are not in id order (regression for FIX-006)', () => {
    const inputs = { ...handInputs([]), passengers: [passenger(A, B, 3, 20), passenger(A, B, 3, 10)] }
    expect(() => initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, inputs)).toThrow(/then by id for equal arrival times/)
  })

  it('validates without mutating or reordering the supplied inputs (regression for FIX-006)', () => {
    const good = deepFreeze(handInputs([passenger(A, B, 3, 31), passenger(A, B, 3, 32), passenger(B, C, 1, 40)]))
    const bad = deepFreeze({ ...handInputs([]), passengers: [passenger(A, B, 3, 52), passenger(A, B, 3, 51)] })
    const goodCopy = structuredClone(good)
    const badCopy = structuredClone(bad)
    const s = initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, good) // frozen: any mutation would throw
    expect(s.inputs).toBe(good)
    expect(() => initializeSimulation(SMALL_ROUTE, SMALL_CONFIG, bad)).toThrow(RangeError)
    expect(good).toEqual(goodCopy)
    expect(bad).toEqual(badCopy)
  })

  it('boards equal-time passengers first-come in id order, deterministically (FIX-006)', () => {
    // Three riders arrive at A at the same instant; capacity 2 → ids 61, 62 board, 63 is left.
    const riders = [passenger(A, B, 5, 61), passenger(A, C, 5, 62), passenger(A, B, 5, 63)]
    const run = () => runUntil(small(riders, { busCapacity: 2 }), at(11))
    const s = run()
    expect(ids(s.buses[0].passengers)).toEqual([61, 62])
    expect(ids(s.route.stops[0].waitingPassengers)).toEqual([63])
    expect(run()).toEqual(s)
  })

  it('explains what is wrong', () => {
    expect(() => initializeSimulation(SMALL_ROUTE, { ...SMALL_CONFIG, busCount: 0 })).toThrow(/busCount must be a positive integer/)
  })
})
