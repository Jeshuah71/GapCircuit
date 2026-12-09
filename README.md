<p><img src="public/logo.svg" alt="GapCircuit logo: a circular route with three evenly spaced buses" width="64" height="64" /></p>

# GapCircuit

**Every second between buses matters.**

_Deterministic transit simulation & headway optimization._

A deterministic, in-browser simulator that shows how buses bunch, and tests
whether a headway-based holding rule keeps them apart.

Two copies of the same fictional city run side by side: one with
traditional operation, one with headway-based holding. They share the same
passengers, the same traffic, the same fleet, and the same starting
positions, so any difference comes from the control strategy alone.

React · TypeScript (strict) · Vite · SVG · Recharts · Vitest · Playwright · Netlify

---

## What it shows

- **Bus bunching emerging on its own.** A bus that falls behind finds more
  people waiting, dwells longer, and falls further behind; the bus behind it
  finds fewer people and catches up. Nothing in the code forces buses
  together: the instability comes from passenger demand and traffic alone.
- **A real control strategy.** At a control stop, a bus that is running too
  close to the bus ahead is held until it would leave at least 0.8 × the
  scheduled headway behind it, for at most 0.5 × the scheduled headway.
- **An honest comparison.** Live metrics, differences, and percentage
  changes, including where holding makes things *worse*. Holding time is
  reported as a cost, never as an improvement.

## Features

- Two animated SVG city maps (side by side on desktop, stacked on mobile):
  8 stops on an 8,000 m loop, live queues, bus occupancy rings, stopped/holding
  state, and traffic congestion overlays.
- Start, pause, single-step, reset, and 1×–60× playback of a 3-hour service.
- Adjustable fleet size, bus speed, capacity, and traffic variability, plus an
  editable seed (whole number 0–4,294,967,295, applied with **Apply seed** or
  Enter). Both strategies always restart together on the same inputs.
  Re-applying an earlier seed reproduces its run exactly.
- Comparison table: boarding wait, time already waited by people still at
  stops, passengers waiting/delivered, headway mean/SD/CV, bunching rate,
  holding time, committed holding, passenger-weighted holding, and queueing at
  stops. Holding and queueing are counted as they elapse, so live figures
  match the simulation clock and nothing after the end of the run is counted.
- Recharts time series of average wait, headway variability, and waiting
  passengers for both strategies (loaded on demand, in a separate chunk).
- Keyboard-operable controls: playback speed and strategy switches are native
  radio groups (Tab to enter, arrow keys to change).
- Per-strategy fleet list and stop-activity log.

## How the simulation works

All logic lives in `src/simulation/`, pure TypeScript with no React, DOM,
wall-clock time, or `Math.random()`.

1. **Exogenous inputs are generated once, from the seed.** Passenger arrivals
   (per second, per stop) and traffic speed factors (per 5-minute window, per
   route segment) come from separate seeded random streams. Both strategies
   receive the *same object*.
2. **Fixed-step, event-ordered stepping.** Each 1-second step processes every
   bus event in exact chronological order: arriving at a stop, unloading,
   first-come-first-served boarding up to capacity, dwell, the holding decision,
   queueing behind a bus still at the stop, and departure. Movement is split
   at traffic-window boundaries, so results do not depend on the step size.
3. **Stops.** Several buses can serve the same stop at the same time (there is
   no berth limit). What is enforced is departure order: a bus never leaves a
   stop before a bus that arrived there earlier; if it is ready first, it
   queues until that bus has left.
4. **Holding.** The policy is a pure function. Each stop visit gets exactly
   one committed decision. It measures the headway from the bus directly
   ahead: that bus's recorded departure if it has left, or its projected
   departure if it is still at the stop. To project that departure the engine
   may evaluate the policy for the bus ahead in advance. Those evaluations are
   side-effect free and are not decisions: no hold is counted or applied until
   that bus's own decision. Projection is exact for the shipped policies (no
   holding and the corrected rule) under the model's assumptions (see
   ARCHITECTURE.md).
5. **Metrics** are computed from the state: waits (boarded vs. still
   waiting), headway statistics per stop (Welford), bunching (headway below
   ¼ of the scheduled headway), and holding and queueing costs counted as they
   elapse.

Same seed + same parameters ⇒ identical results, in the browser and in tests.
Details: [`engineering/ARCHITECTURE.md`](engineering/ARCHITECTURE.md).

## Results

