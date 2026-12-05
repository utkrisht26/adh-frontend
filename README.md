# ADH Console

The operator console for [Dataset Harness](https://github.com/utkrisht26/DatasetHarness):
write a job spec, approve the sources discovery finds, watch the run, and read the dataset
report. React + TypeScript + Vite, talking to the backend's `adh serve` API.

See [DESIGN.md](DESIGN.md) for the design system (Assay: vials, the sieve, Geist type, spring motion).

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
  app/Shell.tsx          top bar, health, theme, auth banner
  components/            ui primitives, the rack of vials (Rack.tsx) and the sieve (Sieve.tsx)
  lib/                   API client and generated types, pipeline and format helpers
  surfaces/              one folder per area: runs, datasets, crawl, jobspec, settings
  styles/                tokens, base, ui, shell, surfaces
mock/                    demo API used by dev:mock and the tests
```

## Browser acceptance tests

The backend owns browser tests that drive the built console against its real API through
TestClient, with offline doubles. From the backend checkout:

```sh
ADH_FRONTEND_DIST=../adh-frontend/dist uv run pytest tests/test_spec_builder_browser.py -o addopts='' -q
```

Install Playwright Chromium first. Set `ADH_BROWSER_ARTIFACTS` to keep light and dark
screenshots at 320, 768, 1024 and 1440 pixels.
