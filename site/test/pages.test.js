// Pages made from the data product, on a minimal product written here (hand-written rows,
// not data), and the link check on a hand-made _site.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { brokenLinks } from "../src/links.js";
import { latest, pages, TEXTS } from "../src/pages.js";
import { latestRelease } from "../src/repo.js";

const HEADER =
  "metric,definition_id,geo_code,geo_vintage,period,sex,age,value,unit,source,dataset_code,source_url,vintage,retrieved_at,transform_version,nature,status,break_in_series,scenario_id,interval";
const row = (geo, period, value, scenario = "", nature = "official_estimate", interval = "") =>
  `population,population_1jan@v1,${geo},NUTS2024,${period},total,total,${value},persons,Eurostat,demo_pjan,https://example.org/x,2026-09-15,2026-10-02T00:00:00.000000+0000,1,${scenario ? "scenario" : nature},final,false,${scenario},${interval}`;
const DIR = mkdtempSync(join(tmpdir(), "kohortes-pages-"));
const MANIFEST = {};
const write = (file, text) => {
  writeFileSync(join(DIR, file), text);
  const name = file.replace(/\.[a-z]+$/, "");
  MANIFEST[name] = { files: { [file]: createHash("sha256").update(text).digest("hex") }, sources: [{ source_id: "eurostat_demo_pjan", sha256: "1" }] };
  writeFileSync(join(DIR, "manifest.json"), JSON.stringify(MANIFEST));
};
const csv = (...rows) => [HEADER, ...rows].join("\n") + "\n";
write("population.csv", csv(row("EL", "2023", "10.0"), row("EL", "2024", "11.0"), row("EL", "2030", "9.0", "s1"), row("EU27_2020", "2023", "450.0")));
write("population_regional.csv", csv(row("EL", "2024", "11.0"), row("EL30", "2024", "4.0"), row("EL30", "2023", "3.0")));
write("geometry_el_nuts2.geojson", JSON.stringify({ features: [{ properties: { geo_code: "EL30", name: "Αττική" } }, { properties: { geo_code: "EL43", name: "Κρήτη" } }] }));
write("projection.csv", csv(row("EL", "2025", "11.0", "", "projected"), row("EL", "2100", "8.0", "", "projected"), row("EL", "2100", "6.0", "s1")));
write("wpp.csv", csv(row("EL", "2024", "11.0", "", "projected"), row("EL", "2100", "7.0", "", "projected"), row("EL", "2100", "5.0", "", "projected", "95_lower")));
const CATALOG = {
  areas: { EL: "Ελλάδα", EU27_2020: "ΕΕ-27", EU27_2020_MEDIAN: "Διάμεσος ΕΕ-27" },
  home: ["population"],
  indicators: [{ name: "population", title: "Πληθυσμός" }],
  indicator_groups: [{ name: "population", title: "Πληθυσμός", indicators: ["population"] }],
  regions: { geometry: "geometry_el_nuts2", layout: "el_nuts2_tiles" },
  projections: { europop: "projection", wpp: "wpp", scenarios: { s1: "χαμηλότερη γονιμότητα" } },
};

/** CATALOG with one more indicator, in the first group. */
const plus = (item) => ({
  ...CATALOG,
  indicators: [...CATALOG.indicators, item],
  indicator_groups: [{ ...CATALOG.indicator_groups[0], indicators: [...CATALOG.indicator_groups[0].indicators, item.name] }],
});

test("the latest period ignores scenarios and missing values", () => {
  const rows = [
    { geo_code: "EL", period: "2024", sex: "total", age: "total", value: 1 },
    { geo_code: "EL", period: "2030", sex: "total", age: "total", value: 1, scenario_id: "s1" },
    { geo_code: "EL", period: "2025", sex: "total", age: "total", value: null },
  ];
  assert.equal(latest(rows, "EL"), "2024");
  assert.equal(latest(rows, "PT"), undefined);
});

