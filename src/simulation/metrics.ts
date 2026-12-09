import { targetHeadway } from "./holding";
import type { HeadwayAccumulator, SimulationConfig, SimulationState } from "./types";

/**
 * Performance metrics. Pure functions of a SimulationState.
 *
 * Definitions
 * - Headway: time between consecutive departures (or pass-throughs) at the
 *   same stop, by any two buses. Sampled at every stop.
 * - Bunching: a headway shorter than BUNCHING_THRESHOLD_FRACTION × the
 *   scheduled headway (route length / speed / bus count).
 * - Boarding wait: boarding time − arrival time, over passengers who have
 *   boarded. Passengers still waiting are reported separately (elapsed wait).
 * - Holding time: deliberate policy holding that has actually elapsed by the
 *   current time. A hold still in progress counts only up to now, and nothing
 *   after the end of the run is counted. Each elapsed second is counted once.
 * - Committed holding: the full durations the policy decided on, including
 *   any part not yet elapsed (or cut off by the end of the run). Reported
 *   separately and labelled as committed; it is >= elapsed holding.
 * - Passenger-weighted holding: Σ elapsed holding × riders on board during it
 *   (in-vehicle delay, passenger-seconds). Nobody boards or alights while a
 *   bus holds, so the onboard count is constant over each hold. Riders
 *   delayed further downstream are not included.
 * - Queueing: time a bus that is ready to leave spends waiting for the bus
 *   ahead to leave the same stop. Elapsed-only, like holding, and never
 *   counted as holding.
 *
 * Every average returns null when its sample is empty.
 */

/** Headways below this fraction of the scheduled headway count as bunching. */
export const BUNCHING_THRESHOLD_FRACTION = 0.25;

export function bunchingThreshold(config: SimulationConfig, routeLength: number): number {
  return BUNCHING_THRESHOLD_FRACTION * targetHeadway(config, routeLength);
}

export function emptyHeadwayAccumulator(): HeadwayAccumulator {
  return { count: 0, mean: 0, m2: 0, bunched: 0 };
}

/** Adds one headway sample (Welford's online update). Returns a new accumulator. */
export function addHeadway(acc: HeadwayAccumulator, headway: number, threshold: number): HeadwayAccumulator {
  const count = acc.count + 1;
  const delta = headway - acc.mean;
  const mean = acc.mean + delta / count;
  return {
    count,
    mean,
    m2: acc.m2 + delta * (headway - mean),
    bunched: acc.bunched + (headway < threshold ? 1 : 0),
  };
}

/** Combines accumulators (Chan et al. parallel update). */
export function mergeHeadways(accs: readonly HeadwayAccumulator[]): HeadwayAccumulator {
  return accs.reduce((a, b) => {
    if (b.count === 0) return a;
    if (a.count === 0) return { ...b };
    const count = a.count + b.count;
    const delta = b.mean - a.mean;
    return {
      count,
      mean: a.mean + (delta * b.count) / count,
      m2: a.m2 + b.m2 + (delta * delta * a.count * b.count) / count,
      bunched: a.bunched + b.bunched,
    };
  }, emptyHeadwayAccumulator());
}

export type HeadwaySummary = {
  samples: number;
  /** Seconds; null with no samples. */
  mean: number | null;
  /** Population standard deviation (s); null with fewer than 2 samples. */
  standardDeviation: number | null;
  /** SD / mean; null when SD is null or mean is 0. */
  coefficientOfVariation: number | null;
  bunchingCount: number;
  /** bunchingCount / samples; null with no samples. */
  bunchingRate: number | null;
};

export function summarizeHeadways(acc: HeadwayAccumulator): HeadwaySummary {
  const mean = acc.count > 0 ? acc.mean : null;
  const sd = acc.count >= 2 ? Math.sqrt(Math.max(0, acc.m2) / acc.count) : null;
  return {
    samples: acc.count,
    mean,
    standardDeviation: sd,
    coefficientOfVariation: sd !== null && mean !== null && mean > 0 ? sd / mean : null,
    bunchingCount: acc.bunched,
    bunchingRate: acc.count > 0 ? acc.bunched / acc.count : null,
  };
}

