# Redesign proposal: an almanac of Greece's population

Status: proposal for the editor, 2026-12-04. Nothing here is built. The values below are
candidates; once approved they go into their homes (`design/tokens.json`, `site/styles.css`,
`site/_quarto.yml`, `site/texts.yaml`), and this file is then only the record of the decision
(ADR 0006).

Limits it keeps: PROPOSAL §7A (one accent for Greece, comparators neutral, rigour before
impressiveness, reduced motion respected, no accented capitals in Greek), ADR 0010 (no review
tier, no AI page, no mention of AI), WCAG 2.2 AA, no number typed into prose.

## 1. What the live site does now

Read from the live pages (home, a chapter, the regions index) at 1600 × 1200 and on a phone,
and from a lint of `site/styles.css`.

| Area | Now | Effect |
|---|---|---|
| Hero | the title, a one-line description, then two paragraphs of about 100 words; the pyramid starts at about 450px | at 1280 × 800 the first screen is text only: no chart, no action, no number |
| Header | a bar with 8 links on the left and 4 controls on the right | at 1280 it is full; on a phone it is a menu of 11 items; nothing in it says what to do first |
| Footer | none (Quarto's default: nothing) | the page stops; the licence, the data release, the source code and the editor are on no page's foot |
| Colour | white page, near-black text, one blue accent | correct but flat: the blue appears only in links and the chart |
| Type | Literata (headings), Commissioner (body) at 16px; display 2.75rem | the title and the chart titles are close in size; three heading levels over the pyramid (h1, h2, chart h3) compete |
| Lint | 0 failures; no `:active` state on any control; no `text-wrap: balance` on headings | small finish items |

The content is strong: every number has a source, every chart has a table and a CSV, the
cohort finder answers a personal question. The design hides the two strongest things (the
pyramid and the cohort finder) below a block of prose.

## 2. Direction: the almanac

Inferred brief: **material**: the site's own charts and computed figures, no photographs.
**Audience**: the public, journalists, researchers. **Use**: find a number and its source.
**Tone**: austere editorial, the register of a statistical yearbook.

Three directions were considered:

| Direction | Look | Verdict |
|---|---|---|
| **Almanac** | cool slate paper, blue-black ink, grotesk headings over serif prose, two rule weights, square corners, one signal colour | **chosen**: built for tables, figures and statistics; its authority comes from rules and numerals, not ornament |
| Newsprint | warm newsprint, slab headings, justified columns, brick-red signal | reads as opinion journalism; a warm red would fight the blue that means Greece |
| Specimen | oat paper, hairline Bodoni, poster heroes | display-led; the data would become decoration |

Adapted to this project: the signal colour stays the existing Greece blue, and the fonts stay
the two already self-hosted, both with full Greek: **Commissioner** takes the headings and the
figures, **Literata** the prose. No new font files, no new requests.

## 3. Colour

**Scheme:** monochromatic cool neutrals with one signal. Every grey is tinted a little toward
the accent's hue (h 250), so page, rules and text belong to one family, and the blue is the
only saturated colour on screen. It keeps the meaning PROPOSAL §7A gives it: blue is Greece,
grey is every comparator.

**Posture:** restrained. The accent covers under 5% of any screen: Greece's series, the active
nav item, links, the focus ring, the one figure the page argues from.

Candidate tokens (OKLCH; WCAG 2 contrast against the paper, computed for this proposal):

| Role | Light | Dark | Contrast light / dark |
|---|---|---|---|
| paper (page) | `oklch(0.975 0.006 250)` | `oklch(0.17 0.012 255)` | — |
| surface (wells, alternate rows, header, footer) | `oklch(0.945 0.008 250)` | `oklch(0.215 0.014 255)` | — |
| ink (text) | `oklch(0.2 0.015 255)` | `oklch(0.94 0.008 250)` | 16.9 / 16.0 |
| muted (captions, labels) | `oklch(0.46 0.015 255)` | `oklch(0.74 0.012 250)` | 6.6 / 8.3 |
| rule (hairlines) | `oklch(0.86 0.01 250)` | `oklch(0.32 0.012 255)` | decorative |
| accent (Greece) | unchanged `oklch(0.42 0.13 255)` | unchanged `oklch(0.74 0.12 245)` | 8.0 / 8.4 |
| comparator | unchanged `oklch(0.64 0 0)` | unchanged `oklch(0.6 0 0)` | 3.1 / 4.8 |

One catch: the light comparator falls to 2.9:1 on the surface colour. Charts stay on the
paper, or the comparator moves to L 0.60. The tests in `design/test/` (contrast, gamut,
colour-vision deficiency) decide.

Two fixes ride along:

- The tokens' dark block follows `prefers-color-scheme`, but Quarto ignores it and switches with
  a body class. The dark tokens should also apply under `body.quarto-dark`, so `styles.css` can
  use the tokens directly instead of Bootstrap's variables.
- The axe page tests set dark mode with `emulateMedia`, which Quarto ignores, so dark mode is
  probably never checked by axe. They should use the site's own toggle, as the contrast test
  already does.

## 4. Type

Two families, three weights (400, 600, 700), a 1.25 scale from a 16px body.

| Role | Face | Size | Notes |
|---|---|---|---|
| Hero head | Commissioner 700 | `clamp(2.5rem, 5vw + 1rem, 4.25rem)` | line-height 1.02, tracking -0.025em, `text-wrap: balance`, 20ch |
| Hero figure | Commissioner 600, `tabular-nums` | as the hero head | the one large number, computed |
| h1 (other pages) | Commissioner 700 | 2.441rem | -0.02em |
| h2 | Commissioner 600 | 1.953rem | |
| h3, chart title | Commissioner 600 | 1.25rem | a chart title is a step below h2, never level with it |
| Lead | Literata 400 | 1.25rem | line-height 1.5, 60ch |
| Body | Literata 400 | 1.0625rem | line-height 1.6, 66ch, `text-wrap: pretty` |
| Labels, captions, table heads, nav | Commissioner 400 | 0.875rem | sentence case, untracked, muted |
| Figures in tables and KPIs | Commissioner, `tabular-nums` | per role | right-aligned in columns |

The swap (grotesk headings, serif prose) is what makes it read as a reference work: headings
carry the structure, the serif carries the long explanations, the numerals line up. Greek
headings stay sentence case, so no capitals and no accent problem.

## 5. Header

One line, 64px, on the **surface** colour, a 1px rule under it; sticky, the rule gaining
weight (1px to 2px, ink) once the page scrolls (a scroll-driven animation, CSS only, static
under reduced motion).

```
Κοόρτες      Κεφάλαια  Δείκτες  Περιφέρειες  Προβολές  Μέθοδος ▾      [ Αναζήτηση  / ]  ◐  GitHub
```

- **Wordmark:** «Κοόρτες» in Literata 700 at 1.375rem, the one place the serif sets a heading.
- **Five destinations, not eight.** «Αρχική» goes (the wordmark links home). «Διάρκεια ζωής»
  moves under «Δείκτες» or into a chapter. «Ορισμοί», «Πηγές» and «Διορθώσεις» go into one
  menu, «Μέθοδος», because they answer one question: how do you know?
- **States:** active page, a 2px accent underline offset 0.4em; hover, the same underline in
  the rule colour; press (`:active`), the text one step darker. This closes the lint's
  `:active` finding.
- **Search is visible:** a field-shaped button with the hint «/», not an icon alone. It is the
  fastest route to a number.
- **Phone:** wordmark, search and the menu button; the menu opens full height with the five
  destinations large and the method links below.

Quarto supports this through `_quarto.yml` (`navbar.background`, `menu:` for the dropdown) and
`styles.css`; no template override.

## 6. Hero: the pyramid you can find yourself in

**Posture: Counter**, the action is the visual. One screen at 1280 × 800 holds the head, one
sentence, the year field and the pyramid.

```
┌───────────────────────────────────────────────────────────────────────────┐
│  Πόσοι είμαστε,                       ┌─────── the sheet ───────────────┐ │
│  και πόσοι θα είμαστε                 │ Ελλάδα, 1/1/{now} και {year}     │ │
│                                       │                                  │ │
│  Ο πληθυσμός της Ελλάδας από τα       │        population pyramid        │ │
│  επίσημα δεδομένα, με την πηγή        │   {now} solid in accent,         │ │
│  κάθε αριθμού.                        │   {year} as an outline           │ │
│                                       │   ◀ your cohort's bar marked     │ │
│  {population}  κάτοικοι, 1/1/{now}    │                                  │ │
│                                       │                                  │ │
│  Γεννηθήκατε το  [ year ]             │ Πηγή: Eurostat · Πίνακας · CSV   │ │
│  {the cohort sentence, live}          └──────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
```

- **Grid:** two tracks, `5fr 7fr`, gap 4rem; under 60rem one column, the field above the
  pyramid. The section is at most `100svh` minus the header, its content centred in it.
- **Head** (5 words): «Πόσοι είμαστε, και πόσοι θα είμαστε». **Sentence:** the existing site
  description. The two long paragraphs move below the fold to a short «Τι είναι οι Κοόρτες»
  section.
- **The figure:** Greece's population on 1 January of the latest year, from the data, as large
  as the head, its label under it in muted text. The only number on the first screen; it comes
  inline from the pipeline like every other.
- **The action:** the cohort finder moves up into the hero. Typing a year writes the existing
  sentence and **marks that cohort's bar on the pyramid** (an ink outline and a label with the
  age now and in {year}). That link between field and chart is the signature: the visitor finds
  themself in the population. It needs a small change in `cohort.js` (a `data-` attribute the
  CSS highlights). Without scripts the field stays hidden and the table stays the finder, as
  now.
