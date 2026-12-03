# site/

Quarto website (ADR 0005, layer L6): it reads the data product and computes nothing. Most pages are generated before each render from the data product and `catalog.json` (`src/pages.js`, not committed). Values and charts come in only through the shortcodes `{{< fact name geo period [sex] [age] >}}` and `{{< chart spec.json >}}`, which run `src/cli.js` on the data product in `$KOHORTES_DATA` (`grpop-build --out`). A value that is missing, or whose file is not in the manifest with its sha256, stops the render. The `Build` workflow renders it after building the product; locally: `npm ci` in `design/`, `charts/` and here, then `KOHORTES_DATA=<product dir> quarto render`.

- **Reads:** the data product in `$KOHORTES_DATA`, `catalog.json`, `texts.yaml`, `definitions.yaml`, the registry, `design/tokens.json`.
- **Writes:** generated pages and `_brand/` before the render, `_site/` (the `site` artifact of the `Build` workflow); none committed.
- **Human check:** the editor reads the rendered site and says yes before it is deployed.

| File | What it does |
|---|---|
| `404.qmd` | The page Vercel serves for an unknown address: where to go instead |
| `_quarto.yml` | Quarto project: website, Greek, menu, pre-render steps (brand files, generated pages), the shortcodes, the pages to render |
| `_tier.md` | The review-tier line every page includes under its title |
| `_quarto-wrong.yml` | Profile `wrong`: adds the deliberately wrong pages of `test/` to the render list, for the `Build` workflow |
| `catalog.json` | Page text of the generated pages: Greek title, data product file, sex and age of each indicator page; the areas compared and their labels; the home page's indicators and its hero (`hero`: the observed and projected population files and the projected year); the life table files and the ages whose probability of dying the mortality page quotes; the geometry whose regions get a page and the tile layout; the projection files and the Greek name of each scenario, and the life expectancy files (observed by age, the UN's, ours) with the names of our scenarios |
| `cohort.js` | The home page's cohort finder in the browser: shows the form, and copies the table row of the year typed into the sentence; computes nothing, holds no data (the HTML is `src/cohort.js`); copied into `_site` as a resource |
| `errata.qmd` | Διορθώσεις (errata): every correction with its date (none yet) |
| `vercel.json` | Vercel's response headers for the deployed site: content security policy (nothing from other hosts; its script-src `'unsafe-inline'` is replaced in `_site`'s copy by the hashes of the inline scripts, `src/csp.js`), HSTS, no sniffing, no framing, cross-origin isolation, referrer and permissions policies, long caching of the font files; copied into `_site` as a resource |
| `og.png` | The social card that link previews show (Open Graph, Twitter): the site's name and description, made by `npm run og` (`src/og.js`); no value of the data |
| `.gitignore` | Keeps out `downloads/`: the CSV and SVG file of every chart, written during the render and copied to `_site` as a resource |
| `.well-known` | `security.txt`: see `.well-known/CONTEXT.md` |
| `texts.yaml` | Explanatory Greek prose of the generated pages: what each page and each indicator shows, how to read it and what to watch for, how to read a chart, and above every chart what it shows in plain words (`charts`, one per kind of chart, and `areas`, the comparison areas). Never a value of the data (tested) |
| `kohortes.lua` | The `fact`, `chart`, `locator` and `cohort` shortcodes: run `src/cli.js`, and fail the render when it fails |
| `package-lock.json` | Locked dependency tree for `npm ci` |
| `package.json` | Package manifest: script `test`; d3-dsv (CSV), js-yaml (definitions and registry), jsdom (charts drawn at render time); Playwright and axe for `test/axe.spec.js` and `npm run og` |
| `playwright.config.js` | Runs `test/*.spec.js` (axe) on the rendered `_site` |
| `src` | The gateway to the data product: see `src/CONTEXT.md` |
| `styles.css` | Layout and type of the site from the design tokens (`_brand/tokens.css`): the header, the review-tier line, headline values, indicator cards, the home page's hero and cohort finder, chart sizes (a legend keeps its size, a map its width) and each chart in the mode (light or dark) the page is in |
| `test` | Unit tests and the deliberately wrong pages: see `test/CONTEXT.md` |

## Rules for working here

- The site reads the data product and computes nothing (ADR 0005, L6). Values go in only as `{{< fact name geo period [sex] [age] >}}`, where `name` is a data product file (a step of `build.STEPS`); charts only as `{{< chart spec.json >}}`, a JSON spec of a `charts/` type plus `data` (a file, or a list of files drawn side by side, each its own series) and `geo`. Both run `src/cli.js` on `$KOHORTES_DATA`. Every chart carries a source panel built from its rows, and every drawn value a tooltip (an SVG title, no script); the keyboard reaches the same fields through the panel and the data table.
- `src/product.js` is the gateway: a file must be in `manifest.json` with a matching sha256, its rows must carry their provenance, and a `fact` must match exactly one central value. Any failure stops the render; never work around it in a page.
- Pages are generated before each render (`src/pages.js`, pre-render, not committed) from the data product and `catalog.json`: one per indicator (with the regions where a regional series exists: a rate as a choropleth beside the tile grid, a count as proportional symbols) and per region (named by GISCO), projections, the home page, definitions, sources, AI use. They contain shortcodes only; the period of each fact is the latest one in the data. The UI is Greek throughout: the explanatory prose of every page and indicator is `texts.yaml` (never a data value), definitions and source titles come from the `el` / `title_el` fields of `definitions.yaml` and the registry. Publishing is the `Build` workflow run by hand on main with `deploy` ticked, only on the editor's explicit yes. Since 2026-12-03 the site is hosted on Vercel (project `kohortes`, the address in `_quarto.yml` `site-url`): the `site` artifact of a Build run on main, deployed with `vercel deploy --prod`, also only on the editor's yes; `vercel.json` sets its headers; after the render `src/csp.js` replaces its script `'unsafe-inline'` with the hashes of the inline scripts the pages hold. Data and strings go into HTML through `escape` and links through `safeUrl` (https only) of `src/product.js`. `og.png` (`npm run og`) is the link-preview card. Fonts are served by the site itself (`src/fonts.js`), never from Google.
- `npm test` runs the gateway's tests. The `Build` workflow renders the site from the product it just built and checks that `test/missing.qmd` and `test/unprovenanced.qmd` fail. Quarto needs the brand files inside the project: the pre-render step writes `_brand/` from `design/tokens.json` (not committed).
