import type { Bus, BusStop, SimulationConfig, StopDeparture } from "./types";

/**
 * Integration point for headway-based holding (human-owned, next task).
 *
 * WHEN IT IS CALLED
 *   Once per bus per stop visit, at the moment the bus is ready to depart:
 *   after alighting and boarding (and their dwell time) have finished, or
 *   immediately on arrival when nobody alights or boards. It is called at
 *   every stop, so the policy decides which stops are control points.
 *
 * WHAT THE ENGINE DOES WITH THE RESULT
 *   holdTime <= 0 → the bus departs now; its departure is recorded in
 *                   state.lastDepartures[stopIndex].
 *   holdTime  > 0 → status becomes "holding", remainingStopTime = holdTime;
 *                   when it reaches 0 the bus departs (the policy is not
 *                   called again for that visit). Passengers arriving during
 *                   a hold do not board (same rule as during dwell).
 *
 * RULES
 *   Must be pure and deterministic. Must not draw from the passenger/traffic
 *   random streams; if randomness is ever needed, derive a separate stream
 *   with deriveSeed(config.seed, <new stream id>).
 */
export type HoldingContext = {
  /** Simulation time of the decision (seconds). */
  time: number;
  /** The bus ready to depart (its post-boarding state). */
  bus: Readonly<Bus>;
  stop: Readonly<BusStop>;
  stopIndex: number;
  /**
   * The previous departure from this stop by any bus, or null if none yet.
   * time − previousDeparture.time is the headway this bus would leave with.
   */
  previousDeparture: StopDeparture | null;
  /**
   * Scheduled headway in seconds: route length / bus speed / bus count
   * (free-flow running time only; ignores dwell and traffic).
   */
  targetHeadway: number;
  routeLength: number;
  config: Readonly<SimulationConfig>;
};

/** Seconds to hold the bus at the stop (<= 0 means depart immediately). */
export type HoldingPolicy = (context: HoldingContext) => number;

/** Traditional operation: never hold. */
export const noHolding: HoldingPolicy = () => 0;

/**
 * Proposed signature for the human-implemented headway-based holding rule.
 * Intentionally NOT implemented; throws so the "optimized" strategy can never
 * silently produce results.
 */
export const headwayHolding: HoldingPolicy = () => {
  throw new Error("Headway-based holding is not implemented yet (see src/simulation/holding.ts).");
};

export function holdingPolicyFor(strategy: SimulationConfig["strategy"]): HoldingPolicy {
  return strategy === "optimized" ? headwayHolding : noHolding;
}

export function targetHeadway(config: SimulationConfig, routeLength: number): number {
  return routeLength / config.busSpeed / config.busCount;
}
