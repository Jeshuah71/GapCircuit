import type { ParamLimit } from '../data/defaultScenario'
import type { ConfigPatch } from '../hooks/useSimulationPlayback'
import type { SimulationConfig } from '../simulation/types'
import { formatMeters, metersPerSecondToKmh } from './format'

type Props = {
  config: SimulationConfig
  routeLength: number
  stopCount: number
  limits: { busCount: ParamLimit; busSpeed: ParamLimit; busCapacity: ParamLimit; trafficVariability: ParamLimit }
  onChange: (patch: ConfigPatch) => void
}

export function ParameterPanel({ config, routeLength, stopCount, limits, onChange }: Props) {
  return (
    <section className="card" aria-labelledby="params-heading">
      <div className="card-head">
        <h2 id="params-heading">Parameters</h2>
      </div>
      <p className="hint">Changing a parameter resets the run.</p>

      <Slider
        id="bus-count"
        label="Buses"
        value={config.busCount}
        display={`${config.busCount}`}
        limit={limits.busCount}
        onChange={(v) => onChange({ busCount: v })}
      />
      <Slider
        id="bus-speed"
        label="Bus speed"
        value={config.busSpeed}
        display={`${config.busSpeed} m/s · ${metersPerSecondToKmh(config.busSpeed).toFixed(1)} km/h`}
        limit={limits.busSpeed}
        onChange={(v) => onChange({ busSpeed: v })}
      />
      <Slider
        id="bus-capacity"
        label="Capacity"
        value={config.busCapacity}
        display={`${config.busCapacity} passengers`}
        limit={limits.busCapacity}
        onChange={(v) => onChange({ busCapacity: v })}
      />
      <Slider
        id="traffic-variability"
        label="Traffic variability"
        value={config.traffic.variability}
        display={`up to ${Math.round(config.traffic.variability * 100)}% slower`}
        limit={limits.trafficVariability}
        onChange={(v) => onChange({ traffic: { ...config.traffic, variability: v } })}
      />

      <dl className="facts">
        <div>
          <dt>Route length</dt>
          <dd data-testid="route-length">{formatMeters(routeLength)}</dd>
        </div>
        <div>
          <dt>Stops</dt>
          <dd>{stopCount}</dd>
        </div>
        <div>
          <dt>Seed</dt>
          <dd data-testid="seed">{config.seed}</dd>
        </div>
      </dl>
      <p className="hint">
        Dwell: {config.dwell.deadTime} s per stop + {config.dwell.boardingTimePerPassenger} s per boarding +{' '}
        {config.dwell.alightingTimePerPassenger} s per alighting rider. Passenger demand and traffic are
        generated from the seed before each run.
      </p>

      <div className="field">
        <span className="field-label" id="strategy-label">
          Strategy
        </span>
        <div className="segmented" role="radiogroup" aria-labelledby="strategy-label">
          <button type="button" role="radio" aria-checked className="segment active">
            Traditional
          </button>
          <button type="button" role="radio" aria-checked={false} className="segment" disabled>
            Headway holding <span className="badge">Not implemented</span>
          </button>
        </div>
      </div>
    </section>
  )
}

type SliderProps = {
  id: string
  label: string
  value: number
  display: string
  limit: ParamLimit
  onChange: (value: number) => void
}

function Slider({ id, label, value, display, limit, onChange }: SliderProps) {
  return (
    <div className="field">
      <div className="field-row">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        <span className="field-value">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={limit.min}
        max={limit.max}
        step={limit.step}
        value={value}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      />
    </div>
  )
}
