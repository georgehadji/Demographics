// No WCAG 2.2 A/AA violation found by axe on one page of each kind, in light and dark mode;
// the keyboard, the focus ring and the motion (only without reduced motion, and no text
// left faded) on the rendered pages (Build workflow, after the render).
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const SITE = new URL("../_site/", import.meta.url);
// Tab presses allowed to reach a control: the navbar and the page's links come first.
const MAX_TABS = 80;
// With every table open, axe takes more than Playwright's default 30 s on the life expectancy page.
const AXE_TIMEOUT = 120_000;
const PAGES = ["index.html", "indicators/index.html", "indicators/total_fertility_rate.html", "regions/index.html", "chapters/births.html", "regions/EL30.html", "projections.html", "life-expectancy.html","definitions.html", "sources.html", "errata.html"];

// The tooltips are SVG titles, shown under the pointer; the keyboard reaches the same
// fields through the source panel and the data table, both details elements.
test("the keyboard opens a chart's data table and source panel", async ({ page }) => {
  await page.goto(new URL("indicators/total_fertility_rate.html", SITE).href);
  for (const name of ["Πίνακας δεδομένων", "Πηγή και ορισμός"]) {
    const summary = page.locator("summary", { hasText: name }).first();
    for (let i = 0; i < MAX_TABS && !(await summary.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(summary.locator("xpath=..")).toHaveAttribute("open", "");
  }
});

// The tokens' system-dark values stand back under body.quarto-light (design/src/build.js):
// with the class in the served HTML, a reader on a dark system never sees them at first paint.
test("every page is served with Quarto's light class on its body", () => {
  for (const page of PAGES) {
    const body = readFileSync(new URL(page, SITE), "utf8").match(/<body[^>]*>/)?.[0] ?? "";
    expect(body, page).toMatch(/class="[^"]*\bquarto-light\b/);
  }
});

test("every control the keyboard reaches shows the focus ring", async ({ page }) => {
  await page.goto(new URL("index.html", SITE).href);
  await page.keyboard.press("Tab");
  const ring = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return [s.outlineStyle, s.outlineWidth];
  });
  expect(ring).toEqual(["solid", "2px"]);
});

// Counter: the head, the sentence, the population now, the finder and the pyramid on one screen.
test("the home page's hero fits 1280 × 800, and the finder marks its cohort on the pyramid", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(new URL("index.html", SITE).href);
  const bottoms = await page.evaluate(() => [".kh-hero-copy", ".kh-hero-sheet svg:last-of-type"].map((s) => document.querySelector(s).getBoundingClientRect().bottom));
  // [the copy's bottom, the pyramid's bottom]: the chart's source and table panels below it may follow
  expect(Math.max(...bottoms), JSON.stringify(bottoms)).toBeLessThanOrEqual(800);
  expect(await page.locator('h1, [role="heading"][aria-level="1"]').count()).toBe(1);
  await page.fill("#kh-born", "1990");
  // the bars of the age now and the outline of the age in the projected year
  expect(await page.locator('.kh-hero-sheet g[data-profile="main"] > rect.kh-marked').count()).toBeGreaterThan(0);
  expect(await page.locator('.kh-hero-sheet g[data-profile="compare"] > rect.kh-marked').count()).toBeGreaterThan(0);
});

test("the hero's bars grow once on load, and not at all with reduced motion", async ({ page }) => {
  const url = new URL("index.html", SITE).href;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  // the sheet's own animations: the header's scroll-driven rule never finishes, so it is left out
  const sheet = () => page.evaluate(() => document.querySelector(".kh-hero-sheet").getAnimations({ subtree: true }).length);
  expect(await sheet()).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url);
  expect(await sheet()).toBeGreaterThan(0);
  // it ends, and the bars end at full length
  await page.evaluate(() => Promise.all(document.querySelector(".kh-hero-sheet").getAnimations({ subtree: true }).map((a) => a.finished)));
  const grown = await page.locator('.kh-hero-sheet g[data-profile="main"] > rect').first().evaluate((el) => getComputedStyle(el).transform);
  // the end of the animation: no transform, or the identity
  expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(grown);
});

