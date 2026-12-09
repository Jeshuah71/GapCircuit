import { trafficFactorAt } from "./traffic";
import type { SimulationState } from "./types";

/** Read-only summaries of a state. No mutation, no randomness. */

export type PassengerSummary = {
  /** Size of the whole pre-generated schedule for this run. */
  scheduled: number;
  /** Passengers that have appeared at a stop so far. */
  generated: number;
  waiting: number;
  onboard: number;
  boarded: number;
  delivered: number;
  deniedBoardings: number;
  /** Mean wait of passengers who have boarded so far, seconds; null before the first boarding. */
  averageBoardingWait: number | null;
};

export function countWaitingPassengers(state: SimulationState): number {
  return state.route.stops.reduce((sum, stop) => sum + stop.waitingPassengers.length, 0);
}

export function countOnboardPassengers(state: SimulationState): number {
  return state.buses.reduce((sum, bus) => sum + bus.passengers.length, 0);
}

export function passengerSummary(state: SimulationState): PassengerSummary {
  return {
    scheduled: state.inputs.passengers.length,
    generated: state.totalPassengersGenerated,
    waiting: countWaitingPassengers(state),
    onboard: countOnboardPassengers(state),
    boarded: state.totalPassengersBoarded,
    delivered: state.totalPassengersDelivered,
    deniedBoardings: state.totalDeniedBoardings,
    averageBoardingWait:
      state.totalPassengersBoarded > 0 ? state.totalWaitingTime / state.totalPassengersBoarded : null,
  };
}

/** Speed multiplier for each route segment (stop i → stop i+1) at the current time. */
export function currentTrafficFactors(state: SimulationState): number[] {
  const { traffic } = state.inputs;
  return Array.from({ length: traffic.segmentCount }, (_, s) => trafficFactorAt(traffic, state.currentTime, s));
}
