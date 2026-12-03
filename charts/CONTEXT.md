# charts/

Node package with the chart library (ADR 0005): ES modules on Observable Plot. Every chart is `f(rows, spec, {tokens, document})` and returns `{figure, table, alt, csv, svg}`. Rows are observations of the data product; `tokens` are one mode of `design/dist/tokens.js`. `npm test` runs the unit tests and `npm run visual` the Playwright screenshots and axe checks (install `design/` first: charts imports its tokens and number formatter).

- **Reads:** rows of the data product, a spec, one mode of `design/dist/tokens.js`.
- **Writes:** `{figure, table, alt, csv, svg}` per chart; the visual baselines in `visual/snapshots/` (the `Visual` workflow).
- **Human check:** the Linux baseline screenshots before every release.

| File | What it does |
|---|---|
| `package-lock.json` | Locked dependency tree for `npm ci` |
| `package.json` | Package manifest: scripts `test` and `visual`, Observable Plot; jsdom, Playwright and axe for tests |
| `playwright.config.js` | Playwright settings for the visual tests: baselines per platform in `visual/snapshots`, optional installed Chrome (`PW_CHANNEL=chrome`) |
| `src` | The grammar, the composite and the chart types: see `src/CONTEXT.md` |
| `test` | Unit tests run by `node --test`: see `test/CONTEXT.md` |
| `visual` | Visual regression and accessibility tests: see `visual/CONTEXT.md` |

## Rules for working here

- Every chart type is `compose(figure)` from `src/chart.js`: `f(rows, spec, {tokens, document})` returns `{figure, table, alt, csv, svg}` (svg: the figure as one SVG file, with title and footer). Rows are observations of the data product, checked on entry; `spec.title` states the finding; the footer is built from the rows. `tokens` is one mode of `design/dist/tokens.js`.
- `src/grammar.js` `style(nature, status)` is the only place the epistemic grammar lives. It returns token names, never values. `test/grammar.test.js` checks it for every `nature` × `status` and against the vocabularies of `provenance.py`.
- Chart types: `line` (with interval bounds it is the fan chart), `pyramid`, `lexis`, `dumbbell` (two periods), `waterfall` (parts that must add up to their total), `tiles` (layout in `data/reference/el_nuts2_tiles.csv`), and the maps `choropleth` (rates only) and `symbols` (counts), which take the data product's geometry as `spec.geometry` and put its attribution in every footer. Interval bounds (ADR 0007) are drawn as bands, never as lines, labels or alt text.
- Numbers go through `design/src/format.js`; colours, widths and dashes come from `tokens`. Install `design/` (`npm ci`) before running `npm test` here.
- `npm run visual` runs `visual/charts.spec.js`: every type in light, dark and print against baseline screenshots, plus axe (WCAG 2.2 A/AA). Committed baselines are Linux only, made by the `Visual` workflow run with `update`; locally set `PW_CHANNEL=chrome` and look at the screenshots, which git ignores. Look at the Linux baselines before every release.