`npm run evaluate` runs a fixed grid (5 seeds × 4 fleet configurations ×
1 h and 3 h × 3 policies, all on shared inputs) and writes
[`engineering/EVALUATION.md`](engineering/EVALUATION.md) and a CSV of every run.
The output is byte-for-byte reproducible. The three policies are policy
*functions* (no holding, the original rule, the corrected rule) run on the
**current** engine. "Original" means the original policy function, not an
earlier version of the engine.

Within this grid only (one route, default demand, traffic and dwell, these
fleets, durations, and seeds):

- **Bunching rate** fell in every configuration (−10.8 % to −74 % on
  average), and control-stop headway variability fell in every configuration.
- **Average wait** fell on average in 7 of 8 configurations (−0.6 % to −5.8 %)
  but **rose** for the default 6-bus fleet over 3 hours (+7.1 %). Seed by
  seed the picture is mixed: in three of the 3-hour configurations holding
  had the lower wait in only 1–2 of 5 seeds.
- **Throughput** was essentially unchanged (within ±0.5 % delivered).
- **Cost (corrected rule, elapsed time):** the highest five-seed average was
  2,274 s of deliberate holding per 3-hour run (10 buses) and 25,013
  passenger-seconds of passenger-weighted holding (4 buses). The highest
  *single runs* were 2,499 s (10 buses, 3 h, seed 1) and 38,068
  passenger-seconds (4 buses, 3 h, seed 42).

The rule is intentionally simple (one control stop, fixed parameters). In this
grid it reduced bunching in every configuration but did not eliminate it once
a 3-hour run had broken down. Other routes, demand levels, or parameters were
not tested.

## Project structure

```
src/
  simulation/   engine, passengers, traffic, holding, metrics (pure TS)
  hooks/        playback loop + synchronized comparison runner
  components/   SVG maps, comparison table, charts, panels
  data/         default scenario (route, stops, parameters)
tests/
  unit/         engine, lifecycle, holding, metrics, frontend (Vitest)
  e2e/          Playwright against the production build
scripts/        evaluation harness (npm run evaluate)
engineering/    architecture, requirements, status, tasks, handoffs, evaluation
```

## Getting started

Requires Node.js 22.13+ (22.x), 24.x, or 26+; Node 25 is not supported by
Vitest. CI and Netlify use Node 24. The range is declared in `package.json`
`engines`.

```bash
npm install
npm run dev           # http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm test` | Unit tests (Vitest, Node) |
| `npm run test:e2e` | Playwright tests against the production build |
| `npm run validate` | Lint, type-check, unit tests, build |
| `npm run validate:all` | `validate` + e2e (what CI runs) |
| `npm run evaluate` | Regenerate the policy evaluation |

## Testing

- **Unit (Vitest):** engine invariants checked at every step of full runs:
  passenger conservation (generated = waiting + on board + delivered), no
  duplicates, correct destinations, FIFO queues, capacity, arrival-order
  departures, and exact projected departures. Plus hand-computed scenarios for
  dwell, holding, queueing, wrap-around, and metric definitions.
- **End-to-end (Playwright):** both maps, synchronized stepping, shared
  traffic, parameter changes, seed apply/validation/reproduction, comparison
  table vs. map queues, charts, keyboard operation of the radio groups, and
  the mobile layout.
- **CI (GitHub Actions):** lint → type-check → unit → build → e2e.

## Deployment

`netlify.toml` builds with `npm run build` and publishes `dist/` with
security headers and long-lived caching for hashed assets. The app is fully
static: no backend, no external APIs, no network calls at runtime.

## Limitations

- Fictional single-loop route; no real GTFS data, transfers, or schedules.
- Passengers who arrive while a bus is dwelling or holding wait for the next bus.
- Stops have no berth limit: any number of buses can serve a stop at once, but
  they leave in the order they arrived (no overtaking at stops).
- Custom passenger inputs must be sorted by arrival time, then id, with
  arrival times ≥ 0; anything else is rejected rather than re-sorted.
- The scheduled headway ignores dwell and traffic (free-flow running time).
- Arrival rate (2.5 % per stop per second) is fixed in the passenger generator.

## Name

The project was called **TransitFlow** during development and was renamed
**GapCircuit** on 2026-12-09, before public deployment. The Git history and
older engineering records keep the original name. The local folder and the
GitHub repository may still be named `TransitFlow`.

## Licence

No licence specified yet.
