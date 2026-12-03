// The search index without the charts' figures and data tables (src/search.js), on a
// hand-written page and index (not data).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chartText, trimSearch } from "../src/search.js";

const long = (word) => Array.from({ length: 60 }, (_, i) => `${word} ${i}`).join(" ");
const PAGE =
  `<p>Prose about fertility &amp; births.</p><div class="kh-chart kh-line" id="fig-x">` +
  `<div class="kh-light"><figure><style>.plot{}</style><h2>Light title</h2><svg><title>${long("tip")}</title></svg></figure></div>` +
  `<div class="kh-dark"><figure><h2>Dark title</h2><svg><text>${long("axis")}</text></svg></figure></div>` +
  `<details class="kh-summary"><summary>In numbers</summary><p>Greece: from 1 to 2.</p></details>` +
  `<details><summary>Data table</summary><table><tr><td>${long("cell")}</td></tr></table></details>` +
  `<details class="kh-sources"><summary>Source</summary></details></div>`;

test("the figures and the data table are cut from the index; prose and the summary stay", () => {
  const dir = mkdtempSync(join(tmpdir(), "kohortes-search-"));
  writeFileSync(join(dir, "page.html"), PAGE);
  const indexed = `Prose about fertility & births. Light title${long("tip")}Dark title${long("axis")}In numbersGreece: from 1 to 2.Data table${long("cell")}Source`;
  writeFileSync(join(dir, "search.json"), JSON.stringify([{ objectID: "page.html", href: "page.html#x", title: "t", section: "s", text: indexed }]));
  const [before, after] = trimSearch(dir);
  assert.ok(after < before);
  const [entry] = JSON.parse(readFileSync(join(dir, "search.json"), "utf8"));
  assert.match(entry.text, /Prose about fertility & births\./);
  assert.match(entry.text, /In numbersGreece: from 1 to 2\./);
  for (const gone of ["tip 59", "axis 59", "cell 59", "Light title", "Data table"]) assert.ok(!entry.text.includes(gone), gone);
  assert.deepEqual(Object.keys(entry), ["objectID", "href", "title", "section", "text"]);
});

test("a short part is left alone: it may be prose that also appears on the page", () => {
  assert.deepEqual(chartText('<div class="kh-light">short</div><div class="kh-dark">'), []);
});
