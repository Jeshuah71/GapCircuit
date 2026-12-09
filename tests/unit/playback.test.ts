import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, DEFAULT_ROUTE } from '../../src/data/defaultScenario'
import { MAX_FRAME_MS, advanceSteps, planFrame, playbackStatus } from '../../src/hooks/playback'
import { initializeSimulation, stepSimulation } from '../../src/simulation/engine'

const fresh = (patch = {}) => initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, ...patch })

describe('planFrame', () => {
  it('converts wall time × speed into whole simulation steps', () => {
    expect(planFrame(100, 10, 1, 0)).toEqual({ steps: 1, carry: 0 })
    expect(planFrame(200, 30, 1, 0)).toEqual({ steps: 6, carry: 0 })
  })

  it('carries leftover simulation time into the next frame', () => {
    const first = planFrame(16, 10, 1, 0) // 0.16 s
    expect(first.steps).toBe(0)
    expect(first.carry).toBeCloseTo(0.16, 10)
    const second = planFrame(90, 10, 1, first.carry) // +0.9 s
    expect(second.steps).toBe(1)
    expect(second.carry).toBeCloseTo(0.06, 10)
  })

  it('accumulates exactly the expected steps over many 60 fps frames', () => {
    let carry = 0
    let total = 0
    for (let i = 0; i < 600; i++) {
      const plan = planFrame(1000 / 60, 10, 1, carry)
      total += plan.steps
      carry = plan.carry
    }
    // 10 s of wall time at 10× = 100 simulated seconds.
    expect(total).toBe(100)
  })

  it('clamps long frame gaps', () => {
    expect(planFrame(10_000, 60, 1, 0).steps).toBe((MAX_FRAME_MS / 1000) * 60)
  })

  it('ignores negative elapsed time and invalid speed or time step', () => {
    expect(planFrame(-50, 10, 1, 0).steps).toBe(0)
    expect(planFrame(100, 0, 1, 0)).toEqual({ steps: 0, carry: 0 })
    expect(planFrame(100, 10, 0, 0)).toEqual({ steps: 0, carry: 0 })
  })
})

describe('advanceSteps', () => {
  it('is equivalent to calling stepSimulation n times', () => {
    let manual = fresh()
    for (let i = 0; i < 7; i++) manual = stepSimulation(manual)
    expect(advanceSteps(fresh(), 7)).toEqual(manual)
  })

  it('returns the same state for zero steps', () => {
    const state = fresh()
    expect(advanceSteps(state, 0)).toBe(state)
  })

  it('stops at the simulation duration', () => {
    const state = advanceSteps(fresh({ duration: 5 }), 50)
    expect(state.currentTime).toBe(5)
  })
})

describe('playbackStatus', () => {
  it('reports ready, running, paused, and finished', () => {
    const start = fresh({ duration: 3 })
    const mid = stepSimulation(start)
    const end = advanceSteps(start, 3)
    expect(playbackStatus(start, false)).toBe('ready')
    expect(playbackStatus(start, true)).toBe('running')
    expect(playbackStatus(mid, false)).toBe('paused')
    expect(playbackStatus(end, true)).toBe('finished')
    expect(playbackStatus(end, false)).toBe('finished')
  })
})
