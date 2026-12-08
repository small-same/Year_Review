// Small statistics helpers. Times are epoch milliseconds, read in the viewer's local time zone.

export const DAY = 86400000;

export function inYear(t, year) {
  return new Date(t).getFullYear() === year;
}

export function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function yearsOf(times) {
  const years = new Set();
  for (const t of times) years.add(new Date(t).getFullYear());
  return years;
}

export function countBy(items, key, weight = () => 1) {
  const map = new Map();
  for (const item of items) {
    const k = key(item);
    if (k === undefined || k === null || k === "") continue;
    map.set(k, (map.get(k) || 0) + weight(item));
  }
  return map;
}

export function top(map, limit) {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, limit);
}

export function byHour(items, time = (x) => x, weight = () => 1) {
  const out = new Array(24).fill(0);
  for (const item of items) out[new Date(time(item)).getHours()] += weight(item);
  return out;
}

export function byMonth(items, time = (x) => x, weight = () => 1) {
  const out = new Array(12).fill(0);
  for (const item of items) out[new Date(time(item)).getMonth()] += weight(item);
  return out;
}

export function argmax(values) {
  let best = 0;
  values.forEach((v, i) => { if (v > values[best]) best = i; });
  return best;
}

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Longest run of consecutive calendar days in a set of "YYYY-MM-DD" keys. */
export function longestStreak(keys) {
  const days = [...keys].map((k) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / DAY;
  }).sort((a, b) => a - b);
  let best = { days: 0, start: null, end: null };
  let runStart = 0;
  for (let i = 0; i < days.length; i++) {
    if (i > 0 && days[i] !== days[i - 1] + 1) runStart = i;
    const length = i - runStart + 1;
    if (length > best.days) best = { days: length, start: days[runStart] * DAY, end: days[i] * DAY };
  }
  return best;
}

/** The single busiest calendar day. */
export function busiestDay(items, time = (x) => x, weight = () => 1) {
  const counts = countBy(items, (x) => dayKey(time(x)), weight);
  const [first] = top(counts, 1);
  return first ? { day: first[0], value: first[1] } : null;
}

/** Days from Jan 1 to the last recorded day (a year in progress is not divided by 365). */
export function elapsedDays(year, lastTime) {
  const start = new Date(year, 0, 1).getTime();
  const end = Math.min(new Date(year + 1, 0, 1).getTime(), new Date(lastTime).setHours(24, 0, 0, 0));
  return Math.max(1, Math.round((end - start) / DAY));
}

/**
 * The entity whose monthly count jumped the most: "from March on you watched X a lot more".
 * groups: [[name, monthly counts (12)]]. Needs at least two months on each side.
 */
export function biggestRise(groups, lastMonth, minAfter = 4) {
  let best = null;
  for (const [name, months] of groups) {
    for (let split = 2; split <= lastMonth - 1; split++) {
      const before = average(months.slice(0, split));
      const after = average(months.slice(split, lastMonth + 1));
      if (after < minAfter || after < before * 3) continue;
      const score = (after - before) * Math.sqrt(lastMonth + 1 - split);
      if (!best || score > best.score) best = { name, month: split + 1, before, after, score };
    }
  }
  return best;
}

function average(values) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}
