import type { Bus, BusStop, SimulationConfig, StopDeparture } from "./types";

/**
 * Headway-based holding: the policy contract and the policy itself.
 *
 * WHEN IT IS CALLED
 *   One committed DECISION per bus per stop visit, when the bus is ready to
 *   depart: after alighting and boarding (and their dwell) have finished, or
 *   immediately on arrival when nobody alights or boards.
 *   The engine may also EVALUATE the policy in advance for a bus still
 *   boarding, to project its departure for the bus behind. Such evaluations
 *   change nothing and are not decisions. Projection is exact only for
 *   policies whose answer cannot change before the decision; see
 *   ARCHITECTURE.md, "Projected departures".
 *
 * WHAT THE ENGINE DOES WITH THE RESULT
 *   The value must be finite (the engine throws otherwise); negatives count as 0.
 *   hold > 0 → status "holding" for `hold` seconds, then the bus leaves (or
 *              queues as "waiting" if the bus ahead is still at the stop).
 *   hold = 0 → the bus leaves now (or queues behind the bus ahead).
 *   Buses always leave a stop in arrival order; each visit is decided once.
 *
 * HEADWAY REFERENCE
 *   previousDeparture – the last RECORDED departure from this stop.
 *   leader            – the bus directly ahead that is still at this stop, with
 *                       its PROJECTED departure time (see ARCHITECTURE.md).
 *   When a leader exists it is the true preceding bus, so the headway must be
 *   measured from its projected departure, not from previousDeparture.
 *
 * RULES
 *   Must be pure and deterministic, depending only on the context's time,
 *   reference departures, stop, target headway, and config. Must not draw
 *   from the passenger/traffic random streams.
 */
export type HoldingContext = {
  /** Simulation time of the decision (seconds). */
  time: number;
  /** The bus ready to depart (its post-boarding state). */
  bus: Readonly<Bus>;
  stop: Readonly<BusStop>;
  stopIndex: number;
  /** Most recent recorded departure from this stop by any bus, or null. */
  previousDeparture: StopDeparture | null;
  /** The bus directly ahead that has not left this stop yet, or null. */
  leader: { busId: number; projectedDeparture: number } | null;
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

export type HeadwayReference = {
  busId: number;
  time: number;
  kind: "recorded" | "projected";
};

/** The departure the headway should be measured from: the bus ahead if still at the stop, else the last recorded departure. */
export function headwayReference(context: HoldingContext): HeadwayReference | null {
  if (context.leader) {
    return { busId: context.leader.busId, time: context.leader.projectedDeparture, kind: "projected" };
  }
  if (context.previousDeparture) {
    return { ...context.previousDeparture, kind: "recorded" };
  }
  return null;
}

/** Traditional operation: never hold. */
export const noHolding: HoldingPolicy = () => 0;

/** Holding parameters chosen by the human developer (do not tune for results). */
export const HOLDING_ALPHA = 0.8;
export const MAX_HOLD_FRACTION = 0.5;
export const CONTROL_STOP_INDEX = 0;

/**
 * Headway-based holding (human-written; reference fix by agent, approved).
 *
 * At the control stop, hold until the bus would leave at least
 * alpha × targetHeadway after the preceding bus, capped at
 * MAX_HOLD_FRACTION × targetHeadway. The preceding bus is the one still at
 * the stop when there is one (projected departure), else the last recorded
 * departure. Headway may be negative when the bus ahead has not left; the
 * result is still bounded to [0, cap].
 */
export function headwayHolding(
  context: HoldingContext
): number {

  const alpha = HOLDING_ALPHA;

  if (context.stopIndex !== CONTROL_STOP_INDEX) {
    return 0;
  }

  const reference = headwayReference(context);

  if (reference === null) {
    return 0;
  }

  const headway = context.time - reference.time

  const minimumHeadway = alpha * context.targetHeadway;

  const maxHold = MAX_HOLD_FRACTION * context.targetHeadway;


  return Math.min(
    maxHold,
    Math.max(0, minimumHeadway - headway)
  );
}

/**
 * The human's original version, kept only so the evaluation can compare it.
 * It measures headway from the last recorded departure even when the bus
 * ahead is still at the stop (the defect fixed in headwayHolding).
 */
export function headwayHoldingV1(context: HoldingContext): number {
  if (context.stopIndex !== CONTROL_STOP_INDEX || context.previousDeparture === null) return 0;
  const headway = context.time - context.previousDeparture.time;
  return Math.min(
    MAX_HOLD_FRACTION * context.targetHeadway,
    Math.max(0, HOLDING_ALPHA * context.targetHeadway - headway)
  );
}

export function holdingPolicyFor(strategy: SimulationConfig["strategy"]): HoldingPolicy {
  return strategy === "optimized" ? headwayHolding : noHolding;
}

export function targetHeadway(config: SimulationConfig, routeLength: number): number {
  return routeLength / config.busSpeed / config.busCount;
}
