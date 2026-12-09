# Handoff: 2026-12-09 — Rename TransitFlow → GapCircuit

- **Author:** Claude (Claude Code)
- **Task:** T-005

## What changed

- **App** (`src/App.tsx`):
  - header `<h1>` changed to **GapCircuit**;
  - the subtitle under it reads "Deterministic transit simulation & headway
    optimization";
  - the header pill now carries the tagline "Every second between buses
    matters.";
  - the footer now says "GapCircuit engine".
- **Logo:** new inline header mark, `public/favicon.svg` and `public/logo.svg`
  (used in the README). A ring is the circular route, with three vehicles
  120° apart standing for equal headways. The lead vehicle uses the existing
  orange highlight. Flat colours, no gradients.
- **`index.html`:**
  - new title and description;
  - added `application-name`, `theme-color`, `og:type`, `og:title` and
    `og:description`. No `og:image` or `og:url`, because there is no
    deployed domain yet.
- **Package name:** `package.json` and `package-lock.json` (root entries only)
  are now `gapcircuit`.
- **Docs and config:**
  - README: logo, title, tagline, subtitle, and a new "Name" section
    recording the rename;
  - AGENTS.md: name, plus a "renamed from TransitFlow" note;
  - `netlify.toml`: comment;
  - STATUS and T-005.
- **Evaluation:** the generator heading is now "# GapCircuit — Holding policy
  evaluation" (`scripts/evaluate.eval.ts`), and `EVALUATION.md` was
  regenerated.
- **Tests:** the two E2E `heading 'TransitFlow'` assertions now expect
  `GapCircuit`. No tests were added or removed.
- **Error boundary:** the `console.error` prefix in `ChartErrorBoundary` now
  says GapCircuit.

## Decisions made

- **Palette:** kept as is. The brief says "teal", but the shipped accent is
  blue `#2457d6` with an orange `#f97316` highlight. Changing it would be a
  redesign, so the logo uses the current accent. If teal is wanted, change
  `--accent*` in `src/index.css` plus the hex in `favicon.svg`, `logo.svg` and
  `theme-color`.
- **Kept the old name in:**
  - Git history;
  - `engineering/tasks/T-001-visualization-v1.md`;
  - earlier handoffs that quote old values;
  - the README "Name" section and the AGENTS.md note;
  - the local folder and GitHub repository names (out of scope).
- **CLAUDE.md:** no change; it has no product name.
- **CI:** `.github/workflows/ci.yml` has no product name, so it is unchanged.
- No new dependencies.

## Validation

| Command | Result |
| --- | --- |
| `npm run validate:all` | pass: lint, typecheck, 245/245 unit tests, build (no warning), 16/16 E2E |
| `npm run evaluate` | 120 runs. `results.csv` sha256 `afc603e4…d884`, byte-identical to before. `EVALUATION.md` diff is only line 1 (heading); new sha256 `e0a7c706…dc4d` |
| `dist/` grep for transitflow / transit-flow / transit_flow | no matches |
| Visual check (production preview) | header and favicon render correctly |

## Open issues

- Rename the GitHub repo and the local folder if wanted (manual; not done).
- Set the Netlify site name to `gapcircuit` when connecting the repo.
- Add `og:image` / `og:url` after the domain exists.
- Run Node 24 CI. Deploying is still pending, as before.

## Next step

Human: review the diff, then commit. CI runs on Node 24, then connect Netlify
with the GapCircuit site name.
