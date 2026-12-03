# site/

Quarto website (ADR 0005, layer L6): it reads the data product and computes nothing. Most pages are generated before each render from the data product and `catalog.json` (`src/pages.js`, not committed). Values and charts come in only through the shortcodes `{{< fact name geo period [sex] [age] >}}` and `{{< chart spec.json >}}`, which run `src/cli.js` on the data product in `$KOHORTES_DATA` (`grpop-build --out`). A value that is missing, or whose file is not in the manifest with its sha256, stops the render. The `Build` workflow renders it after building the product; locally: `npm ci` in `design/`, `charts/` and here, then `KOHORTES_DATA=<product dir> quarto render`.

| File | What it does |
|---|---|
| `404.qmd` | The page Vercel serves for an unknown address: where to go instead |
| `_quarto.yml` | Quarto project: website, Greek, menu, pre-render steps (brand files, generated pages), the shortcodes, the pages to render |
| `_tier.md` | The review-tier line every page includes under its title |
| `_quarto-wrong.yml` | Profile `wrong`: adds the deliberately wrong pages of `test/` to the render list, for the `Build` workflow |
| `catalog.json` | Page text of the generated pages: Greek title, data product file, sex and age of each indicator page; the areas compared and their labels; the home page's indicators; the life table files and the ages whose probability of dying the mortality page quotes; the geometry whose regions get a page and the tile layout; the projection files and the Greek name of each scenario, and the life expectancy files (observed by age, the UN's, ours) with the names of our scenarios |
| `errata.qmd` | Διορθώσεις (errata): every correction with its date (none yet) |
| `vercel.json` | Vercel's response headers for the deployed site: content security policy (nothing from other hosts; its script-src `'unsafe-inline'` is replaced in `_site`'s copy by the hashes of the inline scripts, `src/csp.js`), HSTS, no sniffing, no framing, cross-origin isolation, referrer and permissions policies, long caching of the font files; copied into `_site` as a resource |
| `og.png` | The social card that link previews show (Open Graph, Twitter): the site's name and description, made by `npm run og` (`src/og.js`); no value of the data |
| `.well-known` | `security.txt`: see `.well-known/CONTEXT.md` |
| `texts.yaml` | Explanatory Greek prose of the generated pages: what each page and each indicator shows, how to read it and what to watch for, how to read a chart, and above every chart what it shows in plain words (`charts`, one per kind of chart, and `areas`, the comparison areas). Never a value of the data (tested) |
| `kohortes.lua` | The `fact` and `chart` shortcodes: run `src/cli.js`, and fail the render when it fails |
| `package-lock.json` | Locked dependency tree for `npm ci` |
| `package.json` | Package manifest: script `test`; d3-dsv (CSV), js-yaml (definitions and registry), jsdom (charts drawn at render time); Playwright and axe for `test/axe.spec.js` and `npm run og` |
| `playwright.config.js` | Runs `test/*.spec.js` (axe) on the rendered `_site` |
| `src` | The gateway to the data product: see `src/CONTEXT.md` |
| `styles.css` | Layout and type of the site from the design tokens (`_brand/tokens.css`): the header, the review-tier line, headline values, indicator cards, chart sizes (a legend keeps its size, a map its width) and each chart in the mode (light or dark) the page is in |
| `test` | Unit tests and the deliberately wrong pages: see `test/CONTEXT.md` |
