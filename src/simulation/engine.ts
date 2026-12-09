import type {
  Bus,
  ExternalInputs,
  Passenger,
  Route,
  SimulationConfig,
  SimulationEvent,
  SimulationState,
  StopDeparture,
  HeadwayAccumulator,
} from "./types";
import { holdingPolicyFor, targetHeadway, type HoldingPolicy } from "./holding";
import { generateExternalInputs } from "./inputs";
import { addHeadway, bunchingThreshold, emptyHeadwayAccumulator } from "./metrics";
import { trafficWindowAt } from "./traffic";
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
      currentStopIndex: null,
      stopArrivalTime: null,
      stopEventTime: null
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
    recentEvents: [],
    headwayStats: route.stops.map(() => emptyHeadwayAccumulator()),
    totalHoldingTime: 0,
    totalPassengerHoldingTime: 0,
    holdCount: 0,
    totalCommittedHoldingTime: 0,
    totalQueuedTime: 0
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

  const bunchLimit = bunchingThreshold(config, route.length);
  let headwayStats: HeadwayAccumulator[] = state.headwayStats;
  // Elapsed delay inside [t0, t1] (accrued as time passes, never ahead of it).
  let holdingTime = 0;
  let passengerHoldingTime = 0;
  let queuedTime = 0;
  // Hold decisions made in this step and the full durations they committed to.
  let holdCount = 0;
  let committedHoldingTime = 0;

  /** True if bus a reached its current stop before bus b (ties: lower index, matching event order). */
  const arrivedBefore = (a: number, b: number): boolean => {
    const ta = buses[a].stopArrivalTime!;
    const tb = buses[b].stopArrivalTime!;
    return ta < tb || (ta === tb && a < b);
  };

  /** The bus directly ahead of `w` that is still at w's stop, or -1. */
  const leaderOf = (w: number): number => {
    const stopIndex = buses[w].currentStopIndex;
    if (stopIndex === null) return -1;
    let leader = -1;
    for (let j = 0; j < buses.length; j++) {
      if (j === w || buses[j].currentStopIndex !== stopIndex) continue;
      if (arrivedBefore(j, w) && (leader === -1 || arrivedBefore(leader, j))) leader = j;
    }
    return leader;
  };

  /** Asks the policy; rejects non-finite answers and treats negatives as 0. */
  const askPolicy = (i: number, time: number, leader: number, leaderDeparture: number): number => {
    const bus = buses[i];
    const stopIndex = bus.currentStopIndex!;
    const hold = holdingPolicy({
      time,
      bus,
      stop: { ...stops[stopIndex], waitingPassengers: queues[stopIndex] },
      stopIndex,
      previousDeparture: departures[stopIndex],
      leader: leader === -1 ? null : { busId: buses[leader].id, projectedDeparture: leaderDeparture },
      targetHeadway: headway,
      routeLength: route.length,
      config
    });
    if (!Number.isFinite(hold)) {
      throw new RangeError(`Holding policy returned ${hold} for bus ${bus.id} at stop ${stops[stopIndex].id}`);
    }
    return Math.max(0, hold);
  };

  /**
   * When stopped bus i will leave its stop. Exact for policies whose answer
   * cannot change before the real decision (noHolding, headwayHolding), given
   * that dwell is fixed at arrival and buses leave in arrival order. Otherwise
   * it is an estimate, and an early estimate just makes the follower queue
   * again. Policy calls made here are evaluations, not decisions: nothing is
   * recorded. Recursion follows only strictly earlier arrivals, so it cannot
   * cycle. See ARCHITECTURE.md, "Projected departures".
   */
  const projectDeparture = (i: number): number => {
    const bus = buses[i];
    const leader = leaderOf(i);
    const leaderDeparture = leader === -1 ? -Infinity : projectDeparture(leader);
    if (bus.status === "boarding") {
      const ready = bus.stopEventTime!;
      return Math.max(ready + askPolicy(i, ready, leader, leaderDeparture), leaderDeparture);
    }
    return Math.max(bus.stopEventTime!, leaderDeparture);
  };

  const depart = (w: number, time: number) => {
    const bus = buses[w];
    const stopIndex = bus.currentStopIndex!;
    if (departures === state.lastDepartures) departures = departures.slice();
    const previous = departures[stopIndex];
    if (previous) {
      if (headwayStats === state.headwayStats) headwayStats = headwayStats.slice();
      headwayStats[stopIndex] = addHeadway(headwayStats[stopIndex], time - previous.time, bunchLimit);
    }
    departures[stopIndex] = { busId: bus.id, time };
    buses[w] = {
      ...bus,
      status: "moving",
      remainingStopTime: 0,
      currentStopIndex: null,
      stopArrivalTime: null,
      stopEventTime: null,
      nextStopIndex: (stopIndex + 1) % stopCount
    };
  };

  /** Leaves now, or queues ("waiting") until the bus ahead has left. */
  const leaveOrQueue = (w: number, time: number) => {
    const leader = leaderOf(w);
    if (leader === -1) {
      depart(w, time);
      return;
    }
    // Ties (leader leaves at `time`) are resolved by event order: earlier arrival first.
    const until = Math.max(time, projectDeparture(leader));
    if (until > time) {
      const stopIndex = buses[w].currentStopIndex!;
      events.push({ kind: "queued", time, busId: buses[w].id, stopId: stops[stopIndex].id, waitTime: until - time });
    }
    buses[w] = { ...buses[w], status: "waiting", stopEventTime: until, remainingStopTime: until - time };
  };

  /** The single holding decision for this stop visit. */
  const decideDeparture = (w: number, time: number) => {
    const bus = buses[w];
    const stopIndex = bus.currentStopIndex!;
    const leader = leaderOf(w);
    const leaderDeparture = leader === -1 ? -Infinity : projectDeparture(leader);
    const holdTime = askPolicy(w, time, leader, leaderDeparture);
    if (holdTime > 0) {
      const recorded = departures[stopIndex];
      holdCount++;
      committedHoldingTime += holdTime;
      events.push({
        kind: "hold",
        time,
        busId: bus.id,
        stopId: stops[stopIndex].id,
        holdTime,
        reference: leader !== -1 ? "projected" : recorded ? "recorded" : "none",
        referenceBusId: leader !== -1 ? buses[leader].id : recorded ? recorded.busId : null,
        headway: leader !== -1 ? time - leaderDeparture : recorded ? time - recorded.time : null,
        passengersOnBoard: bus.passengers.length
      });
      buses[w] = { ...bus, status: "holding", stopEventTime: time + holdTime, remainingStopTime: holdTime };
    } else {
      leaveOrQueue(w, time);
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
      stopArrivalTime: time,
      stopEventTime: dwellTime > 0 ? time + dwellTime : null,
      status: dwellTime > 0 ? "boarding" : bus.status,
      remainingStopTime: dwellTime
    };
    if (dwellTime <= 0) decideDeparture(w, time);
  };

  // ---- Chronological event loop ----
  /**
   * Moving bus i from its cursor: the speed factor of its segment in the
   * current traffic window, when it would reach its next stop at that factor,
   * and when that window ends (the factor may change there).
   */
  const movementOf = (i: number) => {
    const bus = buses[i];
    const t = cursors[i];
    const stopIndex = bus.nextStopIndex;
    const distance = forwardDistance(bus.position, stops[stopIndex].position, route.length);
    const segment = (stopIndex - 1 + stopCount) % stopCount;
    const trafficWindow = trafficWindowAt(inputs.traffic, t);
    const factor = inputs.traffic.factors[trafficWindow.index][segment];
    return { stopIndex, factor, arrival: t + distance / (bus.speed * factor), windowEnd: trafficWindow.end };
  };

  /** Time of bus i's next event (stop arrival, traffic-window change, or end of dwell/hold/queue), capped at t1. */
  const nextEventTime = (i: number): number => {
    const bus = buses[i];
    if (bus.status !== "moving") return Math.min(t1, bus.stopEventTime!);
    const move = movementOf(i);
    return Math.min(t1, move.arrival, move.windowEnd);
  };

  const windowCrossings = Math.ceil(timeStep / inputs.traffic.windowLength) + 2;
  const iterationLimit = 1000 + buses.length * ((stopCount + 4) * Math.ceil(timeStep) * 4 + windowCrossings);
  for (let iteration = 0; ; iteration++) {
    // Process the earliest pending event across all buses. Ties: stopped buses
    // in arrival order (so the bus ahead leaves first), then lower index.
    let w = -1;
    let wTime = Infinity;
    let wArrival = Infinity;
    for (let i = 0; i < buses.length; i++) {
      if (cursors[i] >= t1) continue;
      const eventTime = nextEventTime(i);
      const arrival = buses[i].stopArrivalTime ?? Infinity;
      if (eventTime < wTime || (eventTime === wTime && arrival < wArrival)) {
        w = i;
        wTime = eventTime;
        wArrival = arrival;
      }
    }
    if (w === -1) break;
    if (iteration > iterationLimit) throw new Error("stepSimulation made no progress");

    const bus = buses[w];
    const t = cursors[w];

    if (bus.status === "moving") {
      // Traffic is constant only within a window, so movement is split at
      // window boundaries: each piece uses the factor of the window it is in.
      const { stopIndex, factor, arrival, windowEnd } = movementOf(w);
      const pieceEnd = Math.min(t1, windowEnd);

      if (arrival <= pieceEnd) {
        // Human moveBus does the movement; traffic scales the effective time.
        buses[w] = { ...moveBus(bus, route.length, (arrival - t) * factor), position: stops[stopIndex].position };
        cursors[w] = arrival;
        serviceStop(w, stopIndex, arrival);
      } else {
        buses[w] = moveBus(bus, route.length, (pieceEnd - t) * factor);
        cursors[w] = pieceEnd;
      }
    } else {
      const end = bus.stopEventTime!;
      // Charge only the part of this hold/queue that has actually elapsed.
      const elapsed = Math.min(end, t1) - t;
      if (bus.status === "holding") {
        holdingTime += elapsed;
        passengerHoldingTime += elapsed * bus.passengers.length;
      } else if (bus.status === "waiting") {
        queuedTime += elapsed;
      }
      if (end <= t1) {
        cursors[w] = end;
        buses[w] = { ...bus, remainingStopTime: 0 };
        if (bus.status === "boarding") decideDeparture(w, end);
        else leaveOrQueue(w, end);
      } else {
        buses[w] = { ...bus, remainingStopTime: end - t1 };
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
    headwayStats,
    totalHoldingTime: state.totalHoldingTime + holdingTime,
    totalPassengerHoldingTime: state.totalPassengerHoldingTime + passengerHoldingTime,
    holdCount: state.holdCount + holdCount,
    totalCommittedHoldingTime: state.totalCommittedHoldingTime + committedHoldingTime,
    totalQueuedTime: state.totalQueuedTime + queuedTime,
    recentEvents:
      events.length > 0
        ? [...events.reverse(), ...state.recentEvents].slice(0, MAX_RECENT_EVENTS)
        : state.recentEvents
  };
}
