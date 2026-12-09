import { useState } from 'react'
import type { SimulationState } from '../simulation/types'
import { EventLog } from './EventLog'
import { FleetPanel } from './FleetPanel'
import { SegmentedRadio, type SegmentOption } from './SegmentedRadio'

type Strategy = 'baseline' | 'optimized'

const STRATEGY_OPTIONS: SegmentOption<Strategy>[] = (['baseline', 'optimized'] as const).map((s) => ({
  value: s,
  label: (
    <>
      <span className={`strategy-dot strategy-${s}`} aria-hidden="true" />
      {s === 'baseline' ? 'Traditional' : 'Holding'}
    </>
  ),
}))

type Props = { baseline: SimulationState; optimized: SimulationState }

/** Fleet and recent activity for one strategy at a time. */
export function DetailPanel({ baseline, optimized }: Props) {
  const [which, setWhich] = useState<Strategy>('optimized')
  const state = which === 'baseline' ? baseline : optimized
  return (
    <section className="card" aria-labelledby="detail-heading">
      <div className="card-head">
        <h2 id="detail-heading">Fleet &amp; stop activity</h2>
        <SegmentedRadio
          name="detail-strategy"
          label="Strategy details"
          className="compact-seg"
          options={STRATEGY_OPTIONS}
          value={which}
          onChange={setWhich}
        />
      </div>
      <div className="detail-grid" data-testid="detail-panel" data-strategy={which}>
        <FleetPanel buses={state.buses} stops={state.route.stops} />
        <EventLog events={state.recentEvents} stops={state.route.stops} />
      </div>
    </section>
  )
}
