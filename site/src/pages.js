// Pages made before each render (pre-render) from the data product, catalog.json and the
// pipeline's definitions and registry (ADR 0006: read where they live, never copied).
// The pages hold shortcodes, not values: every number is still read by fact() and chart()
// at render time. Generated files are not committed (.gitignore).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import yaml from "js-yaml";
import { TEXT } from "../../charts/src/chart.js";
import { footer } from "./footer.js";
import { escape, geometry, load } from "./product.js";
import { CHANGELOG, CITATION, DEFINITIONS, DOI, latestRelease, REGISTRY, SITE_URL } from "./repo.js";

const ROOT = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), "utf8");
// the description is what search results and link previews (Open Graph) show (Quarto writes
// no meta description without one); JSON quotes it for YAML. Every page has its own.
const SITE_DESCRIPTION = yaml.load(read("site/_quarto.yml")).website.description;
const front = (title, description, extra = "") => {
  if (!description) throw new Error(`page "${title}": no description (texts.yaml descriptions)`);
  return `---\ntitle: ${JSON.stringify(title)}\ndescription: ${JSON.stringify(description.replace(/\s+/g, " ").trim())}\n${extra}---\n\n`;
};
const anchor = (definitionId) => definitionId.replace(/[^a-z0-9]+/g, "-");
/** The explanatory text of the pages (texts.yaml). */
export const TEXTS = yaml.load(read("site/texts.yaml"));
const SOURCES = yaml.load(read("pipeline/src/grpop/sources/registry.yaml"));
const DEFS = Object.fromEntries(yaml.load(read("pipeline/src/grpop/definitions.yaml")).map((d) => [d.id, d]));
// a native <details>: Quarto's collapsible callout puts aria-expanded on a div, which axe rejects
// The home head is drawn in dots when it loads (/hero-generate.js). The inline script hides it
// (html.kh-gen, styles.css) before the first paint, only when motion is welcome and the tab has
// not seen it; a failed or slow module lifts the class after 4 s, so the head is never lost.
const HERO_SCRIPTS =
  "```{=html}\n" +
  `<script>try{if(matchMedia("(prefers-reduced-motion: no-preference)").matches&&!sessionStorage.getItem("kh-hero")){document.documentElement.classList.add("kh-gen","kh-played");setTimeout(function(){document.documentElement.classList.remove("kh-gen")},4000)}}catch(e){}</script>\n` +
  `<script type="module" src="/hero-generate.js"></script>\n` +
  "```\n\n";
const collapsed = (title, body) => `<details class="kh-guide"><summary>${title}</summary>\n\n${body}\n</details>\n\n`;
const list = new Intl.ListFormat("el", { type: "conjunction" });

// Kinds of chart drawn at the text's width; the others (charts over time) run wider.
const NARROW = new Set(["choropleth", "symbols", "tiles", "lexis"]);

/**
 * A chart, then its explanation in plain words (texts.yaml charts.<kind>): the finding
 * and the data first, how to read them after.
 */
function about(kind, vars = {}, after = "") {
  if (!TEXTS.charts[kind]) throw new Error(`texts.yaml: no explanation of the chart ${kind}`);
  const text = TEXTS.charts[kind].replace(/\{(\w+)\}/g, (_, k) => {
    if (vars[k] === undefined) throw new Error(`texts.yaml charts.${kind}: nothing fills {${k}}`);
    return vars[k];
  });
  return `::: {.kh-about}\n**Περιγραφή του διαγράμματος.** ${text}${after}:::\n`;
}
function explained(kind, path, vars = {}, after = "") {
  const chart = NARROW.has(kind) ? `{{< chart ${path} >}}\n` : `::: {.column-body-outset}\n{{< chart ${path} >}}\n:::\n`;
  return `${chart}\n${about(kind, vars, after)}`;
}

/** Headline values: the first large (the focus, unless `focus` is false), the others beside it; [value, label, source?] each. */
const kpis = (items, focus = true) =>
  ":::: {.kh-kpis}\n" +
  items.map(([value, label, source], i) => `::: {.kh-kpi${focus && !i ? " .kh-focus" : ""}}\n[${value}]{.kh-kpi-value}\n[${label}]{.kh-kpi-label}\n${source ? `[${source}]{.kh-kpi-source}\n` : ""}:::\n`).join("") +
  "::::\n\n";

