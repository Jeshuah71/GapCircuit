import { describe, expect, it } from 'vitest'
import {
  initializeBuses,
  initializeSimulation,
  moveBus,
  stepSimulation,
} from '../../src/simulation/engine'
import { freeFlowTraffic } from '../../src/simulation/traffic'
import type { Bus, ExternalInputs, Route, SimulationConfig, SimulationState } from '../../src/simulation/types'

const route: Route = {
  id: 1,
  name: 'Test Loop',
  length: 8000,
  stops: [
    { id: 1, name: 'A', position: 0, waitingPassengers: [] },
    { id: 2, name: 'B', position: 2000, waitingPassengers: [] },
    { id: 3, name: 'C', position: 4000, waitingPassengers: [] },
    { id: 4, name: 'D', position: 6000, waitingPassengers: [] },
  ],
}

const config: SimulationConfig = {
  busCount: 4,
  busCapacity: 60,
  busSpeed: 10,
  duration: 100,
  timeStep: 1,
  seed: 42,
  strategy: 'baseline',
  dwell: { deadTime: 4, boardingTimePerPassenger: 2.5, alightingTimePerPassenger: 1.5 },
  traffic: { variability: 0.3, windowLength: 300 },
}

/**
 * Movement-only tests pin the external inputs to "no demand, free flow".
 * Since T-002 a step also includes dwell at stops and traffic slowdowns, so
 * exact-position assertions need those exogenous effects switched off.
 */
const NO_DEMAND: ExternalInputs = { passengers: [], traffic: freeFlowTraffic(route.stops.length) }
const movementOnly = (patch: Partial<SimulationConfig> = {}) =>
  initializeSimulation(route, { ...config, ...patch }, NO_DEMAND)

function bus(overrides: Partial<Bus> = {}): Bus {
  return {
    id: 1,
    position: 0,
    speed: 10,
    capacity: 60,
    passengers: [],
    status: 'moving',
    remainingStopTime: 0,
    nextStopIndex: 0,
    currentStopIndex: null,
    stopArrivalTime: null,
    stopEventTime: null,
    ...overrides,
  }
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}

function run(state: SimulationState, steps: number): SimulationState {
  let s = state
  for (let i = 0; i < steps; i++) s = stepSimulation(s)
  return s
}

