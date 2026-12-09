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
  /**
   * moving   – travelling between stops
   * boarding – dwelling: passengers alight and board
   * holding  – held by the holding policy
   * waiting  – ready to leave but queued behind a bus still at the same stop
   */
  status: "moving" | "boarding" | "holding" | "waiting";
  remainingStopTime: number;
  /** Index (into route.stops) of the next stop this bus will service. */
  nextStopIndex: number;
  /** Index of the stop the bus is currently stopped at, or null while moving. */
  currentStopIndex: number | null;
  /** When the bus reached its current stop (orders buses at a stop), or null while moving. */
  stopArrivalTime: number | null;
  /** Absolute time the current stationary phase ends, or null while moving. */
  stopEventTime: number | null;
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
  /** Which departure the headway was measured from ("none" if there was no earlier bus). */
  reference: "recorded" | "projected" | "none";
  /** Bus whose (recorded or projected) departure was the reference; null for "none". */
  referenceBusId: number | null;
  /** time − reference departure (negative when the bus ahead has not left yet); null without a reference. */
  headway: number | null;
  passengersOnBoard: number;
}

export type QueueEvent = {
  kind: "queued";
  time: number;
  busId: number;
  stopId: number;
  /** Seconds the bus must wait for the bus ahead to leave the stop. */
  waitTime: number;
}

export type SimulationEvent = StopServiceEvent | HoldEvent | QueueEvent;

/**
 * Running headway statistics (Welford). A headway is the time between
 * consecutive departures (including pass-throughs) at one stop.
 */
export type HeadwayAccumulator = {
  count: number;
  mean: number;
  /** Sum of squared deviations from the mean. */
  m2: number;
  /** Headways below the bunching threshold. */
  bunched: number;
}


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
  /** Headway statistics per stop index. */
  headwayStats: HeadwayAccumulator[];
  /** Policy holding that has actually elapsed by currentTime (s); excludes the unexpired part of a hold in progress. */
  totalHoldingTime: number;
  /** Elapsed holding × passengers on board while held (passenger-seconds); same cutoff as totalHoldingTime. */
  totalPassengerHoldingTime: number;
  /** Hold decisions made so far (a hold counts when decided). */
  holdCount: number;
  /** Full durations of the hold decisions made so far, including time after currentTime or after the run ends (s). */
  totalCommittedHoldingTime: number;
  /** Time buses have actually spent queued behind another bus at a stop by currentTime (s); not holding. */
  totalQueuedTime: number;
}
