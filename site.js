const root = document.documentElement;
const $$ = (q, from = document) => [...from.querySelectorAll(q)];
const byId = (id) => document.getElementById(id);

// Light and dark
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : systemDark.matches);
const themeButton = byId("theme");
function labelTheme() {
  themeButton.textContent = isDark() ? "Light" : "Dark";
  themeButton.setAttribute("aria-label", `Use the ${isDark() ? "light" : "dark"} theme`);
}
function switchTheme() {
  root.dataset.theme = isDark() ? "light" : "dark";
  try { localStorage.setItem("theme", root.dataset.theme); } catch { /* private window: the choice lasts for this page */ }
  labelTheme();
}
themeButton.onclick = switchTheme;
systemDark.addEventListener("change", labelTheme);
labelTheme();

// The browser may skip a page transition. The page still opens, so there is nothing to report.
addEventListener("pagereveal", (e) => e.viewTransition?.ready.catch(() => {}));

// Fill the circle of the section being read
const stops = $$(".stop");
if (stops.length) {
  const seen = new IntersectionObserver((list) => {
    for (const e of list) e.target.classList.toggle("here", e.isIntersecting);
  }, { rootMargin: "-35% 0px -64% 0px" });
  stops.forEach((s) => seen.observe(s));
  // The last section is too short to reach the reading line, so the footer stands in for it.
  new IntersectionObserver(([e]) => root.classList.toggle("at-end", e.isIntersecting)).observe(document.querySelector("footer"));
}

// Project filter
const filters = byId("filters");
if (filters) {
  filters.hidden = false;
  filters.onclick = (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    $$("button", filters).forEach((b) => b.setAttribute("aria-pressed", b === button));
    const kind = button.dataset.kind, projects = $$(".project");
    const change = () => projects.forEach((p) => { p.hidden = Boolean(kind) && !p.dataset.kinds.split(" ").includes(kind); });
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition && !calm) document.startViewTransition(change).ready.catch(() => {}); else change();
    const shown = projects.filter((p) => !kind || p.dataset.kinds.split(" ").includes(kind));
    byId("count").textContent = `Showing ${shown.length} of ${projects.length} projects`;
    preview(shown[0]);
  };
}

// Project previews: beside the list with a mouse, under the project with a tap
const view = byId("window");
function preview(project) {
  if (!view) return;
  const from = project.querySelector("img"), img = view.querySelector("img");
  if (img.src === from.src) return;
  img.style.opacity = 0;
  const next = new Image();
  next.onload = () => { img.src = next.src; img.style.opacity = 1; };
  next.src = from.src;
  view.querySelector("figcaption").textContent = from.alt;
}
for (const project of $$(".project")) {
  project.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") preview(project); });
  project.addEventListener("focusin", () => preview(project));
  const button = project.querySelector(".peek"), img = project.querySelector("img");
  button.hidden = false;
  if (!matchMedia("(hover: hover) and (min-width: 940px)").matches) img.hidden = true;
  button.onclick = () => {
    img.hidden = !img.hidden;
    button.setAttribute("aria-expanded", !img.hidden);
    button.textContent = img.hidden ? "Show preview" : "Hide preview";
  };
}

// The error chart in the weather case study
const chart = byId("chart");
if (chart) {
  const data = JSON.parse(byId("chart-data").textContent), svg = chart.querySelector("svg"), note = chart.querySelector("figcaption");
  // On a phone the line names move above the chart, so the labels can be larger.
  if (innerWidth <= 640) svg.setAttribute("viewBox", "0 0 690 296");
  const hover = svg.querySelector(".hover"), usual = note.textContent;
  let at = data.hours.indexOf(24);
  const show = (i) => {
    at = Math.min(Math.max(i, 0), data.hours.length - 1);
    const x = data.x[at];
    hover.style.display = "";
    hover.querySelector(".hair").setAttribute("x1", x);
    hover.querySelector(".hair").setAttribute("x2", x);
    hover.querySelector(".dot-mine").setAttribute("cx", x);
    hover.querySelector(".dot-mine").setAttribute("cy", data.yMine[at]);
    hover.querySelector(".dot-rule").setAttribute("cx", x);
    hover.querySelector(".dot-rule").setAttribute("cy", data.yRule[at]);
    note.textContent = `${data.hours[at]} hours ahead: my model is off by ${data.mine[at].toFixed(2)} °C, the best simple rule by ${data.rule[at].toFixed(2)} °C.`;
  };
  const clear = () => { hover.style.display = "none"; note.textContent = usual; };
  svg.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect(), x = ((e.clientX - box.left) / box.width) * svg.viewBox.baseVal.width;
    show(data.x.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(data.x[best] - x) ? i : best), 0));
  });
  svg.addEventListener("pointerleave", clear);
  svg.addEventListener("focus", () => show(at));
  svg.addEventListener("blur", clear);
  svg.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); show(at + step); }
  });
}

// Jump menu
const menu = byId("jump"), box = byId("jump-box"), list = byId("jump-list"), opener = byId("jump-open");
const home = root.dataset.home;
const places = JSON.parse(byId("places").textContent).map(([name, kind, href]) => ({ name, kind, go: () => { location.href = /^https?:|^mailto:/.test(href) ? href : home + href; } }));
places.push({ name: "Switch light or dark", kind: "Setting", go: switchTheme });
if (byId("cut")) places.push({ name: "Cut the GPS, or bring it back", kind: "Try it", go: () => { byId("map").scrollIntoView({ block: "center" }); byId("cut").click(); } });
let found = places, pick = 0;
function render() {
  list.replaceChildren(...found.map((p, i) => {
    const li = document.createElement("li"), kind = document.createElement("span");
    li.id = `jump-${i}`;
    li.role = "option";
    li.ariaSelected = i === pick;
    kind.textContent = p.kind;
    li.append(p.name, kind);
    li.onclick = () => choose(i);
    li.onpointermove = () => { if (pick !== i) { pick = i; mark(); } };
    return li;
  }));
  byId("jump-none").hidden = found.length > 0;
  mark();
}
function mark() {
  [...list.children].forEach((li, i) => { li.ariaSelected = i === pick; });
  if (found.length) box.setAttribute("aria-activedescendant", `jump-${pick}`); else box.removeAttribute("aria-activedescendant");
}
function choose(i) {
  menu.close();
  found[i]?.go();
}
function openMenu() {
  box.value = "";
  found = places;
  pick = 0;
  render();
  menu.showModal();
  box.focus();
}
opener.onclick = openMenu;
opener.hidden = themeButton.hidden = false;
if (/Mac|iPhone|iPad/.test(navigator.platform)) opener.querySelector("kbd").textContent = "⌘ K";
box.oninput = () => {
  const words = box.value.toLowerCase().split(/\s+/).filter(Boolean);
  found = places.filter((p) => words.every((w) => `${p.name} ${p.kind}`.toLowerCase().includes(w)));
  pick = 0;
  render();
};
box.onkeydown = (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step && found.length) {
    e.preventDefault();
    pick = (pick + step + found.length) % found.length;
    mark();
    list.children[pick].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    e.preventDefault();
    choose(pick);
  }
};
menu.onclick = (e) => { if (e.target === menu) menu.close(); };
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (menu.open) menu.close(); else openMenu();
  }
});
