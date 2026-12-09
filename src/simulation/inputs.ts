import { generatePassengers } from "./passengers";
import { generateTrafficConditions } from "./traffic";
import type { ExternalInputs, Route, SimulationConfig } from "./types";

/**
 * Generates all exogenous inputs for a run, once, before execution.
 *
 * Strategy is deliberately ignored: running the baseline and the optimized
 * strategy with the same seed and route yields identical inputs, and callers
 * may also pass one ExternalInputs object to both runs directly.
 */
export function generateExternalInputs(
  route: Route,
  config: SimulationConfig
): ExternalInputs {
  return {
    passengers: generatePassengers(route, config),
    traffic: generateTrafficConditions(route, config),
  };
}
