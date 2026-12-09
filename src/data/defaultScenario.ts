import type { Route, SimulationConfig } from '../simulation/types'

/**
 * Default fictional scenario: the "Meridian Loop" in Meridian City.
 * Plain data only — no simulation logic lives here.
 */

export const DEFAULT_ROUTE: Route = {
  id: 1,
  name: 'Meridian Loop',
  length: 8000,
  stops: [
    { id: 1, name: 'Central Station', position: 400, waitingPassengers: [] },
    { id: 2, name: 'Market Square', position: 1500, waitingPassengers: [] },
    { id: 3, name: 'Harborfront', position: 2600, waitingPassengers: [] },
    { id: 4, name: 'Riverside', position: 3300, waitingPassengers: [] },
    { id: 5, name: 'University', position: 4400, waitingPassengers: [] },
    { id: 6, name: 'Museum District', position: 5500, waitingPassengers: [] },
    { id: 7, name: 'Oak Park', position: 6400, waitingPassengers: [] },
    { id: 8, name: 'Civic Center', position: 7300, waitingPassengers: [] },
  ],
}

export const DEFAULT_CONFIG: SimulationConfig = {
  busCount: 6,
  busCapacity: 60,
  busSpeed: 8, // m/s (28.8 km/h)
  duration: 3 * 60 * 60, // seconds of simulated service
  timeStep: 1, // seconds per stepSimulation call
  seed: 42,
  strategy: 'baseline',
  dwell: {
    deadTime: 4, // seconds lost per serviced stop
    boardingTimePerPassenger: 2.5,
    alightingTimePerPassenger: 1.5,
  },
  traffic: {
    variability: 0.35, // up to 35% speed loss on congested segments
    windowLength: 300, // traffic conditions change every 5 minutes
  },
}

export type ParamLimit = { min: number; max: number; step: number }

export const PARAM_LIMITS = {
  busCount: { min: 1, max: 12, step: 1 },
  busSpeed: { min: 4, max: 20, step: 0.5 },
  busCapacity: { min: 20, max: 120, step: 5 },
  trafficVariability: { min: 0, max: 0.6, step: 0.05 },
} as const satisfies Record<string, ParamLimit>

/** Simulated seconds per real second. */
export const PLAYBACK_SPEEDS = [1, 5, 10, 30, 60] as const
export const DEFAULT_PLAYBACK_SPEED = 10
