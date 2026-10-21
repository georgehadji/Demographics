// A chart of the data product as HTML (ADR 0005, layer L6). Its rows come only through
// product.js, the gateway; this module draws them with the charts/ types in jsdom. It is
// loaded only for a chart: a fact needs neither jsdom nor the charts.
import { readFileSync } from "node:fs";
import { csvParse } from "d3-dsv";
import { JSDOM } from "jsdom";
import { hexTokens } from "../../design/src/build.js";
import { TEXT, vintageDate } from "../../charts/src/chart.js";
import { dumbbell } from "../../charts/src/dumbbell.js";
import { line } from "../../charts/src/line.js";
import { lexis } from "../../charts/src/lexis.js";
import { choropleth, symbols } from "../../charts/src/map.js";
import { pyramid } from "../../charts/src/pyramid.js";
import { tiles } from "../../charts/src/tiles.js";
import { waterfall } from "../../charts/src/waterfall.js";
import { escape, formatOf, geometry, load } from "./product.js";
import { DEFINITIONS, REGISTRY } from "./repo.js";

const TYPES = { line, lexis, pyramid, dumbbell, waterfall, tiles, choropleth, symbols };
// Reference tables a spec may name (spec.layout), in data/reference.
const REFERENCE = new URL("../../data/reference/", import.meta.url);
const reference = (name) => {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`layout ${name}: not a reference table name`);
  return csvParse(readFileSync(new URL(`${name}.csv`, REFERENCE), "utf8"));
};
const LABELS = {
  el: {
    table: "Πίνακας δεδομένων",
    csv: "Λήψη CSV",
    svg: "Λήψη SVG",
    panel: "Πηγή και ορισμός",
    retrieved: "λήψη",
    definition: "ορισμός",
    transform: "μετασχηματισμός",
    registry: "Μητρώο πηγών (άδειες και επαλήθευση)",
    summary: "Σε αριθμούς",
  },
  en: {
    table: "Data table",
    csv: "Download CSV",
    svg: "Download SVG",
    panel: "Source and definition",
    retrieved: "retrieved",
    definition: "definition",
    transform: "transformation",
    registry: "Source registry (licences and verification)",
    summary: "In numbers",
  },
};

// What the source panel shows of each row (PROPOSAL §7A), one line per distinct set.
const PANEL = ["source", "dataset_code", "source_url", "vintage", "retrieved_at", "definition_id", "transform_version"];

/**
 * A chart's source panel: per source, its dataset (linked), vintage, retrieval date,
 * definition (linked to definitions.yaml) and transformation version, all from the rows,
 * and a link to the source registry. A details element, so the keyboard opens it.
 */
export function panel(rows, l, t) {
  const distinct = new Map(rows.map((r) => [PANEL.map((k) => r[k]).join("|"), r])).values();
  const lines = [...distinct].map(
    (r) =>
      `<li>${escape(r.source)}, <a href="${escape(r.source_url)}">${escape(r.dataset_code)}</a> · ${t.vintage} ${escape(vintageDate(r.vintage))}` +
      ` · ${l.retrieved} ${escape(r.retrieved_at.slice(0, 10))} · ${l.definition} <a href="${DEFINITIONS}">${escape(r.definition_id)}</a>` +
      ` · ${l.transform} ${escape(r.transform_version)}</li>`,
  );
  return `<details class="kh-sources"><summary>${l.panel}</summary><ul>${lines.join("")}</ul><p><a href="${REGISTRY}">${l.registry}</a></p></details>`;
}

/**
 * A chart from a JSON spec: {type, data, geo: [...], sex?, age?, ...the chart's spec}; data
 * is one data product file or a list of them, drawn side by side, never combined. The
 * figure in the light and the dark mode (styles.css shows the one Quarto is in), its alt
 * text in view without the title, its data table, its CSV and the light mode as an SVG file.
 */
export function chart(dir, spec) {
  const { type, data, geo, sex = "total", age, ages, ...given } = spec;
  const draw = TYPES[type];
  if (!draw) throw new Error(`chart type ${type}: the site draws ${Object.keys(TYPES).join(", ")}`);
  // "single": single years of age only, without the open classes (a Lexis surface)
  if (ages !== undefined && ages !== "single") throw new Error(`ages ${ages}: only "single" is known`);
  // A spec names its geometry (a data product file) and layout (a reference table).
  // several files side by side, each row tagged with its file so it stays its own series
  const files = [data].flat();
  const rest = {
    format: formatOf(dir, files[0]),
    ...given,
    ...(given.geometry && { geometry: geometry(dir, given.geometry) }),
    ...(given.layout && { layout: reference(given.layout) }),
  };
  const all = Array.isArray(data) ? files.flatMap((f) => load(dir, f).map((r) => ({ ...r, series: f }))) : load(dir, data);
  const rows = all.filter(
    (r) => geo.includes(r.geo_code) && r.sex === sex && (age === undefined || r.age === age) && (ages === undefined || /^\d+$/.test(r.age)),
  );
  const { window } = new JSDOM("");
  try {
    const modes = hexTokens();
    const [light, dark] = ["light", "dark"].map((m) => draw(rows, rest, { tokens: modes[m], document: window.document }));
    const l = LABELS[(rest.locale ?? "el").slice(0, 2)];
    const href = `data:text/csv;charset=utf-8,${encodeURIComponent(light.csv)}`;
    const svg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(light.svg)}`;
    const summary = light.alt.startsWith(`${rest.title}. `) ? light.alt.slice(rest.title.length + 2) : light.alt;
    return [
      `<div class="kh-chart">`,
      `<div class="kh-light">${light.figure.outerHTML}</div>`,
      `<div class="kh-dark">${dark.figure.outerHTML}</div>`,
      `<p class="kh-summary"><strong>${l.summary}:</strong> ${escape(summary)}</p>`,
      `<details><summary>${l.table}</summary>${light.table.outerHTML}</details>`,
      panel(rows, l, TEXT[(rest.locale ?? "el").slice(0, 2)]),
      `<p><a download="${escape(files.join("+"))}.csv" href="${href}">${l.csv}</a> · <a download="${escape(files.join("+"))}.svg" href="${svg}">${l.svg}</a></p>`,
      `</div>`,
    ].join("");
  } finally {
    window.close(); // a live jsdom window keeps node running
  }
}
