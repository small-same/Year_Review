// Page logic: hand files to the worker, show the overview, build and play the story.
import { n } from "./core/format.js";
import { SOURCES, byId } from "./core/sources.js";
import { demoFiles } from "./demo.js";
import { drawCard } from "./ui/card.js";
import { hoursChart } from "./ui/charts.js";
import { el } from "./ui/dom.js";
import { Story } from "./ui/story.js";

const $ = (id) => document.getElementById(id);
const state = { sources: [], files: [], years: [], year: null, stats: null, persona: null, busy: false };
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });

// ---------- worker messages ----------

worker.onmessage = ({ data }) => {
  if (data.type === "progress") setStatus(data.text);
  else if (data.type === "warning") addNote(data.text);
  else if (data.type === "error") { addNote(`發生錯誤：${data.text}`, true); setBusy(false); }
  else if (data.type === "loaded") onLoaded(data);
  else if (data.type === "stats") onStats(data);
};

function send(msg) {
  setBusy(true);
  worker.postMessage(msg);
}

function setBusy(busy) {
  state.busy = busy;
  document.body.classList.toggle("busy", busy);
  for (const id of ["play-btn", "card-btn", "year-select", "demo-btn"]) $(id).disabled = busy;
  if (!busy) setStatus("");
}

function setStatus(text) {
  $("status").textContent = text;
}

function addNote(text, error = false) {
  $("notes").append(el("li", { class: error ? "error" : "" }, text));
}

function onLoaded({ sources, files, years }) {
  state.sources = sources;
  state.files = files;
  state.years = years;
  if (!years.length) {
    setBusy(false);
    showView("import");
    return;
  }
  if (!years.includes(state.year)) state.year = years[0];
  $("year-select").replaceChildren(...years.map((y) => el("option", { value: y, selected: y === state.year }, `${y} 年`)));
  $("file-list").replaceChildren(...files.map((f) => el("li", {},
    el("span", { class: "tag" }, byId[f.source].label), ` ${f.label}`, el("span", { class: "muted" }, `（${n(f.added)} 筆）`))));
  send({ type: "analyze", year: state.year });
}

function onStats({ year, stats, persona }) {
  state.year = year;
  state.stats = stats;
  state.persona = persona;
  setBusy(false);
  renderOverview();
  showView("overview");
}

// ---------- views ----------

function showView(view) {
  $("view-import").hidden = view !== "import";
  $("view-overview").hidden = view !== "overview";
}

function renderOverview() {
  const { stats, persona, year } = state;
  $("overview-title").textContent = `你的 ${year} 年`;
  $("persona-title").textContent = persona.title;
  $("persona-traits").replaceChildren(...persona.traits.map((t) => el("li", {}, el("strong", {}, t.name), ` ${t.why}`)));
  const cards = SOURCES.filter((s) => stats[s.id]).map((s) => {
    const st = stats[s.id];
    const hours = s.id === "line" ? st.chats[0].hours : st.hours;
    const peak = s.id === "line" ? st.chats[0].peakHour : st.peakHour;
    return el("article", { class: `card source-${s.id}` },
      el("h3", {}, s.label),
      el("dl", { class: "facts" }, s.summary(st).map((f) => el("div", {}, el("dt", {}, f.label), el("dd", {}, f.value)))),
      el("p", { class: "chart-title" }, s.id === "spotify" ? "每小時聽歌分鐘" : s.id === "line" ? "每小時訊息數" : "每小時看的影片數"),
      hoursChart(hours, { highlight: peak }));
  });
  const missing = SOURCES.filter((s) => !stats[s.id]).map((s) => s.label);
  $("source-cards").replaceChildren(...cards);
  $("missing").textContent = missing.length ? `這一年沒有：${missing.join("、")}` : "";
}

// ---------- story & card ----------

function buildSlides() {
  const { stats, persona, year } = state;
  const present = SOURCES.filter((s) => stats[s.id]);
  return [
    { kind: "intro", theme: "intro", year, title: "這一年，你的數位足跡", sources: present.map((s) => s.label) },
    ...present.flatMap((s) => s.slides(stats[s.id])),
    { kind: "persona", theme: "persona", ...persona },
    { kind: "share", theme: "intro", title: `這就是你的 ${year}`, body: "下載圖卡分享給朋友。圖卡也是在你的瀏覽器裡畫出來的。" },
  ];
}

async function downloadCard() {
  const blob = await drawCard({ year: state.year, stats: state.stats, persona: state.persona });
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: `年度回顧-${state.year}.png` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- inputs ----------

function addFiles(list) {
  const files = [...list];
  if (!files.length) return;
  $("notes").replaceChildren();
  send({ type: "add", files });
}

function setupDrop() {
  const zone = $("drop");
  const input = $("file-input");
  input.addEventListener("change", () => { addFiles(input.files); input.value = ""; });
  for (const type of ["dragenter", "dragover"]) {
    document.addEventListener(type, (e) => { e.preventDefault(); zone.classList.add("over"); });
  }
  for (const type of ["dragleave", "drop"]) {
    document.addEventListener(type, (e) => { e.preventDefault(); if (type === "drop" || !e.relatedTarget) zone.classList.remove("over"); });
  }
  document.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));
}

function init() {
  setupDrop();
  $("demo-btn").addEventListener("click", () => addFiles(demoFiles()));
  $("more-btn").addEventListener("click", () => $("file-input").click());
  $("clear-btn").addEventListener("click", () => {
    if (!confirm("清除目前載入的所有資料？（只會清掉這個頁面裡的資料，不會動到你的原始檔案）")) return;
    state.stats = null;
    $("notes").replaceChildren();
    send({ type: "clear" });
  });
  $("year-select").addEventListener("change", (e) => send({ type: "analyze", year: Number(e.target.value) }));
  $("play-btn").addEventListener("click", () => new Story(buildSlides(), { onShare: downloadCard }).open());
  $("card-btn").addEventListener("click", downloadCard);
  showView("import");
}

init();
