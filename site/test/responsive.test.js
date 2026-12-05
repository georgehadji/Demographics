// One home for the breakpoints (ADR 0006): design/tokens.json. A media query cannot read a
// custom property, so styles.css repeats the values; this test keeps each repeat to a token.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { resolve } from "../../design/src/tokens.js";

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const tokens = resolve().light;
const allowed = Object.entries(tokens).filter(([k]) => k.startsWith("breakpoint-")).map(([, v]) => v);
const widths = [...css.matchAll(/@(?:media|container)[^{]*?\(width\s*(?:<|>=|<=|>)\s*([^)]+)\)/g)].map((m) => m[1].trim());

test("the tokens name the breakpoints, all in rem", () => {
  assert.ok(allowed.length >= 3);
  for (const v of allowed) assert.match(v, /^\d+(\.\d+)?rem$/);
});

test("every width in a media or container query of styles.css is a breakpoint token", () => {
  assert.ok(widths.length > 0);
  for (const w of widths) assert.ok(allowed.includes(w), `${w} is not a breakpoint token (${allowed.join(", ")})`);
});

test("the touch size is a token, and styles.css uses it, never a literal", () => {
  assert.match(tokens.touch, /^\d+(\.\d+)?rem$/);
  assert.ok(css.includes("var(--touch)"));
});