test("the indicators index is a table per group: each row links the page, quotes Greece and the EU-27 for one year", () => {
  write("total_fertility_rate.csv", csv(row("EL", "2024", "1.3"), row("EU27_2020", "2024", "1.4")).replaceAll(",persons,", ",live births per woman,"));
  const page = pages(DIR, plus({ name: "total_fertility_rate", title: "Γονιμότητα" }))["indicators/index.qmd"];
  const head = `| ${TEXTS.indicators_index.head[0]} | Ελλάδα | ΕΕ-27 | ${TEXTS.indicators_index.head[1]} |`;
  assert.ok(page.includes(`## Πληθυσμός {#g-population}

::: {.kh-index}
${head}
|:--|--:|--:|--:|
`));
  // the unit is the data's, in Greek; the EU-27's latest year is earlier than Greece's here, so a dash
  assert.ok(page.includes(`| [Πληθυσμός](population.qmd) [άτομα]{.kh-unit} | {{< fact population EL 2024 total total >}} | ${TEXTS.indicators_index.none} | 2024 |`));
  assert.ok(page.includes("| [Γονιμότητα](total_fertility_rate.qmd) [γεννήσεις ζώντων ανά γυναίκα]{.kh-unit} | {{< fact total_fertility_rate EL 2024 total total >}} | {{< fact total_fertility_rate EU27_2020 2024 total total >}} | 2024 |"));
  assert.ok(page.includes("- [Πληθυσμός](#g-population)")); // the jump links
  assert.ok(page.includes(`<summary>${TEXTS.indicators_index.guide}</summary>`));
  assert.ok(page.includes(TEXTS.pages.indicators));
  assert.doesNotMatch(page, /kh-card/);
});

test("every indicator is in exactly one group of the indicators index", () => {
  const extra = { name: "ghost", title: "x" };
  assert.throws(() => pages(DIR, { ...CATALOG, indicator_groups: [{ ...CATALOG.indicator_groups[0], indicators: [] }] }), /exactly one of indicator_groups \(population\)/);
  assert.throws(() => pages(DIR, { ...CATALOG, indicator_groups: [{ ...CATALOG.indicator_groups[0], indicators: ["population", "population"] }] }), /population/);
  assert.throws(() => pages(DIR, { ...CATALOG, indicator_groups: [{ ...CATALOG.indicator_groups[0], indicators: ["population", extra.name] }] }), /ghost/);
  const real = JSON.parse(readFileSync(new URL("../catalog.json", import.meta.url), "utf8"));
  const grouped = real.indicator_groups.flatMap((g) => g.indicators).sort();
  assert.deepEqual(grouped, real.indicators.map((i) => i.name).sort());
});

