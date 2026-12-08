// The cohort finder (src/cohort.js) and the script that fills its sentence (cohort.js),
// on a minimal data product written here (hand-written rows, not data).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { cohort } from "../src/cohort.js";

const HEADER =
  "metric,definition_id,geo_code,geo_vintage,period,sex,age,value,unit,source,dataset_code,source_url,vintage,retrieved_at,transform_version,nature,status,break_in_series,scenario_id,interval";
const row = (period, age, value, nature, scenario = "") =>
  `population,population_1jan@v1,EL,NUTS2024,${period},total,${age},${value},persons,Eurostat,demo_pjan,https://example.org/x,2026-09-15,2026-10-02T00:00:00.000000+0000,1,${nature},final,false,${scenario},`;
const DIR = mkdtempSync(join(tmpdir(), "kohortes-cohort-"));
const FILES = {
  // ages 0, 1 and 2 in 2025, the open class, and an older year
  seen: [row("2024", "0", "9.0", "official_estimate"), ...["0", "1", "2", "100+"].map((a, i) => row("2025", a, `${100 + i}.0`, "official_estimate"))],
  // in 2030 the projection has ages 5 and 6 (the cohorts of age 0 and 1), not 7; a scenario to leave out
  ahead: [row("2030", "5", "80.0", "projected"), row("2030", "6", "70.0", "projected"), row("2030", "7", "1.0", "scenario", "s1")],
};
const manifest = {};
for (const [name, rows] of Object.entries(FILES)) {
  const text = [HEADER, ...rows].join("\n") + "\n";
  writeFileSync(join(DIR, `${name}.csv`), text);
  manifest[name] = { files: { [`${name}.csv`]: createHash("sha256").update(text).digest("hex") } };
}
writeFileSync(join(DIR, "manifest.json"), JSON.stringify(manifest));

test("every single-age cohort of the latest year, with its count now and in the projected year", () => {
  const html = cohort(DIR, "seen", "ahead", "2030");
  const rows = [...html.matchAll(/<tr data-born="(\d+)">(.+?)<\/tr>/g)];
  // oldest first; born in P - age - 1; the open class is no cohort
  assert.deepEqual(rows.map(([, born]) => born), ["2022", "2023", "2024"]);
  const cells = (i) => [...rows[i][2].matchAll(/<td>(.*?)<\/td>/g)].map(([, c]) => c);
  assert.equal(cells(2)[1], "0");
  assert.match(cells(2)[2], /^<span class="fact"[^>]*>100<\/span>$/);
  assert.equal(cells(2)[3], "5");
  assert.match(cells(2)[4], />80<span class="fact-note"> \(προβολή\)<\/span><\/span>$/);
  // the projection gives no value for age 7 in 2030 (a scenario is not the projection)
  assert.deepEqual(cells(0).slice(3), ["", ""]);
  // the form waits for the script; without it the table is the finder
  assert.match(html, /<form class="kh-cohort-form" hidden><label for="kh-born">[^<]+<\/label><input id="kh-born" type="number" inputmode="numeric" placeholder="\d{4}" min="2022" max="2024"><\/form>/);
  assert.match(html, /<p class="kh-cohort-out" role="status" aria-live="polite"><\/p>/);
  assert.match(html, /<script src="\/cohort.js" defer><\/script>/);
  assert.doesNotMatch(html, /\{(now|year|born|age_now|count_now|age_then|count_then)\}/);
  assert.throws(() => cohort(DIR, "seen", "ahead", "2040"), /no single ages for Greece in seen 2025 or ahead 2040/);
});

test("the script copies the row of the year typed into the sentence, and computes nothing", () => {
  // the pyramid beside the finder: every bar carries its profile and age (charts/src/pyramid.js)
  const bars = (profile) => `<g data-profile="${profile}">${["0", "1", "2", "5", "6"].map((a) => `<rect data-age="${a}"></rect>`).join("")}</g>`;
  const html = `<svg>${bars("main")}${bars("compare")}</svg>` + cohort(DIR, "seen", "ahead", "2030");
  const { window } = new JSDOM(html, { runScripts: "outside-only" });
  try {
    window.CSS ??= { escape: (s) => s.replace(/"/g, '\\"') };
    window.eval(readFileSync(new URL("../cohort.js", import.meta.url), "utf8"));
    const { document } = window;
    const input = document.querySelector("#kh-born");
    const out = document.querySelector(".kh-cohort-out");
    assert.equal(document.querySelector(".kh-cohort-form").hidden, false);
    const type = (value) => {
      input.value = value;
      input.dispatchEvent(new window.Event("input"));
      return out.textContent.replace(/\s+/g, " ");
    };
    const said = type("2024");
    assert.match(said, /2024/);
    assert.match(said, / 0 /);
    assert.match(said, /100/);
    assert.match(said, /80 \(προβολή\)/);
    assert.equal(document.querySelectorAll("tr.kh-current").length, 1);
    // the cohort's bars: age 0 now on the bars, age 5 in 2030 on the outline
    const marked = () => [...document.querySelectorAll("rect.kh-marked")].map((r) => `${r.parentNode.dataset.profile} ${r.dataset.age}`);
    assert.deepEqual(marked(), ["main 0", "compare 5"]);
    // no projected value: the other sentence, without the projection's count
    assert.doesNotMatch(type("2022"), /προβολή\)/);
    assert.deepEqual(marked(), ["main 2"]);
    // a year with no cohort clears the sentence and the highlight
    assert.equal(type("1800"), "");
    assert.equal(document.querySelectorAll("tr.kh-current").length, 0);
    assert.deepEqual(marked(), []);
  } finally {
    window.close();
  }
});
