// The footer of every page (_footer.html, included after each page's body by _quarto.yml):
// the wordmark and description, the header's destinations and menus as columns, the open
// links (code, data releases, licences) and a colophon with the latest data release and the
// responsible editor. Every value is read from its one home (ADR 0006): _quarto.yml for the
// site and its navigation, CITATION.cff for the editor, the DOI and the repository,
// publish/CHANGELOG.md for the release, texts.yaml for the words.
import { readFileSync } from "node:fs";
import yaml from "js-yaml";
import { escape, safeUrl } from "./product.js";
import { blob, CITATION, DOI, latestRelease } from "./repo.js";

const QUARTO = yaml.load(readFileSync(new URL("../_quarto.yml", import.meta.url), "utf8"));

// root-relative: the footer is the same on every page, at any depth, and on the 404 page
const href = (qmd) => "/" + qmd.replace(/\.qmd$/, ".html");
const link = (url, text) => `<li><a href="${url}">${escape(text)}</a></li>`;
const column = (id, title, items) =>
  `<nav aria-labelledby="kh-footer-${id}"><p id="kh-footer-${id}">${escape(title)}</p><ul>${items.join("")}</ul></nav>`;

/** The footer's HTML, texts from texts.yaml footer. */
export function footer(texts) {
  const { title, description, navbar } = QUARTO.website;
  const pages = navbar.left.filter((item) => item.href);
  const menus = navbar.left.filter((item) => item.menu);
  const { version, date } = latestRelease();
  const editor = CITATION.authors.map((a) => `${a["given-names"]} ${a["family-names"]}`).join(", ");
  const fill = (text, vars) => escape(text.replace(/\{(\w+)\}/g, (_, k) => vars[k]));
  const columns = [
    column("explore", texts.explore, pages.map((p) => link(href(p.href), p.text))),
    ...menus.map((m, i) => column(`menu-${i}`, m.text, m.menu.map((p) => link(href(p.href), p.text)))),
    column("open", texts.open, [
      link(safeUrl(CITATION["repository-code"]), texts.code),
      link(safeUrl(`https://doi.org/${DOI}`), texts.data),
      link(safeUrl(blob("LICENSE-CONTENT.md")), texts.licences),
    ]),
  ];
  return (
    `<footer class="kh-footer">\n<div class="kh-footer-inner">\n` +
    `<div class="kh-footer-about"><p class="kh-footer-title"><a href="/">${escape(title)}</a></p><p>${escape(description)}</p></div>\n` +
    `${columns.join("\n")}\n` +
    `<p class="kh-footer-colophon"><span>${fill(texts.release, { version, date })}</span> <span>${fill(texts.editor, { editor })}</span></p>\n` +
    `</div>\n</footer>\n`
  );
}