/** Where a value comes from: the providers of the data product file (a manifest entry), from the registry. */
const sourceLine = (entry) => {
  const provider = Object.fromEntries(SOURCES.sources.map((r) => [r.id, r.provider]));
  return `${TEXTS.hero.source} ${[...new Set(entry.sources.map((r) => provider[r.source_id]))].join(", ")}`;
};

/** The periods with a central value for geo, sex and age, sorted. */
const periods = (rows, geo, sex = "total", age = "total") =>
  rows
    .filter((r) => r.geo_code === geo && r.sex === sex && r.age === age && !r.interval && !r.scenario_id && r.value !== null)
    .map((r) => r.period)
    .sort();

/** The latest period with a central value for geo, sex and age, or undefined. */
export const latest = (rows, geo, sex, age) => periods(rows, geo, sex, age).at(-1);
const json = (spec) => JSON.stringify(spec, null, 1) + "\n";

const fact = (name, geo, period, sex, age) => `{{< fact ${name} ${geo} ${period} ${sex} ${age} >}}`;

/**
 * The regions of an indicator that has a regional series. A rate: a choropleth of the
 * latest period beside the tile grid over time, which shows every region at the same
 * size, as PROPOSAL §7A asks of a choropleth. A count: proportional symbols only; on
 * tiles beside the country's line the regions would lie flat at the bottom.
 */
function regional(dir, catalog, { name, title, sex = "total", age = "total" }, names) {
  const data = `${name}_regional`;
  const rows = load(dir, data);
  const codes = Object.keys(names);
  // the latest period the regions have a value for (Greece's may be later)
  const period = codes
    .map((g) => latest(rows, g, sex, age))
    .filter(Boolean)
    .sort()
    .at(-1);
  if (!period) return { text: "", files: {} };
  const common = { data, sex, age, labels: { EL: catalog.areas.EL, ...names } };
  const count = rows[0].unit === "persons";
  const files = {
    [`indicators/${name}-map.json`]: json({
      type: count ? "symbols" : "choropleth",
      ...common,
      geo: codes,
      period,
      focus: null,
      geometry: catalog.regions.geometry,
      title: "{range}",
      subtitle: `${title}: Περιφέρειες, ${period}`,
    }),
  };
  if (!count)
    files[`indicators/${name}-tiles.json`] = json({
      type: "tiles",
      ...common,
      geo: [...codes, "EL"],
      focus: "EL",
      layout: catalog.regions.layout,
      title: `${title}: Περιφέρειες και ${catalog.areas.EL}`,
    });
  const charts = Object.entries(files).map(([path, spec]) => explained(JSON.parse(spec).type, path, { indicator: title }));
  // the map beside the tile grid, which shows every region at the same size
  const side = charts.length > 1 ? `:::: {.columns .column-page}\n${charts.map((c) => `::: {.column width="50%"}\n${c}:::\n`).join("")}::::\n` : charts.join("\n");
  return {
    text: `## Περιφέρειες\n\n${TEXTS.pages.regional}\n${side}\n[Η σελίδα κάθε Περιφέρειας](../regions/index.qmd)\n`,
    files,
  };
}

/**
 * Schema.org Dataset metadata of an indicator's page, for search engines and citation
 * managers: its definition, author, DOI, the licences of its sources and its coverage.
 */
function dataset(rows, def, sources, { title, page, area, sex, age }) {
  const years = periods(rows, "EL", sex, age);
  const used = SOURCES.sources.filter((s) => sources.includes(s.id));
  const meta = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: title,
    description: def.el.description,
    url: `${SITE_URL}${page}`,
    creator: CITATION.authors.map((a) => ({ "@type": "Person", givenName: a["given-names"], familyName: a["family-names"] })),
    identifier: `https://doi.org/${DOI}`,
    license: [...new Set(used.map((s) => SOURCES.licences[s.licence].terms_url))],
    isBasedOn: [...new Set(rows.map((r) => r.source_url))],
    temporalCoverage: `${years[0]}/${years.at(-1)}`,
    spatialCoverage: { "@type": "Place", name: area },
    inLanguage: "el",
  };
  // "<" escaped, so no value can close the script element
  return `\n\`\`\`{=html}\n<script type="application/ld+json">${JSON.stringify(meta).replace(/</g, "\\u003c")}</script>\n\`\`\`\n`;
}

