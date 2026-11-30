# Working in smol-gitstat-web

The browser app that the `smol-gitstat` CLI serves: it graphs git history from the CLI's
JSON file, entirely in the browser. Activity over time, a share-of-total pie, a summary
table and a browsable commit list, grouped by author, project or file type, with
configurable aliases, filters and exclusions. It is a buildless rewrite of the original
React app, [gitstat-web](https://github.com/nielskrijger/gitstat-web).

This file covers what the source cannot tell you: the principles, why the app is built
this way, and what is easy to get wrong. The code is commented where it matters, so leave
out anything a reader would find there. **Keep this file true**: when a change proves
something here wrong, correct it in the same commit.

## Principles, in priority order

1. **Buildless.** The folder is served as-is by the CLI from the installed npm package.
   No bundler, no transpiler, no CSS preprocessor. Only what `files` in the root
   `package.json` lists is published: a new top-level file or folder that the app needs
   at runtime must be added there, or it works here and is missing after `npx`.
2. **Minimal moving parts.** Three vendored runtime libraries and a handful of dev tools.
   Anything else must justify itself against "could a few lines of our own code do this".
3. **Private by design.** Loaded data never leaves the browser, and the page requests
   nothing from other origins: no CDN, no external fonts.
4. **Typed and tested without a build.** JSDoc types checked by `tsc`, pure logic tested
   under Node's built-in test runner, the UI tested with Playwright.
5. **Practical UX.** Feature complete relative to the original, simplified where it was
   fussy. Not a visual clone.

## How the parts fit

```
JSON URL ─▶ dataset.js (plain module) ─▶ compute/extend.js ─▶ ExtendedCommit[]
                                                ▲                    │
                                       $store.config (effect)        ▼
                                                        views: filter ─▶ group ─▶ series ─▶ charts
```

- `js/app.js` boots: it registers everything, loads the dataset, and only then starts the
  router and Alpine, so the first render already knows whether data exists. The dataset
  comes from `gitstat_result.json` next to the page, where the CLI serves it. The dev
  server and the tests have no such file and pass `?data=<url>` to pick one instead; a
  404 on the default path means no data, while a failing `?data=` URL is an error. The
  app is only ever run by the CLI, never hosted, so there is no upload page and nothing is
  stored in the browser. Without data, the data views show the `nodata` view.
- The router is hash-based so the static server needs no routes. Each route is a **view**:
  an HTML file in `views/` that the `x-view` directive fetches and injects, backed by a
  component registered from `js/views/`.
- `js/compute/` is pure: no Alpine, no DOM, no import of `dataset.js`. That is what lets it
  run unchanged under Node for the unit tests. Keep it that way.

The pipeline has two stages. The first runs once per dataset load or config change:
`compute/extend.js` resolves aliases, applies the file filters and exclusions, and
precomputes each commit's totals and time. The second runs in the graphs view on every
control change, over those extended commits:

| Step                               | Module                                      |
| ---------------------------------- | ------------------------------------------- |
| Keep the commits in the date range | `views/graphs.js`                           |
| Group by author, project or type   | `compute/group.js`                          |
| Total and sort the groups          | `compute/aggregate.js`                      |
| Bucket into periods, zero-filled   | `compute/series.js`, with `compute/time.js` |
| Colour and draw                    | `charts/palette.js`, `line.js`, `pie.js`    |

The commits view skips the second stage: it sorts and pages the extended commits directly.

Terminology: route-level HTML files are **views**; "component" means only an `Alpine.data`
registration; "template" only the HTML `<template>` element.

## The reactivity boundary

**The most important rule in the codebase.** Alpine stores and `x-data` objects are deep
reactive proxies, and wrapping tens of thousands of commits in them makes every access
slow. So the dataset lives in `js/dataset.js`, a plain module with module-level variables,
not a store. `$store.app` holds only small derived values, and `dataVersion` is the signal:
it is bumped whenever the dataset changes, and views re-read the dataset through its
getters when they see it change. Never put bulk data in a store or in `x-data`; assign only
small derived results to reactive state.

The config store is the other half:

- An `Alpine.effect` on `$store.config` persists the config and calls `dataset.rebuild`.
  It is the **only** place the dataset is rebuilt. Loading a dataset only sets the raw
  data; switching the store to that dataset's config is what triggers the rebuild.
- The effect tracks the config because it clones every field. A new config field has to be
  added to `DEFAULTS` and to `clone()`, or it is neither persisted nor tracked.
- Mutate config only through the `Alpine.store("config")` proxy, never through a captured
  plain reference, or the effect does not re-run.

## Where state lives

| What                       | Where                              | Why                                                                  |
| -------------------------- | ---------------------------------- | -------------------------------------------------------------------- |
| The dataset                | Memory, fetched on boot            | A reload fetches it again from the same URL                          |
| Config                     | localStorage, per dataset          | Every CLI run serves the same origin, so one key would mix up repos  |
| View settings              | The URL hash query                 | The URL is the source of truth, so a chart can be bookmarked         |
| Last query per view        | sessionStorage                     | Settings survive navigating away and back                            |
| Grouping, unit, sort, size | localStorage, per dataset and view | A new tab, which is every CLI run, starts from the previous settings |

"Per dataset" means keyed by the dataset's sorted project names, through `datasetKey()`.

Rules for URL state:

- A missing or invalid parameter falls back to its default without rewriting the URL. Only
  a user's change writes to it.
- Control changes replace the history entry instead of adding one, so they do not flood
  the back stack.
- Stored settings only fill in a URL that carries no parameters; one that carries any
  always wins.
- Dates and the page number are deliberately not kept across runs: a stored date range
  would hide the commits made since.

## Data model

Input is the CLI's JSON, typed here as `GitStatData` in `js/types.d.ts`. What the fields
mean, and the limits `git log --numstat` puts on them, are under "The JSON format" in the
root `AGENTS.md`. This section is about how the app reads that data.

- **Merge commits never carry files,** so the "include merge commits" setting can only
  affect the commit count, and its help text says so.
- **Old files must keep loading.** Validation on load is shallow on purpose (the top-level
  shape and four commit fields); everything else is trusted and unknown fields are
  ignored. Files written before the CLI resolved renames carry git's own notation
  (`old => new`, `prefix{old => new}suffix`) and no `renameOf`; the extend step normalises
  them.
- **Excluded commits are marked, not removed.** Their totals are zeroed, but they stay in
  the list so the commits view can show them dimmed. Counts such as
  `$store.app.commitCount` therefore include them.
- A non-merge commit with no line changes left after filtering is excluded. Merges are
  exempt from that rule: they never carry files, so the merge setting would otherwise do
  nothing.
- The date range on the graphs view is applied once, before grouping, so the line chart,
  the pie and the table always show the same subset.
- All bucketing is in local time, with weeks starting on Monday.

## Things that look wrong but are required

- The app only works over HTTP, never from `file://`, because views are fetched at
  runtime. Use `npm run dev`. There is no live reload.
- The order of the script tags in `index.html` matters: deferred classic scripts and
  module scripts run in document order, which is what makes the `Chart` global exist
  before `app.js` runs.
- The empty `x-data` on `<body>` is required. Alpine only initialises trees rooted at an
  `x-data` element.
- Views contain no `<script>`: the browser does not execute scripts injected as HTML. They
  do carry their own CSS, in a `<style>` block at the top, nested under the view's wrapper
  class (`.commits-view` and so on) so it cannot leak.
- The per-icon `--icon` classes must live in `css/app.css`. A `url()` inside a custom
  property resolves against the stylesheet that defines it, so the same rule in a view's
  `<style>` block would resolve the path differently.
- Chart colours for text and grid are read from Pico's custom properties at render time,
  so a theme switch only shows on the next render.

## Vendored libraries

Alpine.js, Chart.js and Pico CSS are single pinned files in `vendor/`. Each is the file
from the npm package of the same version, with a one-line header naming the package,
version and source path. The npm copies are dev dependencies only: they supply the types
and the file to copy. To upgrade, bump the dev dependency and copy the file again.

The forms were chosen for a reason:

- **Alpine is the ESM build, imported and started explicitly.** The CDN build starts
  itself in a microtask and would race the registration of the directive, stores and
  components.
- **Chart.js is the UMD build, loaded as a classic script.** Its ESM build imports from a
  `chunks/` folder and needs every controller registered by hand; the UMD build is one
  file with everything registered.
- **Pico is the class variant, not the classless one,** because `.container` and `.grid`
  are wanted.

## Performance

A 13,000-commit, 16 MB dataset must extend in well under a second and re-render the graphs
in under 100 ms after a control change. Measured: `extendCommits` about 50 ms, the compute
after a control change 2–8 ms. What keeps it there:

- `extendCommits` is the only pass over all files. Everything after it works on the commit
  array and its precomputed totals and times.
- Bucketing walks sorted commits with one pointer and never searches the buckets.
- **`x-for` is far too slow for large lists**: hundreds of rows take seconds. Unbounded
  tables (the graphs summary, the config authors) are built as an HTML string with
  `escapeHtml` and assigned to `tbody.innerHTML`, with one delegated listener where rows
  are interactive. `x-for` is fine for bounded lists such as one page of commits.
- No web workers. If parsing ever has to leave the main thread, `JSON.parse` in a worker
  is a contained change to the load in `js/app.js`.

## Styling

Pico provides the look. `css/app.css` holds only what is global: the shell, icons, spacing
and shared utilities. The principles behind the overrides:

- The app is denser than Pico's defaults. Tighten through Pico's custom properties, not
  with per-element rules.
- The base font size is fixed at 100%; Pico's fluid typography is switched off.
- Data views (charts, tables) use the full width. Form and prose views are capped at a
  readable width.
- On small screens the layout sheds instead of wrapping: nav labels drop out and wide
  tables scroll sideways.
- Tables use tabular numerals and right-aligned numeric columns.

Icons are individual SVGs copied from [Lucide](https://lucide.dev) into `assets/icons/`,
drawn with a CSS mask so they take the text colour in both themes. Decorative icons carry
`aria-hidden`; standalone ones an `aria-label`.

## Checks and tests

All four must be green before every commit:

```sh
npm run check          # tsc over the JSDoc types
npm run lint           # oxlint
npm run fmt -- --check # oxfmt
npm test               # unit tests, node:test
```

`npm run test:e2e` runs Playwright against Chromium; run `npx playwright install chromium`
once. Nothing runs these for you: there is no CI, and the root `npm run release` does not
run them either.

- oxfmt writes by default and only checks with `--check`. It has no ignore flag; it takes
  positional globs, where a `!` prefix excludes. It also formats this file.
- Unit tests run only on `tests/fixtures/small.json`, never on real histories, so the
  expected values are known. Extend the fixture when a case is missing.
- For checking views by hand, keep realistic data in `samples/local/` (gitignored) and
  open it with `npm run dev` at http://localhost:3000/?data=samples/local/alpine.json.
  Generate it from a **full** clone; the CLI effectively hangs on a partial one (see the
  root `AGENTS.md`).

  ```sh
  git clone https://github.com/alpinejs/alpine /tmp/alpine
  cd /tmp/alpine && npx smol-gitstat --no-serve --out <repo>/web/samples/local/alpine.json
  ```

  For performance work, do the same with a large repository such as facebook/react.

## Conventions

- npm dev dependencies are pinned to **exact** versions, never `^` or `~`. Install with
  `npm install --save-dev --save-exact pkg@x.y.z`.
- `@param` and `@returns` on every exported function, shapes referring to the ambient
  types in `js/types.d.ts`, and `@ts-expect-error` over `any`.
- Comments state constraints the code cannot show. Match the existing style and density.
- Dates shown in the UI are ISO 8601 (`yyyy-mm-dd`), through `isoDate` and `isoDateTime`
  from `js/compute/time.js`. Never locale or US formats.
- Commit messages follow `.agents/skills/commit/SKILL.md` at the repository root. Never
  add agent or AI attribution to a commit.
