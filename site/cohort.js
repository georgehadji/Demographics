// The cohort finder on the home page (src/cohort.js writes its HTML). It looks up the
// table row of the year typed and copies that row's cells into the sentence: it computes
// nothing and holds no data. Without scripts the form stays hidden and the table is the finder.
for (const finder of document.querySelectorAll(".kh-cohort")) {
  const form = finder.querySelector(".kh-cohort-form");
  const input = form.querySelector("input");
  const out = finder.querySelector(".kh-cohort-out");
  const SLOTS = ["born", "age_now", "count_now", "age_then", "count_then"];
  const show = () => {
    const row = finder.querySelector(`tr[data-born="${CSS.escape(input.value)}"]`);
    out.replaceChildren();
    for (const r of finder.querySelectorAll("tr.kh-current")) r.classList.remove("kh-current");
    if (!row) return;
    const cells = row.querySelectorAll("td");
    const later = cells[3].textContent !== "";
    const sentence = finder.querySelector(later ? ".kh-cohort-sentence" : ".kh-cohort-gone").content.cloneNode(true);
    SLOTS.forEach((name, i) => sentence.querySelector(`[data-slot="${name}"]`)?.replaceChildren(...[...cells[i].childNodes].map((n) => n.cloneNode(true))));
    out.append(sentence);
    row.classList.add("kh-current");
  };
  form.hidden = false;
  form.addEventListener("submit", (e) => e.preventDefault());
  input.addEventListener("input", show);
}
