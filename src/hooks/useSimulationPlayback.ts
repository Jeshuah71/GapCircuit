import { useCallback, useEffect, useRef, useState } from 'react'
import { initializeSimulation, stepSimulation } from '../simulation/engine'
import type { Route, SimulationConfig, SimulationState } from '../simulation/types'
import { advanceSteps, planFrame, playbackStatus, type PlaybackStatus } from './playback'

export type ConfigPatch = Partial<Pick<SimulationConfig, 'busCount' | 'busSpeed' | 'busCapacity' | 'traffic'>>

export type SimulationPlayback = {
  state: SimulationState
  status: PlaybackStatus
  speed: number
  setSpeed: (speed: number) => void
  start: () => void
  pause: () => void
  step: () => void
  reset: () => void
  /** Applies new parameters and re-initializes the run (the engine has no live reconfiguration). */
  updateConfig: (patch: ConfigPatch) => void
}

/**
 * Owns the animation loop and exposes immutable engine snapshots.
 * All state transitions go through initializeSimulation / stepSimulation.
 */
export function useSimulationPlayback(
  route: Route,
  initialConfig: SimulationConfig,
  initialSpeed: number,
): SimulationPlayback {
  const [state, setState] = useState(() => initializeSimulation(route, initialConfig))
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(initialSpeed)
  const carryRef = useRef(0)

  const status = playbackStatus(state, isPlaying)
  const running = status === 'running'
  const timeStep = state.config.timeStep

  useEffect(() => {
    if (!running) return
    let frameId = 0
    let last: number | null = null
    const onFrame = (now: number) => {
      if (last !== null) {
        const plan = planFrame(now - last, speed, timeStep, carryRef.current)
        carryRef.current = plan.carry
        if (plan.steps > 0) setState((s) => advanceSteps(s, plan.steps))
      }
      last = now
      frameId = requestAnimationFrame(onFrame)
    }
    frameId = requestAnimationFrame(onFrame)
    return () => cancelAnimationFrame(frameId)
  }, [running, speed, timeStep])

  const restart = useCallback(
    (config: SimulationConfig) => {
      carryRef.current = 0
      setIsPlaying(false)
      setState(initializeSimulation(route, config))
    },
    [route],
  )

  const start = useCallback(() => setIsPlaying(true), [])
  const pause = useCallback(() => setIsPlaying(false), [])

  const step = useCallback(() => {
    setIsPlaying(false)
    setState((s) => stepSimulation(s))
  }, [])

  const reset = useCallback(() => restart(state.config), [restart, state.config])

  const updateConfig = useCallback(
    (patch: ConfigPatch) => restart({ ...state.config, ...patch }),
    [restart, state.config],
  )

  return { state, status, speed, setSpeed, start, pause, step, reset, updateConfig }
}
