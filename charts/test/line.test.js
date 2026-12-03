// The line chart and the composite every chart returns: figure, table, alt text, CSV, SVG file.
// The rows are hand-written, not data.
import assert from "node:assert/strict";
import { test } from "node:test";
import { line, recededScenarios } from "../src/line.js";
import { NATURES, STATUSES, style } from "../src/grammar.js";
import { MODES, document, marks, row, tokens } from "./rows.js";

const ROWS = [
  row("EL", "2011", 11123392),
  row("EL", "2012", 11086406, { break_in_series: true }),
  row("EL", "2013", null, { status: "not_available" }),
  row("EL", "2014", -1234.5, { status: "provisional" }),
  row("EL", "2015", 11000000, { nature: "projected" }),
  row("EL", "2016", 10900000, { nature: "scenario", scenario_id: "low" }),
  row("PT", "2011", 10557560),
  row("PT", "2014", 10401062),
];
const SPEC = { title: "Ο πληθυσμός μειώνεται", labels: { EL: "Ελλάδα", PT: "Πορτογαλία" } };
const chart = (rows = ROWS, spec = SPEC) => line(rows, spec, { tokens, document });

const paths = (fig) => marks(fig, "line");

test("every token the grammar names exists in every mode", () => {
  for (const nature of NATURES)
    for (const status of STATUSES) {
      const { dash, color } = style(nature, status);
      for (const name of [dash, color].filter(Boolean))
        for (const [mode, t] of Object.entries(MODES)) assert.ok(name in t, `${name} in ${mode}`);
    }
});

test("the figure carries the finding as title; the footer gives source, dataset, vintage, nature and breaks", () => {
  const { figure } = chart();
  assert.equal(figure.querySelector("h2").textContent, SPEC.title);
  assert.equal(
    figure.querySelector("figcaption").textContent,
    "Πηγή: eurostat · demo_gind · έκδοση 2026-09-15 · παρατήρηση, προβολή, σενάριο · * διακοπή σειράς: Ελλάδα 2012",
  );
});

test("the focus takes the accent, comparators the neutral colour, scenarios their own hue", () => {
  const strokes = paths(chart().figure).map((p) => p.getAttribute("stroke"));
  assert.ok(strokes.includes(tokens["color-accent"]));
  assert.ok(strokes.includes(tokens["color-comparator"]));
  assert.ok(strokes.includes(tokens["color-scenario"]));
});

test("projections are dashed, scenarios dotted, observations solid", () => {
  const dash = (stroke) => paths(chart().figure).filter((p) => p.getAttribute("stroke") === stroke).map((p) => p.getAttribute("stroke-dasharray"));
  assert.deepEqual(dash(tokens["color-comparator"]), [null]);
  assert.ok(dash(tokens["color-accent"]).includes(tokens["stroke-dash-projected"]));
  assert.deepEqual(dash(tokens["color-scenario"]), [tokens["stroke-dash-scenario"]]);
});

test("a break in series and a missing value leave gaps in the line", () => {
  const accent = paths(chart().figure).filter((p) => p.getAttribute("stroke") === tokens["color-accent"]);
  // 2011 | break | 2012, gap 2013, 2014 | projected 2014 to 2015
  assert.equal(accent.length, 3);
  const moves = accent.map((g) => (g.querySelector("path").getAttribute("d").match(/M/g) ?? []).length);
  assert.deepEqual(moves, [1, 2, 1]);
  assert.match(accent[2].querySelector("path").getAttribute("d"), /^M[^M]+L/, "the projection starts at the last value");
});

test("a comparator runs through its break in series, which keeps its mark", () => {
  const rows = [...ROWS, row("PT", "2012", 10500000, { break_in_series: true })];
  const comparator = paths(chart(rows).figure).filter((p) => p.getAttribute("stroke") === tokens["color-comparator"]);
  assert.equal(comparator.length, 1);
  assert.equal((comparator[0].querySelector("path").getAttribute("d").match(/M/g) ?? []).length, 1);
  assert.equal(marks(chart(rows).figure, "text").filter((g) => g.textContent === "*").length, 2);
});

