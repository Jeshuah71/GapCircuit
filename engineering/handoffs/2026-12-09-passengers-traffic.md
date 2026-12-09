# Handoff: 2026-12-09 — Passenger lifecycle, traffic, holding interface

- **Author:** Claude Code (Opus 5.5)
- **Task:** T-002 (`engineering/tasks/T-002-passengers-traffic.md`)

## What changed

**Simulation (authorized):**
- `types.ts` — added `Bus.nextStopIndex`, `Bus.currentStopIndex`,
  `DwellConfig`, `TrafficConfig` (now required in `SimulationConfig`),
  `TrafficConditions`, `ExternalInputs`, `StopDeparture`, events, and state
  fields `totalDeniedBoardings`, `inputs`, `nextArrivalIndex`,
  `lastDepartures`, `recentEvents`.
- `engine.ts` — `initializeBuses` sets the two new bus fields (loop otherwise
  unchanged); `moveBus` unchanged and still performs all movement;
  `initializeSimulation` validates and generates/accepts external inputs;
  `stepSimulation` keeps the human's duration clamp and now runs a
  chronological event loop (stops, dwell, holding hook). New helpers
  `firstStopAtOrAhead`, `forwardDistance`.
- `random.ts` — added `deriveSeed`; `createRandom` unchanged.
- `passengers.ts` — **unchanged** (used as the arrival schedule).
- New: `traffic.ts`, `inputs.ts`, `validation.ts`, `holding.ts`, `selectors.ts`.

**UI:** map traffic halos, stop queue counts, occupancy rings, stopped badges,
legend; new `PassengerStats`, `TrafficPanel`, `EventLog`; fleet shows status
and next/current stop; traffic-variability slider; `PendingPanel` updated.

**Tests:** new `passengers`, `traffic`, `lifecycle` suites (+ helpers);
`engine`, `frontend`, `routeGeometry`, and e2e specs updated/extended.

## Decisions made

- Boarding happens at the instant the bus reaches the stop; wait = that
  instant − arrival time. Riders arriving during dwell/hold wait for the next bus.
- Buses skip stops with no alighting/boarding (dwell 0) but still record a
  departure there, so headways are observable at every stop.
- Traffic factor is sampled at the start of each movement leg (≤ one step or
  one stop-to-stop leg), so a window change mid-leg takes effect at the next leg.
- `totalPassengersGenerated` means "appeared so far" (needed for conservation).
- Optimized strategy policy throws rather than silently matching baseline.
- No new dependencies.

## Tests whose assumptions changed (and why)

- Engine movement tests now pass explicit "no demand, free flow" inputs because
  a step now includes dwell and traffic; expectations kept exact.
- e2e step/speed tests: position after one step is now `speed × segment
  traffic factor` (read from the rendered `data-factor`), not `speed × 1`.
- Frontend: occupancy test now checks real non-zero loads; pending panel has 4
  placeholders (average wait is now live, so it left the placeholder list).

## Validation

| Command | Result |
| --- | --- |
| `npm run validate` | pass — lint, typecheck, 144 unit tests, build |
| `npm run test:e2e` | pass — 12 tests |

## Open issues

- Arrival rate (2.5 %/s per stop) is hard-coded in the human's generator.
- No per-passenger journey log (only aggregate counters + recent events).
- Single departure decision per visit; a policy cannot re-evaluate mid-hold.

## Next step

Human: implement `headwayHolding` in `src/simulation/holding.ts` (see STATUS.md
"Next" for the exercise), then enable the strategy in the UI.
