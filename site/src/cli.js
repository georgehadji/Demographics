// Called by the shortcodes in kohortes.lua; prints HTML, or exits non-zero with the reason,
// which stops the render. The data product directory is $KOHORTES_DATA.
//   node src/cli.js fact <name> <geo> <period> [sex] [age]
//   node src/cli.js chart <spec.json, relative to site/>
//   node src/cli.js locator <geometry> [focus]   (the regions as links, the focus in the accent)
//   node src/cli.js cohort <observed> <projected> <year>   (the cohort finder, src/cohort.js)
//   node src/cli.js brand   (writes _brand/light.yml, dark.yml and tokens.css from design/tokens.json,
//                            and favicon.svg, and the self-hosted fonts with fonts.css)
//   node src/cli.js pages   (writes the pages made from the data product, src/pages.js)
//   node src/cli.js links   (fails on a broken local link in _site)
//   node src/cli.js search  (post-render: search.json without the charts' figures and tables)
//   node src/cli.js images  (post-render: the PNG and PDF of every chart download, src/images.js)
//   node src/cli.js csp     (post-render: the rendered vercel.json allows only the inline scripts the pages hold)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITE = new URL("../", import.meta.url);
const [command, ...args] = process.argv.slice(2);
const dir = process.env.KOHORTES_DATA;
try {
  // Each command loads only its modules: one process runs per shortcode, and a fact
  // needs neither jsdom nor the charts.
  if (command === "fact") {
    const { fact } = await import("./product.js");
    process.stdout.write(fact(dir, ...args));
  } else if (command === "chart") {
    const { chart } = await import("./figure.js");
    process.stdout.write(chart(dir, JSON.parse(readFileSync(new URL(args[0], SITE), "utf8")), args[0]));
  } else if (command === "locator") {
    const { locator } = await import("./figure.js");
    process.stdout.write(locator(dir, ...args));
  } else if (command === "cohort") {
    const { cohort } = await import("./cohort.js");
    process.stdout.write(cohort(dir, ...args));
  } else if (command === "brand") {
    const { brand, css } = await import("../../design/src/build.js");
    mkdirSync(new URL("_brand/", SITE), { recursive: true });
    writeFileSync(new URL("_brand/light.yml", SITE), brand("light"));
    writeFileSync(new URL("_brand/dark.yml", SITE), brand("dark"));
    writeFileSync(new URL("_brand/tokens.css", SITE), css()); // the tokens styles.css reads
    const { favicon } = await import("./favicon.js");
    writeFileSync(new URL("_brand/favicon.svg", SITE), favicon()); // the tab icon, in the accent
    const { writeFonts } = await import("./fonts.js");
    writeFonts(new URL("_brand/", SITE));
  } else if (command === "pages") {
    const { writePages } = await import("./pages.js");
    writePages(dir);
  } else if (command === "search") {
    const { trimSearch } = await import("./search.js");
    const [before, after] = trimSearch(process.env.QUARTO_PROJECT_OUTPUT_DIR ?? fileURLToPath(new URL("_site", SITE)));
    console.log(`search.json: ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB`);
  } else if (command === "csp") {
    const { writeCsp } = await import("./csp.js");
    writeCsp(process.env.QUARTO_PROJECT_OUTPUT_DIR ?? fileURLToPath(new URL("_site", SITE)));
  } else if (command === "images") {
    const { writeImages } = await import("./images.js");
    const n = await writeImages(process.env.QUARTO_PROJECT_OUTPUT_DIR ?? fileURLToPath(new URL("_site", SITE)));
    console.log(`downloads: ${n} charts as PNG and PDF`);
  } else if (command === "links") {
    const { brokenLinks } = await import("./links.js");
    const broken = brokenLinks(fileURLToPath(new URL("_site", SITE)));
    if (broken.length) throw new Error(`broken links:\n${broken.join("\n")}`);
  } else throw new Error(`unknown command ${command}`);
} catch (e) {
  console.error(`kohortes: ${e.message}`);
  process.exit(1);
}
