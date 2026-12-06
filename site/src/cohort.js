// «Βρείτε την κοόρτη σας»: a birth year, and how many people of that cohort lived in
// Greece on 1 January of the latest observed year and how many the official projection
// gives for a later year. Every value is a fact of the data product with its source; the
// site looks values up, it computes none. A cohort is named by its year of birth: on
// 1 January of year P, people of completed age a were born in year P - a - 1 (Eurostat's
// population on 1 January counts age in completed years). Single years of age only: the
// open class at the top ("100+") is no one cohort.
import { escape, fact, load } from "./product.js";
import { TEXTS } from "./pages.js";

const SINGLE = /^\d+$/;
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (m, k) => values[k] ?? m);
const greece = (r) => r.geo_code === "EL" && r.sex === "total" && SINGLE.test(r.age) && !r.scenario_id && r.value !== null;

/** The single ages with a value for Greece, both sexes together, at `period`. */
const ages = (dir, name, period) => new Set(load(dir, name).filter((r) => greece(r) && r.period === period).map((r) => r.age));

/**
 * The finder: a form, the sentence it fills (role status), and a table of every cohort,
 * readable without scripts, which /cohort.js reads. `observed` and `projected` are data
 * product files; `year` the projected year shown.
 */
export function cohort(dir, observed, projected, year) {
  const t = TEXTS.cohort;
  const now = load(dir, observed).filter(greece).map((r) => r.period).sort().at(-1);
  const [seen, then] = [ages(dir, observed, now ?? ""), ages(dir, projected, String(year))];
  if (!seen.size || !then.size) throw new Error(`cohort: no single ages for Greece in ${observed} ${now} or ${projected} ${year}`);
  const cohorts = [...seen]
    .map(Number)
    .sort((a, b) => b - a)
    .map((age) => {
      const born = Number(now) - age - 1;
      const later = String(age + (Number(year) - Number(now)));
      const known = then.has(later);
      return [born, age, fact(dir, observed, "EL", now, "total", String(age)), known ? later : "", known ? fact(dir, projected, "EL", String(year), "total", later) : ""];
    });
  const born = cohorts.map(([b]) => b);
  const slot = (name) => `<span data-slot="${name}"></span>`;
  const values = { now, year, born: slot("born"), age_now: slot("age_now"), count_now: slot("count_now"), age_then: slot("age_then"), count_then: slot("count_then") };
  return [
    // a field and its sentence in the hero (no heading of its own): the introduction sits with the table
    `<section class="kh-cohort" aria-label="${escape(t.title)}">`,
    // shown by /cohort.js: without scripts the table below is the finder
    `<form class="kh-cohort-form" hidden><label for="kh-born">${escape(t.label)}</label>`,
    // the placeholder shows the format with a year that is in range (the middle cohort's), the range names the rest
    `<input id="kh-born" type="number" inputmode="numeric" placeholder="${born[Math.floor(born.length / 2)]}" min="${Math.min(...born)}" max="${Math.max(...born)}"></form>`,
    `<p class="kh-cohort-out" role="status" aria-live="polite"></p>`,
    `<template class="kh-cohort-sentence">${fill(escape(t.sentence), values)}</template>`,
    `<template class="kh-cohort-gone">${fill(escape(t.sentence_gone), values)}</template>`,
    `<details class="kh-cohort-all"><summary>${escape(t.table)}</summary><p>${escape(fill(t.intro, { now, year }))}</p><table>`,
    `<thead><tr>${t.columns.map((c) => `<th scope="col">${escape(fill(c, { now, year }))}</th>`).join("")}</tr></thead><tbody>`,
    ...cohorts.map((cells) => `<tr data-born="${cells[0]}">${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`),
    `</tbody></table></details>`,
    `<script src="/cohort.js" defer></script>`,
    `</section>`,
  ].join("");
}
