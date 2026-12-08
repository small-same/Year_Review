// Turns the plain slide descriptions made by plugins into DOM.
import { n } from "../core/format.js";
import { hoursChart, monthsChart } from "./charts.js";
import { el, reducedMotion } from "./dom.js";

const head = (s) => [
  s.eyebrow ? el("p", { class: "s-eyebrow" }, s.eyebrow) : null,
  s.title ? el("h2", { class: "s-title" }, s.title) : null,
];

const caption = (s) => (s.caption ? el("p", { class: "s-caption" }, s.caption) : null);

function countUp(node, target) {
  if (reducedMotion()) {
    node.textContent = n(target);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - start) / 1200);
    node.textContent = n(target * (1 - (1 - p) ** 3));
    if (p < 1 && node.isConnected) requestAnimationFrame(step);
  };
  node.textContent = "0";
  requestAnimationFrame(step);
}

const RENDER = {
  intro: (s) => [
    el("p", { class: "s-eyebrow" }, "年度回顧"),
    el("div", { class: "s-year" }, String(s.year)),
    el("h2", { class: "s-title" }, s.title),
    el("div", { class: "s-chips" }, s.sources.map((x) => el("span", { class: "s-chip" }, x))),
    el("p", { class: "s-caption" }, "點右邊下一頁、點左邊上一頁，按住可以暫停"),
  ],

  hero: (s) => {
    const value = el("span", { class: "s-number" }, "0");
    countUp(value, s.value);
    return [...head(s), el("div", { class: "s-hero" }, value, el("span", { class: "s-unit" }, s.unit)), caption(s)];
  },

  list: (s) => {
    const max = Math.max(...s.items.map((i) => i.value), 1);
    return [...head(s), el("ol", { class: "s-list" }, s.items.map((item, i) => el("li", { vars: { "--i": i } },
      el("span", { class: "s-rank" }, String(i + 1)),
      el("div", { class: "s-item" },
        el("div", { class: "s-label" }, item.label || "（沒有標題）"),
        item.sub ? el("div", { class: "s-sub" }, item.sub) : null,
        el("div", { class: "s-track" }, el("div", { class: "s-fill", vars: { "--w": `${(item.value / max) * 100}%` } }))),
      el("span", { class: "s-value" }, item.valueLabel)))), caption(s)];
  },

  hours: (s) => [...head(s), el("div", { class: "s-chart" }, hoursChart(s.hours, { highlight: s.highlight })), caption(s)],

  months: (s) => [...head(s),
    el("div", { class: "s-chart" }, monthsChart(s.months, { highlight: s.highlight, lastMonth: s.lastMonth })),
    el("p", { class: "s-axis-note" }, "月份"), caption(s)],

  split: (s) => {
    const total = Math.max(s.a.value + s.b.value, 1);
    return [...head(s),
      el("div", { class: "s-split" },
        el("div", { class: "s-side" }, el("div", { class: "s-big" }, n(s.a.value)), el("div", { class: "s-label" }, s.a.label),
          el("div", { class: "s-sub" }, s.a.sub)),
        el("div", { class: "s-side" }, el("div", { class: "s-big" }, n(s.b.value)), el("div", { class: "s-label" }, s.b.label),
          el("div", { class: "s-sub" }, s.b.sub))),
      el("div", { class: "s-ratio", "aria-hidden": "true" },
        el("div", { class: "s-ratio-a", vars: { "--w": `${(s.a.value / total) * 100}%` } })),
      caption(s)];
  },

  words: (s) => {
    const max = s.words[0]?.count || 1;
    return [...head(s), el("div", { class: "s-words" }, s.words.map((w, i) => el("span", {
      class: "s-word", vars: { "--size": `${0.9 + (w.count / max) * 1.3}em`, "--i": i },
    }, w.word, el("small", {}, n(w.count)))))];
  },

  awards: (s) => [...head(s), el("div", { class: "s-awards" }, s.awards.map((a, i) => el("div", { class: "s-award", vars: { "--i": i } },
    el("div", { class: "s-award-title" }, a.title),
    el("div", { class: "s-award-name" }, a.name),
    el("div", { class: "s-sub" }, a.detail))))],

  text: (s) => [...head(s), el("p", { class: "s-body" }, s.body)],

  persona: (s) => [
    el("p", { class: "s-eyebrow" }, "你的年度人格"),
    el("h2", { class: "s-title s-persona" }, s.title),
    el("ul", { class: "s-traits" }, s.traits.map((t, i) => el("li", { vars: { "--i": i } },
      el("strong", {}, t.name), el("span", {}, t.why)))),
    el("p", { class: "s-caption" }, s.note),
  ],

  share: (s) => [
    el("p", { class: "s-eyebrow" }, "這就是你的一年"),
    el("h2", { class: "s-title" }, s.title),
    el("p", { class: "s-body" }, s.body),
    el("div", { class: "s-actions" },
      el("button", { class: "s-btn primary", type: "button", "data-action": "share" }, "下載分享圖卡"),
      el("button", { class: "s-btn", type: "button", "data-action": "restart" }, "從頭再看一次")),
  ],
};

export function renderSlide(slide) {
  return el("section", { class: `slide theme-${slide.theme || "intro"} kind-${slide.kind}` },
    el("div", { class: "slide-body" }, RENDER[slide.kind](slide)));
}
