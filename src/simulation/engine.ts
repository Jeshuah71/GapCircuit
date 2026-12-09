import type {
  Bus,
  ExternalInputs,
  Passenger,
  Route,
  SimulationConfig,
  SimulationEvent,
  SimulationState,
  StopDeparture,
} from "./types";
import { holdingPolicyFor, targetHeadway, type HoldingPolicy } from "./holding";
import { generateExternalInputs } from "./inputs";
import { trafficFactorAt } from "./traffic";
import { assertValid, validateExternalInputs, validateSimulationSetup } from "./validation";

/** Number of recent events kept in state for display. */
export const MAX_RECENT_EVENTS = 20;

/** Distances closer than this (metres) are treated as "at the stop" to absorb rounding. */
const POSITION_EPSILON = 1e-6;

export function initializeBuses(
  route: Route,
  config: SimulationConfig
): Bus[] {

  const buses: Bus[] = [];

  // TODO 1: Calculate the distance between buses.
  const spacing = route.length / config.busCount

  // TODO 2: Create the buses using a for loop.
  for (let i = 0; i < config.busCount; i++) {
    // [agent] nextStopIndex/currentStopIndex added for stop servicing.
    const position = i * spacing;
    buses.push({
      id: i + 1,
      position,
      speed: config.busSpeed,
      capacity: config.busCapacity,
      passengers: [],
      status: "moving",
      remainingStopTime: 0,
      nextStopIndex: firstStopAtOrAhead(route, position),
      currentStopIndex: null
    });
  }

  return buses;

}


export function moveBus(
  bus: Bus,
  routeLength: number,
  timeStep: number
): Bus {

  const distance = bus.speed * timeStep;

  const newPosition = (bus.position + distance) % routeLength;

  return {
    ...bus,
    position: newPosition
  };
}

/** Index of the first stop at or ahead of `position` (wrapping to stop 0). Stops are sorted by position. */
export function firstStopAtOrAhead(route: Route, position: number): number {
  const index = route.stops.findIndex(stop => stop.position >= position - POSITION_EPSILON);
  return index === -1 ? 0 : index;
}

/** Distance travelled forward (with wrap-around) from `from` to reach `to`. */
export function forwardDistance(from: number, to: number, routeLength: number): number {
  const d = (((to - from) % routeLength) + routeLength) % routeLength;
  // A bus a rounding error past an unserved stop is treated as being at it.
  return d > routeLength - POSITION_EPSILON ? 0 : d;
}


/**
 * Creates the initial state. External inputs (passenger schedule + traffic) are
 * generated from the seed unless supplied; pass the same `inputs` object to
 * several runs to guarantee they face identical demand and traffic.
 *
 * Throws RangeError for invalid configuration or inputs.
 */
export function initializeSimulation(
  route: Route,
  config: SimulationConfig,
  inputs?: ExternalInputs
): SimulationState {

  assertValid(validateSimulationSetup(route, config), "simulation setup");
  const external = inputs ?? generateExternalInputs(route, config);
  assertValid(validateExternalInputs(route, external), "external inputs");

  return {
    currentTime: 0,
    route: {
      ...route,
      stops: route.stops.map(stop => ({
        ...stop,
        waitingPassengers: []
      }))
    },
    buses: initializeBuses(route, config),
    config: { ...config, dwell: { ...config.dwell }, traffic: { ...config.traffic } },
    totalPassengersGenerated: 0,
    totalPassengersBoarded: 0,
    totalPassengersDelivered: 0,
    totalWaitingTime: 0,
    totalDeniedBoardings: 0,
    inputs: external,
    nextArrivalIndex: 0,
    lastDepartures: route.stops.map(() => null),
    recentEvents: []
  };
}


/**
 * Advances the simulation by one time step (shortened so time never passes
 * config.duration). Returns the same object once the run has finished.
 *
 * Within the step [t0, t1] events are processed in chronological order across
 * all buses (ties: lower bus index first). See engineering/ARCHITECTURE.md,
 * "Event ordering within a step", for the exact sequence.
 *
 * `holdingPolicy` defaults to the policy for config.strategy; it is the
 * integration point for headway-based holding (see holding.ts).
 */
