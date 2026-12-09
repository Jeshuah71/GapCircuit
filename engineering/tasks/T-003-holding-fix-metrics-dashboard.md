# Task: Holding reference fix, metrics, comparison dashboard, evaluation

- **ID:** T-003
- **Owner:** agent (Claude Code); explicitly authorized by human to modify the
  holding context, engine, `headwayHolding`, and implement metrics
- **Status:** done
- **Requirements:** F4, F5, F7, F10, F11 (partial); N1–N6

## Goal

Fix the stale headway reference, implement the metrics module, compare
traditional vs. holding side by side on identical inputs, evaluate honestly,
and prepare for deployment.

## Acceptance criteria

- [x] Headway measured from the bus ahead (recorded or exactly projected)
- [x] Human parameters preserved (alpha 0.8, cap 0.5·T, stop 0); outputs bounded
- [x] One decision per visit; no overtaking at stops; acyclic projections
- [x] Regression tests reproduce the defect with the original policy
- [x] Metrics with null-safe empty samples; boarded vs. waiting separated
- [x] Synchronized dual maps, comparison table, Recharts charts; mobile stacked
- [x] Evaluation over fixed seeds/fleets/durations incl. unfavourable results
- [x] README, ARCHITECTURE, STATUS, handoff, netlify.toml
- [x] `npm run validate:all` passes

## Notes

Stop order (single berth) applies to both strategies so the comparison stays fair.