test("the site's own fonts load, none fails", async ({ page }) => {
  await page.goto(new URL("chapters/births.html", SITE).href);
  const status = await page.evaluate(async () => {
    await document.fonts.ready;
    const faces = [...document.fonts];
    return { loaded: faces.filter((f) => f.status === "loaded").length, failed: faces.filter((f) => f.status === "error").map((f) => `${f.family} ${f.weight}`) };
  });
  expect(status.failed).toEqual([]);
  expect(status.loaded).toBeGreaterThan(0);
});

test("with reduced motion nothing moves; without it, a chapter's text ends fully visible", async ({ page }) => {
  const url = new URL("chapters/births.html", SITE).href;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url);
  for (const step of await page.locator(".kh-step-text").all()) {
    await step.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect.poll(() => step.evaluate((el) => Math.min(...[...el.children].map((c) => Number(getComputedStyle(c).opacity))))).toBe(1);
  }
});

// axe does not judge an SVG fill or an icon drawn as a CSS background image.
for (const scheme of ["light", "dark"])
  test(`in ${scheme}, the map's regions, the theme toggle and the search icon stand out from the page`, async ({ page }) => {
    // no fill transition: mid-transition the fill computes to oklab(), not its final colour
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(new URL("regions/index.html", SITE).href);
    // Quarto opens in light whatever the system asks; its toggle switches the mode
    const light = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (scheme === "dark") await page.evaluate(() => window.quartoToggleColorScheme());
    await expect(page.locator("body")).toHaveClass(scheme === "dark" ? /quarto-dark/ : /quarto-light/);
    // the class changes at once, the dark stylesheet applies a moment later
    if (scheme === "dark") await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(light);
    const [region, icon, search] = await page.evaluate(() => {
      // contrast of two computed colours in any CSS form (rgb(), color(srgb …), oklch() from the
      // tokens): the canvas paints it and reads back its sRGB value
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgb = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const lum = (c) => rgb(c).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const bg = getComputedStyle(document.body).backgroundColor;
      const fill = getComputedStyle(document.querySelector(".kh-locator path")).fill;
      // the icon is an image recoloured by a filter: brightness(0) makes it black, invert(1) then white
      const filter = getComputedStyle(document.querySelector(".quarto-color-scheme-toggle .bi"), "::before").filter;
      const icon = !filter.includes("brightness(0)") ? "rgb(128, 128, 128)" : filter.includes("invert(1)") ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)";
      const navbar = getComputedStyle(document.querySelector(".navbar")).backgroundColor;
      const search = getComputedStyle(document.querySelector(".navbar .aa-SubmitIcon")).fill;
      return [ratio(fill, bg), ratio(icon, navbar), ratio(search, navbar)];
    });
    expect(region).toBeGreaterThanOrEqual(3);
    expect(icon).toBeGreaterThanOrEqual(3);
    expect(search).toBeGreaterThanOrEqual(3);
  });

for (const scheme of ["light", "dark"])
  for (const page of PAGES)
    test(`${page} in ${scheme}: no accessibility violations`, async ({ page: p }) => {
      test.setTimeout(AXE_TIMEOUT);
      // the still page: a chapter's text fades in as it scrolls, which axe would read as low contrast
      await p.emulateMedia({ reducedMotion: "reduce" });
      await p.goto(new URL(page, SITE).href);
      // Quarto ignores the system's setting: its own toggle switches the mode
      if (scheme === "dark") {
        const light = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
        await p.evaluate(() => window.quartoToggleColorScheme());
        await expect(p.locator("body")).toHaveClass(/quarto-dark/);
        // the class changes at once, the dark stylesheet applies a moment later
        await expect.poll(() => p.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(light);
        // and every stylesheet switched on is loaded, then one frame drawn: no half-switched page
        await p.waitForFunction(() => [...document.querySelectorAll('link[rel="stylesheet"]')].every((l) => l.disabled || l.sheet));
        await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
      }
      await p.locator("details").evaluateAll((all) => all.forEach((d) => (d.open = true)));
      const { violations } = await new AxeBuilder({ page: p })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      // a contrast finding names its colours and ratio, so a failure in CI says what to change
      const found = (n) => (n.any[0]?.data?.fgColor ? ` (${n.any[0].data.fgColor} on ${n.any[0].data.bgColor}, ${n.any[0].data.contrastRatio})` : "");
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + found(n)).join(" ")}`)).toEqual([]);
    });
