# Status

_Last updated: 2026-12-08_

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

## In progress

- _none_

## Next (human-owned unless noted)

1. ~~Seeded PRNG + simulation data models (human).~~ Done.
2. ~~Exogenous inputs: passenger arrivals (human) + traffic (agent, T-002).~~ Done.
3. ~~Traditional-operation engine: movement, dwell, queues.~~ Done (T-002).
4. **Headway-based holding strategy (human) — next.** Implement
   `headwayHolding(context)` in `src/simulation/holding.ts`, then enable the
   strategy toggle (agent-assist OK for the UI part).
5. Metrics (human).
6. React hooks + SVG route view done; stop queue badges + Recharts charts pending
   engine data (agent-assist OK when requested).
7. Netlify deploy config (agent-assist OK).

## Known issues / risks

- Buses animate in discrete 1 s steps (no visual interpolation by design).
- Arrival rate is hard-coded (2.5 %/s per stop) in `passengers.ts`.
- `strategy: 'optimized'` throws on the first departure decision until holding exists.
- `README.md` is still the Vite template README.
