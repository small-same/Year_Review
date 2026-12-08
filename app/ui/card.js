// The share card: a 1080×1920 PNG (story size) drawn on a canvas, entirely in the browser.
import { n } from "../core/format.js";

const W = 1080;
const H = 1920;
const FONT = '"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif';

function fit(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s}…`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function blocks(stats) {
  const out = [];
  const yt = stats.youtube;
  const line = stats.line;
  const sp = stats.spotify;
  if (yt) out.push({ label: "YouTube", value: n(yt.total), unit: "支影片", detail: `最常看：${yt.topChannels[0]?.name || "–"}` });
  if (line) {
    const one = line.chats.find((c) => !c.isGroup);
    out.push({
      label: "LINE", value: n(line.total), unit: "則訊息",
      detail: one ? `聊最多：${one.partner || one.name}` : `最熱鬧：${line.chats[0].name}`,
    });
  }
  if (sp) out.push({ label: "Spotify", value: n(sp.totalMinutes), unit: "分鐘音樂", detail: `最常聽：${sp.topArtists[0]?.name || "–"}` });
  return out;
}

export async function drawCard({ year, stats, persona }) {
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#1d1b3a");
  bg.addColorStop(0.55, "#3b2e7e");
  bg.addColorStop(1, "#7a2453");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (const [x, y, r, a] of [[880, 260, 360, 0.10], [140, 1500, 420, 0.07], [960, 1700, 260, 0.06]]) {
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = `500 44px ${FONT}`;
  ctx.fillText("我的年度回顧", 96, 200);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 220px ${FONT}`;
  ctx.fillText(String(year), 84, 410);

  let y = 560;
  for (const b of blocks(stats)) {
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    roundRect(ctx, 72, y, W - 144, 270, 36);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `600 40px ${FONT}`;
    ctx.fillText(b.label, 120, y + 72);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 104px ${FONT}`;
    ctx.fillText(b.value, 120, y + 180);
    const vw = ctx.measureText(b.value).width;
    ctx.font = `500 44px ${FONT}`;
    ctx.fillText(b.unit, 120 + vw + 20, y + 180);
    ctx.fillStyle = "rgba(255,255,255,0.80)";
    ctx.font = `400 38px ${FONT}`;
    ctx.fillText(fit(ctx, b.detail, W - 240), 120, y + 238);
    y += 310;
  }

  y = Math.max(y + 20, 1500);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = `500 40px ${FONT}`;
  ctx.fillText("年度人格", 96, y);
  ctx.fillStyle = "#ffd36e";
  ctx.font = `800 84px ${FONT}`;
  ctx.fillText(fit(ctx, persona.title, W - 192), 96, y + 100);
  ctx.fillStyle = "rgba(255,255,255,0.80)";
  ctx.font = `400 36px ${FONT}`;
  persona.traits.slice(0, 2).forEach((t, i) => ctx.fillText(fit(ctx, `・${t.why}`, W - 192), 96, y + 170 + i * 52));

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `400 30px ${FONT}`;
  ctx.fillText("在自己的電腦上產生，資料沒有上傳", 96, H - 80);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
