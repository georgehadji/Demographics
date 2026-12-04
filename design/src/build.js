// Generates dist/ from tokens.json (ADR 0006: derived files are generated, never edited):
// tokens.css (CSS variables in OKLCH), tokens.js (per-mode hex values for scales) and
// Quarto's _brand.yml / _brand-dark.yml. The dark values apply under the system's dark
// setting, data-theme="dark" or Quarto's own dark mode (body.quarto-dark, which ignores
// the system); Quarto's light mode keeps the light values whatever the system asks. The
// brand files name the font families only: the site serves the font files itself
// (site/src/fonts.js), never from Google.
import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { formatHex } from "culori";
import { MODES, resolve } from "./tokens.js";

const isColor = (v) => typeof v === "string" && v.startsWith("oklch(");
const hex = (v) => (Array.isArray(v) ? v.map(hex) : isColor(v) ? formatHex(v) : v);

function cssVars(flat) {
  return Object.entries(flat).flatMap(([name, value]) =>
    Array.isArray(value)
      ? value.map((v, i) => `  --${name}-${i + 1}: ${v};`)
      : [`  --${name}: ${value};`],
  );
}

export function css(modes = resolve()) {
  const { light } = modes;
  const font = `"${light["font-family"]}", ${light["font-fallback"]}`;
  const prose = `"${light["font-family-prose"]}", ${light["font-fallback-prose"]}`;
  const changed = (mode) =>
    Object.fromEntries(
      Object.entries(modes[mode]).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(light[k])),
    );
  const block = (selector, flat, pad = "") =>
    `${pad}${selector} {\n${cssVars(flat).map((line) => pad + line).join("\n")}\n${pad}}`;
  const dark = changed("dark");
  const system = ':root:not([data-theme="light"]):not(:has(body.quarto-light))';
  const chosen = ':root[data-theme="dark"],\n:root:has(body.quarto-dark)';
  return [
    "/* Generated from design/tokens.json by src/build.js. Do not edit. */",
    block(":root", { ...light, "font-stack": font, "font-stack-prose": prose }),
    `@media (prefers-color-scheme: dark) {\n${block(system, dark, "  ")}\n}`,
    block(chosen, dark),
    // every print value (print falls back to light), under every dark selector too, and last,
    // so a page printed in dark mode prints in the print colours
    `@media print {\n${block(`:root,\n${chosen},\n${system}`, modes.print, "  ")}\n}`,
    "",
  ].join("\n\n");
}

/** Per-mode tokens with colours as hex, the form chart scales take. */
export function hexTokens(modes = resolve()) {
  return Object.fromEntries(
    MODES.map((m) => [m, Object.fromEntries(Object.entries(modes[m]).map(([k, v]) => [k, hex(v)]))]),
  );
}

export function js(modes = resolve()) {
  return (
    "// Generated from design/tokens.json by src/build.js. Do not edit.\n" +
    `export const tokens = ${JSON.stringify(hexTokens(modes), null, 2)};\n`
  );
}

// YAML is a superset of JSON, so the brand files are written as JSON.
export function brand(mode, modes = resolve()) {
  const flat = modes[mode];
  const colors = Object.fromEntries(
    Object.entries(flat)
      .filter(([k, v]) => k.startsWith("color-") && isColor(v))
      .map(([k, v]) => [k.slice("color-".length), hex(v)]),
  );
  const family = flat["font-family"];
  const prose = flat["font-family-prose"];
  return JSON.stringify(
    {
      color: {
        palette: colors,
        background: "background",
        foreground: "text",
        primary: "accent",
      },
      typography: {
        // prose in the serif, headings in the sans that also sets the labels and figures
        base: { family: prose },
        headings: { family },
      },
    },
    null,
    2,
  ) + "\n";
}

export function build(dir = new URL("../dist/", import.meta.url)) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL("tokens.css", dir), css());
  writeFileSync(new URL("tokens.js", dir), js());
  writeFileSync(new URL("_brand.yml", dir), brand("light"));
  writeFileSync(new URL("_brand-dark.yml", dir), brand("dark"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build();
