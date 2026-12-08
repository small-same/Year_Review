import assert from "node:assert/strict";
import test from "node:test";

import { demoTexts } from "../app/demo.js";
import { persona } from "../app/core/persona.js";
import { SOURCES, detect } from "../app/core/sources.js";
import { biggestRise, longestStreak, median } from "../app/core/stats.js";
import { topWords } from "../app/core/words.js";
import line, { parseChat } from "../app/plugins/line.js";
import spotify from "../app/plugins/spotify.js";
import youtube, { parseDate } from "../app/plugins/youtube.js";

const local = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

test("stats helpers", () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
  const streak = longestStreak(new Set(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-10", "2026-02-28", "2026-03-01"]));
  assert.equal(streak.days, 3);
  const flat = [1, 1, 1, 1, 1, 1, 1, 1, 1];
  const rising = [0, 0, 1, 8, 9, 10, 9, 8, 9];
  assert.deepEqual(biggestRise([["flat", flat], ["rising", rising]], 8).name, "rising");
  assert.equal(biggestRise([["flat", flat]], 8), null);
});

test("words skip filler and links", () => {
  const top = topWords(["我們今天去吃拉麵", "拉麵好好吃 https://example.com/拉麵", "拉麵！"]);
  assert.equal(top[0].word, "拉麵");
  assert.equal(top[0].count, 3);
  assert.ok(!top.some((w) => w.word === "我們"));
});

test("youtube json: prefixes, ads and removed videos", () => {
  const text = JSON.stringify([
    { header: "YouTube", title: "已觀看 好看的影片", titleUrl: "https://www.youtube.com/watch?v=a", subtitles: [{ name: "頻道A" }], time: "2026-03-01T14:00:00Z" },
    { header: "YouTube", title: "Watched Another one", titleUrl: "https://www.youtube.com/watch?v=b", subtitles: [{ name: "Channel B" }], time: "2026-03-02T14:00:00Z" },
    { header: "YouTube", title: "已觀看 廣告", titleUrl: "https://www.youtube.com/watch?v=c", time: "2026-03-02T14:00:00Z", details: [{ name: "From Google Ads" }] },
    { header: "YouTube", title: "已觀看 https://www.youtube.com/watch?v=d", titleUrl: "https://www.youtube.com/watch?v=d", time: "2026-03-03T14:00:00Z" },
  ]);
  assert.equal(detect("watch-history.json", text), youtube);
  const { records } = youtube.parse(text, "watch-history.json");
  assert.equal(records.length, 3);
  assert.deepEqual(records.map((r) => r.title), ["好看的影片", "Another one", ""]);
  assert.equal(records[0].channel, "頻道A");
});

test("youtube html export and localized dates", () => {
  const cell = (title, channel, date) => `<div class="outer-cell mdl-cell"><div class="mdl-grid"><div class="header-cell"><p class="mdl-typography--title">YouTube<br></p></div>`
    + `<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">已觀看&nbsp;<a href="https://www.youtube.com/watch?v=x">${title}</a><br>`
    + `<a href="https://www.youtube.com/channel/y">${channel}</a><br>${date}<br></div></div></div>`;
  const html = `<html><body>${cell("A &amp; B", "頻道", "2026年3月5日 下午10:23:45 [GMT+08:00]")}${cell("Second", "Chan", "Mar 6, 2026, 9:05:00 AM GMT+08:00")}</body></html>`;
  assert.equal(detect("watch-history.html", html), youtube);
  const { records } = youtube.parse(html, "watch-history.html");
  assert.equal(records.length, 2);
  assert.equal(records[0].title, "A & B");
  assert.equal(records[0].t, local(2026, 3, 5, 22, 23) + 45000);
  assert.equal(new Date(records[1].t).getHours(), 9);
  assert.equal(parseDate("2026年1月1日 上午12:05:00"), local(2026, 1, 1, 0, 5));
});

test("line: 12-hour and 24-hour exports, multi-line and system messages", () => {
  const text = [
    "[LINE] 與阿哲的聊天記錄",
    "儲存日期：2026/10/01 16:30",
    "",
    "2026/03/01（日）",
    "上午09:05\t小安\t早安",
    "上午09:07\t阿哲\t[貼圖]",
    "下午12:30\t阿哲\t\"第一行",
    "第二行\"",
    "下午10:15\t\t阿哲已收回訊息",
    "2026/03/02(一)",
    "00:10\t小安\t晚安",
  ].join("\n");
  const chat = parseChat(text, "a.txt");
  assert.equal(chat.partner, "阿哲");
  const messages = chat.records.filter((r) => r.kind !== "system");
  assert.equal(messages.length, 4);
  assert.equal(messages[1].kind, "sticker");
  assert.equal(messages[2].text, "第一行\n第二行");
  assert.equal(messages[2].t, local(2026, 3, 1, 12, 30));
  assert.equal(messages[3].t, local(2026, 3, 2, 0, 10));
  assert.equal(chat.records.filter((r) => r.kind === "system").length, 1);
});

test("line: who starts, reply times, group awards", () => {
  const rows = [];
  const add = (day, h, m, who, text) => rows.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}\t${who}\t${text}`);
  const lines = ["[LINE] 專題小組的聊天記錄", "", "2026/05/01(五)"];
  add(1, 9, 0, "A", "開會囉");
  add(1, 9, 1, "B", "好");
  add(1, 9, 2, "C", "[貼圖]");
  add(1, 9, 30, "A", "收到");
  lines.push(...rows.splice(0));
  lines.push("2026/05/02(六)");
  add(2, 2, 0, "C", "睡不著");
  add(2, 2, 5, "C", "[貼圖]");
  lines.push(...rows.splice(0));
  const chat = parseChat(lines.join("\n"), "g.txt");
  const stats = line.analyze([chat], 2026);
  const g = stats.chats[0];
  assert.equal(g.isGroup, true);
  assert.equal(g.persons.find((p) => p.name === "A").starts, 1);
  assert.equal(g.persons.find((p) => p.name === "C").starts, 1);
  assert.equal(g.persons.find((p) => p.name === "B").medianReply, 1);
  const award = (title) => g.awards.find((a) => a.title === title)?.name;
  assert.equal(award("貼圖王"), "C");
  assert.equal(award("深夜王"), "C");
  assert.equal(award("句點王"), "A");
});

test("spotify: account and extended formats, podcasts skipped", () => {
  const account = JSON.stringify([
    { endTime: "2026-04-01 12:03", artistName: "樂團", trackName: "歌", msPlayed: 180000 },
    { endTime: "2026-04-01 12:04", artistName: "樂團", trackName: "歌", msPlayed: 10000 },
  ]);
  const extended = JSON.stringify([
    { ts: "2026-04-02T12:00:00Z", ms_played: 240000, master_metadata_track_name: "Song", master_metadata_album_artist_name: "Band" },
    { ts: "2026-04-02T13:00:00Z", ms_played: 600000, master_metadata_track_name: null, episode_name: "Podcast" },
  ]);
  assert.equal(detect("StreamingHistory_music_0.json", account), spotify);
  assert.equal(detect("Streaming_History_Audio_2026_0.json", extended), spotify);
  let store = spotify.merge(spotify.empty(), spotify.parse(account));
  store = spotify.merge(store, spotify.parse(extended));
  assert.equal(store.length, 3);
  const s = spotify.analyze(store, 2026);
  assert.equal(s.plays, 2);                       // the 10-second skip is not a play
  assert.equal(Math.round(s.totalMinutes), 7);
  assert.equal(s.topArtists[0].name, "Band");
});

test("demo exports run through every plugin and produce a story", () => {
  const end = new Date(2026, 8, 30, 23, 0).getTime();
  const stores = Object.fromEntries(SOURCES.map((s) => [s.id, s.empty()]));
  for (const { name, text } of demoTexts({ year: 2026, end })) {
    const source = detect(name, text);
    assert.ok(source, name);
    stores[source.id] = source.merge(stores[source.id], source.parse(text, name));
  }
  const stats = Object.fromEntries(SOURCES.map((s) => [s.id, s.analyze(stores[s.id], 2026)]));
  assert.equal(stats.youtube.rise.name, "讀書 vlog");
  assert.equal(stats.youtube.rise.month, 3);
  assert.equal(stats.spotify.rise.name, "Neon Harbor");
  const one = stats.line.chats.find((c) => !c.isGroup);
  assert.equal(one.me, "小安");
  const group = stats.line.chats.find((c) => c.isGroup);
  assert.equal(group.awards.find((a) => a.title === "深夜王").name, "Kevin");
  assert.equal(group.awards.find((a) => a.title === "貼圖王").name, "阿哲");
  for (const s of SOURCES) {
    const slides = s.slides(stats[s.id]);
    assert.ok(slides.length >= 3, s.id);
    for (const slide of slides) assert.ok(slide.kind && slide.title, `${s.id} ${slide.kind}`);
    assert.equal(s.summary(stats[s.id]).length, 4);
  }
  const p = persona(stats);
  assert.ok(p.title.endsWith("型"));
  assert.ok(p.traits.length >= 2);
  assert.equal(SOURCES.every((s) => s.analyze(stores[s.id], 2020) === null), true);
});