describe('initializeBuses', () => {
  it('spaces buses evenly around the route', () => {
    const buses = initializeBuses(route, config)
    expect(buses.map((b) => b.position)).toEqual([0, 2000, 4000, 6000])
  })

  it('spaces non-divisible fleets evenly and within the route', () => {
    const buses = initializeBuses(route, { ...config, busCount: 3 })
    const spacing = route.length / 3
    buses.forEach((b, i) => {
      expect(b.position).toBeCloseTo(i * spacing, 9)
      expect(b.position).toBeGreaterThanOrEqual(0)
      expect(b.position).toBeLessThan(route.length)
    })
  })

  it('places a single bus at the start of the route', () => {
    expect(initializeBuses(route, { ...config, busCount: 1 }).map((b) => b.position)).toEqual([0])
  })

  it('creates the requested number of buses with sequential ids', () => {
    const buses = initializeBuses(route, { ...config, busCount: 7 })
    expect(buses.map((b) => b.id)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('applies capacity and speed from the config and starts empty and moving', () => {
    const buses = initializeBuses(route, { ...config, busCapacity: 85, busSpeed: 12.5 })
    for (const b of buses) {
      expect(b.capacity).toBe(85)
      expect(b.speed).toBe(12.5)
      expect(b.passengers).toEqual([])
      expect(b.status).toBe('moving')
      expect(b.remainingStopTime).toBe(0)
      expect(b.currentStopIndex).toBeNull()
    }
  })

  it('targets the first stop at or ahead of each bus', () => {
    // Buses at 0, 2000, 4000, 6000 sit exactly on stops 0..3.
    expect(initializeBuses(route, config).map((b) => b.nextStopIndex)).toEqual([0, 1, 2, 3])
    // Buses at 0, 2666.7, 5333.3 → stops at 0, 4000, 6000.
    expect(initializeBuses(route, { ...config, busCount: 3 }).map((b) => b.nextStopIndex)).toEqual([0, 2, 3])
  })

  it('gives every bus its own passenger array', () => {
    const [a, b] = initializeBuses(route, config)
    expect(a.passengers).not.toBe(b.passengers)
  })
})

describe('moveBus', () => {
  it('advances by speed × time step', () => {
    expect(moveBus(bus({ position: 100, speed: 10 }), 8000, 3).position).toBe(130)
  })

  it('wraps around the circular route', () => {
    expect(moveBus(bus({ position: 7990, speed: 10 }), 8000, 3).position).toBe(20)
  })

  it('maps exactly one lap back to the start', () => {
    expect(moveBus(bus({ position: 0, speed: 8000 }), 8000, 1).position).toBe(0)
  })

  it('wraps distances longer than one lap', () => {
    expect(moveBus(bus({ position: 500, speed: 10 }), 8000, 2500).position).toBe(1500)
  })

  it('does not mutate the input bus', () => {
    const original = deepFreeze(bus({ position: 100 }))
    const moved = moveBus(original, 8000, 1)
    expect(moved).not.toBe(original)
    expect(original.position).toBe(100)
  })

  it('changes only the position', () => {
    const original = bus({ position: 100, capacity: 40, status: 'moving' })
    const { position, ...rest } = moveBus(original, 8000, 1)
    const { position: originalPosition, ...originalRest } = original
    expect(position).not.toBe(originalPosition)
    expect(rest).toEqual(originalRest)
  })
})

describe('initializeSimulation', () => {
  it('starts at time zero with empty counters', () => {
    const state = initializeSimulation(route, config)
    expect(state.currentTime).toBe(0)
    expect(state.totalPassengersGenerated).toBe(0)
    expect(state.totalPassengersBoarded).toBe(0)
    expect(state.totalPassengersDelivered).toBe(0)
    expect(state.totalWaitingTime).toBe(0)
    expect(state.totalDeniedBoardings).toBe(0)
    expect(state.nextArrivalIndex).toBe(0)
    expect(state.lastDepartures).toEqual([null, null, null, null])
    expect(state.recentEvents).toEqual([])
  })

  it('pre-generates the external inputs, or uses the ones supplied', () => {
    expect(initializeSimulation(route, config).inputs.passengers.length).toBeGreaterThan(0)
    expect(movementOnly().inputs).toBe(NO_DEMAND)
  })

  it('creates the configured fleet', () => {
    expect(initializeSimulation(route, config).buses).toEqual(initializeBuses(route, config))
  })

  it('copies the config and route instead of sharing them', () => {
    const state = initializeSimulation(route, config)
    expect(state.config).toEqual(config)
    expect(state.config).not.toBe(config)
    expect(state.config.dwell).not.toBe(config.dwell)
    expect(state.config.traffic).not.toBe(config.traffic)
    expect(state.route).not.toBe(route)
    expect(state.route.stops).not.toBe(route.stops)
    state.route.stops.forEach((stop, i) => {
      expect(stop).not.toBe(route.stops[i])
      expect(stop.waitingPassengers).toEqual([])
    })
  })

  it('clears any passengers waiting on the input route', () => {
    const busyRoute: Route = {
      ...route,
      stops: route.stops.map((s) => ({
        ...s,
        waitingPassengers: [{ id: 1, originStopId: s.id, destinationStopId: 1, arrivalTime: 0 }],
      })),
    }
    const state = initializeSimulation(busyRoute, config)
    expect(state.route.stops.every((s) => s.waitingPassengers.length === 0)).toBe(true)
    expect(busyRoute.stops[0].waitingPassengers).toHaveLength(1)
  })

  it('does not mutate its inputs', () => {
    const frozenRoute = deepFreeze(structuredClone(route))
    const frozenConfig = deepFreeze({ ...config })
    expect(() => initializeSimulation(frozenRoute, frozenConfig)).not.toThrow()
  })

  it('produces independent simulation states', () => {
    const a = initializeSimulation(route, config)
    const b = initializeSimulation(route, config)
    expect(a).toEqual(b)
    expect(a.buses).not.toBe(b.buses)
    expect(a.buses[0]).not.toBe(b.buses[0])
    expect(a.route.stops[0].waitingPassengers).not.toBe(b.route.stops[0].waitingPassengers)

    const advancedA = run(a, 10)
    expect(advancedA.currentTime).toBe(10)
    expect(b.currentTime).toBe(0)
    expect(b.buses.map((x) => x.position)).toEqual([0, 2000, 4000, 6000])
  })
})

describe('stepSimulation', () => {
  it('advances time by one time step', () => {
    const state = initializeSimulation(route, { ...config, timeStep: 2.5 })
    expect(stepSimulation(state).currentTime).toBe(2.5)
  })

  it('moves every bus by speed × time step (free flow, no demand)', () => {
    const state = movementOnly({ timeStep: 2 })
    expect(stepSimulation(state).buses.map((b) => b.position)).toEqual([20, 2020, 4020, 6020])
  })

  it('wraps buses around the loop over time (free flow, no demand)', () => {
    // 4 buses at 2000 m spacing, 10 m/s: after 250 s each has moved 2500 m.
    const state = run(movementOnly({ duration: 1000 }), 250)
    expect(state.buses.map((b) => b.position)).toEqual([2500, 4500, 6500, 500])
  })

  it('preserves spacing between buses when nothing perturbs them', () => {
    const state = run(movementOnly({ busCount: 3, duration: 1000 }), 333)
    const sorted = state.buses.map((b) => b.position).sort((x, y) => x - y)
    const gaps = sorted.map((p, i) => ((sorted[(i + 1) % sorted.length] - p + route.length) % route.length))
    gaps.forEach((gap) => expect(gap).toBeCloseTo(route.length / 3, 6))
  })

  it('does not mutate the previous state', () => {
    const state = deepFreeze(initializeSimulation(route, config))
    const next = stepSimulation(state)
    expect(next).not.toBe(state)
    expect(next.buses).not.toBe(state.buses)
    expect(state.currentTime).toBe(0)
    expect(state.buses.map((b) => b.position)).toEqual([0, 2000, 4000, 6000])
  })

  it('keeps unrelated state unchanged (route identity is kept when no queue changes)', () => {
    const state = movementOnly()
    const next = stepSimulation(state)
    expect(next.route).toBe(state.route)
    expect(next.config).toBe(state.config)
    expect(next.totalPassengersGenerated).toBe(0)
  })

  it('is deterministic for identical inputs', () => {
    const a = run(initializeSimulation(route, config), 57)
    const b = run(initializeSimulation(route, config), 57)
    expect(a).toEqual(b)
  })

  it('stops exactly at the duration', () => {
    const state = run(initializeSimulation(route, { ...config, duration: 5 }), 5)
    expect(state.currentTime).toBe(5)
    expect(stepSimulation(state)).toBe(state)
  })

  it('shortens the final step so time never exceeds the duration', () => {
    const start = movementOnly({ duration: 10, timeStep: 3 })
    const times: number[] = []
    let state = start
    for (let i = 0; i < 6; i++) {
      state = stepSimulation(state)
      times.push(state.currentTime)
    }
    expect(times).toEqual([3, 6, 9, 10, 10, 10])
    // Last partial step is 1 s at 10 m/s.
    expect(state.buses[0].position).toBe(100)
  })

  it('does nothing when the duration is zero', () => {
    const state = initializeSimulation(route, { ...config, duration: 0 })
    expect(stepSimulation(state)).toBe(state)
  })
})
