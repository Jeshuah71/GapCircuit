import type { PassengerSummary } from '../simulation/selectors'
import { formatWait } from './format'

type Props = { summary: PassengerSummary }

/** Live passenger counters from the engine (traditional operation only). */
export function PassengerStats({ summary }: Props) {
  const tiles: Array<{ id: string; label: string; value: string; sub?: string }> = [
    { id: 'generated', label: 'Arrived', value: fmt(summary.generated), sub: `of ${fmt(summary.scheduled)} scheduled` },
    { id: 'waiting', label: 'Waiting', value: fmt(summary.waiting), sub: 'at stops now' },
    { id: 'onboard', label: 'On board', value: fmt(summary.onboard), sub: 'riding now' },
    { id: 'boarded', label: 'Boarded', value: fmt(summary.boarded), sub: 'total' },
    { id: 'delivered', label: 'Delivered', value: fmt(summary.delivered), sub: 'reached destination' },
    {
      id: 'avg-wait',
      label: 'Avg wait',
      value: summary.averageBoardingWait === null ? '—' : formatWait(summary.averageBoardingWait),
      sub: 'of boarded riders',
    },
    { id: 'denied', label: 'Left behind', value: fmt(summary.deniedBoardings), sub: 'bus was full' },
  ]

  return (
    <section className="card" aria-labelledby="passengers-heading">
      <div className="card-head">
        <h2 id="passengers-heading">Passengers</h2>
        <span className="muted">Traditional operation</span>
      </div>
      <dl className="stat-grid">
        {tiles.map((t) => (
          <div key={t.id} className="stat-tile">
            <dt>{t.label}</dt>
            <dd data-testid={`stat-${t.id}`}>{t.value}</dd>
            {t.sub ? <span className="stat-sub">{t.sub}</span> : null}
          </div>
        ))}
      </dl>
    </section>
  )
}

function fmt(n: number): string {
  return n.toLocaleString('en-US')
}
