// Word counting for chat text. Intl.Segmenter splits Chinese into words without a dictionary download.

const STOP = new Set([
  "我們", "你們", "他們", "她們", "這個", "那個", "這樣", "那樣", "就是", "可以", "沒有", "什麼", "怎麼",
  "一個", "不是", "真的", "然後", "所以", "因為", "還是", "已經", "現在", "可能", "應該", "如果", "但是",
  "而且", "或是", "或者", "知道", "覺得", "一下", "一樣", "時候", "東西", "問題", "等等", "一起", "自己",
  "大家", "其實", "還有", "這邊", "那邊", "這裡", "那裡", "不會", "不要", "要不要", "是不是", "有沒有",
  "的話", "就好", "好像", "比較", "之後", "之前", "開始", "那就", "這麼", "那麼", "為什麼", "感覺",
  "the", "and", "you", "that", "this", "for", "are", "was", "with", "have", "not", "but", "what",
  "just", "it's", "i'm", "yes", "can", "will", "your", "its", "all", "get", "got", "too", "ok", "okay",
]);

let segmenter = null;

export function words(text) {
  segmenter ??= new Intl.Segmenter("zh-Hant", { granularity: "word" });
  const out = [];
  for (const part of segmenter.segment(text.replace(/https?:\/\/\S+/g, " "))) {
    if (!part.isWordLike) continue;
    const w = part.segment.toLowerCase();
    if ([...w].length < 2 || STOP.has(w) || /^\d+$/.test(w)) continue;
    out.push(w);
  }
  return out;
}

export function topWords(texts, limit = 15) {
  const counts = new Map();
  for (const text of texts) {
    for (const w of words(text)) counts.set(w, (counts.get(w) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([word, count]) => ({ word, count }));
}
