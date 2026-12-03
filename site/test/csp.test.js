// The deployed headers, and the CSP that allows only the inline scripts the pages hold
// (hand-written pages, not a render).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { inlineHashes, withHashes, writeCsp } from "../src/csp.js";

const sha = (s) => `'sha256-${createHash("sha256").update(s).digest("base64")}'`;
const CONFIG = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const HEADERS = Object.fromEntries(CONFIG.headers[0].headers.map((h) => [h.key, h.value]));

test("every page is served with the security headers", () => {
  assert.equal(CONFIG.headers[0].source, "/(.*)");
  for (const key of ["Strict-Transport-Security", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy", "Cross-Origin-Resource-Policy", "X-Frame-Options"])
    assert.ok(HEADERS[key], key);
  const csp = HEADERS["Content-Security-Policy"];
  for (const directive of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self'"]) assert.ok(csp.includes(directive), directive);
  assert.doesNotMatch(csp, /https?:|\*/); // no other host, no wildcard
});

test("the CSP lists the hashes of the inline scripts and handlers, not JSON or external scripts", () => {
  const pages = [
    '<script>a()</script><script src="/x.js"></script><script type="application/ld+json">{"x":1}</script>',
    '<script>a()</script><button onclick="t(&quot;x&quot;)">',
  ];
  assert.deepEqual(inlineHashes(pages), { scripts: [sha("a()")], handlers: [sha('t("x")')] });
  const policy = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'";
  assert.equal(withHashes(policy, inlineHashes(pages)), `default-src 'self'; script-src 'self' 'unsafe-hashes' ${sha("a()")} ${sha('t("x")')}; style-src 'self' 'unsafe-inline'`);
  assert.equal(withHashes(policy, { scripts: [], handlers: [] }), "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'");
  assert.throws(() => withHashes("script-src 'self'", { scripts: [], handlers: [] }), /no script-src 'unsafe-inline'/);
});

test("the rendered vercel.json gets the hashes of the rendered pages", () => {
  const dir = mkdtempSync(join(tmpdir(), "kohortes-csp-"));
  writeFileSync(join(dir, "vercel.json"), JSON.stringify(CONFIG));
  writeFileSync(join(dir, "index.html"), "<script>b()</script>");
  writeCsp(dir);
  const csp = JSON.parse(readFileSync(join(dir, "vercel.json"), "utf8")).headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
  assert.ok(csp.includes(`script-src 'self' ${sha("b()")};`), csp);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
});
