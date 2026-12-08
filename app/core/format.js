// Number and date wording shared by plugins, slides and the share card.

export const n = (x) => Math.round(x).toLocaleString("zh-TW");

export const fmt1 = (x) => (Math.round(x * 10) / 10).toLocaleString("zh-TW");

export const pct = (x) => `${Math.round(x * 100)}%`;

export function fmtMinutes(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "–";
  if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))} 秒`;
  if (minutes < 60) return `${fmt1(minutes)} 分鐘`;
  return `${fmt1(minutes / 60)} 小時`;
}

export const pad2 = (x) => String(x).padStart(2, "0");

export function dateLabel(t) {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function hourLabel(h) {
  if (h < 5) return "半夜";
  if (h < 11) return "早上";
  if (h < 14) return "中午";
  if (h < 18) return "下午";
  return "晚上";
}
