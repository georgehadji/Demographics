// Choropleth and proportional symbols on illustrative square "regions" (not GISCO data).
import assert from "node:assert/strict";
import { test } from "node:test";
import { choropleth, locator, symbols } from "../src/map.js";
import { GEOMETRY } from "../visual/gallery.js";
import { attr, document, marks, row, tokens } from "./rows.js";

const CODES = GEOMETRY.features.map((f) => f.id);
const rate = (extra = {}) =>
  CODES.map((geo, i) => row(geo, "2024", 8 + i / 2, { unit: "per 1000 average population", ...(extra[geo] ?? {}) }));
const counts = CODES.map((geo, i) => row(geo, "2024", (i + 1) * 100000));
const SPEC = { title: "Η Αττική έχει τον υψηλότερο δείκτη", focus: "EL30", geometry: GEOMETRY, labels: { EL30: "Αττική", EL41: "Βόρειο Αιγαίο" } };
const map = (type, rows, spec = SPEC) => type(rows, spec, { tokens, document });

test("a choropleth fills each region from the palette and names the classification", () => {
  const { figure } = map(choropleth, rate());
  const fills = [...figure.querySelectorAll('g[data-mark="geo"] path[fill]')].map((p) => p.getAttribute("fill"));
  assert.equal(fills.length, CODES.length);
  for (const f of fills) assert.ok(tokens["palette-sequential"].includes(f), f);
  assert.ok(figure.textContent.includes("ανά 1.000 κατοίκους (μέσος πληθυσμός) · ίσα διαστήματα"));
  // computed class boundaries no finer than the data (one decimal here)
  const ticks = [...figure.querySelectorAll("svg")][0].querySelectorAll("text");
  const numbers = [...ticks].map((t) => t.textContent).filter((t) => /^[−\d]/.test(t));
  assert.ok(numbers.length > 0);
  for (const t of numbers) assert.match(t, /^−?[\d.]+(,\d)?$/);
});

test("every map credits the geometry's source in its footer", () => {
  for (const [type, rows] of [[choropleth, rate()], [symbols, counts]])
    assert.ok(map(type, rows).figure.querySelector("figcaption").textContent.endsWith(` · ${GEOMETRY.attribution}`));
});

test("the focus region is outlined in the accent", () => {
  const outlines = marks(map(choropleth, rate()).figure, "geo").filter((g) => attr(g, "stroke") === tokens["color-accent"]);
  assert.equal(outlines.length, 1);
  assert.equal(outlines[0].querySelectorAll("path").length, 1);
  // focus null: a map of all regions, none in the foreground
  const none = marks(map(choropleth, rate(), { ...SPEC, focus: null }).figure, "geo").filter((g) => attr(g, "stroke") === tokens["color-accent"]);
  assert.equal(none.flatMap((g) => [...g.querySelectorAll("path")]).length, 0);
});

test("rings are rewound so a region is not drawn as the whole globe", () => {
  const ccw = structuredClone(GEOMETRY);
  for (const f of ccw.features) f.geometry.coordinates = f.geometry.coordinates.map((r) => [...r].reverse());
  const area = (fig) => [...fig.querySelectorAll('g[data-mark="geo"] path')].map((p) => p.getAttribute("d").length);
  assert.deepEqual(area(map(choropleth, rate(), { ...SPEC, geometry: ccw }).figure), area(map(choropleth, rate()).figure));
});

test("projected values get a dashed boundary; provisional ones a hollow marker", () => {
  const { figure } = map(choropleth, rate({ EL41: { nature: "projected" }, EL42: { status: "provisional" } }));
  assert.ok(marks(figure, "geo").some((g) => attr(g, "stroke-dasharray") === tokens["stroke-dash-projected"]));
  assert.equal(figure.querySelectorAll('g[data-mark="dot"] circle').length, 1);
});

test("symbols size a negative count by its absolute value and colour it by sign, with a key", () => {
  const signed = CODES.map((geo, i) => row(geo, "2024", (i % 2 ? 1 : -1) * (i + 1) * 1000));
  const { figure } = map(symbols, signed, { ...SPEC, focus: null });
  const radii = [...figure.querySelectorAll("circle")].map((c) => +attr(c, "r"));
  // every region drawn, none beyond the largest, the largest size the largest circle
  assert.ok(radii.filter((r) => r > 0 && r <= 28).length >= CODES.length, radii.join(" "));
  const text = figure.textContent;
  assert.ok(text.includes("αρνητική τιμή") && text.includes("θετική τιμή"));
  assert.ok(!map(symbols, counts).figure.textContent.includes("αρνητική τιμή")); // no key when all are positive
});

