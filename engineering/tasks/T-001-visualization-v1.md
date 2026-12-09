# Task: First visualization of the simulation engine

- **ID:** T-001
- **Owner:** agent (Claude Code), requested by human
- **Status:** done
- **Requirements:** F1 (rendering), F6 (partial), F8 (partial), F9 (partial), F11 (playback speed)

## Goal

Replace the Vite template with a polished, functional TransitFlow UI that
animates the human-written engine (`initializeSimulation` / `stepSimulation`),
and add tests for the existing engine and RNG.

## Scope

- In: scenario data (8-stop, 8,000 m loop), SVG city map, animated buses,
  playback hook (start / pause / reset / step / speed), parameter panel
  (bus count, speed, capacity), fleet panel, clearly labelled placeholders,
  unit + e2e tests.
- Out: anything in `src/simulation/` (human-owned) — passengers, boarding,
  dwell, traffic, holding strategy, metrics, charts of metrics.

## Acceptance criteria

- [x] UI renders real bus positions/occupancy from `SimulationState` only
- [x] Start, pause, reset, single-step, playback speed, elapsed time
- [x] Bus count / speed / capacity configurable (re-initializes the run)
- [x] Unimplemented features labelled as such; no fabricated numbers
- [x] Responsive desktop + mobile
- [x] Engine + RNG + frontend unit tests; e2e tests for controls
- [x] `npm run validate` passes (RNG range tests depend on human's RNG fix — landed)

## Notes

- `src/simulation/` was not modified.
- Playback runs on fixed simulation steps (A4): wall-clock frame time × speed is
  converted into a whole number of `stepSimulation` calls; the remainder is carried.
