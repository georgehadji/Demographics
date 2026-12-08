// The fonts the site serves itself: the token families, Greek and Latin, each file there.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { resolve } from "../../design/src/tokens.js";
import { faces, writeFonts } from "../src/fonts.js";

test("every font face is a token family, Greek and Latin, with its file and character range", () => {
  const tokens = resolve().light;
  const all = faces();
  assert.deepEqual([...new Set(all.map((f) => f.family))].sort(), [tokens["font-family"], tokens["font-family-prose"]].sort());
  for (const f of all) {
    assert.ok(existsSync(f.from), f.from);
    assert.match(f.range, /^U\+[0-9A-F]/);
  }
  // Greek is covered in every weight of every family
  for (const family of new Set(all.map((f) => f.family)))
    for (const weight of new Set(all.filter((f) => f.family === family).map((f) => f.weight)))
      assert.ok(all.some((f) => f.family === family && f.weight === weight && f.range.includes("U+0370")), `${family} ${weight}`);
});

test("the first screen's fonts are preloaded: the prose face's Greek 400 and 700, files that exist", () => {
  const dir = pathToFileURL(mkdtempSync(join(tmpdir(), "fonts-")) + "/");
  writeFonts(dir);
  const tags = readFileSync(new URL("fonts-preload.html", dir), "utf8").trim().split("\n");
  assert.deepEqual(tags.map((t) => t.match(/literata-greek-(\d+)-normal/)?.[1]).sort(), ["400", "700"]);
  for (const tag of tags) {
    assert.match(tag, /^<link rel="preload" href="\/_brand\/fonts\/[^"]+\.woff2" as="font" type="font\/woff2" crossorigin>$/);
    assert.ok(existsSync(new URL(tag.match(/\/_brand\/(fonts\/[^"]+)"/)[1], dir)));
  }
});

// Quarto rewrites a root path ("/_brand/…") in a CSS file under _brand/ into ".._brand/…", a 404
test("fonts.css points at its files relative to itself", () => {
  const dir = pathToFileURL(mkdtempSync(join(tmpdir(), "fonts-")) + "/");
  writeFonts(dir);
  const urls = [...readFileSync(new URL("fonts.css", dir), "utf8").matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(urls.length > 0);
  for (const url of urls) {
    assert.match(url, /^fonts\/[^/]+\.woff2$/);
    assert.ok(existsSync(new URL(url, dir)), url);
  }
});
