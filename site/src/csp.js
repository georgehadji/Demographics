// The Content-Security-Policy of the rendered site without 'unsafe-inline' for scripts:
// after the render, every inline script and inline event handler Quarto wrote is hashed,
// and the deployed vercel.json allows exactly those. A script injected into a page has
// another hash and does not run.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const html = (dir) =>
  readdirSync(dir, { recursive: true })
    .filter((f) => f.endsWith(".html"))
    .map((f) => readFileSync(join(dir, f), "utf8"));
const hash = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
// the browser decodes an attribute before hashing it
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** The hashes of the inline scripts (not JSON data blocks) and of the inline event handlers in `pages`. */
export function inlineHashes(pages) {
  const scripts = new Set();
  const handlers = new Set();
  for (const page of pages) {
    for (const [, attrs, body] of page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))
      if (!/\bsrc=/i.test(attrs) && !/type="application\/(ld\+)?json"/i.test(attrs)) scripts.add(hash(body));
    for (const [, code] of page.matchAll(/\son[a-z]+="([^"]*)"/gi)) handlers.add(hash(decode(code)));
  }
  return { scripts: [...scripts].sort(), handlers: [...handlers].sort() };
}

/** `policy` with script-src 'unsafe-inline' replaced by the hashes (and 'unsafe-hashes' for event handlers). */
export function withHashes(policy, { scripts, handlers }) {
  const unsafe = /script-src([^;]*) 'unsafe-inline'/;
  if (!unsafe.test(policy)) throw new Error("vercel.json: the policy has no script-src 'unsafe-inline' to replace");
  const allowed = [...(handlers.length ? ["'unsafe-hashes'"] : []), ...scripts, ...handlers].join(" ");
  return policy.replace(unsafe, allowed ? `script-src$1 ${allowed}` : "script-src$1");
}

/** Rewrites `dir`/vercel.json (the rendered site's copy) with the hashes of `dir`'s pages. */
export function writeCsp(dir) {
  const path = join(dir, "vercel.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  const hashes = inlineHashes(html(dir));
  const header = config.headers.flatMap((h) => h.headers).find((h) => h.key === "Content-Security-Policy");
  header.value = withHashes(header.value, hashes);
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
  return hashes;
}
