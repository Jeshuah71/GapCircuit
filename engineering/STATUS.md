# Status

> **Rename:** TransitFlow was renamed **GapCircuit** on 2026-12-09 (T-005,
> branding only). Entries below dated before the rename may still use the old
> name.

_Last updated: 2026-12-09_

## Done

- Vite + React + TypeScript app scaffolded.
- Engineering foundation: AGENTS.md, CLAUDE.md, architecture/requirements docs,
  task + handoff templates.
- Strict TypeScript across app, node, and test configs.
- Vitest (Node env) with simulation-boundary guardrail test.
- Playwright (Chromium) smoke test against the production build.
- GitHub Actions CI: lint → typecheck → unit → build → e2e.
- Layer directories: `src/simulation`, `src/components`, `src/hooks`, `src/data`.
- (human) Seeded PRNG, data models, fleet init, bus movement, `initializeSimulation`,
  `stepSimulation` (movement + time, clamped to duration).
- (agent, T-001) First UI: SVG city map, 8-stop 8,000 m loop, animated buses,
  playback hook (start/pause/step/reset/speed), bus count/speed/capacity
  controls, fleet panel, "not implemented" placeholders. Engine + RNG unit tests,
  frontend unit tests, e2e control tests.
- (human) Deterministic passenger demand generation (`passengers.ts`).
- (agent, T-002, authorized) Passenger lifecycle (FIFO boarding, capacity,
  alighting, waiting time), stop servicing with dwell, deterministic traffic,
  shared external inputs, validation, holding integration point; UI shows
  queues, occupancy, statuses, totals, average wait, traffic, events.
- (human) `headwayHolding` (alpha 0.8, cap 0.5·T, control stop 0).
- (agent, T-003, authorized) Headway reference fix with projected departures
  (exact for the shipped policies) and arrival-order stop departures; metrics module; side-by-side
  comparison dashboard with Recharts; evaluation harness (`npm run evaluate`);
  README; netlify.toml.
- (agent, T-004, authorized) Codex release remediation: editable validated
  seed with Apply (F8 met); holding/queueing counted as elapsed (committed
  holding kept as a labelled metric); traffic factors honoured across window
  boundaries within a step. Evaluation regenerated.
- (agent, T-004 continued) FIX-003 follow-up: the exact Codex reproduction
  and a follower-overtaking regression. FIX-004: documentation accuracy.
  FIX-005: native radio groups with keyboard support. FIX-006: custom
  passenger inputs validated (arrival ≥ 0, ordered by time then id). FIX-007:
  Recharts lazy-loaded; charts re-render only on new samples.
- (agent, T-004 FIX-008) Codex re-review: APPROVE WITH CHANGES. A failed
  chart chunk download is now contained by `ChartErrorBoundary`, so only the
  chart panel shows an error and the rest of the dashboard keeps running. The
  prefetch rejection is handled. A production E2E blocks the chunk.
  `validate:all` passes (245 unit, 16 E2E).
- (agent, T-005) Rebrand TransitFlow → GapCircuit: header, title and
  metadata, logo and favicon, package name, README, AGENTS.md, evaluation
  heading. `results.csv` byte-identical; `validate:all` passes (245 unit,
  16 E2E).

## In progress

- _none_

## Next (human-owned unless noted)

1. ~~Seeded PRNG + simulation data models (human).~~ Done.
2. ~~Exogenous inputs: passenger arrivals (human) + traffic (agent, T-002).~~ Done.
3. ~~Traditional-operation engine: movement, dwell, queues.~~ Done (T-002).
4. ~~Headway-based holding strategy (human).~~ Done; stale-reference fix
   (agent, approved, T-003).
5. ~~Metrics.~~ Done (agent, authorized, T-003): `src/simulation/metrics.ts`.
6. ~~Comparison dashboard.~~ Done (T-003): dual synchronized maps, table, charts.
7. Netlify: `netlify.toml` ready; **not deployed**. Next: human reviews, commits,
   connects the repo in Netlify.
8. Optional: shareable seed via URL (F11).

## Known issues / risks

- Buses animate in discrete 1 s steps (no visual interpolation by design).
- Arrival rate is hard-coded (2.5 %/s per stop) in `passengers.ts`.
- Holding reduces bunching but raised average wait for 6 buses × 3 h
  (see engineering/EVALUATION.md); parameters intentionally not tuned.
- Initial JS is 268 kB (84 kB gzip). The lazy chart chunk is 426 kB (120 kB
  gzip). No chunk-size warning. If the chunk fails to load, only the chart
  panel shows an error. There is no retry button. Reset clears the alert but
  does not re-download (`React.lazy` caches the rejection); reload the page
  after connectivity returns.
- Shareable seed URL (F11) is deferred (optional).
- Departure projection is only an estimate for the evaluation-only
  `headwayHoldingV1`. The engine stays correct, because the follower just
  queues again.
- Local development here used Node 26. CI and Netlify use Node 24 (see the
  T-004 handoff for what was verified).