test("a provisional value gets a hollow marker", () => {
  const dots = marks(chart().figure, "dot");
  assert.equal(dots.length, 1);
  assert.equal(dots[0].querySelectorAll("circle").length, 1);
  assert.equal(dots[0].getAttribute("fill"), tokens["color-background"]);
  assert.equal(dots[0].getAttribute("stroke"), tokens["color-accent"]);
});

test("labels sit on the lines instead of a legend", () => {
  const texts = [...chart().figure.querySelectorAll("text")].map((t) => t.textContent);
  assert.ok(texts.includes("Ελλάδα (low)"));
  assert.ok(texts.includes("Πορτογαλία"));
});

test("labels that would overlap are pushed apart and stay inside the plot", () => {
  const areas = ["PT", "IT", "ES", "FR", "DE", "AT"];
  const rows = [row("EL", "2011", 30), row("EL", "2012", 31), ...areas.map((g, i) => row(g, "2012", 10 + i / 10))];
  const svg = line(rows, SPEC, { tokens, document }).figure.querySelector("svg");
  const bottom = +svg.getAttribute("height") - 30; // Plot's default bottom margin
  const ys = marks(svg, "text")
    .map((g) => +g.querySelector("text").getAttribute("transform").match(/,([-\d.]+)\)/)[1])
    .sort((a, b) => a - b);
  assert.equal(ys.length, 7);
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] > 11.99, `label positions ${ys}`);
  assert.ok(ys.at(-1) <= bottom, `lowest label at ${ys.at(-1)}, plot ends at ${bottom}`);
});

test("labels that end a period apart but would overlap are pushed apart too", () => {
  const rows = [row("EL", "2000", 10), row("EL", "2030", 20), row("PT", "2000", 10), row("PT", "2029", 20.05)];
  const ys = marks(line(rows, SPEC, { tokens, document }).figure, "text")
    .filter((g) => ["Ελλάδα", "Πορτογαλία"].includes(g.textContent))
    .map((g) => +g.querySelector("text").getAttribute("transform").match(/,([-\d.]+)\)/)[1]);
  assert.equal(ys.length, 2);
  assert.ok(Math.abs(ys[0] - ys[1]) > 11.99, `label positions ${ys}`);
});

test("a scenario starts at the area's last value before it", () => {
  const [scenario] = paths(chart().figure).filter((g) => g.getAttribute("stroke") === tokens["color-scenario"]);
  assert.match(scenario.querySelector("path").getAttribute("d"), /^M[^M]+L[^M]+$/);
});

test("title, subtitle and footer take the design font and colours", () => {
  const { style } = chart().figure;
  assert.match(style.fontFamily, /Commissioner/);
  assert.ok(style.background);
});

test("the table lists every row, formatted for reading", () => {
  const { table } = chart();
  assert.equal(table.querySelector("caption").textContent, SPEC.title);
  assert.equal(table.querySelectorAll("tbody tr").length, ROWS.length);
  const cells = [...table.querySelectorAll("tbody td")].map((td) => td.textContent);
  assert.ok(cells.includes("11.123.392"));
  assert.ok(cells.includes("−1.234,5"));
  assert.ok(cells.includes("μη διαθέσιμη"));
  assert.ok(cells.includes("low"));
  assert.ok(cells.includes("ναι"));
  const heads = [...table.querySelectorAll("th")].map((th) => th.textContent);
  assert.deepEqual(heads.slice(-2), ["Σενάριο", "Διακοπή σειράς"]);
});

