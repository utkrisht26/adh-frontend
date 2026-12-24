# ADH Console

The operator console for [Dataset Harness](https://github.com/utkrisht26/DatasetHarness):
write a job spec, approve the sources discovery finds, watch the run, and read the dataset
report. React + TypeScript + Vite, talking to the backend's `adh serve` API.

See [DESIGN.md](DESIGN.md) for the design system (Night train: a run is a train, its sources are wagons and its records are crates).

## Development

```sh
npm install
npm run dev        # proxies /api to adh serve on 127.0.0.1:8000 (override with ADH_API_URL)
npm run dev:mock   # no backend needed: serves demo data from mock/fixtures.ts
```

| Script | What it does |
|---|---|
| `npm run build` | Type-checks and builds `dist/`, which `adh serve` serves from `../adh-frontend/dist` |
| `npm test` | Vitest + Testing Library |
| `npm run lint` | Oxlint |
| `npm run typecheck` | `tsc -b` |
| `npm run gen:api` | Regenerates `openapi.json` and `src/lib/api-types.ts` from the backend. Looks for `../DatasetHarness`, or set `ADH_BACKEND_DIR`. Needs `uv`. Don't hand-edit those types. |

CI (`.github/workflows/ci.yml`) runs lint, type check, tests and build on every push to
`main` and every pull request.

## Layout

```
src/
  app/                   the header (Shell.tsx) and the frame every page uses (Page.tsx)
  components/            buttons, fields and notes (ui.tsx); stops, crates and limits (line.tsx)
  scene/                 the drawings: parts (kit.ts), whole scenes (scenes.ts), and React around them (Art.tsx)
  lib/                   API client and generated types, pipeline and format helpers
  surfaces/              one folder per area: runs, datasets, crawl, jobspec, settings
  styles/                tokens, base, ui, site (header, scenes, map), pages, windows (every smaller window)
  assets/fonts/          Barlow, served by the app itself (SIL Open Font License)
mock/                    demo API used by dev:mock and the tests
```

## Browser acceptance tests

The backend owns browser tests that drive the built console against its real API through
TestClient, with offline doubles. From the backend checkout:

```sh
ADH_FRONTEND_DIST=../adh-frontend/dist uv run pytest tests/test_spec_builder_browser.py -o addopts='' -q
```

Those tests look for the wording of the form, so change them together with it. Install Playwright Chromium first. Set `ADH_BROWSER_ARTIFACTS` to keep light and dark
screenshots at 320, 768, 1024 and 1440 pixels.
