// The site's search index without the charts' bulk. Quarto indexes every text node of a
// page, so each chart added its axis labels, one tooltip per drawn value and its whole
// data table (search.json was 16 MB). After the render, the text of each chart's figures
// and data table is cut from the index; its summary, source and citation stay searchable.
// Quarto has no class that keeps a block out of the index (quarto-cli#11189).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The parts of a chart (src/figure.js writes them in this order): the light figure, the
// dark figure, then the data table, each running up to the next part.
export const PARTS = [
  ['<div class="kh-light">', '<div class="kh-dark">'],
  ['<div class="kh-dark">', '<details class="kh-summary">'],
  ["<details><summary>", '<details class="kh-sources">'],
];
const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const text = (html) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, "") // Quarto drops styles too
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e) =>
      e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENTITY[e] ?? m),
    );

/** The text Quarto indexes for each chart part that search should skip, longest first. */
export function chartText(html) {
  const found = [];
  for (const [open, close] of PARTS)
    for (let at = html.indexOf(open); at !== -1; at = html.indexOf(open, at + 1)) {
      const end = html.indexOf(close, at);
      if (end !== -1) found.push(text(html.slice(at, end)));
    }
  return found.filter((t) => t.length > 200).sort((a, b) => b.length - a.length);
}

/** Rewrites `dir`/search.json without the charts' text; returns its size before and after. */
export function trimSearch(dir) {
  const file = join(dir, "search.json");
  const before = readFileSync(file, "utf8");
  const pages = new Map();
  const cut = (href) => {
    const page = href.split("#")[0];
    if (!pages.has(page)) pages.set(page, chartText(readFileSync(join(dir, page), "utf8")));
    return pages.get(page);
  };
  const entries = JSON.parse(before).map((e) => ({ ...e, text: cut(e.href).reduce((text, chart) => text.split(chart).join(" "), e.text) }));
  const after = JSON.stringify(entries);
  writeFileSync(file, after);
  return [before.length, after.length];
}