/** An indicator's page and chart specs; `names` maps each region's code to its name. */
function indicator(dir, catalog, manifest, names, item) {
  const { name, title, sex = "total", age = "total" } = item;
  const rows = load(dir, name);
  const period = latest(rows, "EL", sex, age);
  if (!period) throw new Error(`${name}: no value for Greece (sex ${sex}, age ${age})`);
  const areas = Object.keys(catalog.areas).filter((g) => latest(rows, g, sex, age));
  // a count beside the EU's would only show the EU's scale; its value stays in the facts
  const count = rows[0].unit === "persons";
  const drawn = count ? ["EL"] : areas;
  const facts = areas
    .filter((g) => latest(rows, g, sex, age) === period)
    .map((g, i) => [fact(name, g, period, sex, age), `${catalog.areas[g]}, ${period}`, i ? "" : sourceLine(manifest[name])]);
  const spec = {
    type: "line",
    data: name,
    geo: drawn,
    sex,
    age,
    focus: "EL",
    title: "{focus}",
    subtitle: `${title}: ${drawn.map((g) => catalog.areas[g]).join(", ")}`,
    labels: Object.fromEntries(drawn.map((g) => [g, catalog.areas[g]])),
  };
  const text = TEXTS.indicators[name];
  if (!text) throw new Error(`texts.yaml: no explanation of the indicator ${name}`);
  const def = DEFS[rows[0].definition_id];
  const regions = manifest[`${name}_regional`] ? regional(dir, catalog, item, names) : { text: "", files: {} };
  const page =
    front(title, def.el.description) +
    kpis(facts) +
    explained(
      count ? "line_alone" : "line",
      `indicators/${name}.json`,
      { indicator: title, areas: list.format(drawn.map((g) => catalog.areas[g])) },
      drawn.filter((g) => TEXTS.areas[g]).map((g) => `\n${TEXTS.areas[g]}`).join(""),
    ) +
    "\n" +
    collapsed("Ανάγνωση του γραφήματος", TEXTS.pages.chart) +
    `${text}\n` +
    regions.text +
    dataset(rows, def, manifest[name].sources.map((s) => s.source_id), { title, page: `indicators/${name}.html`, area: catalog.areas.EL, sex, age }) +
    // the definition last, on the dark paper, as the home page ends with its method
    `\n::: {.kh-method}\n## Ορισμός\n\n${def.el.description} ([Όλοι οι ορισμοί](/definitions.qmd#${anchor(def.id)}))\n:::\n`;
  return { [`indicators/${name}.qmd`]: page, [`indicators/${name}.json`]: json(spec), ...regions.files };
}

/** One region's page: each indicator with a regional series, the region against Greece. */
function region(dir, catalog, manifest, { geo_code: geo, name }) {
  const files = {};
  const parts = [];
  for (const { name: n, title, sex = "total", age = "total" } of catalog.indicators) {
    const data = `${n}_regional`;
    if (!manifest[data]) continue;
    const rows = load(dir, data);
    const period = latest(rows, geo, sex, age);
    if (!period) continue;
    const el = latest(rows, "EL", sex, age) === period ? `, ${catalog.areas.EL}: ${fact(data, "EL", period, sex, age)}` : "";
    const path = `regions/${geo}-${n}.json`;
    // a count beside the country's would only show the country's scale
    const alone = rows[0].unit === "persons";
    const geos = alone ? [geo] : [geo, "EL"];
    const labels = { [geo]: name, EL: catalog.areas.EL };
    files[path] = json({ type: "line", data, geo: geos, sex, age, focus: geo, title: "{focus}", subtitle: `${title}: ${geos.map((g) => labels[g]).join(", ")}`, labels });
    parts.push(
      `## ${title}\n\n${period}: ${fact(data, geo, period, sex, age)}${el}. ` +
        `[Όλες οι χώρες](../indicators/${n}.qmd)\n\n` +
        explained(alone ? "region_alone" : "region", path, { indicator: title, region: name }),
    );
  }
  files[`regions/${geo}.qmd`] =
    front(name, TEXTS.descriptions.region.replace("{name}", name)) +`{{< locator ${catalog.regions.geometry} ${geo} >}}\n\n::: {.kh-meta}\nΚωδικός NUTS 2: \`${geo}\`\n:::\n\n${TEXTS.pages.region}\n` + parts.join("\n");
  return files;
}

