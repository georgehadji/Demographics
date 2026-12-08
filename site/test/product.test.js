// The gateway to the data product, on a minimal product written here (hand-written rows,
// not data; built at test time so line endings cannot change the hashes).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { chart as draw } from "../src/figure.js";
import { fact, load, PROVENANCE } from "../src/product.js";

const HEADER =
  "metric,definition_id,geo_code,geo_vintage,period,sex,age,value,unit,source,dataset_code,source_url,vintage,retrieved_at,transform_version,nature,status,break_in_series,scenario_id,interval";
const row = (geo, period, value, nature, status, source = "Eurostat") =>
  `population,population_1jan@v1,${geo},NUTS2024,${period},total,total,${value},persons,${source},demo_pjan,https://example.org/demo_pjan,2026-09-15,2026-10-02T00:00:00.000000+0000,1,${nature},${status},false,,`;
const FILES = {
  population: [
    row("EL", "2022", "", "observed", "not_available"),
    row("EL", "2023", "10400000.0", "official_estimate", "final"),
    row("EL", "2024", "10390000.5", "official_estimate", "provisional"),
    row("EL", "2050", "9000000.0", "projected", "final"),
    row("PT", "2023", "10500000.0", "official_estimate", "final"),
  ],
  tampered: [row("EL", "2023", "1.0", "observed", "final")],
  unsourced: [row("EL", "2023", "1.0", "observed", "final", "")],
  unlisted: [row("EL", "2023", "1.0", "observed", "final")],
  rounded: [row("EL", "2023", "46.667", "derived", "final")],
  byAge: ["0", "1", "95+"].map((a) => row("EL", "2023", "0.5", "official_estimate", "final").replace(",total,total,", `,total,${a},`)),
  // a pyramid's two files: men and women by age, a broad group, another year and a scenario to leave out
  now: ["male", "female"].flatMap((s) =>
    ["0", "1", "2+", "0-14"].flatMap((a) => ["2024", "2025"].map((p) => row("EL", p, "5.0", "official_estimate", "final").replace(",total,total,", `,${s},${a},`))),
  ),
  then: ["male", "female"].flatMap((s) =>
    ["0", "1", "2+"].flatMap((a) => [
      row("EL", "2050", "4.0", "projected", "final").replace(",total,total,", `,${s},${a},`),
      row("EL", "2050", "3.0", "scenario", "final").replace(",total,total,", `,${s},${a},`).replace(/,false,,$/, ",false,s1,"),
      row("EL", "2060", "2.0", "projected", "final").replace(",total,total,", `,${s},${a},`),
    ]),
  ),
};
// a derived indicator carries the official value's decimals in the manifest
const DECIMALS = { rounded: 1 };
const DIR = mkdtempSync(join(tmpdir(), "kohortes-"));
// a chart writes its CSV and SVG files here, not into site/downloads
const OUT = pathToFileURL(mkdtempSync(join(tmpdir(), "kohortes-downloads-")) + "/");
const chart = (dir, spec, path) => draw(dir, spec, path, OUT);
const manifest = {};
for (const [name, rows] of Object.entries(FILES)) {
  const text = [HEADER, ...rows].join("\n") + "\n";
  writeFileSync(join(DIR, `${name}.csv`), text);
  const sha = name === "tampered" ? "0".repeat(64) : createHash("sha256").update(text).digest("hex");
  if (name !== "unlisted") manifest[name] = { files: { [`${name}.csv`]: sha }, decimals: DECIMALS[name] };
}
writeFileSync(join(DIR, "manifest.json"), JSON.stringify(manifest));

test("a fact is the formatted value with its source", () => {
  assert.equal(fact(DIR, "population", "EL", "2023"), '<span class="fact" title="Πηγή: Eurostat · demo_pjan · έκδοση 2026-09-15">10.400.000</span>');
});

test("a derived value is shown to the decimals the manifest gives", () => {
  assert.match(fact(DIR, "rounded", "EL", "2023"), />46,7</);
});

test("a provisional or projected fact says so in the text", () => {
  assert.match(fact(DIR, "population", "EL", "2024"), />10.390.000,5<span class="fact-note"> \(προσωρινή\)<\/span></);
  assert.match(fact(DIR, "population", "EL", "2050"), />9.000.000<span class="fact-note"> \(προβολή\)<\/span></);
});

test("a missing or unavailable value stops the render", () => {
  assert.throws(() => fact(DIR, "population", "EL", "1800"), /0 values in the data product/);
  assert.throws(() => fact(DIR, "population", "EL", "2023", "female"), /0 values/);
  assert.throws(() => fact(DIR, "population", "EL", "2022"), /not_available/);
});

