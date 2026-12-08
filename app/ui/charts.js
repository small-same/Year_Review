// Single-series column charts (24 hours, 12 months). One colour; the peak is emphasised and
// labelled, everything else is read from the axis. Colours come from CSS so the same chart works
// on a story slide and on the light/dark overview.
import { n } from "../core/format.js";
import { svg } from "./dom.js";

function columns(values, labels, { highlight, valueLabel, dimFrom = values.length, ariaLabel }) {
  const width = 600, height = 220;
  const m = { top: 28, right: 4, bottom: 26, left: 4 };
  const plotH = height - m.top - m.bottom;
  const band = (width - m.left - m.right) / values.length;
  const bar = Math.min(24, band * 0.62);
  const max = Math.max(...values, 1);
  const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: "chart", role: "img", "aria-label": ariaLabel });
  root.append(svg("line", { x1: m.left, x2: width - m.right, y1: m.top + plotH, y2: m.top + plotH, class: "axis" }));
  values.forEach((v, i) => {
    const h = Math.max((v / max) * plotH, v > 0 ? 2 : 0);
    const x = m.left + band * i + (band - bar) / 2;
    const y = m.top + plotH - h;
    const r = Math.min(4, bar / 2, h);
    const cls = i === highlight ? "bar hl" : i >= dimFrom ? "bar dim" : "bar";
    if (h > 0) {
      const path = svg("path", {
        d: `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + bar - r}Q${x + bar},${y} ${x + bar},${y + r}V${y + h}Z`,
        class: cls,
      });
      path.style.setProperty("--i", i);    // stagger for the grow-in animation (CSSOM, allowed by the CSP)
      root.append(path);
    }
    if (labels[i]) {
      root.append(svg("text", { x: x + bar / 2, y: height - 6, "text-anchor": "middle", class: "tick" }, labels[i]));
    }
    if (i === highlight && v > 0) {
      root.append(svg("text", { x: x + bar / 2, y: y - 8, "text-anchor": "middle", class: "peak" }, valueLabel(v)));
    }
  });
  return root;
}

export function hoursChart(hours, { highlight, unit = "" } = {}) {
  const labels = hours.map((_, h) => (h % 6 === 0 ? `${h} 點` : ""));
  return columns(hours, labels, {
    highlight, valueLabel: (v) => `${n(v)}${unit}`, ariaLabel: "一天 24 小時的分布，最高的一格是最常使用的時段",
  });
}

export function monthsChart(months, { highlight, lastMonth = 11, unit = "" } = {}) {
  const labels = months.map((_, i) => `${i + 1}`);
  return columns(months, labels, {
    highlight, dimFrom: lastMonth + 1, valueLabel: (v) => `${n(v)}${unit}`, ariaLabel: "每個月的分布（月份）",
  });
}