/** The regions' index: the atlas, every region a link, and a card per region with its population. */
function regions(dir, catalog, manifest, features) {
  const sorted = [...features].sort((a, b) => a.name.localeCompare(b.name, "el"));
  const data = "population_regional";
  const rows = manifest[data] ? load(dir, data) : [];
  const card = ({ name, geo_code: geo }) => {
    const period = latest(rows, geo, "total", "total");
    return `- [${name}](${geo}.qmd)${period ? `<br>${period}: ${fact(data, geo, period, "total", "total")}` : ""}`;
  };
  const index =
    front("Περιφέρειες", TEXTS.descriptions.regions) +
    `${TEXTS.pages.regions}\n{{< locator ${catalog.regions.geometry} >}}\n\n::: {.kh-regions}\n${sorted.map(card).join("\n")}\n:::\n`;
  return Object.assign(
    { "regions/index.qmd": index },
    ...features.map((p) => region(dir, catalog, manifest, p)),
  );
}

/** Mortality by age for Greece: the probability of dying at a few ages, and the Lexis
 * surface of the death rates by age and year (Eurostat life table). */
function mortality(dir, catalog) {
  const { rate, probability, ages } = catalog.life_table;
  const q = load(dir, probability);
  const period = latest(q, "EL", "total", ages[0]);
  if (!period) throw new Error(`${probability}: no value for Greece at age ${ages[0]}`);
  const defs = [rate, probability].map((name) => DEFS[load(dir, name)[0].definition_id]);
  const facts = kpis(ages.map((a) => [fact(probability, "EL", period, "total", a), `${a} ετών`]), false);
  const EL = catalog.areas.EL;
  return {
    "indicators/mortality_by_age.json": json({
      type: "lexis",
      data: rate,
      geo: ["EL"],
      sex: "total",
      ages: "single",
      classes: "quantile",
      focus: "EL",
      title: `${defs[0].el.title}: ${EL}, κατά ηλικία και έτος`,
      labels: { EL },
    }),
    "indicators/mortality_by_age.qmd":
      front("Θνησιμότητα κατά ηλικία", TEXTS.descriptions.mortality) +
      `${TEXTS.pages.mortality}\n` +
      `## Πιθανότητα θανάτου μέσα στον επόμενο χρόνο, ${EL}, ${period}\n\n${facts}` +
      explained("lexis", "indicators/mortality_by_age.json") +
      "\n" +
      TEXTS.pages.mortality_after +
      "\n## Ορισμοί\n\n" +
      defs.map((d) => `- **${d.el.title}:** ${d.el.description} ([ορισμός](/definitions.qmd#${anchor(d.id)}))`).join("\n") +
      "\n",
  };
}

/** EUROPOP2025 with its sensitivity tests, and the UN WPP 2024 fan, for Greece. */
function projections(dir, catalog) {
  const { europop, wpp, scenarios } = catalog.projections;
  const rows = load(dir, europop);
  const unnamed = [...new Set(rows.map((r) => r.scenario_id).filter((id) => id && !scenarios[id]))];
  if (unnamed.length) throw new Error(`catalog.json: no Greek name for the scenarios ${unnamed.join(", ")}`);
  // the first and last year of a projection as two value cards
  const span = (name, data) => {
    const p = periods(data, "EL");
    return kpis([p[0], p.at(-1)].map((y) => [fact(name, "EL", y, "total", "total"), String(y)]), false);
  };
  const EL = catalog.areas.EL;
  const files = {
    "projections/europop.json": json({
      type: "line",
      data: europop,
      geo: ["EL"],
      age: "total",
      title: "{focus}",
      subtitle: `Πληθυσμός: ${EL}, EUROPOP2025, βασική προβολή και σενάρια`,
      labels: { EL, ...scenarios },
    }),
    "projections/wpp.json": json({
      type: "line",
      data: wpp,
      geo: ["EL"],
      age: "total",
      title: "{focus}",
      subtitle: `Πληθυσμός: ${EL}, UN WPP 2024, διάμεσος με διαστήματα 80% και 95%`,
      labels: { EL },
    }),
    "projections.qmd":
      front("Προβολές πληθυσμού", TEXTS.descriptions.projections) +
      `${TEXTS.pages.projections}\n` +
      `## Eurostat EUROPOP2025\n\nΒασική προβολή για ${EL}.\n\n${span(europop, rows)}` +
      `${TEXTS.pages.projections_europop}\n` +
      explained("europop", "projections/europop.json") +
      "\n" +
      `## ΟΗΕ, Παγκόσμιες Πληθυσμιακές Προοπτικές 2024\n\nΔιάμεσος για ${EL}.\n\n${span(wpp, load(dir, wpp))}` +
      `${TEXTS.pages.projections_wpp}\n` +
      "Ο πληθυσμός εδώ είναι της 1ης Ιουλίου και δεν συγκρίνεται τιμή προς τιμή με της 1ης Ιανουαρίου " +
      "([ορισμός](definitions.qmd#population-1jul-v1)).\n\n" +
      explained("wpp", "projections/wpp.json"),
  };
  if (catalog.projections.life_expectancy) {
    files["life-expectancy.qmd"] = lifeExpectancy(dir, catalog, files);
    files["projections.qmd"] +=
      "\n\nΤο προσδόκιμο ζωής, όπως το προβάλλει ο ΟΗΕ και σε ένα δικό μας σενάριο, έχει δική του σελίδα: [Διάρκεια ζωής](life-expectancy.qmd).\n";
  }
  return files;
}

