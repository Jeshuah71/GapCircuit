# Task: Rename TransitFlow to GapCircuit

- **ID:** T-005
- **Owner:** agent (authorized by the human; branding only)
- **Status:** done
- **Requirements:** none (branding); N-requirements unchanged

## Goal

Rebrand the product as **GapCircuit** before public deployment. Functionality
and experimental results stay unchanged.

## Scope

- In:
  - app header, page title and metadata, favicon and logo;
  - README, `package.json` / `package-lock.json` name, AGENTS.md, STATUS,
    `netlify.toml` comment;
  - E2E heading assertions;
  - evaluation report heading.
- Out:
  - simulation, policy, passenger/traffic generation, scenarios and results;
  - dashboard redesign; new dependencies;
  - Git history, local folder name, GitHub repository name.

## Acceptance criteria

- [x] No visible "TransitFlow" in the production build (`dist/` grep is clean).
- [x] Minimal SVG logo: a circular route with three evenly spaced vehicles.
      Equal spacing stands for equal headways; the orange vehicle is the
      existing highlight colour.
- [x] Historical records keep the original name. The rename is documented in
      README ("Name"), AGENTS.md and STATUS.
- [x] `npm run validate:all` passes: 245 unit tests, 16 E2E tests.
- [x] `npm run evaluate`: `results.csv` is byte-identical. `EVALUATION.md`
      differs only in its heading.
