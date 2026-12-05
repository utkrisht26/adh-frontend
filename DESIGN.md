# DESIGN.md: Dataset Harness console

The design contract for this console. `src/styles/tokens.css` implements the tokens here.

## Who uses it and for what

ML and data engineers start dataset runs from a job spec, watch them for hours, and
step in at one point: approving the sources discovery found. Everything else is
observation (what did the run do, where did records go, did the quality gate pass) and
recovery (run again, edit and run again).

## The idea

**Every run travels one pipeline: Discover → Approve → Gather → Build → Ship.**
The pipeline rail (`components/StageRail.tsx`) is the signature element. It appears large
on every run page and as a five-segment mini rail in lists, so a glance tells where a run
is and whether it is waiting on a person.

Two colors carry meaning, everything else is ink on cool slate:

| Role | Light | Dark | Meaning |
|---|---|---|---|
| Cobalt `--accent` | `#2c46d1` | `#7d93ff` | The machine is working, or finished a stage |
| Amber `--human-mark` | `#f2b630` | `#f2b630` | Waiting on a person: review sources, build a dataset |
| Green `--ok-mark` | `#2fa36b` | `#3fb47c` | Succeeded, kept, passed |
| Red `--bad-mark` | `#e0483e` | `#f0645a` | Failed, dropped, a quality check failed |
| Slate `--bg` / `--surface` | `#eef1f4` / `#fff` | `#10151c` / `#161d26` | Canvas and panels |

Amber is reserved. If amber shows, someone needs to act.

## Type

- **Instrument Sans** (variable) for all UI text. Headings 600–650 weight, slight negative tracking.
- **JetBrains Mono** only for machine identifiers: run IDs, URLs, hashes, JSON, YAML.
- Tabular numerals everywhere numbers line up.
- Sentence case. No all-caps labels, no eyebrow labels over headings.

## Rules

1. **Never fake a number.** Cost the provider didn't report is "unknown", never `$0` or an
   estimate. If dataset counts don't reconcile, the attrition bar shows the gap.
2. **One primary action per screen.** It's cobalt. Destructive actions are outlined red.
3. **Panels, not card grids.** Sections are white panels with a 1px line. Cards appear only
   where the card is the thing you act on (a source on the approval gate).
4. **Motion only for live state:** the pulsing dot on active badges and the live trace, the
   build hammer, and the page-viewer drawer opening.
5. **Every status has a text label.** Color is never the only signal.
6. **Keyboard first on the approval gate:** `j`/`k` move, `space` toggles, `a`/`x` include or
   skip, `enter` expands details.

## Screens

| Route | Screen |
|---|---|
| `/runs` | Runs waiting on you first, then counts, then the filterable history with mini rails |
| `/runs/new` | Job spec form (schema-driven from `GET /api/specs/schema`) or YAML, with a sticky action bar |
| `/runs/:id` | Rail, then tabs: Review sources (when waiting) or Overview, Sources, Dataset, Activity, Job spec |
| `/runs/:id/edit` | Job spec form prefilled from a finished run; starts a new run |
| `/datasets` | Gathered runs on the left, dataset report on the right |
| `/crawl`, `/crawl/new`, `/crawl/:id` | Standalone crawler: jobs, new crawl, live keep/drop decisions with page viewer |
| `/usage` | Crawler LLM token usage |
| `/settings` | API key for the server |

The dataset report's centerpiece is the attrition bar: one bar the width of everything
generated, shipped first, then each loss in pipeline order (filters, verifier, jury,
cleaning, dead-lettered).
