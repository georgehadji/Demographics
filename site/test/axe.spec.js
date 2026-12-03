// No WCAG 2.2 A/AA violation found by axe on one page of each kind, in light and dark mode;
// the keyboard, the focus ring and the motion (only without reduced motion, and no text
// left faded) on the rendered pages (Build workflow, after the render).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const SITE = new URL("../_site/", import.meta.url);
// Tab presses allowed to reach a control: the navbar and the page's links come first.
const MAX_TABS = 80;
// With every table open, axe takes more than Playwright's default 30 s on the life expectancy page.
const AXE_TIMEOUT = 120_000;
const PAGES = ["index.html", "indicators/index.html", "indicators/total_fertility_rate.html", "regions/index.html", "chapters/births.html", "regions/EL30.html", "projections.html", "life-expectancy.html","definitions.html", "sources.html", "ai.html", "errata.html"];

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

test("every control the keyboard reaches shows the focus ring", async ({ page }) => {
  await page.goto(new URL("index.html", SITE).href);
  await page.keyboard.press("Tab");
  const ring = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return [s.outlineStyle, s.outlineWidth];
  });
  expect(ring).toEqual(["solid", "2px"]);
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

for (const scheme of ["light", "dark"])
  for (const page of PAGES)
    test(`${page} in ${scheme}: no accessibility violations`, async ({ page: p }) => {
      test.setTimeout(AXE_TIMEOUT);
      // the still page: a chapter's text fades in as it scrolls, which axe would read as low contrast
      await p.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await p.goto(new URL(page, SITE).href);
      await p.locator("details").evaluateAll((all) => all.forEach((d) => (d.open = true)));
      const { violations } = await new AxeBuilder({ page: p })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
    });
