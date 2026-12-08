// Parses and analyses the exports off the main thread, so a 50 MB history never freezes the page.
import { persona } from "./core/persona.js";
import { SOURCES, detect, wanted } from "./core/sources.js";
import { basename, listZip, readEntry } from "./core/zip.js";

const MAX_ENTRY = 512 * 1024 * 1024;
let stores = {};
let files = [];

function reset() {
  stores = Object.fromEntries(SOURCES.map((s) => [s.id, s.empty()]));
  files = [];
}
reset();

const say = (text) => postMessage({ type: "progress", text });

async function addText(text, name, label) {
  const source = detect(name, text);
  if (!source) {
    postMessage({ type: "warning", text: `看不出「${label}」是哪一種資料，已略過` });
    return;
  }
  say(`解析 ${label}…`);
  const parsed = source.parse(text, name);
  const before = source.count(stores[source.id]);
  stores[source.id] = source.merge(stores[source.id], parsed);
  files.push({ label, source: source.id, added: source.count(stores[source.id]) - before });
}

async function addFiles(list) {
  for (const file of list) {
    if (/\.zip$/i.test(file.name)) {
      say(`讀取 ${file.name} 的目錄…`);
      const entries = (await listZip(file)).filter((e) => wanted(basename(e.name)) && e.size < MAX_ENTRY);
      if (!entries.length) {
        postMessage({ type: "warning", text: `${file.name} 裡沒有認得的資料檔` });
        continue;
      }
      for (const entry of entries) {
        say(`解壓縮 ${basename(entry.name)}…`);
        const blob = await readEntry(file, entry);
        await addText(await blob.text(), basename(entry.name), `${file.name} › ${basename(entry.name)}`);
      }
    } else {
      await addText(await file.text(), file.name, file.name);
    }
  }
  report();
}

function report() {
  const years = new Set();
  const sources = SOURCES.filter((s) => s.count(stores[s.id]) > 0).map((s) => {
    for (const y of s.years(stores[s.id])) years.add(y);
    return { id: s.id, label: s.label, count: s.count(stores[s.id]) };
  });
  postMessage({ type: "loaded", sources, files, years: [...years].sort((a, b) => b - a) });
}

function analyze(year) {
  const stats = {};
  for (const s of SOURCES) {
    if (s.count(stores[s.id]) > 0) {
      const result = s.analyze(stores[s.id], year);
      if (result) stats[s.id] = result;
    }
  }
  postMessage({ type: "stats", year, stats, persona: persona(stats) });
}

onmessage = async (event) => {
  const msg = event.data;
  try {
    if (msg.type === "add") await addFiles(msg.files);
    else if (msg.type === "analyze") analyze(msg.year);
    else if (msg.type === "clear") { reset(); report(); }
  } catch (err) {
    postMessage({ type: "error", text: err.message || String(err) });
    report();
  }
};

