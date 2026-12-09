import { stepSimulation } from '../simulation/engine'
import type { SimulationState } from '../simulation/types'

/**
 * Pure playback helpers for useSimulationPlayback.
 *
 * Playback never moves buses itself: it only decides *how many* times to call
 * the engine's stepSimulation() for a given amount of wall-clock time, keeping
 * the simulation on its fixed time step (ARCHITECTURE.md A4).
 */

/** Longest frame gap honoured; protects against huge catch-up after a background tab. */
export const MAX_FRAME_MS = 250

export type FramePlan = { steps: number; carry: number }

export function planFrame(
  elapsedMs: number,
  speed: number,
  timeStep: number,
  carry: number,
): FramePlan {
  if (!(timeStep > 0) || !(speed > 0)) return { steps: 0, carry: 0 }
  const clampedMs = Math.min(Math.max(elapsedMs, 0), MAX_FRAME_MS)
  const budget = carry + (clampedMs / 1000) * speed
  const steps = Math.floor(budget / timeStep + 1e-9)
  return { steps, carry: Math.max(0, budget - steps * timeStep) }
}

/** Calls stepSimulation up to `steps` times, stopping early once the engine stops advancing. */
export function advanceSteps(state: SimulationState, steps: number): SimulationState {
  let current = state
  for (let i = 0; i < steps; i++) {
    const next = stepSimulation(current)
    if (next === current) break
    current = next
  }
  return current
}

export type PlaybackStatus = 'ready' | 'running' | 'paused' | 'finished'

export function playbackStatus(state: SimulationState, isPlaying: boolean): PlaybackStatus {
  if (state.currentTime >= state.config.duration) return 'finished'
  if (isPlaying) return 'running'
  return state.currentTime === 0 ? 'ready' : 'paused'
}
