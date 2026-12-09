# Handoff: 2026-12-09 — Holding fix, metrics, comparison dashboard, evaluation

- **Author:** Claude Code (Opus 5.5)
- **Task:** T-003 (`engineering/tasks/T-003-holding-fix-metrics-dashboard.md`)

## What changed

**Simulation (authorized)**
- `holding.ts`: context gains `leader` (projected) alongside `previousDeparture`
  (recorded); `headwayReference()`; `headwayHolding` measures from the reference
  (human parameters unchanged, exported as constants); original kept as
  `headwayHoldingV1` for evaluation; outdated comments removed.
- `engine.ts`: stationary phases use absolute `stopEventTime`; buses record
  `stopArrivalTime`; new status `waiting` (queued behind the bus ahead);
  `projectDeparture` (recursive along earlier arrivals); one decision per visit;
  arrival-order departures; policy output validated; headway samples and
  holding/queue totals accumulated in state.
- `types.ts`: bus fields/status, hold event fields (`reference`,
  `referenceBusId`, `headway`, `passengersOnBoard`), `queued` event,
  `HeadwayAccumulator`, new state counters.
- `metrics.ts` (new): waits, headway mean/SD/CV, bunching, holding costs, `compareMetric`.

**UI:** `useComparisonPlayback` + `comparison.ts` (lockstep runs on shared
inputs); `ComparisonMaps`, `ComparisonTable` (+ `comparisonRows.ts`),
`ComparisonCharts` (Recharts), `DetailPanel`; `RouteMap` compact mode;
parameters panel shows the holding rule. Removed `useSimulationPlayback`,
`PassengerStats`, `PendingPanel`.

**Tests:** new `metrics.test.ts`; regression suite for the stale reference in
`lifecycle.test.ts`; `holding.test.ts` extended (leader reference);
frontend tests for the comparison runner/table; e2e rewritten for the dashboard.

**Other:** `scripts/evaluate.eval.ts`, `vitest.eval.config.ts`,
`npm run evaluate`, `engineering/EVALUATION.md`, `engineering/evaluation/results.csv`,
`README.md`, `netlify.toml`, ARCHITECTURE update.

## Decisions made

- Buses leave a stop in arrival order (single berth) **for both strategies**,
  so the comparison remains fair; this changes baseline numbers slightly vs. T-002.
- If the projected leader departure exceeds the capped hold, the follower
  queues ("waiting"); queued time is reported separately from holding time.
- Bunching threshold: headway < 0.25 × scheduled headway.
- Chart colours: dataviz palette slots 1–2, validated (CVD ΔE 24.7).
- No new dependencies.

## Tests whose assumptions changed (and why)

- Two hold-event expectations gained the new fields (exact values asserted).
- e2e: two maps now; positions checked on both; table/chart assertions replace
  the removed passenger-stat tiles and placeholders.

## Validation

| Command | Result |
| --- | --- |
| `npm run validate` | pass (see final report for counts) |
| `npm run test:e2e` | pass |

## Open issues

- Average wait worse for 6 buses × 3 h on average; mixed by seed in 3-hour runs.
- Bundle size warning (Recharts). Consider lazy-loading the charts.
- No seed input or shareable URL yet.

## Next step

Human: review the diff and evaluation, commit, and connect Netlify. Optional
follow-ups: seed control in the UI; experiment with control-stop placement
(a policy change for the human to decide, not a tuning exercise).
