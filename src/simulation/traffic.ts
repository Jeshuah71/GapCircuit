import { createRandom, deriveSeed } from "./random";
import type { Route, SimulationConfig, TrafficConditions } from "./types";

/** Random stream id for traffic (passengers use the raw seed). */
export const TRAFFIC_STREAM = 1;

/** Probability a free-flowing segment becomes congested in the following time slot (window) */
const CONGESTION_ONSET = 0.12;
/** Probability a congested segment stays congested in the following time slot (window) */
const CONGESTION_PERSISTENCE = 0.6;
/** Light, everyday slowdown on non-congested segments, as a share of variability. */
const BACKGROUND_SHARE = 0.25;

/**
 * Pre-generates traffic speed multipliers for every (time window, route segment).
 *
 * Each cell consumes exactly two random draws regardless of outcome, so the
 * stream layout never depends on values. Depends only on the route, seed,
 * duration, and traffic config — never on strategy or fleet settings.
 */
export function generateTrafficConditions(
  route: Route,
  config: SimulationConfig
): TrafficConditions {
  const { variability, windowLength } = config.traffic;
  const segmentCount = route.stops.length;
  const windowCount = Math.max(1, Math.ceil(config.duration / windowLength));
  const random = createRandom(deriveSeed(config.seed, TRAFFIC_STREAM));

  const congested = new Array<boolean>(segmentCount).fill(false);
  const factors: number[][] = [];

  for (let w = 0; w < windowCount; w++) {
    const row: number[] = [];
    for (let s = 0; s < segmentCount; s++) {
      const transition = random();
      const severity = random();
      congested[s] = congested[s]
        ? transition < CONGESTION_PERSISTENCE
        : transition < CONGESTION_ONSET;
      const slowdown = congested[s]
        ? variability * (0.5 + 0.5 * severity)
        : variability * BACKGROUND_SHARE * severity;
      row.push(1 - slowdown);
    }
    factors.push(row);
  }

  return { windowLength, segmentCount, factors };
}

/**
 * The traffic window containing `time`: its index and the time it ends
 * (Infinity for the last window, which extends past the end of the run).
 * Windows are half-open, [index·L, (index+1)·L), so at a boundary the new
 * window applies. The index is corrected against the boundary times actually
 * used, so `end` is always strictly greater than `time` despite rounding.
 */
export function trafficWindowAt(
  traffic: TrafficConditions,
  time: number
): { index: number; end: number } {
  const L = traffic.windowLength;
  const last = traffic.factors.length - 1;
  let index = Math.min(last, Math.max(0, Math.floor(time / L)));
  while (index < last && (index + 1) * L <= time) index++;
  while (index > 0 && index * L > time) index--;
  return { index, end: index < last ? (index + 1) * L : Infinity };
}

/** Speed multiplier for `segment` at simulation time `time` (last window extends past the end). */
export function trafficFactorAt(
  traffic: TrafficConditions,
  time: number,
  segment: number
): number {
  return traffic.factors[trafficWindowAt(traffic, time).index][segment];
}

/** Free-flow conditions (factor 1 everywhere). Useful for tests and comparisons. */
export function freeFlowTraffic(segmentCount: number, windowLength = 300): TrafficConditions {
  return { windowLength, segmentCount, factors: [new Array<number>(segmentCount).fill(1)] };
}
