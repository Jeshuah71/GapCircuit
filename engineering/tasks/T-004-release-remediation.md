# Task: Release remediation (Codex review FIX-001 – FIX-007)

- **ID:** T-004
- **Owner:** agent (authorized by the human for these findings)
- **Status:** done
- **Requirements:** F5, F7, F8, N1, N3, N5, N6

## Goal

Fix the release-blocking findings of the independent Codex review without
changing the human's holding policy (alpha 0.8, cap 0.5 × T, control stop 0).

## Scope

- In: editable seed (F8); elapsed (not committed) holding/queueing accounting;
  traffic factors honoured across window boundaries inside a step; exact
  Codex reproductions; documentation accuracy; keyboard-accessible radio
  groups; custom passenger input validation; lazy-loaded Recharts; tests;
  regenerated evaluation; docs.
  Chart-chunk failure containment (FIX-008).
- Out: chart retry button (optional, deferred), policy tuning, new experimental seeds or fleets, shareable seed URL (F11).

## Acceptance criteria

- [x] FIX-001 Seed input: editable, labelled, validated against 0 … 2^32 − 1,
      clear errors for empty/invalid input, explicit Apply (or Enter), both
      strategies reset together on shared inputs, earlier seeds reproduce exactly.
- [x] FIX-002 Holding, passenger-weighted holding, and queueing count only
      elapsed time; nothing past the cutoff; no double counting; holding and
      queueing distinct; committed holding kept as a separately labelled metric.
- [x] FIX-003 Movement split at traffic-window boundaries; Codex reproduction
      (100 m loop, stops 0/50 m, 10 m/s, 4 s step, 2 s windows) passes;
      trajectory independent of step size.
- [x] FIX-003 follow-up: Codex's exact case (factors 1.0 then 0.5) gives 30 m
      (old engine 40 m). The 20 m in the first report came from the reversed
      factor order (0.5 then 1.0). The two-bus overtaking case is reproduced
      and covered by a regression test.
- [x] FIX-004 Docs: concurrent stop service with enforced departure order;
      five-seed means vs. single-run maxima; regenerated elapsed holding costs;
      the evaluation compares policy functions on the current engine;
      projection accuracy scoped to the shipped policies; one decision vs.
      projection evaluations; Node requirement; stale STATUS entries;
      effectiveness claims limited to the grid.
- [x] FIX-005 Native radio groups (`SegmentedRadio`) for playback speed and the
      strategy detail switch; keyboard unit and E2E tests.
- [x] FIX-006 Arrival times must be ≥ 0 and ordered by time, then id; inputs
      are validated read-only; FIFO boarding by id is tested.
- [x] FIX-007 Recharts in a lazy chunk; memoised chart shell; no warning, and
      the warning threshold is unchanged.
- [x] FIX-008 (Codex re-review): a failed chart chunk download is contained by
      a chart-scoped error boundary with a specific `role="alert"` message; the
      prefetch rejection is handled; maps, metrics, configuration and playback
      keep working; lazy loading and memoisation preserved. Production E2E
      regression blocks the chunk and verifies all of the above.
- [x] `npm run validate:all` passes; `npm run evaluate` is byte-for-byte
      reproducible across two runs.
- [x] Unit + E2E regression tests; `npm run validate` and `npm run test:e2e` pass.

## Notes

The first copy of the review was truncated mid-FIX-003. The human supplied
the remaining findings (FIX-003 follow-up through FIX-007) in a second prompt,
and all of them are addressed.

A Codex re-review (APPROVE WITH CHANGES) verified FIX-001 – FIX-007. Its one
remaining blocker, a failed chart chunk download, is FIX-008.
