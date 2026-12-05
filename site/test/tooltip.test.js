// The chart tooltip script (tooltip.js) on a hand-written chart (marks with SVG titles), not data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";

const HTML = `<div class="kh-chart"><svg><rect id="bar"><title>Ελλάδα 2024: 100 άτομα · επίσημη εκτίμηση, οριστική · Eurostat, demo</title></rect>
<circle id="dot"><title>Ελλάδα 2023: 90 άτομα · παράγωγος δείκτης</title></circle></svg></div><p id="out">outside</p>`;

test("the titles of the marks become a tooltip on the pointer and the finger, and go away with it", () => {
  const { window } = new JSDOM(HTML, { runScripts: "outside-only" });
  try {
    window.eval(readFileSync(new URL("../tooltip.js", import.meta.url), "utf8"));
    const { document } = window;
    // the browser's own tooltip would show beside this one: the text moved to data-tip
    assert.equal(document.querySelectorAll("title").length, 0);
    assert.match(document.querySelector("#bar").dataset.tip, /^Ελλάδα 2024: 100 άτομα · /);
    const box = document.querySelector(".kh-tip");
    assert.equal(box.hidden, true);
    assert.equal(box.getAttribute("aria-hidden"), "true");
    const fire = (target, type, init = {}) => target.dispatchEvent(new window.MouseEvent(type, { bubbles: true, clientX: 10, clientY: 10, ...init }));
    // the value first, then its qualifications, one line each
    fire(document.querySelector("#bar"), "pointermove");
    assert.equal(box.hidden, false);
    assert.deepEqual([...box.children].map((c) => c.localName), ["strong", "span", "span"]);
    assert.equal(box.querySelector("strong").textContent, "Ελλάδα 2024: 100 άτομα");
    assert.equal(box.querySelectorAll("span")[1].textContent, "Eurostat, demo");
    // a tap shows it too, on another mark; a tap outside the chart, Escape and a cancelled touch hide it
    fire(document.querySelector("#dot"), "pointerdown");
    assert.match(box.textContent, /^Ελλάδα 2023: 90 άτομα/);
    fire(document.querySelector("#out"), "pointerdown");
    assert.equal(box.hidden, true);
    fire(document.querySelector("#bar"), "pointermove");
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
    assert.equal(box.hidden, true);
    fire(document.querySelector("#bar"), "pointermove");
    fire(document, "pointercancel");
    assert.equal(box.hidden, true);
  } finally {
    window.close();
  }
});
