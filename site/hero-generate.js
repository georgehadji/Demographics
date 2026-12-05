// The home page's head, drawn in dots along its own letters and then inked in
// (text-image-generation.js, the "text" variant). It changes nothing in the page: the head is
// in the HTML and stays in the accessibility tree the whole time. The inline script before the
// hero hides it (html.kh-gen) only when motion is welcome; this one starts the drawing and lifts
// that class. Played once per tab: a return to the home page shows the head at once.
import { generate } from "./text-image-generation.js";

const root = document.documentElement;
const head = document.querySelector(".kh-hero-head");
try {
  if (head && root.classList.contains("kh-gen")) {
    sessionStorage.setItem("kh-hero", "1");
    await document.fonts.ready;
    generate(head, { duration: 2200 }); // hides the head itself until the drawing starts
  }
} finally {
  root.classList.remove("kh-gen");
}
