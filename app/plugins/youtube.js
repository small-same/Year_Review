// YouTube watch history from Google Takeout (watch-history.json, or the default watch-history.html).
import { fmt1, n, pct, dateLabel } from "../core/format.js";
import {
  argmax, biggestRise, busiestDay, byHour, byMonth, countBy, dayKey, elapsedDays, inYear, longestStreak, top, yearsOf,
} from "../core/stats.js";

const PREFIXES = [/^Watched\s+/i, /^已觀看\s*/, /^觀看了\s*/, /^已观看\s*/];
const AD = /Google Ads|Google 廣告|Google 广告|來自 Google/;

function cleanTitle(title) {
  let t = title || "";
  for (const p of PREFIXES) t = t.replace(p, "");
  return t.trim();
}

function parseJson(text) {
  const out = [];
  for (const item of JSON.parse(text)) {
    if (!item || !item.time || !item.title) continue;
    if ((item.details || []).some((d) => AD.test(d.name || ""))) continue;
    const t = Date.parse(item.time);
    if (Number.isNaN(t)) continue;
    const url = item.titleUrl || "";
    const title = cleanTitle(item.title);
    const sub = (item.subtitles || [])[0] || {};
    out.push({
      t, url,
      title: !url || /^https?:\/\//.test(title) ? "" : title,      // removed videos only keep their URL
      channel: sub.name || "",
      music: /Music/.test(item.header || ""),
    });
  }
  return out;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (m, code) => {
    if (code[0] === "#") {
      const value = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

const stripTags = (s) => s.replace(/<[^>]*>/g, "");

export function parseDate(text) {
  const s = text.replace(/[  ]/g, " ").trim();
  const zh = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})日\s*(上午|下午|凌晨|中午|晚上|早上)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (zh) {
    let h = Number(zh[5]);
    if (["下午", "晚上"].includes(zh[4]) && h < 12) h += 12;
    if (["上午", "凌晨", "早上"].includes(zh[4]) && h === 12) h = 0;
    return new Date(+zh[1], +zh[2] - 1, +zh[3], h, +zh[6], +(zh[7] || 0)).getTime();
  }
  const cleaned = s.replace(/\s+(GMT|UTC)[+-]\d{1,2}(:?\d{2})?$/, "").replace(/\s+[A-Z]{2,5}$/, "");
  const t = Date.parse(cleaned);
  return Number.isNaN(t) ? NaN : t;
}

function parseHtml(text) {
  const out = [];
  for (const block of text.split('<div class="outer-cell').slice(1)) {
    if (AD.test(block)) continue;
    const cell = block.match(/<div class="content-cell[^"]*mdl-typography--body-1">([\s\S]*?)<\/div>/);
    if (!cell) continue;
    const links = [...cell[1].matchAll(/<a href="([^"]+)">([\s\S]*?)<\/a>/g)];
    if (!links.length) continue;
    const parts = cell[1].split(/<br\s*\/?>/).map((x) => decode(stripTags(x)).trim()).filter(Boolean);
    const t = parseDate(parts[parts.length - 1] || "");
    if (Number.isNaN(t)) continue;
    const url = decode(links[0][1]);
    const title = cleanTitle(decode(stripTags(links[0][2])));
    out.push({
      t, url,
      title: /^https?:\/\//.test(title) ? "" : title,
      channel: links[1] ? decode(stripTags(links[1][2])).trim() : "",
      music: /YouTube Music/.test(block.slice(0, 600)),
    });
  }
  return out;
}

function hourTitle(h) {
  if (h < 5) return "你是深夜派";
  if (h < 11) return "你是晨型人";
  if (h < 18) return "白天就停不下來";
  return "晚上是你的 YouTube 時間";
}

export default {
  id: "youtube",
  label: "YouTube 觀看紀錄",
  match: (name) => /^watch-history\.(json|html?)$/i.test(name),
  sniff(text, name) {
    const head = text.slice(0, 5000);
    if (/\.html?$/i.test(name) || head.trimStart().startsWith("<")) {
      return head.includes("outer-cell") && /youtube\.com/.test(text.slice(0, 200000));
    }
    return head.trimStart().startsWith("[") && /"header"\s*:\s*"YouTube/.test(head);
  },
  parse(text, name) {
    const html = /\.html?$/i.test(name) || text.trimStart().startsWith("<");
    return { records: html ? parseHtml(text) : parseJson(text) };
  },
  merge(store, parsed) {
    const seen = new Set(store.map((r) => `${r.t}|${r.url}`));
    for (const r of parsed.records) {
      const key = `${r.t}|${r.url}`;
      if (!seen.has(key)) { seen.add(key); store.push(r); }
    }
    return store;
  },
  empty: () => [],
  years: (store) => yearsOf(store.map((r) => r.t)),
  count: (store) => store.length,

  analyze(store, year) {
    const rs = store.filter((r) => inYear(r.t, year)).sort((a, b) => a.t - b.t);
    if (!rs.length) return null;
    const times = rs.map((r) => r.t);
    const channels = countBy(rs, (r) => r.channel);
    const videos = countBy(rs.filter((r) => r.title), (r) => r.url || r.title);
    const info = new Map(rs.map((r) => [r.url || r.title, r]));
    const lastMonth = new Date(times[times.length - 1]).getMonth();
    const groups = top(channels, 30).map(([name]) => [name, byMonth(rs.filter((r) => r.channel === name), (r) => r.t)]);
    const hours = byHour(times);
    const months = byMonth(times);
    const streak = longestStreak(new Set(times.map(dayKey)));
    const busiest = busiestDay(times);
    return {
      source: "youtube", year,
      total: rs.length,
      days: new Set(times.map(dayKey)).size,
      perDay: rs.length / elapsedDays(year, times[times.length - 1]),
      channels: channels.size,
      topChannels: top(channels, 10).map(([name, count]) => ({ name, count })),
      topVideos: top(videos, 5).filter(([, c]) => c >= 2)
        .map(([key, count]) => ({ title: info.get(key).title, channel: info.get(key).channel, count })),
      hours, months, lastMonth,
      peakHour: argmax(hours),
      peakMonth: argmax(months),
      lateNight: hours.slice(0, 5).reduce((a, b) => a + b, 0) / rs.length,
      streak, busiest,
      rise: biggestRise(groups, lastMonth),
      first: { title: rs[0].title, channel: rs[0].channel, t: rs[0].t },
      music: rs.filter((r) => r.music).length,
    };
  },

  summary: (s) => [
    { label: "看了幾支影片", value: n(s.total) },
    { label: "不同頻道", value: n(s.channels) },
    { label: "最愛的頻道", value: s.topChannels[0]?.name || "–" },
    { label: "最常看的時間", value: `${s.peakHour} 點` },
  ],

  slides(s) {
    const out = [];
    const theme = "youtube";
    out.push({
      kind: "hero", theme, eyebrow: "YouTube", title: `${s.year} 年，你看了`, value: s.total, unit: "支影片",
      caption: `平均每天 ${fmt1(s.perDay)} 支，橫跨 ${n(s.channels)} 個頻道`,
    });
    if (s.topChannels.length) {
      const first = s.topChannels[0];
      out.push({
        kind: "list", theme, eyebrow: "最常看的頻道", title: `你最常看「${first.name}」`,
        items: s.topChannels.slice(0, 5).map((c) => ({ label: c.name, value: c.count, valueLabel: `${n(c.count)} 支` })),
        caption: `光是第一名就佔了你看的影片的 ${pct(first.count / s.total)}`,
      });
    }
    out.push({
      kind: "hours", theme, eyebrow: "什麼時候看", title: hourTitle(s.peakHour), hours: s.hours, highlight: s.peakHour,
      caption: s.lateNight >= 0.08
        ? `有 ${pct(s.lateNight)} 的影片是在半夜 0–5 點看的`
        : `最常在 ${s.peakHour} 點打開 YouTube`,
    });
    out.push({
      kind: "months", theme, eyebrow: "一整年的節奏", title: `${s.peakMonth + 1} 月看得最多`, months: s.months,
      highlight: s.peakMonth, lastMonth: s.lastMonth,
      caption: s.streak.days > 1
        ? `最長連續 ${s.streak.days} 天都有看（${dateLabel(s.streak.start)}–${dateLabel(s.streak.end)}）`
        : `${s.days} 天有打開 YouTube`,
    });
    if (s.rise) {
      out.push({
        kind: "text", theme, eyebrow: "今年的轉折", title: `${s.rise.month} 月起，你迷上了「${s.rise.name}」`,
        body: `在那之前平均每個月看 ${fmt1(s.rise.before)} 支，之後變成每個月 ${fmt1(s.rise.after)} 支。`,
      });
    }
    if (s.topVideos.length) {
      const v = s.topVideos[0];
      out.push({
        kind: "list", theme, eyebrow: "重播最多次", title: `「${v.title}」你看了 ${v.count} 次`,
        items: s.topVideos.map((x) => ({ label: x.title, sub: x.channel, value: x.count, valueLabel: `${x.count} 次` })),
      });
    }
    return out;
  },
};
