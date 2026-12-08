// The site's only door to the data product (ADR 0005, layer L6: read, never compute).
// Values and chart rows come from files that grpop-build listed in manifest.json, checked
// against their sha256; every value must carry its provenance. Anything missing throws,
// and the shortcodes in kohortes.lua turn that into a failed render. Charts are drawn by
// figure.js from what this module returns; this one loads neither jsdom nor the charts.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { csvParse } from "d3-dsv";
import { formatNumber } from "../../design/src/format.js";
import { TEXT, vintageDate } from "../../charts/src/chart.js";
import { style } from "../../charts/src/grammar.js";

// Fields of pipeline/src/grpop/provenance.py a value must carry to be quoted.
export const PROVENANCE = [
  "definition_id",
  "source",
  "dataset_code",
  "source_url",
  "vintage",
  "retrieved_at",
  "transform_version",
  "nature",
  "status",
];

const typed = (r) => ({
  ...r,
  value: r.value === "" ? null : Number(r.value),
  break_in_series: r.break_in_series === "true",
  scenario_id: r.scenario_id || null,
  interval: r.interval || null,
});

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function manifest(dir) {
  if (!dir) throw new Error("KOHORTES_DATA must name the data product directory (grpop-build --out)");
  return JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
}

/** Decimals of a derived indicator (the official value's rounding), or undefined. */
export const decimals = (dir, name) => manifest(dir)[name]?.decimals;
export const formatOf = (dir, name) => (decimals(dir, name) === undefined ? {} : { maximumFractionDigits: decimals(dir, name) });

/** The bytes of one data product file, after checking it against the manifest. */
function checked(dir, name, file) {
  const listed = manifest(dir);
  if (!listed[name]?.files?.[file]) throw new Error(`${name}: not in the data product manifest, so it has no provenance`);
  const bytes = readFileSync(join(dir, file));
  if (sha256(bytes) !== listed[name].files[file]) throw new Error(`${file}: sha256 differs from the manifest`);
  return bytes;
}

/** A map geometry of the data product (GeoJSON with its source and licence). */
export const geometry = (dir, name) => JSON.parse(checked(dir, name, `${name}.geojson`).toString("utf8"));

// One process reads the same file many times (pages.js: once per region and indicator).
// Rows are cached under the sha256 the manifest lists, so a new manifest is a new key; only
// once they pass every check; and frozen: a caller that changed a row would change it for
// every later caller, so that throws.
const files = new Map();

/** The rows of one data product file, after checking it against the manifest. */
export function load(dir, name) {
  const key = `${dir}\0${name}\0${manifest(dir)[name]?.files?.[`${name}.csv`]}`;
  if (files.has(key)) return files.get(key);
  const bytes = checked(dir, name, `${name}.csv`);
  const rows = csvParse(bytes.toString("utf8"), typed).map((r) => {
    if (Number.isNaN(r.value)) throw new Error(`${name} ${r.geo_code} ${r.period}: value is not a number`);
    const missing = PROVENANCE.filter((k) => !r[k]);
    if (missing.length) throw new Error(`${name} ${r.geo_code} ${r.period}: no ${missing.join(", ")}`);
    return Object.freeze(r);
  });
  files.set(key, Object.freeze(rows));
  return rows;
}

/** Text as HTML text or a quoted attribute value. */
export const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A link target from the data: https only, so a javascript: or data: URL never becomes a link. */
export const safeUrl = (url) => {
  if (!/^https:\/\//.test(url)) throw new Error(`not an https URL: ${url}`);
  return escape(url);
};

/**
 * One value as HTML: the formatted number, a visible note when it is provisional or not
 * observed fact (projected, scenario), and its source in the title.
 */
export function fact(dir, name, geo, period, sex = "total", age = "total", locale = "el-GR") {
  const t = TEXT[locale.slice(0, 2)];
  const rows = load(dir, name).filter(
    (r) => r.geo_code === geo && r.period === period && r.sex === sex && r.age === age && !r.interval && !r.scenario_id,
  );
  const where = `${name} ${geo} ${period} (sex ${sex}, age ${age})`;
  if (rows.length !== 1) throw new Error(`${where}: ${rows.length} values in the data product, need exactly one`);
  const [r] = rows;
  if (r.value === null) throw new Error(`${where}: ${r.status}`);
  const { dash, hollow } = style(r.nature, r.status);
  const notes = [dash && t.nature[r.nature], hollow && t.status[r.status]].filter(Boolean);
  const number = formatNumber(r.value, formatOf(dir, name), locale);
  // the note is its own span (same words, same text), so a table can set it under the figure
  // and the figures stay in one aligned column (styles.css .kh-index .fact-note)
  const note = notes.length ? `<span class="fact-note"> (${escape(notes.join(", "))})</span>` : "";
  const title = `${t.source}: ${r.source} · ${r.dataset_code} · ${t.vintage} ${vintageDate(r.vintage)}`;
  return `<span class="fact" title="${escape(title)}">${escape(number)}${note}</span>`;
}
