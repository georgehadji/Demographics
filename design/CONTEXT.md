# design/

Node package with the design tokens (ADR 0006: the only home of design values) and their validators. `npm test` validates, `npm run build` writes `dist/` (not committed).

- **Reads:** `tokens.json` only.
- **Writes:** `dist/` (`tokens.css`, `tokens.js`, Quarto's `_brand*.yml`), never committed; `charts/` and `site/` import it.
- **Human check:** a changed colour or palette is looked at in the charts' light, dark and print screenshots (`charts/visual/`).

| File | What it does |
|---|---|
| `package-lock.json` | Locked dependency tree for `npm ci` |
| `package.json` | Package manifest: scripts `build` and `test`, the one dependency (`culori`) |
| `src` | Generators and the number formatter: see `src/CONTEXT.md` |
| `test` | Validators run by `node --test`: see `test/CONTEXT.md` |
| `tokens.json` | The design tokens: OKLCH colours per mode (light, dark, print), sequential and diverging map palettes, band opacities, stroke widths and dash patterns of the epistemic grammar, font, the line-height scale (`leading`: body, ui, heading, display), spacing, the touch size, the motion durations and easing and the breakpoints (a media query cannot read them: `site/test/responsive.test.js` keeps `styles.css` to them) |

## Rules for working here

- `tokens.json` is the only home of design values (ADR 0006): colours in OKLCH per mode (`light`, `dark`, `print`; print falls back to light), palettes, stroke widths and dash patterns of the epistemic grammar, fonts, spacing. Change a value there, never in a generated file.
- `npm run build` generates `dist/` (not committed): `tokens.css` (CSS variables, dark mode under `prefers-color-scheme`, `[data-theme]` and Quarto's `body.quarto-dark` (Quarto's light mode keeps the light values), print under `@media print`), `tokens.js` (per-mode values with colours as hex, for chart scales) and Quarto's `_brand.yml` / `_brand-dark.yml`.
- `npm test` (`node --test`) runs the validators in `test/`: every colour inside the sRGB gamut; WCAG 2.2 AA contrast in every mode; accent, comparator and scenario apart in lightness (grayscale) and in colour under protan/deutan/tritan simulation; no map class close to the accent; palettes monotone in lightness and distinct step by step under each simulation, with a neutral diverging centre; uncertainty bands visible; region boundaries at 3:1 against faint map classes; the number format. CI runs it on every push.
- `src/format.js` `formatNumber` is the one number formatter: `Intl.NumberFormat` plus the true minus sign. Never format a number another way.

## The design system (PROPOSAL §7A)

These rules bind every chart (`charts/`) and page (`site/`); their values live in `tokens.json`.

- The chart title states the finding. The footer states source, dataset, vintage and `nature`.
- Epistemic grammar: solid = observed/estimate/derived; dashed + bands = projected; dotted in a different hue family = scenario (with bands in that hue where it has intervals); hollow marker = provisional; break in series = footnote mark and note, plus a line gap in the focus' line only (comparators such as the EU-27 inherit every member state's break).
- Greece gets the single accent colour, comparators are neutral, labels go directly on the lines.
- Choropleths show rates only and are paired with a cartogram or proportional symbols.
- Greek: no accented all-caps; locale number formatting via `Intl.NumberFormat` (`10.372.335`, `−0,03%`); true minus sign.
- Every chart has a data-table view, a CSV download and data-derived alt text. Target WCAG 2.2 AA.
- Playwright visual regression in light/dark/print. Inspect screenshots before every release.
