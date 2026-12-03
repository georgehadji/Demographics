// The social card (og.png, 1200 x 630) that links to the site show: the name and the
// description of _quarto.yml, set in the brand's fonts and colours (design/tokens.json).
// No value of the data. Run after `node src/cli.js brand`, and again after a brand change:
//   npm run og   (PW_CHANNEL=chrome where Playwright's own Chromium is not installed)
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import yaml from "js-yaml";
import { css } from "../../design/src/build.js";

const SITE = new URL("../", import.meta.url);
const { website } = yaml.load(readFileSync(new URL("_quarto.yml", SITE), "utf8"));
const fonts = readFileSync(new URL("_brand/fonts.css", SITE), "utf8").replaceAll('url("fonts/', `url("${pathToFileURL(fileURLToPath(new URL("_brand/fonts/", SITE))).href}/`);
const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const host = new URL(website["site-url"]).host;

const html = `<!doctype html><html lang="el"><head><meta charset="utf-8"><style>
${fonts}
${css()}
html, body { margin: 0; width: 1200px; height: 630px; }
body { background: var(--color-background); color: var(--color-text); font-family: var(--font-stack);
  display: grid; grid-template-rows: 1fr auto; padding: 88px 96px 72px; box-sizing: border-box;
  border-top: 16px solid var(--color-accent); }
h1 { font-family: var(--font-stack-heading); font-weight: 700; font-size: 136px; line-height: 1; margin: 0 0 40px; letter-spacing: -0.01em; }
p { font-size: 40px; line-height: 1.3; margin: 0; max-width: 21em; }
footer { font-size: 28px; color: var(--color-text-muted); }
</style></head><body><main><h1>${escape(website.title)}</h1><p>${escape(website.description)}</p></main><footer>${escape(host)}</footer></body></html>`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: fileURLToPath(new URL("og.png", SITE)) });
await browser.close();