test("an indicator page quotes its values through fact() and compares only areas with data", () => {
  const files = pages(DIR, CATALOG);
  const page = files["indicators/population.qmd"];
  // the latest value first, large, with what it is under it
  assert.match(page, /::: \{\.kh-kpi \.kh-focus\}\n\[\{\{< fact population EL 2024 total total >\}\}\]\{\.kh-kpi-value\}\n\[Ελλάδα, 2024\]\{\.kh-kpi-label\}/);
  // the chart's title states the finding from the data; what it shows is the subtitle
  const spec = JSON.parse(files["indicators/population.json"]);
  assert.equal(spec.title, "{focus}");
  assert.equal(spec.subtitle, "Πληθυσμός: Ελλάδα");
  assert.doesNotMatch(page, /fact population EU27_2020 2024/); // its latest year is 2023
  const [prose, ld] = page.split("```{=html}\n");
  assert.doesNotMatch(prose, /\d{2}\.\d/); // no value typed into the page
  // its Dataset metadata, computed from the rows and CITATION.cff
  const meta = JSON.parse(ld.match(/<script type="application\/ld\+json">(.+)<\/script>/)[1]);
  assert.equal(meta["@type"], "Dataset");
  assert.equal(meta.identifier, "https://doi.org/10.5281/zenodo.23139190");
  assert.match(meta.url, /\/indicators\/population\.html$/);
  assert.match(meta.temporalCoverage, /^\d{4}\/2024$/);
  assert.deepEqual(meta.license, ["https://ec.europa.eu/eurostat/help/copyright-notice"]);
  assert.equal(meta.creator[0].familyName, "Chatzivantsidis");
  // each spec names the page that draws it, for its citation; the home page reuses the indicator's
  assert.equal(spec.page, "indicators/population.html");
  assert.match(files["index.qmd"], /## Εκδόσεις των δεδομένων\n\n[^{]*\[10\.5281\/zenodo\.23139190\]\(https:\/\/doi\.org\/[^)]+\)/);
  // a count is drawn for Greece alone: beside the EU's it would lie flat
  assert.deepEqual(JSON.parse(files["indicators/population.json"]).geo, ["EL"]);
  assert.ok(page.includes(TEXTS.charts.line_alone.replace("{indicator}", "Πληθυσμός")));
  assert.match(files["index.qmd"], /\{\{< fact population EL 2024 total total >\}\}/);
  assert.match(files["definitions.qmd"], /\{#population-1jan-v1\}/);
  assert.match(files["sources.qmd"], /demo_pjan/);
  assert.doesNotMatch(files["sources.qmd"], /demo_find/); // only the sources the product reads
  // each definition and source is a card; the indicator's definition ends its page on the dark paper
  assert.match(files["definitions.qmd"], /::: \{\.kh-entry\}\n## [^\n]+ \{#population-1jan-v1\}/);
  assert.match(files["sources.qmd"], /::: \{\.kh-entry\}\n## Πληθυσμός την 1η Ιανουαρίου κατά ηλικία και φύλο/);
  assert.match(files["indicators/population.qmd"], /::: \{\.kh-method\}\n## Ορισμός\n\n[^]*:::\n$/);
});

test("every page explains itself in Greek: indicators, definitions, sources", () => {
  const files = pages(DIR, CATALOG);
  const page = files["indicators/population.qmd"];
  assert.ok(page.includes(TEXTS.indicators.population));
  assert.match(page, /<details class="kh-guide"><summary>Ανάγνωση του γραφήματος<\/summary>/);
  assert.match(page, /## Ορισμός\n\nΟ μόνιμος πληθυσμός[^\n]*\(\[Όλοι οι ορισμοί\]\(\/definitions\.qmd#population-1jan-v1\)\)/);
  assert.match(files["definitions.qmd"], /## Πληθυσμός την 1η Ιανουαρίου \{#population-1jan-v1\}\n\n`population_1jan@v1` · μονάδα: άτομα/);
  assert.match(files["sources.qmd"], /## Πληθυσμός την 1η Ιανουαρίου κατά ηλικία και φύλο/);
  assert.match(files["sources.qmd"], /Αναφορά: Source: Eurostat, dataset demo_pjan\n/); // the provider's credit line, filled in
  for (const name of ["index.qmd", "indicators/index.qmd", "regions/index.qmd", "regions/EL30.qmd", "projections.qmd"])
    assert.doesNotMatch(files[name], /data product|registry\]/, name);
});

test("texts.yaml explains every indicator of the catalog, and types no value", () => {
  const catalog = JSON.parse(readFileSync(new URL("../catalog.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(TEXTS.indicators).sort(), catalog.indicators.map((i) => i.name).sort());
  for (const [name, text] of [TEXTS.pages, TEXTS.indicators, TEXTS.charts, TEXTS.areas].flatMap(Object.entries)) {
    assert.doesNotMatch(text, /\d[.,]\d|\b\d{4}\b/, name); // no decimals, no years: values come from the data
    assert.match(text, /[α-ω]/, name);
  }
  assert.throws(() => pages(DIR, { ...CATALOG, indicators: [{ name: "population_regional", title: "x" }] }), /no explanation/);
});

test("every chart has its explanation in plain words after it, every placeholder filled", () => {
  write("total_fertility_rate.csv", csv(row("EL", "2024", "1.3"), row("EU27_2020_MEDIAN", "2024", "1.4")).replaceAll(",persons,", ",live births per woman,"));
  const files = pages(DIR, plus({ name: "total_fertility_rate", title: "Γονιμότητα" }));
  const about = /::: \{\.kh-about\}\n\*\*Περιγραφή του διαγράμματος\.\*\*/g;
  // each chart, then (past the wide column's end) its explanation
  const charts = Object.values(files).flatMap((text) => text.match(/\{\{< chart [^\n]*\n(?::::\n)?\n::: \{\.kh-about\}/g) ?? []);
  assert.ok(charts.length >= 5, String(charts.length));
  for (const [name, text] of Object.entries(files)) {
    // the home page shows an indicator's chart, which that indicator's page explains
    const shown = name === "index.qmd" ? 1 : 0;
    assert.equal((text.match(/\{\{< chart /g)?.length ?? 0) - shown, text.match(about)?.length ?? 0, name);
    assert.doesNotMatch(text, /«\{|\{(indicator|areas|region)\}/, name);
  }
  // a rate is drawn beside the EU, and the comparison areas are explained
  const page = files["indicators/total_fertility_rate.qmd"];
  assert.match(page, /τη μεταβολή του δείκτη «Γονιμότητα» από έτος σε έτος\. Κάθε\nγραμμή είναι μία περιοχή \(Ελλάδα και Διάμεσος ΕΕ-27\)/);
  assert.ok(page.includes(TEXTS.areas.EU27_2020_MEDIAN));
  assert.match(files["regions/EL30.qmd"], /στην Περιφέρεια «Αττική»/);
});

test("a region page compares the region with Greece, by its GISCO name; regions without data get no section", () => {
  const files = pages(DIR, CATALOG);
  const page = files["regions/EL30.qmd"];
  assert.match(page, /title: "Αττική"/);
  assert.match(page, /2024: \{\{< fact population_regional EL30 2024 total total >\}\}, Ελλάδα: \{\{< fact population_regional EL 2024/);
  assert.match(page, /\{\{< chart regions\/EL30-population\.json >\}\}/);
  const spec = JSON.parse(files["regions/EL30-population.json"]);
  // a count shows the region alone: beside the country's it would only show the country's scale
  assert.deepEqual([spec.focus, spec.geo, spec.labels.EL30], ["EL30", ["EL30"], "Αττική"]);
  assert.doesNotMatch(files["regions/EL43.qmd"], /fact/);
  // the atlas, then a card per region in Greek order, its population where it has one
  const index = files["regions/index.qmd"];
  assert.match(index, /\{\{< locator geometry_el_nuts2 >\}\}\n\n::: \{\.kh-regions\}\n- \[Αττική\]\(EL30\.qmd\)<br>2024: \{\{< fact population_regional EL30 2024 total total >\}\}\n- \[Κρήτη\]\(EL43\.qmd\)\n:::/);
  assert.match(page, /^\{\{< locator geometry_el_nuts2 EL30 >\}\}$/m);
});

test("a regional count gets proportional symbols; a regional rate a choropleth beside the tile grid", () => {
  const rate = (text) => text.replaceAll(",persons,", ",live births per woman,");
  write("total_fertility_rate.csv", rate(csv(row("EL", "2024", "1.3"))));
  write("total_fertility_rate_regional.csv", rate(csv(row("EL", "2024", "1.3"), row("EL30", "2024", "1.1"), row("EL43", "2024", "1.5"))));
  const files = pages(DIR, plus({ name: "total_fertility_rate", title: "Γονιμότητα" }));
  const map = JSON.parse(files["indicators/population-map.json"]);
  assert.deepEqual([map.type, map.geo, map.period, map.focus, map.geometry], ["symbols", ["EL30", "EL43"], "2024", null, "geometry_el_nuts2"]);
  assert.equal(files["indicators/population-tiles.json"], undefined); // the regions would lie flat under the country's line
  const regionsPart = files["indicators/total_fertility_rate.qmd"].split("## Περιφέρειες\n\n")[1];
  assert.match(regionsPart, /\{\{< chart indicators\/total_fertility_rate-map\.json >\}\}[^#]+\{\{< chart indicators\/total_fertility_rate-tiles\.json >\}\}/);
  assert.equal(JSON.parse(files["indicators/total_fertility_rate-map.json"]).type, "choropleth");
  const tiles = JSON.parse(files["indicators/total_fertility_rate-tiles.json"]);
  assert.deepEqual([tiles.type, tiles.geo, tiles.focus, tiles.layout, tiles.labels.EL43], ["tiles", ["EL30", "EL43", "EL"], "EL", "el_nuts2_tiles", "Κρήτη"]);
});

test("the projections page quotes the baseline and the WPP median, and names every scenario", () => {
  const files = pages(DIR, CATALOG);
  const page = files["projections.qmd"];
  // the first and last year of each projection as value cards
  assert.match(page, /\[\{\{< fact projection EL 2025 total total >\}\}\]\{\.kh-kpi-value\}\n\[2025\]\{\.kh-kpi-label\}[^]*\[\{\{< fact projection EL 2100 total total >\}\}\]\{\.kh-kpi-value\}/);
  assert.match(page, /\[\{\{< fact wpp EL 2024 total total >\}\}\]\{\.kh-kpi-value\}\n\[2024\]\{\.kh-kpi-label\}[^]*\[\{\{< fact wpp EL 2100 total total >\}\}\]\{\.kh-kpi-value\}\n\[2100\]\{\.kh-kpi-label\}\n:::\n::::\n\nΟ ΟΗΕ δίνει/);
  assert.match(page, /\*\*όχι πρόβλεψη\*\*/);
  assert.equal(JSON.parse(files["projections/europop.json"]).labels.s1, "χαμηλότερη γονιμότητα");
  assert.throws(() => pages(DIR, { ...CATALOG, projections: { ...CATALOG.projections, scenarios: {} } }), /no Greek name for the scenarios s1/);
});

test("life expectancy: one chart per sex and age, observed, the UN's projection and our scenario side by side", () => {
  const at = (age, sex, extra = "") => (r) => r.replace("population,population_1jan@v1", "life_expectancy,life_expectancy@v1").replace(",total,total,", `,${sex},${age},`).replace(",persons,", ",years,") + extra;
  const rows = (age) =>
    ["female", "male"].flatMap((sex) => [
      at(age, sex)(row("EL", "2024", "84.4")),
      at(age, sex)(row("EL", "2030", "86.0", "", "projected")),
      at(age, sex)(row("EL", "2030", "85.5", "kohortes_lc_drift")),
    ]);
  write("le0.csv", csv(...rows("0").filter((r) => r.includes(",2024,"))));
  write("le65.csv", csv(...rows("65").filter((r) => r.includes(",2024,"))));
  write("lewpp.csv", csv(...["0", "65"].flatMap(rows).filter((r) => r.includes(",projected,"))));
  write("lelc.csv", csv(...["0", "65"].flatMap(rows).filter((r) => r.includes(",scenario,"))));
  const life = { observed: { 0: "le0", 65: "le65" }, wpp: "lewpp", ours: "lelc", scenarios: { kohortes_lc_drift: "συνέχιση της τάσης" } };
  const catalog = { ...CATALOG, projections: { ...CATALOG.projections, life_expectancy: life } };
  const files = pages(DIR, catalog);
  const spec = JSON.parse(files["projections/life-expectancy-65-male.json"]);
  assert.deepEqual([spec.data, spec.sex, spec.age], [["le65", "lewpp", "lelc"], "male", "65"]);
  assert.equal(spec.labels.lewpp, "ΟΗΕ");
  assert.equal(spec.labels.kohortes_lc_drift, "συνέχιση της τάσης");
  const page = files["life-expectancy.qmd"];
  assert.match(files["projections.qmd"], /\[Διάρκεια ζωής\]\(life-expectancy\.qmd\)/);
  assert.match(files["indicators/index.qmd"], /\[Διάρκεια ζωής\]\(\.\.\/life-expectancy\.qmd\)/);
  assert.equal(page.match(/\{\{< chart projections\/life-expectancy-/g).length, 4);
  assert.ok(page.includes(TEXTS.pages.projections_life));
  assert.throws(() => pages(DIR, { ...catalog, projections: { ...catalog.projections, life_expectancy: { ...life, scenarios: {} } } }), /no Greek name for the scenarios kohortes_lc_drift/);
});

test("the mortality page quotes the probability of dying at each age and draws the death rates as a Lexis surface", () => {
  const at = (metric, age) =>
    row("EL", "2024", "0.003").replace("population,population_1jan@v1", `${metric},${metric}@v1`).replace(",total,total,", `,total,${age},`).replace(",persons,", ",probability,");
  write("q.csv", csv(at("probability_of_dying", "0"), at("probability_of_dying", "65")));
  write("m.csv", csv(at("age_specific_death_rate", "0"), at("age_specific_death_rate", "65")));
  const files = pages(DIR, { ...CATALOG, life_table: { rate: "m", probability: "q", ages: ["0", "65"] } });
  const page = files["indicators/mortality_by_age.qmd"];
  assert.match(page, /\[\{\{< fact q EL 2024 total 0 >\}\}\]\{\.kh-kpi-value\}\n\[0 ετών\]\{\.kh-kpi-label\}\n:::\n::: \{\.kh-kpi\}\n\[\{\{< fact q EL 2024 total 65 >\}\}\]\{\.kh-kpi-value\}\n\[65 ετών\]\{\.kh-kpi-label\}/);
  assert.ok(page.includes(TEXTS.pages.mortality_after));
  const spec = JSON.parse(files["indicators/mortality_by_age.json"]);
  assert.deepEqual([spec.type, spec.data, spec.geo, spec.ages, spec.classes], ["lexis", "m", ["EL"], "single", "quantile"]);
  assert.match(files["indicators/index.qmd"], /\[Θνησιμότητα κατά ηλικία\]\(mortality_by_age\.qmd\)/);
  assert.match(files["definitions.qmd"], /\{#probability-of-dying-v1\}/);
  assert.match(files["definitions.qmd"], /\{#age-specific-death-rate-v1\}/);
});

test("the home page opens on the pyramid now and in the projected year, then the cohort finder", () => {
  const chapters = [{ name: "births", title: "Γεννήσεις", steps: ["population"] }];
  const files = pages(DIR, { ...CATALOG, chapters, hero: { observed: "population", projected: "projection", year: "2050" } });
  const spec = JSON.parse(files["home-pyramid.json"]);
  assert.deepEqual([spec.type, spec.data, spec.sex, spec.ages, spec.focus, spec.period], ["pyramid", ["population", "projection"], ["male", "female"], "open", "EL", "2024"]);
  assert.deepEqual(spec.periods, { population: "2024", projection: "2050" });
  assert.equal(spec.page, "index.html");
  const page = files["index.qmd"];
  const at = (s) => page.indexOf(s);
  // Counter: one h1 (Quarto's title block steps aside), the sentence, the population now and the
  // finder in the copy; the pyramid on its sheet beside it; then the chart's reading and the introduction
  assert.match(page, /^pagetitle: /m);
  assert.doesNotMatch(page, /^title: /m);
  // a heading role, not an h1: Pandoc would wrap a markdown one in a section, Quarto lift a raw one into its title block
  assert.equal(page.match(/aria-level="1"/g)?.length, 1);
  assert.doesNotMatch(page, /<h1[ >]/);
  assert.equal(page.match(/^# /gm), null);
  assert.ok(page.includes(`:::: {.kh-hero .column-page}\n::: {.kh-hero-copy}\n<p class="kh-hero-head" role="heading" aria-level="1">${TEXTS.hero.head}</p>\n`));
  // the head is drawn in dots on load: hidden before first paint only for visitors who welcome motion, never lost
  assert.match(page, /prefers-reduced-motion: no-preference[^<]*kh-gen[^<]*setTimeout\(function\(\)\{document\.documentElement\.classList\.remove\("kh-gen"\)\},4000\)/);
  assert.ok(page.includes('<script type="module" src="/hero-generate.js"></script>'));
  assert.ok(page.includes("[{{< fact population EL 2024 total total >}}]{.kh-hero-figure}\n\n[κάτοικοι, 1/1/2024]{.kh-hero-figure-label}"));
  assert.ok(page.includes("{{< cohort population projection 2050 >}}\n:::\n\n::: {.kh-hero-sheet}\n{{< chart home-pyramid.json >}}\n:::\n::::\n\n::: {.kh-about}\n"));
  assert.ok(at("{{< cohort population projection 2050 >}}") < at("{{< chart home-pyramid.json >}}"));
  // by what a visitor came for: the balance and its values, the first indicator's chart on a sheet,
  // the chapters as rows, then what the site is
  const order = [TEXTS.pages.home_balance.split("\n")[0], ":::: {.kh-kpis}", "{{< chart indicators/population.json >}}", `## ${TEXTS.hero.chapters}`, "[Γεννήσεις](chapters/births.qmd)\n  ", `## ${TEXTS.hero.about}`, TEXTS.pages.home.split("\n")[0], "## Περιεχόμενο του ιστότοπου"].map(at);
  assert.ok(order.every((n, i) => n >= 0 && (i === 0 || n > order[i - 1])), String(order));
  assert.ok(page.includes("::: {.column-page .kh-sheet}\n{{< chart indicators/population.json >}}"));
  // each headline value names its source; the two official projections are cards before the chapters,
  // each one value of the projected year through fact()
  assert.match(page, /\n\[Πηγή: [^\]]+\]\{\.kh-kpi-source\}\n/);
  assert.ok(at(`## ${TEXTS.hero.projections}`) > at(":::: {.kh-kpis}") && at(`## ${TEXTS.hero.projections}`) < at(`## ${TEXTS.hero.chapters}`));
  // Greece beside the EU-27 for the home indicators: the indicators index's rows, before the projections
  assert.match(page, /\n::: \{\.kh-index\}\n\| [^\n]+\n\|:--\|--:\|--:\|--:\|\n\| \[Πληθυσμός\]\(indicators\/population\.qmd\) [^\n]*\{\{< fact population EL 2024 total total >\}\}/);
  assert.ok(at(`## ${TEXTS.hero.table}`) > at(":::: {.kh-kpis}") && at(`## ${TEXTS.hero.table}`) < at(`## ${TEXTS.hero.projections}`));
  assert.ok(page.includes("[{{< fact projection EL 2050 total total >}}]{.kh-kpi-value}"));
  assert.ok(page.includes("[{{< fact wpp EL 2050 total total >}}]{.kh-kpi-value}"));
  assert.ok(at("{{< cohort population projection 2050 >}}") < at(TEXTS.pages.home_balance.split("\n")[0]));
  assert.ok(at(TEXTS.pages.home_balance.split("\n")[0]) < at(":::: {.kh-kpis}"));
  assert.doesNotMatch(page, /\{(now|year)\}/);
  // without a hero the home page has neither
  assert.doesNotMatch(pages(DIR, CATALOG)["index.qmd"], /kh-hero|cohort/);
});

test("a chapter is a story of indicators: each its chart, what it shows and its first and latest value", () => {
  const chapters = [{ name: "births", title: "Γεννήσεις", steps: ["population"] }];
  const files = pages(DIR, { ...CATALOG, chapters });
  const page = files["chapters/births.qmd"];
  assert.ok(page.startsWith('---\ntitle: "Γεννήσεις"\ndescription: '));
  assert.ok(page.includes(TEXTS.chapters.births.intro) && page.includes(TEXTS.chapters.births.after));
  // the step: the indicator's own text (its one home), its facts, its chart beside it
  assert.match(
    page,
    /::::: \{\.kh-story \.column-page\}\n:::: \{\.kh-step\}\n::: \{\.kh-step-text\}\n## \[Πληθυσμός\]\(\.\.\/indicators\/population\.qmd\)\n\nΔείχνει τον αριθμό των ανθρώπων που ζουν μόνιμα/,
  );
  assert.ok(page.includes("Στην Ελλάδα: {{< fact population EL 2023 total total >}} το 2023, {{< fact population EL 2024 total total >}} το 2024."));
  assert.match(page, /::: \{\.kh-step-chart\}\n\{\{< chart indicators\/population\.json >\}\}\n:::\n::::\n:::::/);
  // the chart cites the indicator's page, where it is explained
  assert.equal(JSON.parse(files["indicators/population.json"]).page, "indicators/population.html");
  assert.match(files["chapters/index.qmd"], /::: \{\.kh-cards\}\n- \[Γεννήσεις\]\(births\.qmd\)\n  /);
  assert.doesNotMatch(page, /\{(first|last|first_value|last_value)\}/);
  assert.throws(() => pages(DIR, { ...CATALOG, chapters: [{ name: "births", title: "x", steps: ["nope"] }] }), /nope is not an indicator/);
  assert.throws(() => pages(DIR, { ...CATALOG, chapters: [{ name: "nope", title: "x", steps: [] }] }), /chapters\.nope: missing/);
});

test("the link check finds a broken local link or an unrendered shortcode and ignores external links", () => {
  const root = mkdtempSync(join(tmpdir(), "kohortes-site-"));
  mkdirSync(join(root, "indicators"));
  writeFileSync(join(root, "index.html"), '<a href="indicators/a.html#x">a</a><a href="https://x.org">x</a><a href="#top">t</a><a href="/gone.html">r</a><a href="/indicators/a.html">r</a>');
  writeFileSync(join(root, "indicators", "a.html"), '<a href="../missing.html">m</a><img src="data:image/png;base64,AA"><p>{{&lt; locator g &gt;}}</p>');
  // a root-absolute link is resolved from the site's root
  assert.deepEqual(brokenLinks(root).sort(), [join("indicators", "a.html") + ": ../missing.html", join("indicators", "a.html") + ": unrendered {{&lt; locator g &gt;}}", "index.html: /gone.html"].sort());
});

test("an indicator page describes itself for search results and link previews", () => {
  const page = pages(DIR, CATALOG)["indicators/population.qmd"];
  const [, description] = page.match(/^---\ntitle: "Πληθυσμός"\ndescription: (".+")\n---\n/);
  assert.match(JSON.parse(description), /^Ο μόνιμος πληθυσμός/);
});

test("every page has its own description for search results and link previews", () => {
  const files = pages(DIR, CATALOG);
  const seen = new Map();
  for (const [name, text] of Object.entries(files)) {
    if (!name.endsWith(".qmd")) continue;
    const [, description] = text.match(/^---\ntitle: .+\ndescription: (".+")\n---\n/) ?? [];
    assert.ok(description, name);
    assert.ok(!seen.has(description), `${name} repeats the description of ${seen.get(description)}`);
    seen.set(description, name);
  }
  // the home page takes the site's
  assert.match(files["index.qmd"], /description: "Ανοιχτό παρατηρητήριο/);
  // the pages written by hand too
  for (const name of ["404.qmd"])
    assert.match(readFileSync(new URL(`../${name}`, import.meta.url), "utf8"), /^---\r?\ntitle: .+\r?\ndescription: ".+"\r?\n---/, name);
});

test("every page's footer: the header's destinations and menus, the open links, the release and the editor", () => {
  const html = pages(DIR, CATALOG)["_footer.html"];
  const quarto = readFileSync(new URL("../_quarto.yml", import.meta.url), "utf8");
  for (const [, page, text] of quarto.matchAll(/- href: (\S+)\.qmd\r?\n\s+text: (.+)/g))
    assert.ok(html.includes(`<a href="/${page}.html">${text.trim()}</a>`), page);
  assert.match(html, /<p id="kh-footer-menu-0">Μέθοδος<\/p>/);
  assert.match(html, /href="https:\/\/doi\.org\/10\.\d+\//);
  // the repository itself is not linked from the footer
  assert.doesNotMatch(html, /Κώδικας|href="https:\/\/github\.com\/[^"/]+\/[^"/]+"/);
  const { version, date } = latestRelease();
  assert.ok(html.includes(`έκδοση ${version}, ${date}`));
  assert.match(html, /Υπεύθυνος έκδοσης: Georgios-Chrysovalantis Chatzivantsidis/);
  // no review tier and no AI line (ADR 0010)
  assert.doesNotMatch(html, /\bAI\b|\bΤΝ\b|τεχνητ|αξιολόγ|\breview/i);
});
