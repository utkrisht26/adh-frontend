# DESIGN.md: Dataset Harness console

The design contract for this console. The direction is called **Night train**.
`src/styles/tokens.css` holds the colors, `src/scene/` the drawings.

## Who uses it and for what

ML and data engineers plan dataset runs, watch them for hours, and step in at one point:
approving the sources the search found. Everything else is observation (what did the run do,
where did records go, did the checks pass) and recovery (raise a limit, edit, run again).

## The idea

A run is a train. It leaves the depot, stops at a signal, picks up its load, goes through a
shed and arrives at a platform. Each part of the picture stands for one real thing, and it is
drawn from the run's own numbers.

| In the picture | Means |
|---|---|
| Wagon | A source |
| Crate | A fixed number of records, said on the page ("One crate is 100 records") |
| Red signal | A run is waiting for a person |
| Siding | A source left out, or records taken off by a check |
| Shed | The build |
| Platform | A finished dataset |
| Snowdrift, fallen tree, buffer | Hit a limit, failed, cancelled |
| Trolley and the fork in the track | A single-site crawl, and pages kept or left out |
| Telegraph wires | The connection to the server |

Every page opens with a scene that has the headline on its sky, and the content on the snow
below. The headline says where things stand ("One train is held at the signal"), not the name of
the page.

## Color

| Token | Use |
|---|---|
| `--sky-1`, `--sky-2` | The night behind every headline |
| `--snow`, `--snow-2`, `--field` | The page, a quieter band, and inputs |
| `--yellow` | Trains, crates, the stop a run is at |
| `--go` | The one main action on a page |
| `--red`, `--lamp-red` | Stopped, failed, or an action that stops something |
| `--warn`, `--note` | Something to check |
| `--board` | The departure board and code |

Light has snow in moonlight, dark has it in shadow. All text keeps a contrast of 4.5 to 1 or more.

## Type

**Barlow** (500 to 800) for everything, served by the app. A monospace font only for code, JSON,
YAML and commands. Numbers that line up use tabular figures. Sentence case, no all-caps labels.
Nothing people need to read is smaller than 14 px, and inputs are 16 px on a phone, so it doesn't zoom in.

## Window sizes

One set of components serves every window. `src/styles/windows.css` holds every change, in steps:

| Window | What changes |
|---|---|
| 1200 px and up | The full layout, at most 1440 px of content. The words sit on the sky beside the drawing |
| 1199 and down | The drawing moves under the words. The plan's parts become a row on top, a crawl goes from three columns to two, a report's sidings become columns of numbers |
| 899 and down | One column. Each run's name sits above its own track, tables drop what a row can do without, controls are about 44 px high. Approving and planning keep the total and the main button in a bar at the bottom |
| 759 and down | The main links get a row of their own. The run's buttons move above its tabs |
| 599 and down | Finished runs become small blocks, forms one column. Approving shows the switch, the source and its records; the rest is in the details |
| 389, 349 and down | Tighter header, then only the plus on New run |

- A scene is redrawn for the width it gets. Its `room` is the height it needs under the words, for a phone, from 700 px and
  from 900 px. The stylesheet turns that into `--room`, and `Art.tsx` reads it back, so the two never disagree.
- Wagons carry names while each is at least 104 px wide. The table names every source at any size.
- Tabs, segments and wide tables scroll inside themselves. The page never scrolls sideways.
- The bar and "go to what opened" also need the script: `lib/window.ts` holds the same numbers.

## Words

Plain words before the train. A label says what it is ("Records it could give", "License"), and the
train carries the headline and the picture. Never show an exit code or a field name from the API
where a sentence will do: `lib/outcome.ts`, `lib/activity.ts` and `surfaces/jobspec/fields.ts` hold
the translations.

## Motion

Things that are really moving move: a gathering train, a working shed, a live crawl. A finished or
stopped run stands still. Wagons roll to the siding when a source is left out, and the train drives
off when it is sent. Everything stops under `prefers-reduced-motion`.

## Rules

1. **Never fake a number.** Cost the provider didn't report is "Not reported", never `$0` or an
   estimate. Counts that don't add up show the gap as "Not itemised". If it isn't known which
   sources were sent, the wagons carry no names.
2. **One main action per page**, in green.
3. **Every state has words.** Color and picture are never the only sign. Scenes are hidden from
   screen readers, so everything in them is also in the text.
4. **Keyboard first when approving:** `j`/`k` move, `space` takes or leaves, `a`/`x` take or leave,
   `enter` opens details. The keys are listed on the page.
5. **Flag the exception, not the rule.** A clean license or a recent source gets no flag.
6. **Say why it stopped, in words**, with the likely fix as the main action.
7. **No names in drawn markup.** Scenes in `scene/scenes.ts` are strings that hold numbers and fixed
   colors only. A name from the server or the web is drawn by React (see `Art.tsx`), so it stays escaped.

## Pages

| Route | Page |
|---|---|
| `/runs` | The map: one track for each live run, held ones first, and the board of finished runs |
| `/runs/new`, `/runs/:id/edit` | The plan: a form built from `GET /api/specs/schema`, or YAML, with its route beside it |
| `/runs/:id` | The run, with a scene for its state. Tabs: Review sources (while it waits) or Overview, Sources, Dataset (until it has arrived), Activity, Job spec |
| `/datasets` | Finished and gathered datasets on the left, the report on the right |
| `/crawl`, `/crawl/new`, `/crawl/:id` | Single-site crawls (`/usage` redirects here) |
| `/settings` | The API key and the theme |
