import { initializeSimulation, stepSimulation } from '../simulation/engine'
import { generateExternalInputs } from '../simulation/inputs'
import { computeMetrics } from '../simulation/metrics'
import type { Route, SimulationConfig, SimulationState } from '../simulation/types'

/**
 * Two simulations run in lockstep: traditional ("baseline") and headway
 * holding ("optimized"). Both are built from ONE ExternalInputs object, the
 * same route, and the same fleet config, so the only difference is the
 * holding policy. Pure helpers; the React hook only schedules them.
 */

/** Simulated seconds between chart samples. */
export const HISTORY_INTERVAL = 60

export type HistoryPoint = {
  /** Simulation time in seconds. */
  time: number
  baselineWait: number | null
  optimizedWait: number | null
  baselineCV: number | null
  optimizedCV: number | null
  baselineWaiting: number
  optimizedWaiting: number
}

export type ComparisonState = {
  baseline: SimulationState
  optimized: SimulationState
  history: HistoryPoint[]
}

export function createComparison(route: Route, config: SimulationConfig): ComparisonState {
  const inputs = generateExternalInputs(route, config)
  return {
    baseline: initializeSimulation(route, { ...config, strategy: 'baseline' }, inputs),
    optimized: initializeSimulation(route, { ...config, strategy: 'optimized' }, inputs),
    history: [],
  }
}

export function samplePoint(baseline: SimulationState, optimized: SimulationState): HistoryPoint {
  const b = computeMetrics(baseline)
  const o = computeMetrics(optimized)
  return {
    time: baseline.currentTime,
    baselineWait: b.averageBoardingWait,
    optimizedWait: o.averageBoardingWait,
    baselineCV: b.headway.coefficientOfVariation,
    optimizedCV: o.headway.coefficientOfVariation,
    baselineWaiting: b.passengers.waiting,
    optimizedWaiting: o.passengers.waiting,
  }
}

/** Advances both simulations by up to `steps` steps, sampling history on HISTORY_INTERVAL boundaries. */
export function advanceComparison(c: ComparisonState, steps: number): ComparisonState {
  let { baseline, optimized } = c
  let history = c.history
  for (let i = 0; i < steps; i++) {
    const nextBaseline = stepSimulation(baseline)
    if (nextBaseline === baseline) break
    const nextOptimized = stepSimulation(optimized)
    const crossed =
      Math.floor(nextBaseline.currentTime / HISTORY_INTERVAL) > Math.floor(baseline.currentTime / HISTORY_INTERVAL) ||
      nextBaseline.currentTime >= nextBaseline.config.duration
    baseline = nextBaseline
    optimized = nextOptimized
    if (crossed) history = [...history, samplePoint(baseline, optimized)]
  }
  return baseline === c.baseline ? c : { baseline, optimized, history }
}
