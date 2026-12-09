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

## In progress

- _none_

## Next (human-owned unless noted)

1. ~~Seeded PRNG + simulation data models (human).~~ Done.
2. Exogenous input generation: passenger arrivals + traffic perturbations (human).
3. Traditional-operation engine: bus movement, dwell, queues (human).
4. Headway-based holding strategy (human).
5. Metrics (human).
6. React hooks + SVG route view done; stop queue badges + Recharts charts pending
   engine data (agent-assist OK when requested).
7. Netlify deploy config (agent-assist OK).

## Known issues / risks

- Buses animate in discrete 1 s steps (no visual interpolation by design).
- Seed is shown in the UI but not yet consumed by the engine.
- `README.md` is still the Vite template README.