- **The sheet:** the pyramid sits on the paper colour under a 2px ink rule, like a page of the
  yearbook laid on the surface. Its titles drop to one line (the sheet's head), so the hero has
  one h1 and no competing h2 or h3.
- **Motion:** once, on load, the {now} bars grow outward from the axis (`transform` only,
  600ms, staggered by age band), then the {year} outline fades in. Only under
  `prefers-reduced-motion: no-preference`; otherwise the chart is simply drawn. The chart is
  visible with scripts off.

## 7. Below the hero

Same content, reordered by what a visitor came for, each section a different composition:

1. **Hero** (above).
2. **The balance** (`home_balance` text and the KPIs): a ruled row, hairlines between the
   figures, no boxes; the focus figure in accent.
3. **The first indicator chart**, across the page width on the sheet.
4. **The chapters** as an index: each a row (title, one line, its key chart small), not cards.
5. **What this is**: the two paragraphs from the old hero, and how each number is sourced.
6. **Footer.**

## 8. Footer

The site has none today. Proposed: a band on the surface colour, 2px ink rule at its top,
about 280px tall, on the header's columns.

```
Κοόρτες                          Εξερεύνηση      Μέθοδος          Ανοιχτά
Ανοιχτό παρατηρητήριο για τη     Κεφάλαια        Ορισμοί          Κώδικας (GitHub)
δημογραφία της Ελλάδας.          Δείκτες         Πηγές            Δεδομένα (λήψη)
                                 Περιφέρειες     Διορθώσεις       Άδειες
                                 Προβολές
──────────────────────────────────────────────────────────────────────────────
Δεδομένα: έκδοση {release}, {date}        Υπεύθυνος έκδοσης: {editor}
```

- The wordmark and the site description, read from `_quarto.yml`, not retyped.
- Three columns of real links. «Άδειες» links to one licence section; the terms are not copied
  into the footer (ADR 0006).
- The colophon: the data release and its date from the same source as `release()` in
  `pages.js` (one place for every page instead of the home page only), and the responsible
  editor.
- No review tier, no AI line (ADR 0010).
- Built with Quarto's `page-footer` and a generated include, so the links come from the
  navbar's list, not a second copy.

## 9. Finish details

- `:active` on links, buttons, the toggle and summaries; `text-wrap: balance` on headings,
  `pretty` on body (the two lint items).
- One radius, 2px, on controls only; tables, cards and charts square.
- Depth from a paper step and rules only; no shadows.
- Tables: a 2px ink rule under the head, hairlines between rows, figures right-aligned.
- The 404 page and the OG image take the new header, colours and wordmark.

## 10. Phases (one pull request each)

| # | Change | Files | Check |
|---|---|---|---|
| 1 | Colour tokens; dark tokens under Quarto's class; axe in real dark mode | `design/tokens.json`, `design/src/build.js`, `site/test/axe.spec.js` | design tests, axe light and dark |
| 2 | Type scale and roles; finish items | `design/tokens.json`, `site/styles.css` | lint clean, font test |
| 3 | Header: five destinations, «Μέθοδος» menu, visible search, states | `site/_quarto.yml`, `site/styles.css` | keyboard test, axe |
| 4 | Footer and colophon | `site/_quarto.yml`, `site/src/pages.js`, `site/texts.yaml`, `site/styles.css` | link test |
| 5 | Hero: Counter layout, figure, cohort mark on the pyramid, load motion | `site/src/pages.js`, `site/cohort.js`, `site/styles.css`, `site/texts.yaml`, `charts/` if the bar needs a hook | motion test, fold check at 1280 × 800 |
| 6 | Home sections reordered; chapters as an index | `site/src/pages.js`, `site/styles.css` | visual check, screenshots |

Phases 3 and 4 both touch `_quarto.yml` and `styles.css`, so they go in order. Phase 5 is the
largest and the one to see in a preview before it merges.

## Open questions for the editor

1. Fewer header links: is «Διάρκεια ζωής» better under «Δείκτες» or as a chapter?
2. The hero head «Πόσοι είμαστε, και πόσοι θα είμαστε»: approve, or give another line.
3. The editor's name in every page's footer, or only on an «About» page?