export type PerformanceMetrics = {
  time: number;
  passengers: {
    /** Whole pre-generated schedule. */
    scheduled: number;
    /** Appeared at a stop so far. */
    generated: number;
    /** Boarded so far (riding or delivered). */
    boarded: number;
    /** Still waiting at stops (have not boarded). */
    waiting: number;
    onboard: number;
    delivered: number;
    deniedBoardings: number;
  };
  /** Mean wait of passengers who have boarded (s); null before anyone boards. */
  averageBoardingWait: number | null;
  /** Mean time already waited by passengers still at stops (s); null if nobody waits. */
  averageElapsedWaitOfWaiting: number | null;
  /** All stops combined. */
  headway: HeadwaySummary;
  /** Control stop (index 0) only. */
  controlStopHeadway: HeadwaySummary;
  holding: {
    /** Hold decisions made so far. */
    count: number;
    /** Elapsed deliberate holding (s). */
    totalTime: number;
    /** Elapsed passenger-seconds of in-vehicle holding delay. */
    passengerWeightedTime: number;
    /** Full decided hold durations, including time not yet elapsed or beyond the run's end (s). */
    committedTime: number;
    /** Mean decided hold duration (committed ÷ count, s); null with no holds. */
    averageCommittedTime: number | null;
    /** Elapsed time spent queued behind another bus at a stop (not holding, s). */
    queuedTime: number;
  };
  bunchingThreshold: number;
};

export function computeMetrics(state: SimulationState): PerformanceMetrics {
  let waiting = 0;
  let elapsed = 0;
  for (const stop of state.route.stops) {
    for (const p of stop.waitingPassengers) {
      waiting++;
      elapsed += state.currentTime - p.arrivalTime;
    }
  }
  const onboard = state.buses.reduce((sum, bus) => sum + bus.passengers.length, 0);

  return {
    time: state.currentTime,
    passengers: {
      scheduled: state.inputs.passengers.length,
      generated: state.totalPassengersGenerated,
      boarded: state.totalPassengersBoarded,
      waiting,
      onboard,
      delivered: state.totalPassengersDelivered,
      deniedBoardings: state.totalDeniedBoardings,
    },
    averageBoardingWait:
      state.totalPassengersBoarded > 0 ? state.totalWaitingTime / state.totalPassengersBoarded : null,
    averageElapsedWaitOfWaiting: waiting > 0 ? elapsed / waiting : null,
    headway: summarizeHeadways(mergeHeadways(state.headwayStats)),
    controlStopHeadway: summarizeHeadways(state.headwayStats[0] ?? emptyHeadwayAccumulator()),
    holding: {
      count: state.holdCount,
      totalTime: state.totalHoldingTime,
      passengerWeightedTime: state.totalPassengerHoldingTime,
      committedTime: state.totalCommittedHoldingTime,
      averageCommittedTime: state.holdCount > 0 ? state.totalCommittedHoldingTime / state.holdCount : null,
      queuedTime: state.totalQueuedTime,
    },
    bunchingThreshold: bunchingThreshold(state.config, state.route.length),
  };
}

export type MetricDirection = "lower-is-better" | "higher-is-better" | "cost";

export type MetricDifference = {
  baseline: number | null;
  optimized: number | null;
  /** optimized − baseline; null if either is null. */
  difference: number | null;
  /** difference / |baseline|; null if baseline is null or 0. */
  relativeChange: number | null;
  verdict: "better" | "worse" | "same" | "n/a";
};

/** Compares one metric between strategies. "cost" metrics never count as better. */
export function compareMetric(
  baseline: number | null,
  optimized: number | null,
  direction: MetricDirection
): MetricDifference {
  if (baseline === null || optimized === null) {
    return { baseline, optimized, difference: null, relativeChange: null, verdict: "n/a" };
  }
  const difference = optimized - baseline;
  const relativeChange = baseline !== 0 ? difference / Math.abs(baseline) : null;
  let verdict: MetricDifference["verdict"];
  if (difference === 0) verdict = "same";
  else if (direction === "cost") verdict = difference > 0 ? "worse" : "better";
  else if (direction === "lower-is-better") verdict = difference < 0 ? "better" : "worse";
  else verdict = difference > 0 ? "better" : "worse";
  return { baseline, optimized, difference, relativeChange, verdict };
}
