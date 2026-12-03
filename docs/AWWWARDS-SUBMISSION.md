# Awwwards submission (redesign phase 5)

The last phase of the redesign: submitting the site (its address is `site-url` in
`site/_quarto.yml`) to Awwwards. The
editor submits it from their own Awwwards account. Prices and the form are Awwwards' own: check https://www.awwwards.com/submit/ on the day.

## Before submitting (each a yes from the editor)

- [ ] The editor approves the submission (the plan's condition for this phase).
- [ ] Nothing in the submission calls the content reviewed.
- [ ] The redesign's pull requests are merged and main is deployed, with the fonts loading
      (`site/test/axe.spec.js`, "the site's own fonts load").
- [ ] Light and dark mode, desktop and mobile, checked on the live site by eye.
- [ ] Screenshots taken from the live site after the last deploy (below).

## The form, drafted

**Site name:** Κοόρτες / Kohortes

**Short description (English):**
An open observatory of the demography of Greece. Every number comes from official data
(Eurostat, ELSTAT) through published code, and carries its source and definition.
The home page opens on the population pyramid now and in a projected year, with a finder for
your own birth cohort; chapters tell births, lives and migration as scrolling stories with a
chart that stays in place.

**Technologies:** Quarto, Observable Plot, CSS scroll-driven animations, cross-document View
Transitions, self-hosted Literata and Commissioner (Fontsource), Python data pipeline, Vercel.

**Categories (pick on the form):** data visualisation, information design, editorial / news,
non-profit.

**Colours:** from `design/tokens.json` (`color-accent`, `color-background`, `color-text`, per
mode); copy the hex values from the built `_brand/tokens.css`, never from memory.

**Licence and source:** the licences as [`LICENSE`](../LICENSE) and
[`LICENSE-CONTENT.md`](../LICENSE-CONTENT.md) state them; the repository's address is the
GitHub link in the site's navbar (`site/_quarto.yml`).

## Screenshots

Take them from the live site after the last deploy, at the sizes the form asks for:

1. Home, light: the pyramid hero and the cohort finder with a birth year entered.
2. Home, dark: the same view.
3. A chapter (`/chapters/births.html`) mid-scroll, the sticky chart beside its text.
4. The regions map (`/regions/`), one region focused.
5. Mobile (375 px wide): home and a chapter.

## What the jury will judge that is still open

- Playwright visual baselines (planned in phase 4) are not in place yet.
- Indicator pages carry their charts drawn into the HTML, so each is heavy; check the
  performance score before submitting.
