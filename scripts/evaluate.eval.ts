/**
 * Deterministic evaluation: baseline vs. original holding (v1) vs. corrected holding.
 *
 * Grid fixed in advance (not chosen after seeing results):
 *   seeds 1, 7, 42, 99, 2024 × 4 fleet configurations × 2 durations × 3 policies.
 * All three policies in a cell share one ExternalInputs object (same riders, same traffic).
 * "v1" and "corrected" are two policy FUNCTIONS run on the CURRENT engine; this
 * does not reproduce results from earlier engine versions.
 * Writes engineering/evaluation/results.csv and engineering/EVALUATION.md.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { it } from 'vitest'
import { DEFAULT_CONFIG, DEFAULT_ROUTE } from '../src/data/defaultScenario'
import { initializeSimulation, stepSimulation } from '../src/simulation/engine'
import { headwayHolding, headwayHoldingV1, noHolding, type HoldingPolicy } from '../src/simulation/holding'
import { generateExternalInputs } from '../src/simulation/inputs'
import { computeMetrics } from '../src/simulation/metrics'
import type { SimulationConfig, SimulationState } from '../src/simulation/types'

const SEEDS = [1, 7, 42, 99, 2024]
const FLEETS = [
  { name: '4 buses × 60', busCount: 4, busCapacity: 60 },
  { name: '6 buses × 60 (default)', busCount: 6, busCapacity: 60 },
  { name: '8 buses × 40', busCount: 8, busCapacity: 40 },
  { name: '10 buses × 60', busCount: 10, busCapacity: 60 },
]
const DURATIONS = [3600, 10800]
const POLICIES: Array<{ name: string; policy: HoldingPolicy }> = [
  { name: 'baseline', policy: noHolding },
  { name: 'holding v1 (original)', policy: headwayHoldingV1 },
  { name: 'holding (corrected)', policy: headwayHolding },
]

type Row = {
  fleet: string
  duration: number
  seed: number
  policy: string
  generated: number
  delivered: number
  waitingAtEnd: number
  onboardAtEnd: number
  avgBoardingWait: number
  avgElapsedWaitOfWaiting: number
  combinedAvgWait: number
  headwayCV: number
  controlStopCV: number
  bunchingRate: number
  holdCount: number
  holdingTime: number
  committedHoldingTime: number
  passengerHoldingTime: number
  queuedTime: number
  busesHoldingAtEnd: number
  busesQueuedAtEnd: number
}

function run(config: SimulationConfig, inputs: SimulationState['inputs'], policy: HoldingPolicy): SimulationState {
  let s = initializeSimulation(DEFAULT_ROUTE, config, inputs)
  for (;;) {
    const next = stepSimulation(s, policy)
    if (next === s) return s
    s = next
  }
}

function toRow(fleet: string, duration: number, seed: number, policy: string, s: SimulationState): Row {
  const m = computeMetrics(s)
  const elapsedTotal = (m.averageElapsedWaitOfWaiting ?? 0) * m.passengers.waiting
  return {
    fleet,
    duration,
    seed,
    policy,
    generated: m.passengers.generated,
    delivered: m.passengers.delivered,
    waitingAtEnd: m.passengers.waiting,
    onboardAtEnd: m.passengers.onboard,
    avgBoardingWait: m.averageBoardingWait ?? NaN,
    avgElapsedWaitOfWaiting: m.averageElapsedWaitOfWaiting ?? 0,
    // Waiting time of everyone who appeared, including those still waiting (no survivorship bias).
    combinedAvgWait: (s.totalWaitingTime + elapsedTotal) / Math.max(1, m.passengers.generated),
    headwayCV: m.headway.coefficientOfVariation ?? NaN,
    controlStopCV: m.controlStopHeadway.coefficientOfVariation ?? NaN,
    bunchingRate: m.headway.bunchingRate ?? NaN,
    holdCount: m.holding.count,
    holdingTime: m.holding.totalTime,
    committedHoldingTime: m.holding.committedTime,
    passengerHoldingTime: m.holding.passengerWeightedTime,
    queuedTime: m.holding.queuedTime,
    busesHoldingAtEnd: s.buses.filter((b) => b.status === 'holding' && b.remainingStopTime > 0).length,
    busesQueuedAtEnd: s.buses.filter((b) => b.status === 'waiting' && b.remainingStopTime > 0).length,
  }
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const fmt = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '—')
const pct = (a: number, b: number) => (a !== 0 ? `${(((b - a) / Math.abs(a)) * 100).toFixed(1)}%` : '—')

it('evaluates holding policies', () => {
  const rows: Row[] = []
  for (const fleet of FLEETS) {
    for (const duration of DURATIONS) {
      for (const seed of SEEDS) {
        const config: SimulationConfig = { ...DEFAULT_CONFIG, ...fleet, duration, seed, strategy: 'baseline' }
        const inputs = generateExternalInputs(DEFAULT_ROUTE, config)
        for (const p of POLICIES) {
          rows.push(toRow(fleet.name, duration, seed, p.name, run(config, inputs, p.policy)))
        }
      }
    }
  }

  const keys = Object.keys(rows[0]) as Array<keyof Row>
  writeFileSync(
    join(process.cwd(), 'engineering/evaluation/results.csv'),
    [keys.join(','), ...rows.map((r) => keys.map((k) => (typeof r[k] === 'number' ? +(r[k] as number).toFixed(4) : `"${r[k]}"`)).join(','))].join('\n') + '\n',
  )

  const metricsTable: Array<{ key: keyof Row; label: string; digits: number; better: 'lower' | 'higher' | 'cost' }> = [
    { key: 'delivered', label: 'Delivered', digits: 0, better: 'higher' },
    { key: 'waitingAtEnd', label: 'Waiting at end (unserved)', digits: 1, better: 'lower' },
    { key: 'avgBoardingWait', label: 'Avg boarding wait (s)', digits: 1, better: 'lower' },
    { key: 'combinedAvgWait', label: 'Combined avg wait incl. still waiting (s)', digits: 1, better: 'lower' },
    { key: 'headwayCV', label: 'Headway CV, all stops', digits: 3, better: 'lower' },
    { key: 'controlStopCV', label: 'Headway CV, control stop', digits: 3, better: 'lower' },
    { key: 'bunchingRate', label: 'Bunching rate', digits: 3, better: 'lower' },
    { key: 'holdingTime', label: 'Holding, elapsed (s)', digits: 0, better: 'cost' },
    { key: 'committedHoldingTime', label: 'Holding, committed incl. past end of run (s)', digits: 0, better: 'cost' },
    { key: 'passengerHoldingTime', label: 'Passenger-weighted holding, elapsed (pax·s)', digits: 0, better: 'cost' },
    { key: 'queuedTime', label: 'Queued behind bus at stop, elapsed (s)', digits: 0, better: 'cost' },
  ]

  const lines: string[] = []
  lines.push('# GapCircuit — Holding policy evaluation', '')
  lines.push('_Generated by `npm run evaluate` (scripts/evaluate.eval.ts). Do not edit by hand._', '')
  lines.push('- Route: default 8,000 m loop, 8 stops, 8 m/s, traffic variability 0.35, dwell 4 s + 2.5 s/boarding + 1.5 s/alighting.')
  lines.push(`- Seeds: ${SEEDS.join(', ')} (fixed in advance). Durations: 1 h and 3 h.`)
  lines.push('- Policies share one set of external inputs per (fleet, duration, seed): identical riders and traffic.')
  lines.push('- Policy parameters as chosen by the human developer: alpha 0.8, cap 0.5 × T, control stop 0. Not tuned.')
  lines.push('- What is compared: three policy functions (no holding, `headwayHoldingV1`, `headwayHolding`) all run on the **current** engine. "Holding v1 (original)" is the original policy function, not the original engine; these numbers do not reproduce any earlier engine version.')
  lines.push('- Departure projection is exact for no holding and the corrected policy. For v1 it is an estimate (v1 reads the recorded departure, which can change before the decision); when it is early the follower simply queues again (see ARCHITECTURE.md).')
  lines.push('- Values are means over the 5 seeds unless marked as single-run maxima. "Wins" count seeds where corrected holding beats baseline (ties not counted).')
  lines.push('- Findings apply only to this grid (one route, these 4 fleets, 2 durations, 5 seeds, default demand, traffic, and dwell); they are not general claims about holding.')
  lines.push('- Holding and queueing are counted as they elapse; time after the end of the run is excluded. "Committed" holding adds the unexpired part of holds still in progress at the end.')
  lines.push(
    `- Runs ending with a bus still holding: ${rows.filter((r) => r.busesHoldingAtEnd > 0).length} of ${rows.length}; still queued: ${rows.filter((r) => r.busesQueuedAtEnd > 0).length} of ${rows.length}.`,
    '',
  )

  // Overall win/loss summary.
  lines.push('## Corrected holding vs. baseline: seeds won, per configuration', '')
  lines.push(`| Configuration | ${metricsTable.filter((m) => m.better !== 'cost').map((m) => m.label).join(' | ')} |`)
  lines.push(`| --- | ${metricsTable.filter((m) => m.better !== 'cost').map(() => '---').join(' | ')} |`)
  for (const fleet of FLEETS) {
    for (const duration of DURATIONS) {
      const cells = metricsTable
        .filter((m) => m.better !== 'cost')
        .map((m) => {
          let wins = 0
          for (const seed of SEEDS) {
            const pick = (policy: string) => rows.find((r) => r.fleet === fleet.name && r.duration === duration && r.seed === seed && r.policy === policy)![m.key] as number
            const b = pick('baseline')
            const c = pick('holding (corrected)')
            if ((m.better === 'lower' && c < b) || (m.better === 'higher' && c > b)) wins++
          }
          return `${wins}/${SEEDS.length}`
        })
      lines.push(`| ${fleet.name}, ${duration / 3600} h | ${cells.join(' | ')} |`)
    }
  }
  lines.push('')

  // Holding cost: five-seed means vs. single-run maxima (corrected policy).
  lines.push('## Holding cost of the corrected policy: five-seed mean vs. single-run maximum', '')
  lines.push('| Configuration | Holding, elapsed (s): mean | max (seed) | Passenger-weighted holding (pax·s): mean | max (seed) |')
  lines.push('| --- | ---: | ---: | ---: | ---: |')
  for (const fleet of FLEETS) {
    for (const duration of DURATIONS) {
      const runs = rows.filter((r) => r.fleet === fleet.name && r.duration === duration && r.policy === 'holding (corrected)')
      const top = (key: keyof Row) => runs.reduce((a, b) => ((b[key] as number) > (a[key] as number) ? b : a))
      const h = top('holdingTime')
      const p = top('passengerHoldingTime')
      lines.push(
        `| ${fleet.name}, ${duration / 3600} h | ${fmt(mean(runs.map((r) => r.holdingTime)), 0)} | ${fmt(h.holdingTime, 0)} (${h.seed}) | ${fmt(mean(runs.map((r) => r.passengerHoldingTime)), 0)} | ${fmt(p.passengerHoldingTime, 0)} (${p.seed}) |`,
      )
    }
  }
  lines.push('')

  for (const fleet of FLEETS) {
    for (const duration of DURATIONS) {
      lines.push(`## ${fleet.name}, ${duration / 3600} h`, '')
      lines.push('| Metric | Baseline | Holding v1 (original) | Holding (corrected) | Corrected vs. baseline | Corrected vs. v1 |')
      lines.push('| --- | ---: | ---: | ---: | ---: | ---: |')
      const cell = rows.filter((r) => r.fleet === fleet.name && r.duration === duration)
      for (const m of metricsTable) {
        const avg = (policy: string) => mean(cell.filter((r) => r.policy === policy).map((r) => r[m.key] as number))
        const b = avg('baseline')
        const v1 = avg('holding v1 (original)')
        const c = avg('holding (corrected)')
        lines.push(`| ${m.label} | ${fmt(b, m.digits)} | ${fmt(v1, m.digits)} | ${fmt(c, m.digits)} | ${pct(b, c)} | ${pct(v1, c)} |`)
      }
      lines.push('')
    }
  }

  writeFileSync(join(process.cwd(), 'engineering/EVALUATION.md'), lines.join('\n'))
  process.stdout.write(lines.join('\n') + '\n')
})
