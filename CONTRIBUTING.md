# Contributing to Ramen Profitable

Contributions should respect the non-goals in `README.md`: a client-side game, no backend, no accounts, no global leaderboard, no monetization pressure. Anything that conflicts with them doesn't enter the backlog.

## Prerequisites

- [Bun](https://bun.sh/) 1.4.2
- Google Chrome, only when regenerating the Open Graph image

## Local setup

```bash
bun install
bun run dev
```

## Project layout

| Path | Purpose |
| --- | --- |
| `src/lib/engine.ts` | The pure game engine: modes, actions, events, seeded RNG, grading. All mechanic changes happen here |
| `src/lib/engine.test.ts` | Daily-seed determinism checks and the daily number, seed and mode rules |
| `src/lib/site.ts` | Author, repository and page links |
| `src/components/RamenProfitable.tsx` | The game UI: screens, persistence, run card |
| `src/components/StrategyGuide.tsx` | The strategy guide page (`/iddqd/`) |
| `src/components/Changelog.tsx` | The player-facing changelog page (`/changelog/`) |
| `src/analytics.ts` | Umami loader and the four fixed events |
| `index.html`, `changelog/index.html`, `iddqd/index.html` | The three pages; each is a Vite entry |
| `scripts/ramen-sim.mjs` | Monte Carlo balance harness |
| `README.md`, `TODO.md` | Concept and non-goals, and the living backlog |

## Project scripts

| Command | Purpose |
| --- | --- |
| `bun run build` | Type-check and create a production build |
| `bun run check` | Check formatting, lint rules, unused code, and dependencies |
| `bun run check:fix` | Apply safe Biome formatting and lint fixes |
| `bun run dev` | Start the Vite development server |
| `bun run sim` | Run the Monte Carlo balance harness (`REFACTOR_AT`, `CHURN_DEBT`, `DRAG_DIV` override the tuning) |
| `bun run test` | Run the test suite once |
| `bun run capture:og` | Recreate `public/og-image.png` (1200×630) from the running game |

## Favicons

`public/favicon.svg` is the source. The `.ico`, the PNG icons and `manifest.webmanifest` next to it are generated from it: do not edit them by hand. After changing the SVG, run this from the [`faviconka`](https://github.com/gruz0/faviconka) repo (a sibling of this one) and look at the result:

```bash
bun run faviconka <path to this repo>/public/favicon.svg --base '%BASE_URL%'
```

Without cloning it, the [browser version of Faviconka](https://gruz0.github.io/faviconka/?utm_source=ramen-profitable&utm_medium=contributing) does the same: drop in the SVG, download the files and unpack them into `public/`.

## Before submitting a change

```bash
bun run check
bun run test
bun run build
```

After any mechanic change, follow the discipline in `README.md` (change `engine.ts`, re-run `bun run sim`, recalibrate the grades, update the numbers in the strategy guide, add a changelog entry). To check the production build under its real path, run `bunx vite preview --base /ramen-profitable/`; plain `bun run preview` serves with base `/`, so the built assets 404.

Keep dependencies pinned to exact versions and commit `bun.lock` when dependency resolution changes.

## Deployment

Pull requests targeting `master` run the quality checks in `.github/workflows/ci.yml`. Merges to `master` update the Release Please pull request. Merging it creates a version tag and GitHub release, then builds and deploys that exact release to GitHub Pages at `https://gruz0.github.io/ramen-profitable/`.

Release Please uses Conventional Commit prefixes: `fix:` is a patch, `feat:` a minor, and `!` or a `BREAKING CHANGE:` footer a major release.

This repository needs its own `RELEASE_PLEASE_TOKEN` secret (a token created in the owner's GitHub profile), so that release pull requests trigger CI. The workflow falls back to `GITHUB_TOKEN` without it. A manual run can rebuild and redeploy an existing `vMAJOR.MINOR.PATCH` tag.