test("alt text is derived from the data, focus first, scenarios named as such", () => {
  assert.equal(
    chart().alt,
    "Ο πληθυσμός μειώνεται. Ελλάδα: από 11.123.392 (2011) σε 11.000.000 (2015, προβολή); " +
      "Ελλάδα (σενάριο: low): από 10.900.000 (2016) σε 10.900.000 (2016); " +
      "Πορτογαλία: από 10.557.560 (2011) σε 10.401.062 (2014); προσωρινές τιμές: 2014; διακοπή σειράς: Ελλάδα 2012.",
  );
  const high = row("EL", "2016", 11500000, { nature: "scenario", scenario_id: "high" });
  assert.ok(chart([...ROWS, high]).alt.includes("Ελλάδα (σενάριο: high): από 11.500.000 (2016)"));
  // the area's own series comes before its scenarios, whatever the order of the rows
  assert.ok(chart([ROWS[5], ...ROWS.filter((_, i) => i !== 5)]).alt.startsWith("Ο πληθυσμός μειώνεται. Ελλάδα: από"));
});

test("a scenario takes its name from the labels, in the alt text, the line label and the table", () => {
  const named = chart(ROWS, { ...SPEC, labels: { ...SPEC.labels, low: "χαμηλή γονιμότητα" } });
  assert.ok(named.alt.includes("Ελλάδα (σενάριο: χαμηλή γονιμότητα)"));
  assert.ok(named.figure.textContent.includes("Ελλάδα (χαμηλή γονιμότητα)"));
  assert.ok([...named.table.querySelectorAll("td")].some((td) => td.textContent === "χαμηλή γονιμότητα"));
});

test("the CSV holds the raw values of every row and column", () => {
  const lines = chart().csv.trimEnd().split("\n");
  assert.equal(lines[0], Object.keys(ROWS[0]).join(","));
  assert.equal(lines.length, ROWS.length + 1);
  assert.equal(lines[4].split(",")[4], "-1234.5");
  assert.equal(lines[3].split(",")[4], "");
  const quoted = line([row("EL", "2011", 1, { source: 'a, "b"' })], SPEC, { tokens, document }).csv;
  assert.ok(quoted.includes('"a, ""b"""'));
});

test("the SVG file carries the title and the footer with the plot", () => {
  const { svg, figure } = chart();
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  const file = new document.defaultView.DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  const text = [...file.querySelectorAll(":scope > text")].map((t) => t.textContent).join(" ");
  assert.equal(text, `${SPEC.title} ${figure.querySelector("figcaption").textContent}`);
  assert.equal(file.querySelectorAll(":scope > svg").length, 1);
  assert.equal(file.getAttribute("viewBox"), `0 0 ${file.getAttribute("width")} ${file.getAttribute("height")}`);
  // a long footer wraps at the plot's width
  const long = line([row("EL", "2011", 1, { source: "πηγή ".repeat(60) })], SPEC, { tokens, document }).svg;
  assert.ok((long.match(/<text /g) ?? []).length > 3);
});

test("English charts use English text and number format", () => {
  const { alt } = chart(ROWS, { ...SPEC, locale: "en-GB", labels: { EL: "Greece", PT: "Portugal" } });
  assert.ok(alt.includes("Greece: from 11,123,392 (2011) to 11,000,000 (2015, projection)"));
});

test("bad input fails loudly", () => {
  assert.throws(() => chart([]), /at least one row/);
  assert.throws(() => chart([row("PT", "2011", 1)]), /focus EL/);
  assert.throws(() => chart([row("EL", "2011", 1), row("EL", "2012", 1, { unit: "%" })]), /no dual axes/);
  assert.throws(() => chart([row("EL", "2011", null)]), /null exactly when/);
  for (const bad of [undefined, Number.NaN, "5"]) assert.throws(() => chart([row("EL", "2011", bad)]), /finite number/);
  assert.throws(() => chart([row("EL", "2011", 1, { nature: "forecast" })]), /unknown nature/);
  assert.throws(() => chart(ROWS, { labels: {} }), /title states the finding/);
  const { source, ...partial } = row("EL", "2011", 1);
  assert.throws(() => chart([partial]), /lacks source/);
  assert.throws(() => line(ROWS, SPEC, { document }), /tokens/);
});

const FAN = [
  row("EL", "2023", 100),
  row("EL", "2024", 101),
  ...["2030", "2040"].flatMap((p, i) => [
    row("EL", p, 102 + i, { nature: "projected" }),
    ...[["95", 6], ["80", 3]].flatMap(([level, w]) => [
      row("EL", p, 102 + i - w * (i + 1), { nature: "projected", interval: `${level}_lower` }),
      row("EL", p, 102 + i + w * (i + 1), { nature: "projected", interval: `${level}_upper` }),
    ]),
  ]),
];

