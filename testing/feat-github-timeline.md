# feat/github-timeline: Test Contract

## Functional Behavior

- New page `/timeline` lists life events year by year, oldest first, built from public GitHub data plus the dated career entries in `src/timeline.ts`.
- Events derived from GitHub: joined GitHub, first merged upstream PR, first merged PR to each new owner/org (with every PR to that owner listed), and notable repo launches (featured projects, repos with 2+ stars, first repo).
- Each year shows its public contribution total, merged upstream PR count, and public repos created.
- Only public data: PR search uses `is:public`; repo lists drop private repos and forks. No private Rimo repo names, PRs, or counts appear.
- `npm run timeline:sync` refreshes `src/data/github-timeline.json`. `prebuild` runs it in soft mode: a network failure keeps the committed snapshot and never fails the build.
- `/timeline.md` serves the same timeline as markdown; it is listed in `llms.txt` and `site.json` pages.
- Header nav has a Timeline link; the homepage timeline links to the full page.

## Unit Tests

- `node --test scripts/github-timeline.test.mjs`: event derivation (ordering, first-PR-per-owner, PR grouping, launch filter, year stats, career merge, private/fork filtering in the sync normalizer).

## Integration / Functional Tests

- `npm run timeline:sync` writes a snapshot with no private repos and no `rimo/` PRs.
- `npm run build` exits 0.

## Smoke Tests

- Built `/timeline/` and `/timeline.md` return 200 in `astro preview`; HTML contains every year from 2022 to the current year.

## E2E Tests

- Playwright screenshots of `/timeline` in light and dark themes, desktop and mobile widths.

## Manual / cURL Tests

- `curl /timeline.md` returns markdown with year headings.
