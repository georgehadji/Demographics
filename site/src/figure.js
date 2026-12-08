// A chart of the data product as HTML (ADR 0005, layer L6). Its rows come only through
// product.js, the gateway; this module draws them with the charts/ types in jsdom. It is
// loaded only for a chart: a fact needs neither jsdom nor the charts.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { csvParse } from "d3-dsv";
import { JSDOM } from "jsdom";
import { hexTokens } from "../../design/src/build.js";
import { TEXT, vintageDate } from "../../charts/src/chart.js";
import { dumbbell } from "../../charts/src/dumbbell.js";
import { line } from "../../charts/src/line.js";
import { lexis } from "../../charts/src/lexis.js";
import { choropleth, locator as locatorMap, symbols } from "../../charts/src/map.js";
import { pyramid } from "../../charts/src/pyramid.js";
import { tiles } from "../../charts/src/tiles.js";
import { waterfall } from "../../charts/src/waterfall.js";
import { escape, formatOf, geometry, load, safeUrl } from "./product.js";
import { xlsx } from "./xlsx.js";
import { CITATION, DEFINITIONS, DOI, REGISTRY, SITE_URL } from "./repo.js";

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
    get: "Λήψη",
    csv: "CSV",
    svg: "SVG",
    xlsx: "Excel",
    png: "PNG",
    pdf: "PDF",
    panel: "Πηγή, ορισμός και παραπομπή",
    retrieved: "λήψη",
    definition: "ορισμός",
    transform: "μετασχηματισμός",
    registry: "Μητρώο πηγών (άδειες και επαλήθευση)",
    summary: "Σε αριθμούς",
    link: "Σύνδεσμος στο γράφημα",
    cite: "Τρόπος παραπομπής",
    data: "Δεδομένα",
    doi: "Αποθετήριο δεδομένων, όλες οι εκδόσεις: DOI",
    accessed: "ημερομηνία πρόσβασης",
    atlas: "Χάρτης των Περιφερειών",
    inset: "θέση στον χάρτη των Περιφερειών",
  },
  en: {
    table: "Data table",
    csv: "Download CSV",
    svg: "Download SVG",
    xlsx: "Download Excel",
    png: "Download PNG",
    pdf: "Download PDF",
    panel: "Source, definition and citation",
    retrieved: "retrieved",
    definition: "definition",
    transform: "transformation",
    registry: "Source registry (licences and verification)",
    summary: "In numbers",
    link: "Link to this chart",
    cite: "How to cite",
    data: "Data",
    doi: "Data repository, all versions: DOI",
    accessed: "date accessed",
    atlas: "Map of the regions",
    inset: "place on the map of the regions",
  },
};

// What the source panel shows of each row (PROPOSAL §7A), one line per distinct set.
const PANEL = ["source", "dataset_code", "source_url", "vintage", "retrieved_at", "definition_id", "transform_version"];

/**
 * A chart's source panel: per source, its dataset (linked), vintage, retrieval date,
 * definition (linked to definitions.yaml) and transformation version, all from the rows,
 * and a link to the source registry. A details element, so the keyboard opens it.
 */
export function panel(rows, l, t, cite = "") {
  const distinct = new Map(rows.map((r) => [PANEL.map((k) => r[k]).join("|"), r])).values();
  const lines = [...distinct].map(
    (r) =>
      `<li>${escape(r.source)}, <a href="${safeUrl(r.source_url)}">${escape(r.dataset_code)}</a> · ${t.vintage} ${escape(vintageDate(r.vintage))}` +
      ` · ${l.retrieved} ${escape(r.retrieved_at.slice(0, 10))} · ${l.definition} <a href="${DEFINITIONS}">${escape(r.definition_id)}</a>` +
      ` · ${l.transform} ${escape(r.transform_version)}</li>`,
  );
  return `<details class="kh-sources"><summary>${l.panel}</summary><ul>${lines.join("")}</ul><p><a href="${REGISTRY}">${l.registry}</a></p>${cite}</details>`;
}

/**
 * A chart from a JSON spec: {type, data, geo: [...], sex?, age?, ...the chart's spec}; data
 * is one data product file or a list of them, drawn side by side, never combined. The
 * figure in the light and the dark mode (styles.css shows the one Quarto is in), its alt
 * text in view without the title, its data table, its CSV and the light mode as an SVG file.
 */
/**
 * How to cite a chart: the author and the work (CITATION.cff), the chart's descriptive
 * title, its sources and vintages from the rows, the page's address with the chart's
 * anchor, and the DOI of the data releases.
 */
export function citation(rows, { lead, page, id }, l, t) {
  const authors = CITATION.authors.map((a) => `${a["family-names"]}, ${a["given-names"]}`).join(" και ");
  const sources = [...new Map(rows.map((r) => [`${r.source}|${r.dataset_code}|${r.vintage}`, r])).values()]
    .map((r) => `${r.source} (${r.dataset_code}, ${t.vintage} ${vintageDate(r.vintage)})`)
    .join(", ");
  const url = `${SITE_URL}${page}#${id}`;
  return (
    `<p class="kh-cite"><strong>${l.cite}.</strong> ${escape(authors)}. ${escape(CITATION.title)}: ${escape(lead)}. ` +
    `${l.data}: ${escape(sources)}. <a href="${escape(url)}">${escape(url)}</a> (${l.accessed}). ` +
    `${l.doi} <a href="https://doi.org/${escape(DOI)}">${escape(DOI)}</a>.</p>`
  );
}

