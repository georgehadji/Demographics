// The tooltip of every chart mark, for the mouse and for the finger. Each mark carries its
// value as an SVG <title> (charts/src/chart.js tip): the browser shows it on a mouse's hover
// only, after a delay, and never on touch. This script moves the text into data-tip (so the
// browser's own tooltip does not show beside this one), and shows it on pointer move and tap.
// The text is the title's, split at " · " into the value and its qualifications: it computes
// and holds nothing. Without scripts the titles stay as they are, and the data table under
// each chart carries the same fields for the keyboard and screen readers.
const MARKS = ".kh-chart svg [data-tip]";
const REACH = 24; // px: a tap or a pointer this near a point (the dots of a line are 10 px wide) takes the nearest

for (const title of document.querySelectorAll(".kh-chart svg title")) {
  title.parentNode.dataset.tip = title.textContent;
  title.remove();
}

const box = document.createElement("div");
box.className = "kh-tip";
box.hidden = true;
box.setAttribute("aria-hidden", "true"); // the table is the accessible way to the values
document.body.append(box);

let shown = null;
const hide = () => {
  box.hidden = true;
  shown = null;
};

// the centres of one chart's dots in the page, measured on first use and again after a scroll or resize
let cache = null;
addEventListener("scroll", () => (cache = null), { passive: true });
addEventListener("resize", () => (cache = null));
const dots = (svg) => {
  if (cache?.svg !== svg)
    cache = {
      svg,
      points: [...svg.querySelectorAll("circle[data-tip]")].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2, el];
      }),
    };
  return cache.points;
};
const nearest = (svg, x, y) => {
  let best = null;
  let at = REACH ** 2;
  for (const [px, py, el] of dots(svg)) {
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d <= at) [best, at] = [el, d];
  }
  return best;
};

const show = (mark, x, y) => {
  if (shown !== mark) {
    const [value, ...rest] = mark.dataset.tip.split(" · ");
    const line = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    box.replaceChildren(line("strong", value), ...rest.map((text) => line("span", text)));
    box.hidden = false;
    shown = mark;
  }
  // beside the pointer, on the other side where it would leave the window
  const gap = 14;
  const w = box.offsetWidth;
  const h = box.offsetHeight;
  const left = x + gap + w > innerWidth ? Math.max(0, x - gap - w) : x + gap;
  const top = y + gap + h > innerHeight ? Math.max(0, y - gap - h) : y + gap;
  box.style.transform = `translate(${left}px, ${top}px)`;
};

const point = (e) => {
  const svg = e.target.closest?.(".kh-chart svg");
  if (!svg) return hide();
  const on = e.target.closest(MARKS);
  // a dot is small: the nearest one within reach, a bar or a region as it is under the pointer
  const mark = !on || on.localName === "circle" ? (nearest(svg, e.clientX, e.clientY) ?? on) : on;
  if (mark) show(mark, e.clientX, e.clientY);
  else hide();
};
document.addEventListener("pointermove", point);
document.addEventListener("pointerdown", point);
document.addEventListener("pointercancel", hide);
document.addEventListener("scroll", hide, { passive: true });
document.addEventListener("keydown", (e) => e.key === "Escape" && hide());
document.documentElement.addEventListener("pointerleave", hide);
