import { useCallback, useEffect, useRef, useState } from 'react'
import type { Route, SimulationConfig } from '../simulation/types'
import { advanceComparison, createComparison, type ComparisonState } from './comparison'
import { planFrame, playbackStatus, type PlaybackStatus } from './playback'

export type ConfigPatch = Partial<Pick<SimulationConfig, 'busCount' | 'busSpeed' | 'busCapacity' | 'traffic' | 'seed'>>

export type ComparisonPlayback = {
  comparison: ComparisonState
  config: SimulationConfig
  status: PlaybackStatus
  speed: number
  setSpeed: (speed: number) => void
  start: () => void
  pause: () => void
  step: () => void
  reset: () => void
  /**
   * Applies new parameters (including a new seed) to both strategies and
   * restarts them together from t = 0 on freshly generated shared inputs.
   */
  updateConfig: (patch: ConfigPatch) => void
}

/** Owns the animation loop for the synchronized baseline/optimized pair. */
export function useComparisonPlayback(
  route: Route,
  initialConfig: SimulationConfig,
  initialSpeed: number,
): ComparisonPlayback {
  const [config, setConfig] = useState(initialConfig)
  const [comparison, setComparison] = useState(() => createComparison(route, initialConfig))
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(initialSpeed)
  const carryRef = useRef(0)

  const status = playbackStatus(comparison.baseline, isPlaying)
  const running = status === 'running'
  const timeStep = config.timeStep

  useEffect(() => {
    if (!running) return
    let frameId = 0
    let last: number | null = null
    const onFrame = (now: number) => {
      if (last !== null) {
        const plan = planFrame(now - last, speed, timeStep, carryRef.current)
        carryRef.current = plan.carry
        if (plan.steps > 0) setComparison((c) => advanceComparison(c, plan.steps))
      }
      last = now
      frameId = requestAnimationFrame(onFrame)
    }
    frameId = requestAnimationFrame(onFrame)
    return () => cancelAnimationFrame(frameId)
  }, [running, speed, timeStep])

  const restart = useCallback(
    (next: SimulationConfig) => {
      carryRef.current = 0
      setIsPlaying(false)
      setConfig(next)
      setComparison(createComparison(route, next))
    },
    [route],
  )

  const start = useCallback(() => setIsPlaying(true), [])
  const pause = useCallback(() => setIsPlaying(false), [])
  const step = useCallback(() => {
    setIsPlaying(false)
    setComparison((c) => advanceComparison(c, 1))
  }, [])
  const reset = useCallback(() => restart(config), [restart, config])
  const updateConfig = useCallback((patch: ConfigPatch) => restart({ ...config, ...patch }), [restart, config])

  return { comparison, config, status, speed, setSpeed, start, pause, step, reset, updateConfig }
}
