// LINE chat history exported from a chat room ("傳送聊天記錄"), one .txt per chat.
// Handles the zh-TW phone formats (上午/下午 12-hour or 24-hour times) and the English export.
import { dateLabel, fmt1, fmtMinutes, n, pct } from "../core/format.js";
import { argmax, busiestDay, byHour, byMonth, dayKey, inYear, longestStreak, median, yearsOf } from "../core/stats.js";
import { topWords } from "../core/words.js";

const HEADER = /^﻿?\[LINE\]\s*(.*)$/;
const DATE_LINE = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:\s*[（(][^)）]*[)）]|\s*(?:週|星期)[一二三四五六日天])?\s*$/;
const DATE_US = /^(?:[A-Za-z]{3,9},?\s*)?(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/;
const MESSAGE = /^(上午|下午|午前|午後)?\s?(\d{1,2}):(\d{2})(?:\s?(AM|PM))?\t(.*)$/i;
const GAP = 6 * 3600 * 1000;   // a new conversation starts after six quiet hours

const KINDS = [
  [/^\[(貼圖|Sticker)\]$/i, "sticker"],
  [/^\[(照片|相片|Photo)\]$/i, "photo"],
  [/^\[(影片|Video)\]$/i, "video"],
  [/^\[(語音訊息|Voice message|Audio)\]$/i, "voice"],
  [/^\[(檔案|File)\]$/i, "file"],
  [/^☎/, "call"],
  [/^\[(相簿|記事本|位置資訊|聯絡資訊|Album|Note|Location|Contact)/i, "other"],
];

function kindOf(text) {
  for (const [re, kind] of KINDS) if (re.test(text)) return kind;
  return "text";
}

function chatName(header) {
  const one = header.match(/^與(.+?)的聊天(?:記錄)?$/) || header.match(/^Chat history with (.+)$/i);
  if (one) return { name: one[1].trim(), partner: one[1].trim() };
  const group = header.match(/^「?(.+?)」?的聊天(?:記錄)?$/) || header.match(/^Chat history in (.+)$/i);
  return { name: (group ? group[1] : header || "LINE 聊天").trim(), partner: null };
}

export function parseChat(text, fileName = "") {
  const lines = text.split(/\r?\n/);
  let info = { name: fileName.replace(/\.txt$/i, ""), partner: null };
  const records = [];
  let date = null;
  let last = null;
  for (const line of lines) {
    const header = line.match(HEADER);
    if (header) { info = chatName(header[1].trim()); continue; }
    const d = line.match(DATE_LINE);
    const us = !d && line.match(DATE_US);
    if (d || us) {
      date = d ? [+d[1], +d[2], +d[3]] : [+us[3], +us[1], +us[2]];
      last = null;
      continue;
    }
    const m = date && line.match(MESSAGE);
    if (m) {
      let h = Number(m[2]);
      const meridiem = (m[1] || m[4] || "").toUpperCase();
      if (["下午", "午後", "PM"].includes(meridiem) && h < 12) h += 12;
      if (["上午", "午前", "AM"].includes(meridiem) && h === 12) h = 0;
      const t = new Date(date[0], date[1] - 1, date[2], h, Number(m[3])).getTime();
      const cols = m[5].split("\t");
      if (cols.length < 2 || !cols[0].trim()) {
        records.push({ t, sender: "", text: cols.join(" "), kind: "system" });
        last = null;
        continue;
      }
      const body = cols.slice(1).join("\t");
      last = { t, sender: cols[0].trim(), text: body, kind: kindOf(body.trim()) };
      records.push(last);
      continue;
    }
    if (last && line.trim()) last.text += `\n${line}`;   // multi-line message
  }
  for (const r of records) {
    if (r.text.includes("\n") && r.text.startsWith('"') && r.text.endsWith('"')) r.text = r.text.slice(1, -1);
  }
  return { ...info, records };
}

const AWARDS = [
  { title: "話最多", score: (p) => p.count, detail: (p) => `傳了 ${n(p.count)} 則訊息` },
  { title: "話題王", score: (p) => p.starts, detail: (p) => `開啟了 ${n(p.starts)} 次對話` },
  { title: "句點王", score: (p) => p.ends, detail: (p) => `${n(p.ends)} 次是對話的最後一句` },
  { title: "深夜王", score: (p) => p.late, detail: (p) => `半夜 0–5 點傳了 ${n(p.late)} 則` },
  { title: "貼圖王", score: (p) => p.stickers, detail: (p) => `丟了 ${n(p.stickers)} 張貼圖` },
  { title: "秒回王", score: (p) => (p.replies >= 20 ? -p.medianReply : -Infinity),
    detail: (p) => `回覆時間中位數 ${fmtMinutes(p.medianReply)}` },
  { title: "長文王", score: (p) => (p.texts >= 30 ? p.avgLength : -Infinity),
    detail: (p) => `平均一則 ${fmt1(p.avgLength)} 個字` },
  { title: "攝影師", score: (p) => p.photos, detail: (p) => `分享了 ${n(p.photos)} 張照片` },
];

function chatStats(chat, year) {
  const rs = chat.records.filter((r) => r.kind !== "system" && inYear(r.t, year)).sort((a, b) => a.t - b.t);
  if (!rs.length) return null;
  const people = new Map();
  const person = (name) => {
    if (!people.has(name)) {
      people.set(name, { name, count: 0, texts: 0, chars: 0, stickers: 0, photos: 0, starts: 0, ends: 0, late: 0, waits: [] });
    }
    return people.get(name);
  };
  rs.forEach((r, i) => {
    const p = person(r.sender);
    p.count++;
    if (r.kind === "sticker") p.stickers++;
    if (r.kind === "photo") p.photos++;
    if (r.kind === "text") { p.texts++; p.chars += [...r.text].length; }
    if (new Date(r.t).getHours() < 5) p.late++;
    const prev = rs[i - 1];
    if (!prev || r.t - prev.t >= GAP) p.starts++;
    else if (prev.sender !== r.sender) p.waits.push((r.t - prev.t) / 60000);
    const next = rs[i + 1];
    if (next && next.t - r.t >= GAP) p.ends++;
  });
  const persons = [...people.values()].map((p) => ({
    name: p.name, count: p.count, share: p.count / rs.length, texts: p.texts, stickers: p.stickers, photos: p.photos,
    starts: p.starts, ends: p.ends, late: p.late, replies: p.waits.length, medianReply: median(p.waits),
    avgLength: p.texts ? p.chars / p.texts : 0,
  })).sort((a, b) => b.count - a.count);

  const isGroup = persons.length >= 3;
  const me = !isGroup && chat.partner && persons.length === 2 && persons.some((p) => p.name === chat.partner)
    ? persons.find((p) => p.name !== chat.partner).name : null;
  const awards = [];
  if (isGroup) {
    for (const award of AWARDS) {
      const best = persons.reduce((a, b) => (award.score(b) > award.score(a) ? b : a));
      const score = award.score(best);
      if (score > 0 || (Number.isFinite(score) && award.title === "秒回王")) {
        awards.push({ title: award.title, name: best.name, detail: award.detail(best) });
      }
    }
  }
  const times = rs.map((r) => r.t);
  const hours = byHour(times);
  return {
    name: chat.name, partner: chat.partner, me, isGroup,
    total: rs.length,
    persons,
    days: new Set(times.map(dayKey)).size,
    streak: longestStreak(new Set(times.map(dayKey))),
    busiest: busiestDay(times),
    hours, months: byMonth(times), lastMonth: new Date(times[times.length - 1]).getMonth(),
    peakHour: argmax(hours),
    lateNight: hours.slice(0, 5).reduce((a, b) => a + b, 0) / rs.length,
    words: topWords(rs.filter((r) => r.kind === "text").map((r) => r.text), 15),
    awards,
  };
}

export default {
  id: "line",
  label: "LINE 聊天記錄",
  match: (name) => /\.txt$/i.test(name) && /(LINE|聊天)/i.test(name),
  sniff: (text) => HEADER.test(text.slice(0, 300).split(/\r?\n/)[0] || "")
    || /^\d{1,2}:\d{2}\t[^\t]+\t/m.test(text.slice(0, 5000)),
  parse: (text, name) => ({ chat: parseChat(text, name) }),
  empty: () => [],
  merge(store, parsed) {
    const c = parsed.chat;
    const key = `${c.name}|${c.records.length}|${c.records[0]?.t}`;
    if (!store.some((x) => `${x.name}|${x.records.length}|${x.records[0]?.t}` === key)) store.push(c);
    return store;
  },
  years: (store) => yearsOf(store.flatMap((c) => c.records.map((r) => r.t))),
  count: (store) => store.reduce((sum, c) => sum + c.records.length, 0),

  analyze(store, year) {
    const chats = store.map((c) => chatStats(c, year)).filter(Boolean).sort((a, b) => b.total - a.total);
    if (!chats.length) return null;
    return { source: "line", year, chats, total: chats.reduce((sum, c) => sum + c.total, 0) };
  },

  summary(s) {
    const one = s.chats.find((c) => !c.isGroup);
    return [
      { label: "訊息", value: n(s.total) },
      { label: "聊天室", value: n(s.chats.length) },
      { label: "聊最多的人", value: one ? (one.partner || one.name) : s.chats[0].name },
      { label: "最常說", value: (one || s.chats[0]).words[0]?.word || "–" },
    ];
  },

  slides(s) {
    const out = [];
    const theme = "line";
    const one = s.chats.find((c) => !c.isGroup);
    const group = s.chats.find((c) => c.isGroup);
    if (one) {
      const other = one.partner || one.persons[1]?.name || one.name;
      out.push({
        kind: "hero", theme, eyebrow: "LINE", title: `${s.year} 年，你和${other}聊了`, value: one.total, unit: "則訊息",
        caption: one.streak.days > 1
          ? `${n(one.days)} 天有聊天，最長連續 ${one.streak.days} 天沒斷過`
          : `${n(one.days)} 天有聊天`,
      });
      if (one.persons.length === 2) {
        const [a, b] = one.me ? [one.persons.find((p) => p.name === one.me), one.persons.find((p) => p.name !== one.me)]
          : one.persons;
        const starter = a.starts >= b.starts ? a : b;
        const name = (p) => (p.name === one.me ? "你" : p.name);
        out.push({
          kind: "split", theme, eyebrow: "誰比較主動",
          title: `${name(starter)}比較常開啟話題`,
          a: { label: name(a), value: a.starts, sub: `回覆中位數 ${fmtMinutes(a.medianReply)}` },
          b: { label: name(b), value: b.starts, sub: `回覆中位數 ${fmtMinutes(b.medianReply)}` },
          caption: "隔了 6 小時以上的第一句，算一次開啟話題",
        });
      }
      if (one.words.length) {
        out.push({
          kind: "words", theme, eyebrow: "你們最常說", title: `「${one.words[0].word}」說了 ${n(one.words[0].count)} 次`,
          words: one.words.slice(0, 12),
        });
      }
      out.push({
        kind: "hours", theme, eyebrow: "聊天時段", title: `最常在 ${one.peakHour} 點聊天`, hours: one.hours,
        highlight: one.peakHour,
        caption: one.lateNight >= 0.05 ? `${pct(one.lateNight)} 的訊息是在半夜 0–5 點傳的` : "幾乎不在半夜聊天",
      });
    }
    if (group) {
      out.push({
        kind: "hero", theme, eyebrow: "LINE 群組", title: `「${group.name}」今年有`, value: group.total, unit: "則訊息",
        caption: group.busiest
          ? `${group.persons.length} 位成員，最熱鬧的一天是 ${dateLabel(Date.parse(group.busiest.day))}（${n(group.busiest.value)} 則）`
          : `${group.persons.length} 位成員`,
      });
      if (group.awards.length) {
        out.push({
          kind: "awards", theme, eyebrow: "群組年度頒獎", title: `「${group.name}」頒獎典禮`, awards: group.awards.slice(0, 6),
        });
      }
    }
    return out;
  },
};