const SEX_EL = { female: "γυναίκες", male: "άνδρες" };
const AT_EL = { 0: "στη γέννηση", 65: "στα 65" };

/**
 * Life expectancy at birth and at 65 by sex: observed, the UN's projection and our
 * scenario with its backtest, side by side in one chart each: the page; adds the specs to `files`.
 */
function lifeExpectancy(dir, catalog, files) {
  const { observed, wpp, ours, scenarios } = catalog.projections.life_expectancy;
  const unnamed = [...new Set(load(dir, ours).map((r) => r.scenario_id).filter((id) => !scenarios[id]))];
  if (unnamed.length) throw new Error(`catalog.json: no Greek name for the scenarios ${unnamed.join(", ")}`);
  const EL = catalog.areas.EL;
  let text = front("Διάρκεια ζωής", TEXTS.descriptions.life_expectancy) + `${TEXTS.pages.projections_life}\n`;
  for (const age of Object.keys(observed))
    for (const sex of Object.keys(SEX_EL)) {
      const path = `projections/life-expectancy-${age}-${sex}.json`;
      files[path] = json({
        type: "line",
        data: [observed[age], wpp, ours],
        geo: ["EL"],
        sex,
        age,
        title: "{focus}",
        subtitle: `Προσδόκιμο ζωής ${AT_EL[age]}, ${SEX_EL[sex]}: ${EL}, παρατήρηση, UN WPP 2024 και σενάριο τάσης`,
        labels: { EL, [wpp]: "ΟΗΕ", ...scenarios },
      });
      text += `\n## ${SEX_EL[sex][0].toUpperCase()}${SEX_EL[sex].slice(1)}, ${AT_EL[age]}\n\n` + explained("life_expectancy", path);
    }
  return text;
}

/** The chapters as cards: its title and its line (catalog.json chapters, texts.yaml chapters). */
const cardRows = (catalog, prefix) =>
  `::: {.kh-cards}\n${catalog.chapters.map(({ name, title }) => `- [${title}](${prefix}${name}.qmd)\n  ${TEXTS.chapters[name].description.replace(/\s+/g, " ").trim()}\n`).join("")}:::\n\n`;

/** The two official projections, each one value for the projected year, as cards that lead to the projections page. */
function projectionCards(catalog) {
  const H = TEXTS.hero;
  const { year } = catalog.hero;
  const card = (title, file) =>
    `- **[${title}](projections.qmd)**\n  [${fact(file, "EL", year, "total", "total")}]{.kh-kpi-value}\n  ${H.projection_unit.replace("{year}", year)}\n`;
  return (
    `## ${H.projections}\n\n${H.projections_note}\n\n::: {.kh-cards}\n` +
    card(H.projection_eurostat, catalog.projections.europop) +
    card(H.projection_un, catalog.projections.wpp) +
    ":::\n\n"
  );
}