/** The anchor of a chart on its page, from its spec file ("indicators/tfr-map.json" -> "fig-indicators-tfr-map"). */
export const anchorOf = (path) => `fig-${path.replace(/\.json$/, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;

/** A figure's footer (source, vintage, nature, breaks) closed under its label; the SVG file keeps it open. */
function closedSource(fig, label) {
  const cap = fig.querySelector("figcaption");
  if (cap) cap.innerHTML = `<details class="kh-source"><summary>${label}</summary>${cap.innerHTML.replace(`${label}: `, "")}</details>`;
  return fig.outerHTML;
}

// Where a chart's download files go (site/downloads/, copied to _site as a resource,
// git-ignored), and the address they are served at. The CSV, Excel and SVG files are written
// with the chart; the PNG and PDF files are made from the SVG after the render (src/images.js).
export const DOWNLOADS = new URL("../downloads/", import.meta.url);

/**
 * A chart from a JSON spec (see above); its CSV, Excel and SVG files are written to `out`
 * as <anchor>.csv, .xlsx and .svg and linked from /downloads/, not inlined in the page, with
 * the PNG and PDF files that src/images.js makes from the SVG.
 */
export function chart(dir, spec, path = "chart.json", out = DOWNLOADS) {
  const { type, data, geo, sex = "total", age, ages, periods, page = "", ...given } = spec;
  const draw = TYPES[type];
  if (!draw) throw new Error(`chart type ${type}: the site draws ${Object.keys(TYPES).join(", ")}`);
  // "single": single years of age only, without the open classes (a Lexis surface);
  // "open": single years and the open class at the top ("100+"), every age once (a pyramid)
  const AGES = { single: /^\d+$/, open: /^\d+\+?$/ };
  if (ages !== undefined && !AGES[ages]) throw new Error(`ages ${ages}: only ${Object.keys(AGES).join(", ")} are known`);
  // sex: one value, or a list (a pyramid: ["male", "female"])
  const sexes = [sex].flat();
  // periods: per file, the one period it contributes ({population: "2025", population_projection: "2050"}),
  // without scenarios; a file not listed contributes every period
  const keep = (r) => !periods?.[r.series] || (r.period === periods[r.series] && !r.scenario_id);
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
  if (periods && !Array.isArray(data)) throw new Error("periods: name each file of a list of data files");
  // the open class is the one just above the oldest single age, not a broad group ("65+")
  const top = all.reduce((m, r) => (AGES.single.test(r.age) ? Math.max(m, Number(r.age)) : m), -1) + 1;
  const ageOk = (a) => ages === undefined || AGES.single.test(a) || (ages === "open" && a === `${top}+`);
  const rows = all.filter((r) => geo.includes(r.geo_code) && sexes.includes(r.sex) && (age === undefined || r.age === age) && ageOk(r.age) && keep(r));
  const { window } = new JSDOM("");
  try {
    const modes = hexTokens();
    const [light, dark] = ["light", "dark"].map((m) => draw(rows, rest, { tokens: modes[m], document: window.document }));
    const l = LABELS[(rest.locale ?? "el").slice(0, 2)];
    const id = anchorOf(path);
    mkdirSync(out, { recursive: true });
    writeFileSync(new URL(`${id}.csv`, out), light.csv);
    writeFileSync(new URL(`${id}.svg`, out), light.svg);
    writeFileSync(new URL(`${id}.xlsx`, out), xlsx(light.csv, l.data));
    const name = escape(files.join("+"));
    // "Λήψη" once before the five formats; each link keeps the full name for a screen reader
    const file = (ext) => `<a download="${name}.${ext}" href="/downloads/${id}.${ext}" aria-label="${l.get} ${l[ext]}">${l[ext]}</a>`;
    const t = TEXT[(rest.locale ?? "el").slice(0, 2)];
    return [
      `<div class="kh-chart kh-${type}" id="${id}">`,
      `<div class="kh-light">${closedSource(light.figure, t.source)}</div>`,
      `<div class="kh-dark">${closedSource(dark.figure, t.source)}</div>`,
      `<details class="kh-summary"><summary>${l.summary}</summary><p>${escape(light.summary)}</p></details>`,
      // wider than a phone: the table scrolls inside its own region, which the keyboard reaches
      `<details><summary>${l.table}</summary><div class="kh-scroll" role="region" aria-label="${l.table}" tabindex="0">${light.table.outerHTML}</div></details>`,
      panel(rows, l, t, citation(rows, { lead: light.lead, page, id }, l, t)),
      `<p class="kh-downloads"><span>${l.get}</span>${["csv", "xlsx", "svg", "png", "pdf"].map(file).join("")}<a href="#${id}">${l.link}</a></p>`,
      `</div>`,
    ].join("");
  } finally {
    window.close(); // a live jsdom window keeps node running
  }
}

/**
 * The locator of a geometry (a data product file): every region a link to its page in
 * regions/, the focus region (if any) in the accent. Drawn once in the light mode; the
 * site's styles colour it in the mode Quarto is in. Path coordinates are whole pixels.
 */
export function locator(dir, name, focus, width = focus ? 240 : 640) {
  const g = geometry(dir, name);
  const names = new Map(g.features.map((f) => [f.id, f.properties.name]));
  if (focus && !names.has(focus)) throw new Error(`locator: ${focus} is not a region of ${name}`);
  const l = LABELS.el;
  const { window } = new JSDOM("");
  try {
    const svg = locatorMap(g, { focus, width: +width, href: (id) => `${id}.html`, label: (id) => names.get(id) }, { tokens: hexTokens().light, document: window.document });
    const html = svg.outerHTML.replace(/ d="([^"]+)"/g, (_, d) => ` d="${d.replace(/-?d+.d+/g, (n) => Math.round(n))}"`);
    return `<nav class="kh-locator${focus ? " kh-inset" : ""}" aria-label="${escape(focus ? `${names.get(focus)}: ${l.inset}` : l.atlas)}">${html}</nav>`;
  } finally {
    window.close();
  }
}
