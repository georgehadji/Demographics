// Links into the code repository, whose address lives in CITATION.cff (ADR 0006).
import { readFileSync } from "node:fs";
import yaml from "js-yaml";

/** CITATION.cff: the work's authors, title, repository and DOI. */
export const CITATION = yaml.load(readFileSync(new URL("../../CITATION.cff", import.meta.url), "utf8"));
const REPO = CITATION["repository-code"];
if (!REPO) throw new Error("CITATION.cff has no repository-code");

/** A file of the repository on its main branch, e.g. blob("pipeline/src/grpop/definitions.yaml"). */
export const blob = (path) => `${REPO}/blob/main/${path}`;
export const DEFINITIONS = blob("pipeline/src/grpop/definitions.yaml");
export const REGISTRY = blob("pipeline/src/grpop/sources/registry.yaml");

/** The concept DOI of the data releases (CITATION.cff identifiers). */
export const DOI = CITATION.identifiers?.find((i) => i.type === "doi")?.value;
if (!DOI) throw new Error("CITATION.cff has no DOI");

/** The site's address, as Quarto publishes it (_quarto.yml website.site-url), ending in /. */
export const SITE_URL = yaml.load(readFileSync(new URL("../_quarto.yml", import.meta.url), "utf8")).website["site-url"].replace(/\/?$/, "/");

/** The newest data release in publish/CHANGELOG.md: {version, date}. */
export function latestRelease() {
  const m = /^## (\S+) \((\d{4}-\d{2}-\d{2})\)/m.exec(readFileSync(new URL("../../publish/CHANGELOG.md", import.meta.url), "utf8"));
  if (!m) throw new Error("publish/CHANGELOG.md has no release entry");
  return { version: m[1], date: m[2] };
}
export const CHANGELOG = blob("publish/CHANGELOG.md");
