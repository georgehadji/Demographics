// The PNG and PDF of every chart, made from its SVG after the render: each _site/downloads/<id>.svg
// is drawn in Chromium (Playwright) with the site's fonts and saved beside it as <id>.png (twice
// the SVG's size) and <id>.pdf (one page of the SVG's size, vector). The SVG already holds the
// chart's title, source and background, so nothing is added.
//   node src/cli.js images   (PW_CHANNEL=chrome where Playwright's own Chromium is not installed)
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { chromium } from "@playwright/test";

const PAGES = 4;

/** Writes the .png and .pdf of every .svg in `<site>/downloads`; returns how many SVG files it drew. */
export async function writeImages(site) {
  const dir = join(site, "downloads");
  const files = readdirSync(dir).filter((f) => f.endsWith(".svg"));
  // a page made by setContent may not read file: urls, so the font files are served from a made-up host
  const HOST = "https://kohortes-fonts.invalid/";
  const fonts = readFileSync(join(site, "_brand", "fonts.css"), "utf8").replaceAll('url("fonts/', `url("${HOST}`);
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
  try {
    const context = await browser.newContext({ deviceScaleFactor: 2 });
    await context.route(`${HOST}*`, (route) =>
      route.fulfill({ path: join(site, "_brand", "fonts", basename(new URL(route.request().url()).pathname)), headers: { "access-control-allow-origin": "*" } }),
    );
    const queue = [...files];
    const worker = async () => {
      const page = await context.newPage();
      for (let file = queue.shift(); file; file = queue.shift()) {
        const svg = readFileSync(join(dir, file), "utf8");
        const size = svg.match(/^<svg[^>]* width="([\d.]+)"[^>]* height="([\d.]+)"/);
        if (!size) throw new Error(`${file}: no width and height on the svg element`);
        const [width, height] = [Math.ceil(+size[1]), Math.ceil(+size[2])];
        await page.setViewportSize({ width, height });
        await page.setContent(`<!doctype html><meta charset="utf-8"><style>${fonts}html,body{margin:0}svg{display:block}@page{size:${width}px ${height}px;margin:0}</style>${svg}`);
        await page.evaluate(() => document.fonts.ready);
        const base = join(dir, file.slice(0, -4));
        await page.screenshot({ path: `${base}.png` });
        await page.pdf({ path: `${base}.pdf`, width: `${width}px`, height: `${height}px`, printBackground: true, pageRanges: "1" });
      }
    };
    await Promise.all(Array.from({ length: PAGES }, worker));
  } finally {
    await browser.close();
  }
  return files.length;
}
