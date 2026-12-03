# Awwwards submission (redesign phase 5)

The last phase of the redesign: submitting https://kohortes.vercel.app/ to Awwwards. The
editor submits it from their own Awwwards account; Claude prepares this package and submits
nothing. Prices and the form are Awwwards' own: check https://www.awwwards.com/submit/ on the day.

## Before submitting (each a yes from the editor)

- [ ] The editor approves the submission (the plan's condition for this phase).
- [ ] Every page shows its review tier, and nothing in the submission calls the site reviewed.
      `site/src/pages.js` puts the tier on every generated page; check the live pages too.
- [ ] The redesign's pull requests are merged and main is deployed, with the fonts loading
      (`site/test/axe.spec.js`, "the site's own fonts load").
- [ ] Light and dark mode, desktop and mobile, checked on the live site by eye.
- [ ] Screenshots taken from the live site after the last deploy (below).

## The form, drafted

**Site name:** Κοόρτες / Kohortes

**Short description (English):**
An open observatory of the demography of Greece. Every number comes from official data
(Eurostat, ELSTAT) through published code, and carries its source, definition and review tier.
The home page opens on the population pyramid now and in a projected year, with a finder for
your own birth cohort; chapters tell births, lives and migration as scrolling stories with a
chart that stays in place.

**What to say about AI:** the English paragraph of [`AI_USE.md`](../AI_USE.md), as it stands
on the day (its one home; do not paraphrase it here). Credit Claude (Anthropic) for design and
development and the editor as the responsible editor.

**Review status:** quote `AI_USE.md` on external review as it stands on the day. Never
describe the content as reviewed or peer-reviewed.

**Technologies:** Quarto, Observable Plot, CSS scroll-driven animations, cross-document View
Transitions, self-hosted Literata and Commissioner (Fontsource), Python data pipeline, Vercel.

**Categories (pick on the form):** data visualisation, information design, editorial / news,
non-profit.

**Colours:** from `design/tokens.json` (`color-accent`, `color-background`, `color-text`, per
mode); copy the hex values from the built `_brand/tokens.css`, never from memory.

**Licence and source:** code MIT, content CC BY 4.0; https://github.com/georgehadji/Demographics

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