test("a value without provenance stops the render", () => {
  assert.throws(() => load(DIR, "unlisted"), /not in the data product manifest/);
  assert.throws(() => load(DIR, "tampered"), /sha256 differs/);
  assert.throws(() => load(DIR, "unsourced"), /no source/);
  assert.throws(() => load(undefined, "population"), /KOHORTES_DATA/);
});

test("the provenance fields are fields of the contract", () => {
  const contract = readFileSync(new URL("../../pipeline/src/grpop/provenance.py", import.meta.url), "utf8");
  for (const f of PROVENANCE) assert.match(contract, new RegExp(`^    ${f}: `, "m"), f);
});

test("a chart gives the figure in both modes, its table and its CSV", () => {
  const html = chart(DIR, { type: "line", data: "population", geo: ["EL", "PT"], title: "Τίτλος", labels: { EL: "Ελλάδα" } });
  assert.equal(html.match(/<figure/g).length, 2);
  assert.match(html, /class="kh-light"/);
  assert.match(html, /class="kh-dark"/);
  // the table sits in a scroll region the keyboard reaches, so a phone never cuts it off
  assert.match(html, /<details><summary>Πίνακας δεδομένων<\/summary><div class="kh-scroll" role="region" aria-label="Πίνακας δεδομένων" tabindex="0"><table>/);
  // the CSV and the SVG are files beside the site, named by the chart's anchor, not inlined
  assert.match(html, /download="population.csv" href="\/downloads\/fig-chart.csv" aria-label="Λήψη CSV">CSV</);
  assert.match(html, /download="population.svg" href="\/downloads\/fig-chart.svg" aria-label="Λήψη SVG">SVG</);
  // Excel is written with the chart; PNG and PDF are made from the SVG after the render (src/images.js)
  assert.match(html, /download="population.xlsx" href="\/downloads\/fig-chart.xlsx" aria-label="Λήψη Excel">Excel</);
  // the five downloads are a row of targets (styles.css .kh-downloads), not text with dots between
  assert.match(html, /<p class="kh-downloads"><span>Λήψη<\/span><a download="population.csv"/);
  assert.match(html, /download="population.png" href="\/downloads\/fig-chart.png" aria-label="Λήψη PNG">PNG</);
  assert.match(html, /download="population.pdf" href="\/downloads\/fig-chart.pdf" aria-label="Λήψη PDF">PDF</);
  assert.equal(readFileSync(new URL("fig-chart.xlsx", OUT)).subarray(0, 2).toString(), "PK");
  assert.doesNotMatch(html, /href="data:/);
  const svg = readFileSync(new URL("fig-chart.svg", OUT), "utf8");
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.match(readFileSync(new URL("fig-chart.csv", OUT), "utf8"), /^metric,/);
  // the source under each figure is closed until the reader opens it; the SVG file keeps it open
  const closed = html.match(/<figcaption[^>]*><details class="kh-source"><summary>Πηγή<\/summary>Eurostat · demo_pjan · έκδοση 2026-09-15/g);
  assert.equal(closed?.length, 2);
  assert.doesNotMatch(html, /<details class="kh-source" open/);
  assert.match(svg, /Πηγή: Eurostat/);
  // the alt text in view, after the figure and without the title
  assert.match(html, /<\/div><details class="kh-summary"><summary>Σε αριθμούς<\/summary><p>Ελλάδα: από [^<]+\.<\/p><\/details>/);
  assert.throws(() => chart(DIR, { type: "pie", data: "population", geo: ["EL"], title: "x" }), /the site draws line/);
  // the source panel: every field from the rows, the definition as text, the sources page linked
  const [, panel] = html.split('<details class="kh-sources">');
  assert.ok(panel, "no source panel");
  for (const field of ["Eurostat", 'href="https://example.org/demo_pjan">demo_pjan</a>', "έκδοση 2026-09-15", "λήψη 2026-10-02", "ορισμός population_1jan@v1 ·", "μετασχηματισμός 1"])
    assert.ok(panel.includes(field), field);
  // no link to a file of the repository: the sources page is the site's own
  assert.doesNotMatch(panel, /github\.com|\.yaml/);
  assert.match(panel, /<a href="\/sources\.html">/);
  assert.throws(() => chart(DIR, { type: "tiles", data: "population", geo: ["EL"], layout: "../x", title: "x" }), /not a reference table name/);
});

test("a chart carries its anchor, a link to it and how to cite it", () => {
  const html = chart(DIR, { type: "line", data: "population", geo: ["EL"], title: "Τίτλος", labels: { EL: "Ελλάδα" }, page: "indicators/population.html" }, "indicators/population.json");
  assert.match(html, /<div class="kh-chart kh-line" id="fig-indicators-population">/);
  assert.match(html, /<a href="#fig-indicators-population">Σύνδεσμος στο γράφημα<\/a>/);
  const [, cite] = html.match(/<p class="kh-cite"><strong>Τρόπος παραπομπής\.<\/strong> (.+?)<\/p><\/details>/); // inside the source panel
  assert.match(cite, /^Chatzivantsidis, Georgios-Chrysovalantis\. Kohortes: [^.]+: /); // author, work, the chart's title
  assert.match(cite, /Eurostat \(demo_pjan, έκδοση 2026-09-15\)/);
  assert.match(cite, /href="https:\/\/[^"]+\/indicators\/population\.html#fig-indicators-population"/);
  assert.match(cite, /href="https:\/\/doi\.org\/10\.5281\/zenodo\.23139190"/);
});

test("a chart of several files draws each as its own series, named by its label", () => {
  const html = chart(DIR, { type: "line", data: ["population", "rounded"], geo: ["EL"], title: "Τίτλος", labels: { EL: "Ελλάδα", rounded: "άλλο" } });
  const summary = html.match(/<details class="kh-summary"><summary>[^<]+<\/summary><p>(.+?)<\/p>/)[1];
  assert.match(summary, /Ελλάδα: από /);
  assert.match(summary, /Ελλάδα \(άλλο\): από 46,667 \(2023\)/);
  assert.match(html, /download="population\+rounded.csv"/);
  assert.throws(() => chart(DIR, { type: "line", data: ["population", "unlisted"], geo: ["EL"], title: "x" }), /unlisted/);
});

test("ages single keeps the single years of age only, for a Lexis surface", () => {
  const spec = { type: "lexis", data: "byAge", geo: ["EL"], title: "x" };
  assert.throws(() => chart(DIR, spec), /single years of age, not 95\+/);
  const [, table] = chart(DIR, { ...spec, ages: "single" }).split("<table>");
  assert.doesNotMatch(table, /95\+/);
  assert.throws(() => chart(DIR, { ...spec, ages: "all" }), /only single, open are known/);
});

test("a pyramid takes both sexes, every age once, and one period of each file", () => {
  const spec = { type: "pyramid", data: ["now", "then"], geo: ["EL"], sex: ["male", "female"], ages: "open", periods: { now: "2025", then: "2050" }, focus: "EL", period: "2025", title: "x", labels: { EL: "Ελλάδα" } };
  chart(DIR, spec, "pyr.json");
  const rows = readFileSync(new URL("fig-pyr.csv", OUT), "utf8").trim().split("\n").slice(1);
  // 2 files x 2 sexes x 3 ages: no broad group (0-14), no other year, no scenario
  assert.equal(rows.length, 12);
  assert.ok(rows.every((r) => /,EL,NUTS2024,(2025|2050),(male|female),(0|1|2\+),/.test(r)), rows.join("\n"));
  assert.throws(() => chart(DIR, { ...spec, data: "now", periods: { now: "2025" } }), /name each file of a list/);
});

test("a file is read once per process, and its rows cannot be changed", () => {
  const rows = load(DIR, "population");
  assert.equal(load(DIR, "population"), rows);
  assert.ok(Object.isFrozen(rows) && rows.every(Object.isFrozen));
  assert.throws(() => {
    rows[0].value = 1;
  }, TypeError);
  // a read that fails its checks is not cached: it fails every time
  for (let i = 0; i < 2; i++) assert.throws(() => load(DIR, "tampered"), /sha256 differs/);
});

test("text and data URLs are escaped, and only https URLs become links", async () => {
  const { escape, safeUrl } = await import("../src/product.js");
  assert.equal(escape(`<a href="x" onclick='y'>&`), "&#60;a href=&#34;x&#34; onclick=&#39;y&#39;&#62;&#38;");
  assert.equal(safeUrl("https://example.org/?a=1&b=2"), "https://example.org/?a=1&#38;b=2");
  for (const url of ["javascript:alert(1)", "data:text/html,x", "http://example.org", " https://x"]) assert.throws(() => safeUrl(url), /not an https URL/);
});

test("a chart's parts come in the order src/search.js cuts from the search index", async () => {
  const { PARTS } = await import("../src/search.js");
  const html = chart(DIR, { type: "line", data: "population", geo: ["EL"], title: "x", labels: { EL: "EL" } });
  let at = 0;
  for (const [open, close] of PARTS) {
    const start = html.indexOf(open, at);
    assert.ok(start >= at, open);
    at = html.indexOf(close, start);
    assert.ok(at > start, close);
  }
});
