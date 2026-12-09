import { compareMetric, type MetricDifference, type MetricDirection, type PerformanceMetrics } from '../simulation/metrics'
import { formatWait } from './format'

export type ComparisonRow = {
  id: string
  label: string
  hint?: string
  /** null → informational only, no verdict. */
  direction: MetricDirection | null
  diff: MetricDifference
  format: (v: number) => string
}

const count = (v: number) => Math.round(v).toLocaleString('en-US')
const percent = (v: number) => `${(v * 100).toFixed(1)}%`
const seconds = (v: number) => `${Math.round(v).toLocaleString('en-US')} s`
const ratio = (v: number) => v.toFixed(3)

/** Rows of the comparison table, from the metrics module. Pure. */
export function comparisonRows(b: PerformanceMetrics, o: PerformanceMetrics): ComparisonRow[] {
  const row = (
    id: string,
    label: string,
    bv: number | null,
    ov: number | null,
    direction: MetricDirection | null,
    format: (v: number) => string,
    hint?: string,
  ): ComparisonRow => ({ id, label, hint, direction, format, diff: compareMetric(bv, ov, direction ?? 'lower-is-better') })

  return [
    row('avg-wait', 'Avg boarding wait', b.averageBoardingWait, o.averageBoardingWait, 'lower-is-better', formatWait, 'Passengers who have boarded'),
    row('elapsed-wait', 'Avg time waited so far', b.averageElapsedWaitOfWaiting, o.averageElapsedWaitOfWaiting, 'lower-is-better', formatWait, 'Passengers still at stops'),
    row('waiting', 'Passengers waiting', b.passengers.waiting, o.passengers.waiting, 'lower-is-better', count, 'Not yet boarded'),
    row('delivered', 'Passengers delivered', b.passengers.delivered, o.passengers.delivered, 'higher-is-better', count),
    row('onboard', 'Passengers on board', b.passengers.onboard, o.passengers.onboard, null, count),
    row('headway-mean', 'Mean headway', b.headway.mean, o.headway.mean, null, seconds, 'All stops'),
    row('headway-sd', 'Headway std. deviation', b.headway.standardDeviation, o.headway.standardDeviation, 'lower-is-better', seconds),
    row('headway-cv', 'Headway variability (CV)', b.headway.coefficientOfVariation, o.headway.coefficientOfVariation, 'lower-is-better', ratio, 'SD ÷ mean'),
    row('bunching', 'Bunching rate', b.headway.bunchingRate, o.headway.bunchingRate, 'lower-is-better', percent, `Headway < ${Math.round(b.bunchingThreshold)} s`),
    row('holding', 'Total holding time', b.holding.totalTime, o.holding.totalTime, 'cost', seconds, 'Deliberate delay elapsed so far'),
    row('committed-holding', 'Committed holding', b.holding.committedTime, o.holding.committedTime, null, seconds, 'Decided hold durations, incl. time not yet elapsed'),
    row('pax-holding', 'Passenger-weighted holding', b.holding.passengerWeightedTime, o.holding.passengerWeightedTime, 'cost', (v) => `${count(v)} pax·s`, 'Riders on board × elapsed hold'),
    row('queued', 'Queued behind bus at stop', b.holding.queuedTime, o.holding.queuedTime, 'lower-is-better', seconds, 'Elapsed; not holding'),
  ]
}
