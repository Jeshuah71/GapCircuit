# Handoff: 2026-12-08 — First visualization + engine tests

- **Author:** Claude Code (Opus 5.5)
- **Task:** T-001 (`engineering/tasks/T-001-visualization-v1.md`)

## What changed

- **UI (replaces Vite template):** `src/App.tsx`, `src/App.css`, `src/index.css`,
  `index.html` (title/description), `public/favicon.svg`. Removed template assets
  (`src/assets/*`, `public/icons.svg`).
- **Data:** `src/data/defaultScenario.ts` — "Meridian Loop", 8,000 m, 8 stops;
  default config (6 buses, 8 m/s, capacity 60, 3 h, 1 s step, seed 42, baseline);
  slider limits; playback speeds.
- **Hooks:** `src/hooks/useSimulationPlayback.ts` (rAF loop, start / pause / step /
  reset / speed / updateConfig) and `src/hooks/playback.ts` (pure: `planFrame`,
  `advanceSteps`, `playbackStatus`).
- **Components:** `RouteMap` (SVG loop, stops, buses), `CityBackdrop` (static
  decoration), `PlaybackControls`, `ParameterPanel`, `FleetPanel`, `PendingPanel`;
  pure helpers `routeGeometry.ts` and `format.ts`.
- **Tests:** `tests/unit/engine.test.ts` (new, 27 tests), `tests/unit/random.test.ts`
  (expanded, 10 tests), `playback.test.ts`, `routeGeometry.test.ts`,
  `frontend.test.ts` (SSR-rendered components via `react-dom/server`, no jsdom),
  `tests/e2e/simulation.spec.ts` (7 tests incl. 390 px mobile viewport).
- `src/simulation/` **not modified.**

## Decisions made

- The hook only calls `initializeSimulation` / `stepSimulation`; it converts
  frame time × speed into a whole number of fixed steps and carries the
  remainder (A4). Frame gaps are clamped to 250 ms.
- Parameter changes re-initialize the run (the engine has no live reconfiguration).
- Route geometry maps metres → a rounded-rectangle loop by arc length; it is
  presentation only.
- Metrics, strategy toggle, and occupancy are shown honestly: placeholders read
  "—" / "Not implemented", and occupancy is `bus.passengers.length` (currently 0).
- No new dependencies. Recharts is still unused (no metrics to chart yet).
- System font stack only (no web-font network requests).

## Validation

| Command | Result |
| --- | --- |
| `npm run validate` | pass — lint, typecheck, 69 unit tests, build |
| `npm run test:e2e` | pass — 8 tests (Chromium) |

## Open issues

- Buses move in discrete steps (1 s × speed). At 1× they visibly jump ~2 px once a
  second; no visual interpolation was added, to keep rendering a pure reflection
  of engine state.
- The seed is displayed but nothing in the engine consumes it yet.
- On phones the in-map stop names are hidden in favour of a numbered list below
  the map; bus id badges in the SVG are small at that size.
- `README.md` is still the Vite template.

## Next step

Human: passenger arrivals + queueing/boarding in `src/simulation/`. Once
`stop.waitingPassengers` and `bus.passengers` are populated, the UI already
displays occupancy; queue badges at stops and Recharts metric charts are the
next agent-assist UI tasks.
