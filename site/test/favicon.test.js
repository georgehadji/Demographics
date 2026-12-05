import assert from "node:assert/strict";
import test from "node:test";
import { hexTokens } from "../../design/src/build.js";
import { favicon } from "../src/favicon.js";

test("the favicon is an SVG in the accent colour of each mode, from the tokens", () => {
  const svg = favicon();
  const { light, dark } = hexTokens();
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 32 32">/);
  assert.ok(svg.includes(`fill:${light["color-accent"]}`) && svg.includes(`fill:${dark["color-accent"]}`));
  assert.equal((svg.match(/<rect /g) ?? []).length, 4);
});
