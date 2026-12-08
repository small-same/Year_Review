// Spotify listening history: account data (StreamingHistory_music_*.json) or the extended
// streaming history (Streaming_History_Audio_*.json). Podcasts are left out.
import { fmt1, n, pct, dateLabel } from "../core/format.js";
import {
  argmax, biggestRise, busiestDay, byHour, byMonth, countBy, dayKey, inYear, longestStreak, top, yearsOf,
} from "../core/stats.js";

const PLAY = 30000;   // a stream of 30 s or more counts as a play

function parse(text) {
  const out = [];
  for (const item of JSON.parse(text)) {
    if (!item) continue;
    if ("endTime" in item) {                       // account data, times in UTC
      if (!item.artistName || !item.trackName) continue;
      const end = Date.parse(`${item.endTime.replace(" ", "T")}:00Z`);
      if (Number.isNaN(end)) continue;
      out.push({ t: end - (item.msPlayed || 0), artist: item.artistName, track: item.trackName, ms: item.msPlayed || 0 });
    } else if ("ts" in item) {                     // extended history
      if (!item.master_metadata_track_name || !item.master_metadata_album_artist_name) continue;
      const end = Date.parse(item.ts);
      if (Number.isNaN(end)) continue;
      out.push({
        t: end - (item.ms_played || 0), artist: item.master_metadata_album_artist_name,
        track: item.master_metadata_track_name, ms: item.ms_played || 0,
      });
    }
  }
  return out;
}

export default {
  id: "spotify",
  label: "Spotify 聽歌紀錄",
  match: (name) => /^(StreamingHistory(_music)?_?\d*|Streaming_History_Audio.*)\.json$/i.test(name),
  sniff: (text) => /"(msPlayed|ms_played)"/.test(text.slice(0, 3000)),
  parse: (text) => ({ records: parse(text) }),
  empty: () => [],
  merge(store, parsed) {
    const seen = new Set(store.map((r) => `${r.t}|${r.track}`));
    for (const r of parsed.records) {
      const key = `${r.t}|${r.track}`;
      if (!seen.has(key)) { seen.add(key); store.push(r); }
    }
    return store;
  },
  years: (store) => yearsOf(store.map((r) => r.t)),
  count: (store) => store.length,

  analyze(store, year) {
    const rs = store.filter((r) => inYear(r.t, year)).sort((a, b) => a.t - b.t);
    if (!rs.length) return null;
    const minutes = (r) => r.ms / 60000;
    const plays = rs.filter((r) => r.ms >= PLAY);
    const artists = countBy(rs, (r) => r.artist, minutes);
    const tracks = countBy(plays, (r) => `${r.track}\u0000${r.artist}`);
    const lastMonth = new Date(rs[rs.length - 1].t).getMonth();
    const groups = top(countBy(plays, (r) => r.artist), 30)
      .map(([name]) => [name, byMonth(plays.filter((r) => r.artist === name), (r) => r.t)]);
    const hours = byHour(rs, (r) => r.t, minutes);
    const months = byMonth(rs, (r) => r.t, minutes);
    const totalMinutes = rs.reduce((sum, r) => sum + minutes(r), 0);
    return {
      source: "spotify", year,
      totalMinutes,
      plays: plays.length,
      artists: artists.size,
      tracks: new Set(plays.map((r) => `${r.track}\u0000${r.artist}`)).size,
      topArtists: top(artists, 10).map(([name, m]) => ({ name, minutes: m })),
      topTracks: top(tracks, 10).map(([key, count]) => {
        const [track, artist] = key.split("\u0000");
        return { track, artist, plays: count };
      }),
      hours, months, lastMonth,
      peakHour: argmax(hours),
      peakMonth: argmax(months),
      streak: longestStreak(new Set(rs.map((r) => dayKey(r.t)))),
      busiest: busiestDay(rs, (r) => r.t, minutes),
      rise: biggestRise(groups, lastMonth, 8),
    };
  },

  summary: (s) => [
    { label: "聽歌分鐘", value: n(s.totalMinutes) },
    { label: "不同歌手", value: n(s.artists) },
    { label: "最愛的歌手", value: s.topArtists[0]?.name || "–" },
    { label: "最常播的歌", value: s.topTracks[0]?.track || "–" },
  ],

  slides(s) {
    const theme = "spotify";
    const out = [{
      kind: "hero", theme, eyebrow: "Spotify", title: `${s.year} 年，你聽了`, value: s.totalMinutes, unit: "分鐘的音樂",
      caption: `等於不間斷播放 ${fmt1(s.totalMinutes / 1440)} 天，聽了 ${n(s.artists)} 位歌手`,
    }];
    if (s.topArtists.length) {
      const first = s.topArtists[0];
      out.push({
        kind: "list", theme, eyebrow: "最常聽的歌手", title: `你的第一名是「${first.name}」`,
        items: s.topArtists.slice(0, 5).map((a) => ({ label: a.name, value: a.minutes, valueLabel: `${n(a.minutes)} 分` })),
        caption: `佔了你 ${pct(first.minutes / s.totalMinutes)} 的聽歌時間`,
      });
    }
    if (s.topTracks.length) {
      out.push({
        kind: "list", theme, eyebrow: "播放最多次的歌", title: `「${s.topTracks[0].track}」播了 ${n(s.topTracks[0].plays)} 次`,
        items: s.topTracks.slice(0, 5).map((t) => ({ label: t.track, sub: t.artist, value: t.plays, valueLabel: `${n(t.plays)} 次` })),
      });
    }
    out.push({
      kind: "hours", theme, eyebrow: "聽歌時段", title: `${s.peakHour} 點是你的音樂時間`, hours: s.hours,
      highlight: s.peakHour,
      caption: s.streak.days > 1
        ? `最長連續 ${s.streak.days} 天都有聽（${dateLabel(s.streak.start)}–${dateLabel(s.streak.end)}）`
        : "",
    });
    if (s.rise) {
      out.push({
        kind: "text", theme, eyebrow: "今年的新歡", title: `${s.rise.month} 月起，你開始狂聽「${s.rise.name}」`,
        body: `之前每個月大約播 ${fmt1(s.rise.before)} 次，之後變成每個月 ${fmt1(s.rise.after)} 次。`,
      });
    }
    return out;
  },
};
