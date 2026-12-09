# Task: Passenger lifecycle, stop behaviour, traffic, and holding interface

- **ID:** T-002
- **Owner:** agent (Claude Code), explicitly authorized by human to modify `src/simulation/`
- **Status:** done
- **Requirements:** F2, F3, F5, F6, F9 (partial); N1, N2

## Goal

Turn the movement-only engine into a full traditional-operation simulation
(passenger arrivals, FIFO boarding, capacity, alighting, dwell, traffic) with
identical exogenous inputs for both strategies, show it in the UI, and prepare
a clean integration point for the human's headway-holding algorithm.

## Scope

- In: passenger release from the human's schedule, stop detection incl.
  wrap-around, alight-then-board, dwell, status transitions, deterministic
  traffic, validation, selectors, UI (queues, occupancy, statuses, totals,
  average wait, traffic, events), tests, docs.
- Out: the holding algorithm itself (stubbed, throws), headway/bunching
  metrics, strategy comparison UI.

## Acceptance criteria

- [x] Conservation: generated = waiting + on board + delivered, every step
- [x] No duplicate/lost passengers; delivery only at the passenger's destination
- [x] FIFO boarding, capacity enforced, unload before boarding
- [x] One service per stop visit; correct across route wrap-around
- [x] Traffic pre-generated from an independent seeded stream; no RNG in the step
- [x] External inputs identical across strategies
- [x] Holding contract documented; optimized strategy not enabled
- [x] `npm run validate:all` passes

## Notes

See ARCHITECTURE.md "Simulation model" for event ordering and the holding contract.
