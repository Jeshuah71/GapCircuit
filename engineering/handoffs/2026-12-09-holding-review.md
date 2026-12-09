# Handoff: 2026-12-09 — Review and tests for headwayHolding

- **Author:** Claude Code (Opus 5.5)
- **Task:** Review human-written `headwayHolding` and verify optimized operation

## What changed

- `tests/unit/holding.test.ts` (new, 10 tests): non-control stops, no previous
  departure, early/on-time/late buses, threshold boundary, cap, scaling with T,
  range + monotonicity sweep, purity, strategy selection.
- `tests/unit/lifecycle.test.ts`: replaced the obsolete "optimized is
  unimplemented" test with 6 engine-level tests (hand-computed hold and
  departure times, partial hold, no hold when spaced, control-stop-only holds
  within cap on the full run, same inputs as baseline, determinism) and added
  two optimized scenarios to the full-run invariant suite.
- `src/simulation/holding.ts`: **not modified by the agent.**

## Findings

1. **Stale headway reference (medium; needs human decision).** When the bus
   ahead is still dwelling or holding at the control stop, the follower's
   `previousDeparture` is the bus before that, so the follower underestimates
   its hold. Default run, t≈5196: bus 1 holds 60.1 s and leaves 25 s behind
   bus 2; measured against bus 2 it would hold the 83.3 s cap (48 s gap).
   No overtaking occurs. Fix requires a context addition (engine, agent) plus
   an algorithm change (human), e.g. pass the leader's expected departure and
   use `max(previousDeparture.time, leaderDeparture)`.
2. **Stale documentation (low).** JSDoc above `headwayHolding` still says it is
   intentionally not implemented and throws; file header says "next task".
3. **Tuning note.** `targetHeadway` uses free-flow running time (166.7 s) while
   the observed mean headway at the control stop is ~214 s (baseline), so the
   0.8 × T threshold (133 s) only catches severe bunching.

## Observed effect (default scenario, same inputs, test-local measurement)

| | Baseline | Optimized |
| --- | --- | --- |
| Headway CV at control stop | 1.57 | 1.21 |
| Headways < 30 s at control stop | 24 | 10 |
| Avg boarding wait | 368 s | 304 s |
| Delivered in 3 h | 1,875 | 1,851 |
| Holds (avg / max) | — | 29 (65 s / 83 s) |

Not a metrics module; figures come from a one-off probe and are not shown in the UI.

## Validation

| Command | Result |
| --- | --- |
| `npm run validate` | pass — 161 unit tests |
| `npm run test:e2e` | pass — 12 tests |

## Next step

Human: decide on finding 1 (and fix the JSDoc). Agent (when asked): enable the
strategy toggle; side-by-side comparison should wait for the metrics module.