function home(dir, catalog, manifest) {
  const byName = Object.fromEntries(catalog.indicators.map((i) => [i.name, i]));
  const values = catalog.home.map((name) => {
    const period = latest(load(dir, name), "EL");
    return [fact(name, "EL", period, "total", "total"), `[${byName[name].title}](indicators/${name}.qmd), ${period}`, sourceLine(manifest[name])];
  });
  // the first indicator's chart, drawn from the spec of its own page
  const [first] = catalog.home;
  const files = {};
  let hero = "";
  if (catalog.hero) {
    // the pyramid now (bars) against the projected year (outline), then the cohort finder over both
    const { observed, projected, year } = catalog.hero;
    const now = latest(load(dir, observed), "EL", "total", "total");
    const EL = catalog.areas.EL;
    files["home-pyramid.json"] = json({
      type: "pyramid",
      data: [observed, projected],
      geo: ["EL"],
      sex: ["male", "female"],
      ages: "open",
      // a hundred ages in the height of the first screen (styles.css .kh-hero)
      height: 420,
      periods: { [observed]: now, [projected]: year },
      focus: "EL",
      period: now,
      title: `${EL}: ο πληθυσμός κατά ηλικία, ${now} και ${year}`,
      subtitle: `Eurostat: πληθυσμός την 1η Ιανουαρίου ${now} και βασική προβολή EUROPOP2025 για το ${year}`,
      labels: { EL },
    });
    // Counter posture: the head, the sentence, the population now and the cohort finder
    // beside the pyramid on its sheet; the chart's explanation follows below the fold
    const H = TEXTS.hero;
    hero =
      HERO_SCRIPTS +
      `:::: {.kh-hero .column-page}\n::: {.kh-hero-copy}\n<p class="kh-hero-head" role="heading" aria-level="1">${escape(H.head)}</p>\n\n${SITE_DESCRIPTION}\n\n` +
      `[${fact(observed, "EL", now, "total", "total")}]{.kh-hero-figure}\n\n[${H.figure.replace("{now}", now)}]{.kh-hero-figure-label}\n\n` +
      `{{< cohort ${observed} ${projected} ${year} >}}\n:::\n\n` +
      `::: {.kh-hero-sheet}\n{{< chart home-pyramid.json >}}\n:::\n::::\n\n` +
      about("pyramid", { now, year });
  }
  const H = TEXTS.hero;
  const sheet = `::: {.column-page .kh-sheet}\n{{< chart indicators/${first}.json >}}\n:::\n\n`;
  files["index.qmd"] =
    // the hero holds the page's one h1 (a heading role: Quarto would lift an h1 into its title
    // block): with no `title` Quarto makes no title block, and the browser's title is `pagetitle`
    (hero ? front("Κοόρτες: η δημογραφία της Ελλάδας", SITE_DESCRIPTION).replace(/^title:/m, "pagetitle:") : front("Κοόρτες: η δημογραφία της Ελλάδας", SITE_DESCRIPTION)) +
    hero +
    // what a visitor came for first: the balance, the first indicator's chart, the chapters;
    // what the site is and where it goes last
    (hero ? "" : `${TEXTS.pages.home}\n`) +
    `${TEXTS.pages.home_balance}\n` +
    kpis(values) +
    (hero ? sheet : `::: {.column-body-outset}\n{{< chart indicators/${first}.json >}}\n:::\n\n`) +
    `${TEXTS.pages.home_note}\n` +
    // the home indicators beside the EU-27's, the indicators index's rows (real values, each through fact())
    (hero ? `## ${H.table}\n\n::: {.kh-index}\n${compareHead(catalog)}${catalog.home.map((n) => compareRow(dir, byName[n], "indicators/")).join("")}:::\n\n` : "") +
    (hero ? projectionCards(catalog) : "") +
    (hero ? `${catalog.chapters?.length ? `## ${H.chapters}\n\n${cardRows(catalog, "chapters/")}\n` : ""}## ${H.about}\n\n${TEXTS.pages.home}\n` : "") +
    TEXTS.pages.home_after +
    release();
  return files;
}

/**
 * The chapters (catalog.json chapters): a story per chapter in which the text scrolls
 * past a chart that stays in place until the next step's chart replaces it (styles.css,
 * no script). Each step is an indicator: its own chart spec, what it shows (the first
 * section of its texts.yaml text, the one home of that prose) and its first and latest
 * value for Greece. The chapter's own prose is texts.yaml chapters.<name>.
 */
function chapters(dir, catalog) {
  const t = TEXTS.chapters;
  const byName = Object.fromEntries(catalog.indicators.map((i) => [i.name, i]));
  const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
  // an indicator page's links are relative to indicators/
  const relink = (text) => text.replace(/\]\(([a-z0-9_]+\.qmd)\)/g, "](../indicators/$1)");
  const step = (name) => {
    const item = byName[name];
    if (!item) throw new Error(`catalog.json chapters: ${name} is not an indicator`);
    const { sex = "total", age = "total" } = item;
    const shows = TEXTS.indicators[name]?.match(/## Περιγραφή\n\n([\s\S]*?)\n\n##/)?.[1];
    if (!shows) throw new Error(`texts.yaml indicators.${name}: no "Περιγραφή" section`);
    const years = periods(load(dir, name), "EL", sex, age);
    const line = fill(t.line, {
      first: years[0],
      first_value: fact(name, "EL", years[0], sex, age),
      last: years.at(-1),
      last_value: fact(name, "EL", years.at(-1), sex, age),
    });
    return (
      // the first sentence of «Περιγραφή» is an accusative noun phrase («Τη διαφορά…») that completes «Δείχνει …»
      `:::: {.kh-step}\n::: {.kh-step-text}\n## [${item.title}](../indicators/${name}.qmd)\n\nΔείχνει ${shows[0].toLocaleLowerCase("el")}${relink(shows.slice(1))}\n\n${line}\n:::\n` +
      `::: {.kh-step-chart}\n{{< chart indicators/${name}.json >}}\n:::\n::::\n`
    );
  };
  const files = {};
  for (const { name, title, steps } of catalog.chapters) {
    const c = t[name];
    if (!c) throw new Error(`texts.yaml chapters.${name}: missing`);
    files[`chapters/${name}.qmd`] = front(title, c.description) + `${c.intro}\n::::: {.kh-story .column-page}\n${steps.map(step).join("")}:::::\n\n${c.after}`;
  }
  files["chapters/index.qmd"] =
    front("Κεφάλαια", TEXTS.descriptions.chapters) + `${t.index}\n` + cardRows(catalog, "");
  return files;
}

/** The newest data release, its DOI and the changelog (texts.yaml pages.release). */
const release = () => {
  const { version, date } = latestRelease();
  const vars = { version, date, doi: `[${DOI}](https://doi.org/${DOI})`, changelog: CHANGELOG };
  return "\n" + TEXTS.pages.release.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
};

function definitions(dir, names) {
  const used = new Set(names.map((n) => load(dir, n)[0]?.definition_id));
  const items = Object.values(DEFS)
    .filter((d) => used.has(d.id))
    .map((d) => `::: {.kh-entry}\n## ${d.el.title} {#${anchor(d.id)}}\n\n\`${d.id}\` · μονάδα: ${TEXT.el.units[d.unit]}\n\n${d.el.description}\n:::\n`);
  return front("Ορισμοί", TEXTS.descriptions.definitions) + `${TEXTS.pages.definitions.replace("{definitions}", DEFINITIONS)}\n` + items.join("\n");
}

function sources(manifest) {
  const registry = SOURCES;
  const used = new Set(Object.values(manifest).flatMap((e) => e.sources.map((s) => s.source_id)));
  const items = registry.sources
    .filter((s) => used.has(s.id))
    .map((s) => {
      const l = registry.licences[s.licence];
      const credit = l.attribution.replace("{dataset_code}", s.dataset_code);
      return `::: {.kh-entry}\n## ${s.title_el}\n\n- ${s.provider}, \`${s.dataset_code}\`\n- Άδεια: [${l.name}](${l.terms_url})\n- Αναφορά: ${credit}\n:::\n`;
    });
  return front("Πηγές", TEXTS.descriptions.sources) + `${TEXTS.pages.sources.replace("{registry}", REGISTRY)}\n` + items.join("\n");
}

/**
 * The indicators index: a table per group, a row per indicator with Greece's latest value,
 * the EU-27's for the same year (a dash where it has none) and the year. Each row is one
 * link to the indicator's page; the unit comes from the data's rows.
 */
const EU = "EU27_2020";
/** The head of a table of Greece beside the EU-27, and one row of it: the indicator's page (under `prefix`), its unit, the latest values, the year. */
const compareHead = (catalog) => {
  const T = TEXTS.indicators_index;
  return `| ${T.head[0]} | ${catalog.areas.EL} | ${catalog.areas[EU]} | ${T.head[1]} |\n|:--|--:|--:|--:|\n`;
};
const compareRow = (dir, { name, title, sex = "total", age = "total" }, prefix = "") => {
  const rows = load(dir, name);
  const period = latest(rows, "EL", sex, age);
  const { unit } = rows.find((r) => r.geo_code === "EL" && r.sex === sex && r.age === age && r.period === period && !r.interval && !r.scenario_id);
  const eu = periods(rows, EU, sex, age).includes(period) ? fact(name, EU, period, sex, age) : TEXTS.indicators_index.none;
  return `| [${title}](${prefix}${name}.qmd) [${TEXT.el.units[unit] ?? unit}]{.kh-unit} | ${fact(name, "EL", period, sex, age)} | ${eu} | ${period} |\n`;
};

function indicatorsIndex(dir, catalog) {
  const T = TEXTS.indicators_index;
  const items = new Map(catalog.indicators.map((i) => [i.name, i]));
  const grouped = catalog.indicator_groups.flatMap((g) => g.indicators);
  const wrong = [...items.keys()].filter((n) => grouped.filter((g) => g === n).length !== 1).concat(grouped.filter((n) => !items.has(n)));
  if (wrong.length) throw new Error(`catalog.json: each indicator is in exactly one of indicator_groups (${wrong.join(", ")})`);
  const row = (item) => compareRow(dir, item);
  const head = compareHead(catalog);
  const more = [
    catalog.life_table && "[Θνησιμότητα κατά ηλικία](mortality_by_age.qmd)",
    // not in the header (five destinations): the indicators index links it instead
    catalog.projections.life_expectancy && "[Διάρκεια ζωής](../life-expectancy.qmd)",
  ].filter(Boolean);
  const groups = catalog.indicator_groups.map(
    (g) => `## ${g.title} {#g-${g.name}}

::: {.kh-index}
${head}${g.indicators.map((n) => row(items.get(n))).join("")}:::
`,
  );
  if (more.length) groups.push(`## ${T.more}

${more.map((l) => `- ${l}
`).join("")}`);
  const jump = `::: {.kh-jump}\n${catalog.indicator_groups.map((g) => `- [${g.title}](#g-${g.name})\n`).join("")}:::\n\n`;
  return front("Δείκτες", TEXTS.descriptions.indicators) + collapsed(T.guide, TEXTS.pages.indicators) + jump + groups.join("\n");
}

/** Every generated file, path relative to site/ -> content. */
export function pages(dir, catalog = JSON.parse(readFileSync(new URL("../catalog.json", import.meta.url), "utf8"))) {
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const features = geometry(dir, catalog.regions.geometry).features.map((f) => f.properties);
  const names = Object.fromEntries(features.map((p) => [p.geo_code, p.name]));
  const files = Object.assign({}, ...catalog.indicators.map((item) => indicator(dir, catalog, manifest, names, item)));
  files["indicators/index.qmd"] = indicatorsIndex(dir, catalog);
  Object.assign(files, regions(dir, catalog, manifest, features), projections(dir, catalog));
  if (catalog.life_table) Object.assign(files, mortality(dir, catalog));
  Object.assign(files, home(dir, catalog, manifest));
  if (catalog.chapters) Object.assign(files, chapters(dir, catalog));
  const { europop, wpp } = catalog.projections;
  const lifeTable = catalog.life_table ? [catalog.life_table.rate, catalog.life_table.probability] : [];
  files["definitions.qmd"] = definitions(dir, [...catalog.indicators.map((i) => i.name), europop, wpp, ...lifeTable]);
  files["sources.qmd"] = sources(manifest);
  files["_footer.html"] = footer(TEXTS.footer);
  // each chart spec names the page that draws it (the first, for a spec drawn twice): its citation links there
  for (const [path, text] of Object.entries(files))
    if (path.endsWith(".qmd"))
      for (const [, spec] of text.matchAll(/\{\{< chart (\S+) >\}\}/g)) {
        const parsed = JSON.parse(files[spec]);
        if (!parsed.page) files[spec] = json({ ...parsed, page: path.replace(/\.qmd$/, ".html") });
      }
  return files;
}

export function writePages(dir) {
  const site = new URL("../", import.meta.url);
  for (const [path, text] of Object.entries(pages(dir))) {
    const url = new URL(path, site);
    mkdirSync(new URL("./", url), { recursive: true });
    writeFileSync(url, text);
  }
}
