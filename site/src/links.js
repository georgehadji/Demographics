// Every local link and source in the rendered site (_site) points to a file that exists,
// and no shortcode is left unrendered (Quarto prints an unknown one as text and goes on).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

/** "page.html: target" for every broken local href or src under root, and every unrendered shortcode. */
export function brokenLinks(root) {
  const broken = [];
  for (const file of walk(root).filter((f) => f.endsWith(".html"))) {
    const html = readFileSync(file, "utf8");
    for (const [code] of html.matchAll(/{{&lt;[^}]*}}/g)) broken.push(`${file.slice(root.length + 1)}: unrendered ${code}`);
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
      if (!url || /^(?:[a-z]+:|#|\/\/)/i.test(url)) continue; // external, data:, mailto:, in-page
      const path = decodeURIComponent(url.split(/[?#]/)[0]);
      // the site is served at the domain's root (Vercel), so /x is root/x (the 404 page uses these)
      const target = path.startsWith("/") ? join(root, path) : resolve(dirname(file), path);
      const ok = existsSync(target) && (!statSync(target).isDirectory() || existsSync(join(target, "index.html")));
      if (!ok) broken.push(`${file.slice(root.length + 1)}: ${url}`);
    }
  }
  return broken;
}
