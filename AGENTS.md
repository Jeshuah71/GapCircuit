# AGENTS.md — rules for AI agents working on GapCircuit

GapCircuit (renamed from TransitFlow on 2026-12-09) is a client-side
simulator that shows bus bunching and compares **traditional operation**
against a **headway-based holding** strategy.
Stack: React, TypeScript (strict), Vite, SVG, Recharts, Vitest, Playwright,
GitHub Actions, Netlify.

## Ownership boundary (most important rule)

The human developer personally implements the core of the project. Agents
**must not** write, generate, or "sketch" any of the following unless the human
explicitly authorizes it for a specific task:

- the simulation engine / tick loop
- passenger arrival, queueing, boarding, and alighting
- bus movement and dwell logic
- the holding / headway optimization algorithm
- performance metrics (headway variance, wait time, bunching measures, etc.)
- the seeded random number generator and simulation data models

Agents **may**: configure tooling, write docs, review code, write tests the
human requests, build UI/visualization the human requests, and explain
concepts. When in doubt, ask instead of implementing.

## Architecture rules

- `src/simulation/` is pure TypeScript: no React, DOM, Recharts, `Math.random()`,
  `Date.now()`, or imports from `components/`/`hooks/`.
  Enforced by `tests/unit/architecture.test.ts`.
- Determinism: same seed + same parameters ⇒ identical output.
- Both strategies consume the **same** pre-generated passenger demand and traffic
  conditions. Never let one strategy's run consume randomness the other doesn't.
- Visualization (`components/`) reads simulation state; it never owns it.
- No backend, no paid services, no external APIs, no network calls at runtime.
- Keep dependencies minimal; justify any new one in the handoff.

Details: `engineering/ARCHITECTURE.md`. Requirements: `engineering/REQUIREMENTS.md`.

## Workflow

1. Read `engineering/STATUS.md` before starting.
2. For non-trivial work, create a task file from `engineering/tasks/TEMPLATE.md`.
3. Run `npm run validate` (lint + typecheck + unit tests + build) before finishing.
   Run `npm run test:e2e` when UI behaviour changes.
4. Update `engineering/STATUS.md` and write a handoff from
   `engineering/handoffs/TEMPLATE.md` when you stop.
5. Do not commit or push unless the human asks.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run typecheck` | `tsc -b` across app, node configs, and tests |
| `npm test` | Vitest unit tests (Node environment) |
| `npm run test:e2e` | Playwright against the production build |
| `npm run validate` | lint + typecheck + unit + build (what CI runs first) |
| `npm run validate:all` | `validate` + e2e |