test("a choropleth refuses counts; symbols refuse rates", () => {
  assert.throws(() => map(choropleth, counts), /rates only/);
  assert.throws(() => map(symbols, rate()), /counts/);
});

test("symbol area is proportional to the value, the focus in the accent, with a size key", () => {
  const { figure } = map(symbols, counts);
  const [dots, ...key] = marks(figure, "dot");
  const circles = [...dots.querySelectorAll("circle")];
  assert.equal(circles.length, CODES.length);
  const r = circles.map((c) => +c.getAttribute("r")).sort((a, b) => b - a);
  assert.ok(Math.abs((r[0] / r[3]) ** 2 - 13 / 10) < 0.01, "area ∝ value");
  assert.ok(circles.some((c) => c.getAttribute("fill") === tokens["color-accent"]));
  assert.equal(key.length, 2);
});

test("alt text gives the highest and lowest region and the regions without a value", () => {
  const rows = rate({ EL43: { value: null, status: "not_available" } });
  const { alt } = map(choropleth, rows);
  assert.equal(alt, "Η Αττική έχει τον υψηλότερο δείκτη. 2024: υψηλότερη τιμή EL42 13,5; χαμηλότερη τιμή EL53 8; μη διαθέσιμη: EL43.");
});

test("maps refuse geometry without attribution, unknown regions and intervals", () => {
  const { attribution, ...bare } = GEOMETRY;
  assert.throws(() => map(choropleth, rate(), { ...SPEC, geometry: bare }), /attribution/);
  assert.throws(() => map(choropleth, [...rate(), row("EL99", "2024", 1, { unit: "per 1000 average population" })]), /no geometry for EL99/);
  assert.throws(() => map(choropleth, [...rate(), row("EL30", "2024", 1, { unit: "per 1000 average population", interval: "95_lower" })]), /central values/);
});

test("a map title {range} states the highest and lowest region from the rows", () => {
  const { figure, alt, summary } = map(choropleth, rate(), { ...SPEC, title: "{range}", subtitle: "Δείκτης: Περιφέρειες, 2024" });
  const title = figure.querySelector("h2").textContent;
  assert.match(title, /^Υψηλότερη τιμή: .+ · χαμηλότερη τιμή: .+ \(2024\)$/);
  assert.ok(alt.startsWith("Δείκτης: Περιφέρειες, 2024. "), alt);
  assert.ok(!summary.startsWith("Δείκτης"), summary);
});

test("a locator links every region to its page, named, with the focus apart", () => {
  const svg = locator(GEOMETRY, { focus: "EL30", href: (id) => `${id}.html`, label: (id) => `name ${id}` }, { tokens, document });
  const links = [...svg.querySelectorAll("a")];
  assert.deepEqual(links.map((a) => a.getAttribute("href")).sort(), CODES.map((c) => `${c}.html`).sort());
  for (const a of links) assert.match(a.querySelector("path").getAttribute("aria-label"), /^name EL/);
  const focus = svg.querySelectorAll(".kh-focus a");
  assert.equal(focus.length, 1);
  assert.equal(focus[0].getAttribute("href"), "EL30.html");
  assert.equal(svg.querySelectorAll(".kh-region a").length, CODES.length - 1);
});

test("a choropleth names its highest and lowest region on the map, the value under the name", () => {
  const spec = { ...SPEC, labels: { [CODES[0]]: "Χαμηλή", [CODES.at(-1)]: "Υψηλή" } };
  const texts = [...map(choropleth, rate(), spec).figure.querySelectorAll(".kh-extreme text")].map((t) => t.textContent);
  assert.equal(texts.length, 2);
  assert.ok(texts.some((t) => t.startsWith("Χαμηλή") && t.includes("8")));
  assert.ok(texts.some((t) => t.startsWith("Υψηλή")));
});

test("areas with the same break share one entry, and every area is named once", () => {
  const broken = (codes) => Object.fromEntries(codes.map((c) => [c, { break_in_series: true }]));
  const footer = (rows) => map(choropleth, rows).figure.querySelector("figcaption").textContent;
  assert.match(footer(rate(broken(CODES))), /διακοπή σειράς: όλες οι περιοχές 2024/);
  assert.match(footer(rate(broken(["EL30", "EL41"]))), /διακοπή σειράς: (Αττική, Βόρειο Αιγαίο|Βόρειο Αιγαίο, Αττική) 2024/);
});