test("a projection with interval bounds is a fan: 95% and 80% bands opening at the last observation", () => {
  const { figure } = chart(FAN);
  const areas = marks(figure, "area");
  assert.deepEqual(
    areas.map((g) => g.getAttribute("fill-opacity")),
    [String(tokens["opacity-band-95"]), String(tokens["opacity-band-80"])],
  );
  for (const g of areas) {
    assert.equal(g.getAttribute("fill"), tokens["color-accent"]);
    // three points: the 2024 observation and two projected periods
    assert.equal((g.querySelector("path").getAttribute("d").match(/L/g) ?? []).length, 5);
  }
  const edges = paths(figure).filter((g) => g.getAttribute("stroke-width") === String(tokens["stroke-width-band-edge"]));
  assert.equal(edges.length, 2, "the 95% band has edge lines");
});

test("interval bounds are bands, never lines or labels; alt text names the 95% interval", () => {
  const { figure, alt, table } = chart(FAN);
  const accentLines = paths(figure).filter((g) => g.getAttribute("stroke-width") === String(tokens["stroke-width-focus"]));
  assert.equal(accentLines.length, 2, "observed and projected segments only");
  assert.ok(alt.includes("από 100 (2023) σε 103 (2040, προβολή, 95%: 91–115)"), alt);
  assert.equal(table.querySelectorAll("tbody tr").length, FAN.length);
  const cells = [...table.querySelectorAll("td")].map((td) => td.textContent);
  assert.ok(cells.includes("κάτω όριο 95%"));
  assert.ok(cells.includes("κεντρική τιμή"));
});

// two files side by side: observed, another's projection from the last observed year, our scenario with bounds
const FILES = [
  row("EL", "2023", 100, { series: "observed" }),
  row("EL", "2024", 101, { series: "observed" }),
  row("EL", "2024", 100.5, { nature: "projected", series: "wpp" }),
  row("EL", "2040", 104, { nature: "projected", series: "wpp" }),
  ...["2030", "2040"].flatMap((p, i) => [
    row("EL", p, 102 + i, { nature: "scenario", scenario_id: "lc", series: "lc" }),
    row("EL", p, 99 - i, { nature: "scenario", scenario_id: "lc", series: "lc", interval: "95_lower" }),
    row("EL", p, 105 + i, { nature: "scenario", scenario_id: "lc", series: "lc", interval: "95_upper" }),
  ]),
];
const FILE_SPEC = { title: "Ζουν περισσότερο", labels: { EL: "Ελλάδα", wpp: "ΟΗΕ", lc: "δικό μας" } };

test("a scenario with bounds is a fan in its own hue, opening at the observation", () => {
  const { figure } = chart(FILES, FILE_SPEC);
  const [band] = marks(figure, "area");
  assert.equal(band.getAttribute("fill"), tokens["color-scenario"]);
  // 2024 observed (not the projection of 2024), then 2030 and 2040
  const d = band.querySelector("path").getAttribute("d");
  assert.equal((d.match(/L/g) ?? []).length, 5);
  const scenario = paths(figure).find((g) => g.getAttribute("stroke-dasharray") === tokens["stroke-dash-scenario"]);
  assert.equal(scenario.querySelector("path").getAttribute("d").split("L")[0], d.split("L")[0]);
});

test("files of one chart are their own series, named by their labels", () => {
  const { figure, alt } = chart(FILES, FILE_SPEC);
  const texts = marks(figure, "text").map((g) => g.textContent);
  for (const name of ["Ελλάδα", "Ελλάδα (ΟΗΕ)", "Ελλάδα (δικό μας)"]) assert.ok(texts.includes(name), texts.join("|"));
  assert.ok(alt.includes("Ελλάδα (ΟΗΕ): από 100,5 (2024) σε 104 (2040)"), alt);
  // the observed line does not zigzag into the other file's 2024
  const solid = paths(figure).filter((g) => !g.getAttribute("stroke-dasharray") && g.getAttribute("stroke-width") === String(tokens["stroke-width-focus"]));
  assert.equal(solid.length, 1);
  assert.match(solid[0].querySelector("path").getAttribute("d"), /^M[^ML]+L[^ML]+$/);
});

