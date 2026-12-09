# Status

_Last updated: 2026-12-08_

## Done

- Vite + React + TypeScript app scaffolded (template UI still in place).
- Engineering foundation: AGENTS.md, CLAUDE.md, architecture/requirements docs,
  task + handoff templates.
- Strict TypeScript across app, node, and test configs.
- Vitest (Node env) with simulation-boundary guardrail test.
- Playwright (Chromium) smoke test against the production build.
- GitHub Actions CI: lint → typecheck → unit → build → e2e.
- Layer directories: `src/simulation`, `src/components`, `src/hooks`, `src/data`.

## In progress

- _none_

## Next (human-owned unless noted)

1. Seeded PRNG + simulation data models (human).
2. Exogenous input generation: passenger arrivals + traffic perturbations (human).
3. Traditional-operation engine: bus movement, dwell, queues (human).
4. Headway-based holding strategy (human).
5. Metrics (human).
6. React hooks + SVG route view + Recharts charts (agent-assist OK when requested).
7. Netlify deploy config (agent-assist OK).

## Known issues / risks

- Template demo UI (`src/App.tsx`, `src/App.css`, assets) still present; replace when UI work starts.
- `README.md` is still the Vite template README.
