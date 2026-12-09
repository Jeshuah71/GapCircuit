export type Passenger = {
  id: number;
  originStopId: number;
  destinationStopId: number;
  arrivalTime: number;
}

export type BusStop = {
  id: number;
  name: string;
  position: number;
  waitingPassengers: Passenger[];
}


export type Bus = {
  id: number;
  position: number;
  speed: number;
  capacity: number;
  passengers: Passenger[];
  status: "moving" | "boarding" | "holding";
  remainingStopTime: number;
  /** Index (into route.stops) of the next stop this bus will service. */
  nextStopIndex: number;
  /** Index of the stop the bus is currently stopped at, or null while moving. */
  currentStopIndex: number | null;
}


export type Route = {
  id: number;
  name: string;
  length: number;
  stops: BusStop[];

}

/** Dwell-time model: dwell = deadTime + alighting + boarding, only when someone alights or boards. */
export type DwellConfig = {
  /** Fixed seconds lost per serviced stop (decelerate, doors, pull out). */
  deadTime: number;
  boardingTimePerPassenger: number;
  alightingTimePerPassenger: number;
}

/** Exogenous traffic model parameters. */
export type TrafficConfig = {
  /** Maximum fractional speed loss, 0 (free flow) to 0.9. */
  variability: number;
  /** Seconds per traffic window; conditions are constant within each window */
  windowLength: number;
}

export type SimulationConfig = {
  busCount: number;
  busCapacity: number;
  busSpeed: number;
  duration: number;
  timeStep: number;
  seed: number;
  strategy: "baseline" | "optimized";
  dwell: DwellConfig;
  traffic: TrafficConfig;
}

/**
 * Pre-generated speed multipliers. factors[window][segment] applies to segment
 * `segment` (from stops[segment] to stops[segment + 1], wrapping) during
 * [window * windowLength, (window + 1) * windowLength).
 */
export type TrafficConditions = {
  windowLength: number;
  segmentCount: number;
  factors: number[][];
}

/**
 * Everything outside the operator's control, generated once from the seed
 * before the run. Identical for every strategy (ARCHITECTURE.md A3).
 */
export type ExternalInputs = {
  /** Sorted by arrivalTime, then by id. */
  passengers: Passenger[];
  traffic: TrafficConditions;
}

export type StopDeparture = { busId: number; time: number }

export type StopServiceEvent = {
  kind: "stop-service";
  time: number;
  busId: number;
  stopId: number;
  alighted: number;
  boarded: number;
  /** Passengers who wanted to board but did not fit. */
  leftBehind: number;
  dwellTime: number;
}

export type HoldEvent = {
  kind: "hold";
  time: number;
  busId: number;
  stopId: number;
  holdTime: number;
}

export type SimulationEvent = StopServiceEvent | HoldEvent;


export type SimulationState = {
  currentTime: number;
  route: Route;
  buses: Bus[];
  config: SimulationConfig;
  /** Passengers that have appeared at their origin stop so far (not the whole schedule). */
  totalPassengersGenerated: number;
  totalPassengersBoarded: number;
  totalPassengersDelivered: number;
  /** Sum of (boarding time − arrival time) over every boarded passenger, in seconds. */
  totalWaitingTime: number;
  /** Count of passengers refused because a bus was full (one passenger can be counted more than once). */
  totalDeniedBoardings: number;
  inputs: ExternalInputs;
  /** Index into inputs.passengers of the next passenger yet to arrive. */
  nextArrivalIndex: number;
  /** Most recent departure (or pass-through) at each stop, by stop index. */
  lastDepartures: (StopDeparture | null)[];
  /** Newest first, capped at MAX_RECENT_EVENTS. */
  recentEvents: SimulationEvent[];
}