test("the last observation before a projection is marked with its date", () => {
  const texts = marks(chart(FAN).figure, "text").map((g) => g.textContent);
  assert.ok(texts.includes("τελευταία παρατήρηση 2024"), texts.join("|"));
  assert.equal(marks(chart(FAN).figure, "rule").length, 1);
  assert.equal(marks(chart(ROWS.filter((r) => r.nature === "observed")).figure, "rule").length, 0);
});

test("a break in series carries the footnote mark on the figure", () => {
  const texts = marks(chart().figure, "text").map((g) => g.textContent);
  assert.ok(texts.includes("*"));
});

test("bands open at the last central value when bounds start later than the projection", () => {
  const sparse = FAN.filter((r) => !(r.interval && r.period === "2030"));
  const [band95] = marks(chart(sparse).figure, "area");
  // 2030 (projected, no bounds) then 2040
  assert.equal((band95.querySelector("path").getAttribute("d").match(/L/g) ?? []).length, 3);
});

test("a new nature continues from the last available value, not from a gap", () => {
  const rows = [row("EL", "2023", 100), row("EL", "2024", null, { status: "not_available" }), row("EL", "2030", 102, { nature: "projected" })];
  const dashed = paths(chart(rows).figure).filter((g) => g.getAttribute("stroke-dasharray") === tokens["stroke-dash-projected"]);
  assert.match(dashed[0].querySelector("path").getAttribute("d"), /^M[^M]+L[^M]+$/);
});

test("the y axis leaves room for its longest tick label", () => {
  const big = [row("EL", "2025", 10372335), row("EL", "2100", 5134042)];
  const svg = chart(big).figure.querySelector("svg");
  const labels = svg.querySelector('g[data-mark="y-axis tick label"]');
  const dx = (el) => +el.getAttribute("transform").match(/translate\((-?[\d.]+)/)[1];
  const texts = [...labels.querySelectorAll("text")];
  const x = dx(labels) + dx(texts[0]); // right edge of the right-aligned labels
  const longest = Math.max(...texts.map((t) => t.textContent.length));
  assert.equal(longest, "10.000.000".length);
  assert.ok(x >= longest * 6, `labels end at ${x}px, ${longest} characters need ${longest * 6}`);
});

test("with more than two scenarios, all but the highest and lowest end recede", () => {
  const part = (id, value) => [`EL|${id}|`, [{ scenario_id: id, period: "2100", value }]];
  const series = new Map([["EL||", [{ period: "2100", value: 5 }]], part("a", 3), part("b", 9), part("c", 6), part("d", 1)]);
  assert.deepEqual([...recededScenarios(series)].sort(), ["EL|a|", "EL|c|"]);
  assert.equal(recededScenarios(new Map([part("a", 3), part("b", 9)])).size, 0);
});

test("a title {focus} states the focus' first and last value, and the subtitle leads the alt text", () => {
  const rows = [row("EL", "2011", 10816286), row("EL", "2024", 10400720), row("EU27_2020", "2024", 449000000)];
  const spec = { title: "{focus}", subtitle: "Πληθυσμός: Ελλάδα, ΕΕ-27", labels: { EL: "Ελλάδα", EU27_2020: "ΕΕ-27" } };
  const { figure, alt } = line(rows, spec, { tokens, document });
  assert.equal(figure.querySelector("h2").textContent, "Ελλάδα: από 10.816.286 (2011) σε 10.400.720 (2024)");
  assert.ok(alt.startsWith("Πληθυσμός: Ελλάδα, ΕΕ-27. Ελλάδα: από"), alt);
  assert.throws(() => line(rows, { ...spec, title: "{range}" }, { tokens, document }), /title \{range\}/);
});
