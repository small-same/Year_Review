// A rule-based "year personality". Every trait comes with the number behind it, so it can be checked.
import { fmtMinutes, n, pct } from "./format.js";

export function persona(stats) {
  const traits = [];
  const yt = stats.youtube;
  const sp = stats.spotify;
  const line = stats.line;

  if (yt && yt.lateNight >= 0.12) {
    traits.push({ name: "深夜派", why: `${pct(yt.lateNight)} 的影片是半夜 0–5 點看的` });
  }
  if (yt && yt.topChannels.length && yt.topChannels[0].count / yt.total >= 0.12) {
    traits.push({ name: "鐵粉", why: `「${yt.topChannels[0].name}」佔了你看的影片的 ${pct(yt.topChannels[0].count / yt.total)}` });
  }
  if (sp && sp.topArtists.length && sp.topArtists[0].minutes / sp.totalMinutes >= 0.15) {
    traits.push({ name: "單曲循環", why: `「${sp.topArtists[0].name}」佔了 ${pct(sp.topArtists[0].minutes / sp.totalMinutes)} 的聽歌時間` });
  }
  const one = line && line.chats.find((c) => !c.isGroup && c.me);
  if (one) {
    const me = one.persons.find((p) => p.name === one.me);
    const starts = one.persons.reduce((sum, p) => sum + p.starts, 0);
    if (me.replies >= 20 && me.medianReply !== null && me.medianReply <= 3) {
      traits.push({ name: "秒回", why: `回訊息的中位數只要 ${fmtMinutes(me.medianReply)}` });
    }
    if (starts >= 10 && me.starts / starts >= 0.55) {
      traits.push({ name: "話題發起人", why: `${pct(me.starts / starts)} 的對話是你先開口` });
    }
    if (me.count >= 50 && me.stickers / me.count >= 0.12) {
      traits.push({ name: "貼圖派", why: `每 ${Math.round(me.count / me.stickers)} 則訊息就有一張貼圖` });
    }
  }
  if (yt && yt.channels / yt.total >= 0.35 && yt.channels >= 50) {
    traits.push({ name: "探索家", why: `看了 ${n(yt.channels)} 個不同的頻道` });
  }
  if (sp && sp.artists >= 150) {
    traits.push({ name: "音樂雜食", why: `聽了 ${n(sp.artists)} 位不同的歌手` });
  }
  if (yt && yt.rise) {
    traits.push({ name: "轉型中", why: `${yt.rise.month} 月起迷上「${yt.rise.name}」` });
  }

  const names = traits.slice(0, 2).map((t) => t.name);
  return {
    title: names.length ? `${names.join("・")}型` : "穩定節奏型",
    traits: traits.slice(0, 4),
    note: "依你的資料用固定規則判斷，不是 AI 猜的",
  };
}