export function stepSimulation(
  state: SimulationState,
  holdingPolicy: HoldingPolicy = holdingPolicyFor(state.config.strategy)
): SimulationState {
  const timeStep = Math.min(
    state.config.timeStep,
    state.config.duration - state.currentTime
  );

  if (timeStep <= 0) {
    return state;
  }

  const t0 = state.currentTime;
  const t1 = t0 + timeStep;
  const { route, config, inputs } = state;
  const stops = route.stops;
  const stopCount = stops.length;
  const headway = targetHeadway(config, route.length);
  const stopIndexById = new Map(stops.map((stop, i) => [stop.id, i]));

  // ---- Working copies (copy-on-write; the input state is never mutated) ----
  const buses = state.buses.slice();
  const cursors = buses.map(() => t0);
  const queues: Passenger[][] = stops.map(stop => stop.waitingPassengers);
  const queueCopied = new Array<boolean>(stopCount).fill(false);
  let departures: (StopDeparture | null)[] = state.lastDepartures;
  const events: SimulationEvent[] = [];
  let nextArrival = state.nextArrivalIndex;
  let boardedCount = 0;
  let deliveredCount = 0;
  let waitingTime = 0;
  let deniedCount = 0;

  const writableQueue = (stopIndex: number): Passenger[] => {
    if (!queueCopied[stopIndex]) {
      queues[stopIndex] = queues[stopIndex].slice();
      queueCopied[stopIndex] = true;
    }
    return queues[stopIndex];
  };

  /** Moves every scheduled passenger with arrivalTime <= time into its origin queue (FIFO). */
  const releaseArrivals = (time: number) => {
    const schedule = inputs.passengers;
    while (nextArrival < schedule.length && schedule[nextArrival].arrivalTime <= time) {
      const passenger = schedule[nextArrival];
      writableQueue(stopIndexById.get(passenger.originStopId)!).push(passenger);
      nextArrival++;
    }
  };

  const depart = (w: number, time: number) => {
    const bus = buses[w];
    const stopIndex = bus.currentStopIndex!;
    if (departures === state.lastDepartures) departures = departures.slice();
    departures[stopIndex] = { busId: bus.id, time };
    buses[w] = {
      ...bus,
      status: "moving",
      remainingStopTime: 0,
      currentStopIndex: null,
      nextStopIndex: (stopIndex + 1) % stopCount
    };
  };

  const decideDeparture = (w: number, time: number) => {
    const bus = buses[w];
    const stopIndex = bus.currentStopIndex!;
    const holdTime = holdingPolicy({
      time,
      bus,
      stop: { ...stops[stopIndex], waitingPassengers: queues[stopIndex] },
      stopIndex,
      previousDeparture: departures[stopIndex],
      targetHeadway: headway,
      routeLength: route.length,
      config
    });
    if (holdTime > 0) {
      buses[w] = { ...bus, status: "holding", remainingStopTime: holdTime };
      events.push({ kind: "hold", time, busId: bus.id, stopId: stops[stopIndex].id, holdTime });
    } else {
      depart(w, time);
    }
  };

  /** Bus `w` has just reached stop `stopIndex` at `time`: unload, then board, then dwell. */
  const serviceStop = (w: number, stopIndex: number, time: number) => {
    releaseArrivals(time);
    const bus = buses[w];
    const stop = stops[stopIndex];

    const staying: Passenger[] = [];
    let alighted = 0;
    for (const passenger of bus.passengers) {
      if (passenger.destinationStopId === stop.id) alighted++;
      else staying.push(passenger);
    }

    const freeSeats = Math.max(0, bus.capacity - staying.length);
    const boardCount = Math.min(freeSeats, queues[stopIndex].length);
    const boarding = boardCount > 0 ? writableQueue(stopIndex).splice(0, boardCount) : [];
    for (const passenger of boarding) waitingTime += time - passenger.arrivalTime;
    // Everyone still queued has already arrived, so anyone left is refused for lack of space.
    const denied = queues[stopIndex].length;

    boardedCount += boardCount;
    deliveredCount += alighted;
    deniedCount += denied;

    const active = alighted + boardCount > 0;
    const dwellTime = active
      ? config.dwell.deadTime +
        alighted * config.dwell.alightingTimePerPassenger +
        boardCount * config.dwell.boardingTimePerPassenger
      : 0;

    if (active || denied > 0) {
      events.push({
        kind: "stop-service",
        time,
        busId: bus.id,
        stopId: stop.id,
        alighted,
        boarded: boardCount,
        leftBehind: denied,
        dwellTime
      });
    }

    buses[w] = {
      ...bus,
      passengers: alighted + boardCount > 0 ? staying.concat(boarding) : bus.passengers,
      currentStopIndex: stopIndex,
      status: dwellTime > 0 ? "boarding" : bus.status,
      remainingStopTime: dwellTime
    };
    if (dwellTime <= 0) decideDeparture(w, time);
  };

  // ---- Chronological event loop ----
  /** Time of bus i's next event (stop arrival or end of dwell/hold), capped at t1. */
  const nextEventTime = (i: number): number => {
    const bus = buses[i];
    const t = cursors[i];
    if (bus.status !== "moving") return Math.min(t1, t + bus.remainingStopTime);
    const stopIndex = bus.nextStopIndex;
    const distance = forwardDistance(bus.position, stops[stopIndex].position, route.length);
    const factor = trafficFactorAt(inputs.traffic, t, (stopIndex - 1 + stopCount) % stopCount);
    return Math.min(t1, t + distance / (bus.speed * factor));
  };

  const iterationLimit = 1000 + buses.length * (stopCount + 4) * Math.ceil(timeStep) * 4;
  for (let iteration = 0; ; iteration++) {
    // Process the earliest pending event across all buses (ties: lower index).
    let w = -1;
    let wTime = Infinity;
    for (let i = 0; i < buses.length; i++) {
      if (cursors[i] >= t1) continue;
      const eventTime = nextEventTime(i);
      if (eventTime < wTime) {
        w = i;
        wTime = eventTime;
      }
    }
    if (w === -1) break;
    if (iteration > iterationLimit) throw new Error("stepSimulation made no progress");

    const bus = buses[w];
    const t = cursors[w];

    if (bus.status === "moving") {
      const stopIndex = bus.nextStopIndex;
      const distance = forwardDistance(bus.position, stops[stopIndex].position, route.length);
      const segment = (stopIndex - 1 + stopCount) % stopCount;
      const factor = trafficFactorAt(inputs.traffic, t, segment);
      const timeToStop = distance / (bus.speed * factor);

      if (t + timeToStop <= t1) {
        // Human moveBus does the movement; traffic scales the effective time.
        buses[w] = { ...moveBus(bus, route.length, timeToStop * factor), position: stops[stopIndex].position };
        cursors[w] = t + timeToStop;
        serviceStop(w, stopIndex, cursors[w]);
      } else {
        buses[w] = moveBus(bus, route.length, (t1 - t) * factor);
        cursors[w] = t1;
      }
    } else {
      const remaining = bus.remainingStopTime;
      if (t + remaining <= t1) {
        cursors[w] = t + remaining;
        buses[w] = { ...bus, remainingStopTime: 0 };
        if (bus.status === "boarding") decideDeparture(w, cursors[w]);
        else depart(w, cursors[w]);
      } else {
        buses[w] = { ...bus, remainingStopTime: remaining - (t1 - t) };
        cursors[w] = t1;
      }
    }
  }

  releaseArrivals(t1);

  const anyQueueChanged = queueCopied.some(Boolean);

  return {
    ...state,
    currentTime: state.currentTime + timeStep,
    buses,
    route: anyQueueChanged
      ? {
          ...route,
          stops: stops.map((stop, i) =>
            queueCopied[i] ? { ...stop, waitingPassengers: queues[i] } : stop
          )
        }
      : route,
    totalPassengersGenerated: state.totalPassengersGenerated + (nextArrival - state.nextArrivalIndex),
    totalPassengersBoarded: state.totalPassengersBoarded + boardedCount,
    totalPassengersDelivered: state.totalPassengersDelivered + deliveredCount,
    totalWaitingTime: state.totalWaitingTime + waitingTime,
    totalDeniedBoardings: state.totalDeniedBoardings + deniedCount,
    nextArrivalIndex: nextArrival,
    lastDepartures: departures,
    recentEvents:
      events.length > 0
        ? [...events.reverse(), ...state.recentEvents].slice(0, MAX_RECENT_EVENTS)
        : state.recentEvents
  };
}
