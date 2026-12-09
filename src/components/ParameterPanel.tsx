import { useState } from 'react'
import type { ParamLimit } from '../data/defaultScenario'
import type { ConfigPatch } from '../hooks/useComparisonPlayback'
import { CONTROL_STOP_INDEX, HOLDING_ALPHA, MAX_HOLD_FRACTION, targetHeadway } from '../simulation/holding'
import type { SimulationConfig } from '../simulation/types'
import { formatMeters, metersPerSecondToKmh } from './format'
import { parseSeed } from './seed'

type Props = {
  config: SimulationConfig
  controlStopName: string
  routeLength: number
  stopCount: number
  limits: { busCount: ParamLimit; busSpeed: ParamLimit; busCapacity: ParamLimit; trafficVariability: ParamLimit }
  onChange: (patch: ConfigPatch) => void
}

export function ParameterPanel({ config, controlStopName, routeLength, stopCount, limits, onChange }: Props) {
  const T = targetHeadway(config, routeLength)
  return (
    <section className="card" aria-labelledby="params-heading">
      <div className="card-head">
        <h2 id="params-heading">Parameters</h2>
      </div>
      <p className="hint">Applies to both strategies and restarts the comparison.</p>

      {/* Keyed by the applied seed so the draft resets whenever a seed is applied. */}
      <SeedField key={config.seed} seed={config.seed} onApply={(seed) => onChange({ seed })} />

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
      </dl>
      <p className="hint">
        Dwell: {config.dwell.deadTime} s per stop + {config.dwell.boardingTimePerPassenger} s per boarding +{' '}
        {config.dwell.alightingTimePerPassenger} s per alighting rider. Passenger demand and traffic are
        generated from the seed before each run.
      </p>

      <div className="holding-box" data-testid="holding-parameters">
        <span className="field-label">Headway holding rule</span>
        <p>
          At <strong>{controlStopName}</strong> (stop {CONTROL_STOP_INDEX + 1}), hold a bus until it would leave at
          least {HOLDING_ALPHA} × the scheduled headway after the bus ahead, for at most {MAX_HOLD_FRACTION} × the
          scheduled headway.
        </p>
        <p className="muted">
          Scheduled headway {T.toFixed(0)} s · minimum {(HOLDING_ALPHA * T).toFixed(0)} s · max hold{' '}
          {(MAX_HOLD_FRACTION * T).toFixed(0)} s
        </p>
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

type SeedFieldProps = {
  seed: number
  onApply: (seed: number) => void
}

/**
 * Editable seed. Typing only edits a draft; nothing restarts until the user
 * presses "Apply seed" (or Enter) with a valid seed different from the
 * current one. Both strategies then restart together on the new seed.
 */
function SeedField({ seed, onApply }: SeedFieldProps) {
  const [draft, setDraft] = useState(String(seed))
  const parsed = parseSeed(draft)
  const pending = parsed.ok && parsed.seed !== seed
  const message = !parsed.ok
    ? parsed.error
    : pending
      ? 'Not applied yet. Apply to restart both strategies with this seed.'
      : 'Passenger demand and traffic for both strategies come from this seed.'

  return (
    <form
      className="field seed-field"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (pending) onApply(parsed.seed)
      }}
    >
      <div className="field-row">
        <label className="field-label" htmlFor="seed-input">
          Seed
        </label>
        <span className="field-value">
          current <span data-testid="seed">{seed}</span>
        </span>
      </div>
      <div className="seed-row">
        <input
          id="seed-input"
          className="text-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          value={draft}
          aria-invalid={!parsed.ok}
          aria-describedby="seed-message"
          onChange={(e) => setDraft(e.currentTarget.value)}
        />
        <button type="submit" className="btn" disabled={!pending}>
          Apply seed
        </button>
      </div>
      <p
        id="seed-message"
        className={`seed-message${parsed.ok ? '' : ' seed-error'}`}
        aria-live="polite"
        data-testid="seed-message"
      >
        {message}
      </p>
    </form>
  )
}
