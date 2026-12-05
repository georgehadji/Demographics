# site/test/

| File | What it does |
|---|---|
| `axe.spec.js` | Playwright + axe (WCAG 2.2 A/AA) on one rendered page of each kind, light and dark, the keyboard opening a chart's data table and source panel, the focus ring, and the motion (none with reduced motion, no chapter text left faded); run by the `Build` workflow after the render |
| `responsive.test.js` | The breakpoints and the touch size have one home, `design/tokens.json`: every width in a media or container query of `styles.css` is a breakpoint token, and the touch size is used as a token |
| `search.test.js` | The search index without the charts' figures and tables, on a hand-written page |
| `cohort.test.js` | The cohort finder on a minimal product: every single-age cohort of the latest year with its count now and in the projected year, the open class and scenarios left out; the browser script filling the sentence in jsdom |
| `tooltip.test.js` | The chart tooltip script on a hand-written chart: titles become `data-tip`, the value and its qualifications show on pointer move and tap, and hide on a tap outside, Escape and a cancelled touch |
| `csp.test.js` | The security headers of `vercel.json`, and the content security policy that lists the hashes of the inline scripts and handlers, not JSON or external scripts |
| `favicon.test.js` | The favicon: an SVG with four bars and the accent colour of each mode, read from the tokens |
| `fonts.test.js` | The self-hosted fonts: the token families, Greek in every weight, each file present with its character range |
| `xlsx.test.js` | The Excel file: the zip's parts, the CSV as one sheet, numbers as numbers and codes and text as text |
| `missing.qmd` | Deliberately wrong page: asks for a value the data product lacks; the `Build` workflow checks that its render fails |
| `product.test.js` | The gateway on a minimal product written at test time: formatting and source, provisional and projected notes, missing values, files outside the manifest or with a wrong sha256, rows without a source, the chart output, a pyramid's sexes, ages and one period per file |
| `pages.test.js` | The generated pages on a minimal product: latest period, facts as shortcodes only, areas without data left out, region pages, the regional map and tile grid, projections with named scenarios, definitions and sources; the home page's hero, a chapter's steps; the link check (broken links and unrendered shortcodes) on a hand-made `_site` |
| `unprovenanced.qmd` | Deliberately wrong page: asks for a value from a file outside the manifest; the `Build` workflow checks that its render fails |
