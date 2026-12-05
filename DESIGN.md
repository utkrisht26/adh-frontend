# DESIGN.md: Dataset Harness console

The design contract for this console. The direction is called **Assay**. `src/styles/tokens.css`
implements the tokens here. The screens were designed first on a design canvas, then built to match.

## Who uses it and for what

ML and data engineers start dataset runs from a job spec, watch them for hours, and
step in at one point: approving the sources discovery found. Everything else is
observation (what did the run do, where did records go, did the quality gate pass) and
recovery (run again, edit and run again).

## The idea

A run is an assay: material goes in, passes through a series of tests, and what survives
is measured. The console borrows that lab vocabulary instead of a generic dashboard.

- **The rack of vials** (`components/Rack.tsx`). Every run travels Discover → Approve → Gather →
  Build → Ship. Each stage is a vial that fills when the stage completes and ripples while it
  works. It appears large on the run page, small on the cards in "In the lab", and tiny in lists.
- **The live vial**. While a run is working, its overview opens with that stage drawn large,
  bubbling, next to the one number that matters right now (pages gathered, tokens used).
- **The sieve** (`components/Sieve.tsx`). The dataset report shows records falling through one
  mesh per pipeline check. Records a mesh catches drift out to its bin; the rest land as shipped.
  Bins are real counts from the build summary.
- **Vial gauges** for budgets: each ceiling is a small vial that turns ochre near the top and
  rose when it is exceeded.
- **The keep or drop flow** on a crawl: pages cross a relevance gate and rise (kept) or sink
  (dropped), following the real ratio of recent decisions.

## Colour

Three reagents carry meaning. Everything else is ink on a cool, faintly tinted white.

| Role | Light | Dark | Meaning |
|---|---|---|---|
| Reagent `--reagent` | `#14b8c9` (ink `#0a7c8c`) | `#14b8c9` (ink `#4fd8e6`) | The machine at work, done, kept, passed |
| Ochre `--ochre` | `#f0a81e` (ink `#8f5b00`) | `#f0a81e` (ink `#f7bc45`) | Waiting on a person: review sources, build a dataset |
| Stain `--stain` | `#e8467c` (ink `#b0244f`) | `#e8467c` (ink `#ff7ea6`) | Caught, dropped, failed, a quality check failed |
| Ink `--ink` | `#0e1b19` | `#e7f0ee` | Text and the primary button |
| Canvas `--bg` / `--surface` | `#f3f6f5` / `#fff` | `#0a1211` / `#111b1a` | Background (with two soft glows) and cards |

Liquids use a top-to-bottom gradient of each reagent (`--grad-reagent` and friends). Ochre is
reserved: if ochre shows, someone needs to act.

## Type

- **Geist** (variable) for all UI text. Display titles 600 weight with tight tracking (-0.055em),
  headings 600 with -0.02em to -0.04em.
- **Geist Mono** only for machine identifiers: run IDs, URLs, hashes, JSON, YAML, event times.
- Tabular numerals everywhere numbers line up. Big numbers use the reagent gradient.
- Sentence case. No all-caps labels, no eyebrow labels over headings.

## Motion

One easing for everything: a spring, `cubic-bezier(0.22, 1, 0.36, 1)` (`--spring`), plus a
small overshoot (`--bounce`) for checkboxes and switches.

- Pages enter as one sequence: header first, then each block 60 ms later.
- Vials rise from empty when they mount and glide to new levels when a run moves on.
- Live states pulse: the current vial, the server dot, active badges. Waiting states pulse ochre.
- Numbers that change while you watch (records, pages, tokens) count to their new value.
- Tabs and segmented controls have a thumb that glides to the selection.
- New activity rows and crawl decisions slide in with a brief teal wash.
- Everything respects `prefers-reduced-motion`.

## Rules

1. **Never fake a number.** Cost the provider didn't report is "unknown", never `$0` or an
   estimate. If dataset counts don't reconcile, the sieve shows the gap as "Not itemised".
2. **One primary action per screen.** It's the ink pill. Destructive actions are rose text on white.
3. **Cards for things, not for decoration.** Cards are soft (20–30px radius, a 1px hairline and a
   long low shadow). Lists inside cards are hairline-divided rows.
4. **Every status has a text label.** Colour is never the only signal.
5. **Keyboard first on the approval gate:** `j`/`k` move, `space` toggles, `a`/`x` include or
   skip, `enter` expands details. The shortcuts live behind the keyboard button, not on screen.
6. **Show each number once.** A screen has one home for each figure (spend lives in Budget, the
   shipped count in the big number). Don't repeat it in a stats row.
7. **Flag the exception, not the rule.** A clean license or a recent source gets no badge; only
   problems do. IDs (run, crawl, operation) sit in tooltips and raw views, not in rows.
8. **Say why it stopped, in words.** Exit codes go through `lib/outcome.ts` and come with the
   likely fix; the matching header action is drawn as the primary button.

## Screens

| Route | Screen |
|---|---|
| `/runs` | Runs waiting for you (ochre banner), "In the lab" cards for active runs with spend so far, then finished runs with outcome, records and spend |
| `/runs/new` | Profile cards, the schema-driven job spec form (`GET /api/specs/schema`) with a section nav and a "What happens next" rail, or YAML; glass action bar |
| `/runs/:id` | Title with the large rack and the stop reason, then tabs: Review sources (when waiting; estimate against target, discovery notes) or Overview (live vial, activity, budget), Sources, Dataset (sieve, files), Activity (grouped lines), Job spec (readable summary, raw JSON behind a toggle) |
| `/runs/:id/edit` | Job spec form prefilled from a finished run; starts a new run |
| `/datasets` | Gathered runs on the left, dataset report with the sieve on the right |
| `/crawl`, `/crawl/new`, `/crawl/:id` | Standalone crawler: LLM judge usage, jobs with counts per status, new crawl, the keep or drop flow with every decision and kept pages (`/usage` redirects here) |
| `/settings` | API key for the server |
