import { stepSimulation } from '../../../src/simulation/engine'
import type { HoldingPolicy } from '../../../src/simulation/holding'
import { freeFlowTraffic } from '../../../src/simulation/traffic'
import type {
  ExternalInputs,
  Passenger,
  Route,
  SimulationConfig,
  SimulationState,
} from '../../../src/simulation/types'

/** Small 1,000 m loop with three stops: A@100, B@300, C@600. */
export const SMALL_ROUTE: Route = {
  id: 9,
  name: 'Small Loop',
  length: 1000,
  stops: [
    { id: 1, name: 'A', position: 100, waitingPassengers: [] },
    { id: 2, name: 'B', position: 300, waitingPassengers: [] },
    { id: 3, name: 'C', position: 600, waitingPassengers: [] },
  ],
}

export const SMALL_CONFIG: SimulationConfig = {
  busCount: 1,
  busCapacity: 10,
  busSpeed: 10,
  duration: 1000,
  timeStep: 1,
  seed: 7,
  strategy: 'baseline',
  dwell: { deadTime: 4, boardingTimePerPassenger: 2.5, alightingTimePerPassenger: 1.5 },
  traffic: { variability: 0, windowLength: 300 },
}

let nextId = 1000
export function passenger(originStopId: number, destinationStopId: number, arrivalTime: number, id = nextId++): Passenger {
  return { id, originStopId, destinationStopId, arrivalTime }
}

/** Hand-written inputs: given passengers (sorted for you) and free-flow traffic. */
export function handInputs(passengers: Passenger[], route: Route = SMALL_ROUTE): ExternalInputs {
  const sorted = [...passengers].sort((a, b) => a.arrivalTime - b.arrivalTime || a.id - b.id)
  return { passengers: sorted, traffic: freeFlowTraffic(route.stops.length) }
}

export function runUntil(
  state: SimulationState,
  done: (s: SimulationState) => boolean,
  policy?: HoldingPolicy,
  maxSteps = 100_000,
): SimulationState {
  let s = state
  for (let i = 0; i < maxSteps && !done(s); i++) {
    const next = stepSimulation(s, policy)
    if (next === s) break
    s = next
  }
  return s
}

export function runToEnd(state: SimulationState, onStep?: (s: SimulationState, prev: SimulationState) => void): SimulationState {
  let s = state
  for (;;) {
    const next = stepSimulation(s)
    if (next === s) return s
    onStep?.(next, s)
    s = next
  }
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}
