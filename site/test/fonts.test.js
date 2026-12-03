// The fonts the site serves itself: the token families, Greek and Latin, each file there.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { resolve } from "../../design/src/tokens.js";
import { faces } from "../src/fonts.js";

test("every font face is a token family, Greek and Latin, with its file and character range", () => {
  const tokens = resolve().light;
  const all = faces();
  assert.deepEqual([...new Set(all.map((f) => f.family))].sort(), [tokens["font-family"], tokens["font-family-heading"]].sort());
  for (const f of all) {
    assert.ok(existsSync(f.from), f.from);
    assert.match(f.range, /^U\+[0-9A-F]/);
  }
  // Greek is covered in every weight of every family
  for (const family of new Set(all.map((f) => f.family)))
    for (const weight of new Set(all.filter((f) => f.family === family).map((f) => f.weight)))
      assert.ok(all.some((f) => f.family === family && f.weight === weight && f.range.includes("U+0370")), `${family} ${weight}`);
});
