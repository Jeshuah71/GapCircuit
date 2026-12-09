import type { ExternalInputs, Route, SimulationConfig } from "./types";

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isPositiveInteger = (v: number) => Number.isInteger(v) && v > 0;

/** Returns human-readable problems with a route + config; empty when valid. */
export function validateSimulationSetup(route: Route, config: SimulationConfig): string[] {
  const errors: string[] = [];

  if (!isFiniteNumber(route.length) || route.length <= 0) errors.push("route.length must be a positive number");
  if (route.stops.length < 2) errors.push("route must have at least 2 stops");
  if (new Set(route.stops.map((s) => s.id)).size !== route.stops.length) errors.push("stop ids must be unique");
  route.stops.forEach((stop, i) => {
    if (!isFiniteNumber(stop.position) || stop.position < 0 || stop.position >= route.length) {
      errors.push(`stop ${stop.id} position must be within [0, route.length)`);
    }
    if (i > 0 && !(stop.position > route.stops[i - 1].position)) {
      errors.push("stops must be ordered by strictly increasing position");
    }
  });

  if (!isPositiveInteger(config.busCount)) errors.push("busCount must be a positive integer");
  if (!isPositiveInteger(config.busCapacity)) errors.push("busCapacity must be a positive integer");
  if (!isFiniteNumber(config.busSpeed) || config.busSpeed <= 0) errors.push("busSpeed must be a positive number");
  if (!isFiniteNumber(config.duration) || config.duration < 0) errors.push("duration must be a non-negative number");
  if (!isFiniteNumber(config.timeStep) || config.timeStep <= 0) errors.push("timeStep must be a positive number");
  if (!Number.isInteger(config.seed)) errors.push("seed must be an integer");
  if (config.strategy !== "baseline" && config.strategy !== "optimized") errors.push("strategy must be 'baseline' or 'optimized'");

  const { dwell, traffic } = config;
  for (const key of ["deadTime", "boardingTimePerPassenger", "alightingTimePerPassenger"] as const) {
    if (!isFiniteNumber(dwell?.[key]) || dwell[key] < 0) errors.push(`dwell.${key} must be a non-negative number`);
  }
  if (!isFiniteNumber(traffic?.variability) || traffic.variability < 0 || traffic.variability > 0.9) {
    errors.push("traffic.variability must be between 0 and 0.9");
  }
  if (!isFiniteNumber(traffic?.windowLength) || traffic.windowLength <= 0) {
    errors.push("traffic.windowLength must be a positive number");
  }

  return errors;
}

/** Returns problems with externally supplied inputs for this route; empty when valid. */
export function validateExternalInputs(route: Route, inputs: ExternalInputs): string[] {
  const errors: string[] = [];
  const stopIds = new Set(route.stops.map((s) => s.id));
  const seen = new Set<number>();
  let previousArrival = -Infinity;

  for (const p of inputs.passengers) {
    if (seen.has(p.id)) errors.push(`duplicate passenger id ${p.id}`);
    seen.add(p.id);
    if (!stopIds.has(p.originStopId) || !stopIds.has(p.destinationStopId)) {
      errors.push(`passenger ${p.id} references an unknown stop`);
    }
    if (p.originStopId === p.destinationStopId) errors.push(`passenger ${p.id} has the same origin and destination`);
    if (!isFiniteNumber(p.arrivalTime) || p.arrivalTime < previousArrival) {
      errors.push("passengers must be sorted by arrivalTime");
    }
    previousArrival = p.arrivalTime;
    if (errors.length > 20) break;
  }

  const { traffic } = inputs;
  if (traffic.segmentCount !== route.stops.length) errors.push("traffic.segmentCount must equal the number of stops");
  if (!(traffic.windowLength > 0) || traffic.factors.length === 0) errors.push("traffic must have at least one window");
  for (const row of traffic.factors) {
    if (row.length !== traffic.segmentCount || row.some((f) => !(f > 0) || !Number.isFinite(f))) {
      errors.push("traffic factors must be positive finite numbers, one per segment");
      break;
    }
  }
  return errors;
}

export function assertValid(errors: string[], what: string): void {
  if (errors.length > 0) throw new RangeError(`Invalid ${what}: ${errors.join("; ")}`);
}
