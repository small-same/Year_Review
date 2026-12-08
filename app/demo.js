// Fake but realistic export files (same formats as the real ones) for demos and tests.
// All names, channels, artists and messages are made up. Deterministic for a given seed.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r, list) => list[Math.floor(r() * list.length)];

function weighted(r, items, weight) {
  const total = items.reduce((sum, x) => sum + weight(x), 0);
  let x = r() * total;
  for (const item of items) {
    x -= weight(item);
    if (x <= 0) return item;
  }
  return items[items.length - 1];
}

const pad = (x) => String(x).padStart(2, "0");
const WEEKDAY = "日一二三四五六";

// how likely each hour is: evenings are busiest, a little late night
const HOURS = [3, 2, 1, 0.4, 0.2, 0.1, 0.2, 0.6, 1, 1.2, 1.2, 1.3, 2.2, 2, 1.4, 1.3, 1.5, 1.8, 2.2, 3, 4, 5, 5.5, 4.5];

function hourIn(r, weights = HOURS) {
  return weighted(r, weights.map((w, h) => [h, w]), (x) => x[1])[0];
}

function days(year, end) {
  const out = [];
  for (let d = new Date(year, 0, 1); d.getTime() <= end && d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    out.push(new Date(d));
  }
  return out;
}

function videoId(r) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let id = "";
  for (let i = 0; i < 11; i++) id += chars[Math.floor(r() * chars.length)];
  return id;
}

const CHANNELS = [
  { name: "程式小教室", w: 6, topics: ["Python 入門", "資料結構", "Git 教學", "演算法題解", "網頁爬蟲"] },
  { name: "貓咪日常", w: 5, topics: ["橘貓吃飯", "貓咪睡覺合集", "新玩具開箱", "貓咪洗澡"] },
  { name: "深夜電台", w: 3, night: true, topics: ["深夜聊心事", "失眠陪伴", "雨天的歌"] },
  { name: "遊戲實況台", w: 6, fadeFrom: 6, topics: ["新作首玩", "高分挑戰", "爆笑失誤集", "通宵實況"] },
  { name: "讀書 vlog", w: 0.25, riseFrom: 3, topics: ["期中考週", "圖書館一日", "讀書計畫", "番茄鐘陪讀"] },
  { name: "科技開箱", w: 3, topics: ["筆電開箱", "耳機評測", "手機比較"] },
  { name: "旅行札記", w: 2, topics: ["花蓮三日", "日本自由行", "台南小吃"] },
  { name: "料理實驗室", w: 2, topics: ["五分鐘早餐", "宿舍料理", "氣炸鍋食譜"] },
  { name: "健身教練阿凱", w: 1.5, topics: ["十分鐘腹肌", "深蹲教學", "伸展放鬆"] },
  { name: "動畫短評", w: 2.5, topics: ["本季新番", "神作回顧", "冷門推薦"] },
];
for (let i = 1; i <= 60; i++) CHANNELS.push({ name: `小頻道 ${pad(i)}`, w: 0.12, topics: ["日常", "分享", "記錄"] });

function youtube(r, year, end) {
  const items = [];
  const library = new Map();
  for (const day of days(year, end)) {
    const month = day.getMonth() + 1;
    const count = 4 + Math.floor(r() * 11);
    for (let i = 0; i < count; i++) {
      const channel = weighted(r, CHANNELS, (c) => {
        if (c.riseFrom && month >= c.riseFrom) return 7;
        if (c.fadeFrom && month >= c.fadeFrom) return 0.8;
        return c.w;
      });
      const hour = channel.night ? pick(r, [0, 1, 1, 2, 23]) : hourIn(r);
      const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, Math.floor(r() * 60), Math.floor(r() * 60));
      if (t.getTime() > end) continue;
      const topic = pick(r, channel.topics);
      const key = `${channel.name}|${topic}|${r() < 0.2 ? 1 : Math.ceil(r() * 40)}`;
      if (!library.has(key)) library.set(key, { id: videoId(r), title: `${topic}｜${channel.name} #${key.split("|")[2]}` });
      const video = library.get(key);
      items.push({
        header: "YouTube", title: `已觀看 ${video.title}`, titleUrl: `https://www.youtube.com/watch?v=${video.id}`,
        subtitles: [{ name: channel.name, url: `https://www.youtube.com/channel/UC${video.id}` }],
        time: t.toISOString(), products: ["YouTube"], activityControls: ["YouTube 觀看記錄"],
      });
      if (r() < 0.02) {
        items.push({
          header: "YouTube", title: "已觀看 廣告影片", titleUrl: `https://www.youtube.com/watch?v=${videoId(r)}`,
          time: new Date(t.getTime() - 30000).toISOString(), products: ["YouTube"],
          details: [{ name: "From Google Ads" }],
        });
      }
    }
  }
  items.sort((a, b) => b.time.localeCompare(a.time));   // Takeout lists newest first
  return JSON.stringify(items, null, 1);
}

const CHAT_LINES = [
  "今天要開會嗎", "我晚點到", "哈哈哈哈", "好喔", "報告寫完了嗎", "明天考試加油", "要不要吃宵夜", "我在路上了",
  "等我一下", "真假", "笑死", "晚安", "早安", "你到了嗎", "我剛下課", "週末要幹嘛", "這個好可愛", "我好睏",
  "宵夜吃什麼", "珍奶嗎", "拉麵！", "考試結束好開心", "等等打給你", "收到", "辛苦了", "明天見", "我先睡了",
  "這部電影超好看", "下次一起去", "好想吃火鍋", "外面在下雨耶", "記得帶傘", "今天好冷", "珍奶半糖少冰",
];
const GROUP_LINES = [
  "專題進度如何", "簡報我做好了", "程式有 bug", "我 commit 上去了", "記得 merge", "老師說下週要交", "幾點開會",
  "我負責資料庫", "前端我來", "報告還差結論", "大家辛苦了", "deadline 是星期五", "測試都過了", "今晚線上開會",
  "誰要訂便當", "我晚點看", "收到", "好喔", "哈哈哈哈", "笑死", "老師回信了", "海報要印 A1",
];

function lineTime(t, twelveHour) {
  const d = new Date(t);
  const h = d.getHours();
  if (!twelveHour) return `${pad(h)}:${pad(d.getMinutes())}`;
  return `${h < 12 ? "上午" : "下午"}${pad(h % 12 === 0 ? 12 : h % 12)}:${pad(d.getMinutes())}`;
}

function chatFile({ header, people, year, end, perDay, lines, twelveHour, dateStyle, r, stickers, photos, starter,
  replyMinutes, nightOwl, longWriter, busyMonths = [] }) {
  const out = [`[LINE] ${header}`, `儲存日期：${new Date(end).getFullYear()}/${pad(new Date(end).getMonth() + 1)}/${pad(new Date(end).getDate())} 16:30`, ""];
  for (const day of days(year, end)) {
    const month = day.getMonth() + 1;
    const chats = Math.round(perDay * (busyMonths.includes(month) ? 2.2 : 1) * (0.4 + r()));
    if (!chats) continue;
    const messages = [];
    for (let c = 0; c < chats; c++) {
      let t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hourIn(r), Math.floor(r() * 60)).getTime();
      let sender = r() < starter.share ? starter.name : pick(r, people.filter((p) => p !== starter.name));
      const length = 4 + Math.floor(r() * 24);
      for (let k = 0; k < length && t <= end; k++) {
        messages.push({ t, sender });
        const next = r() < 0.65 ? pick(r, people.filter((p) => p !== sender)) : sender;
        const wait = next === sender ? 0.2 + r() : (replyMinutes[next] ?? 3) * (0.2 + 2 * r() * r());
        t += Math.round(wait * 60000);
        sender = next;
      }
    }
    if (nightOwl && r() < 0.35) {          // the night owl posts on their own after midnight
      let t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 1 + Math.floor(r() * 3), Math.floor(r() * 60)).getTime();
      for (let k = 2 + Math.floor(r() * 4); k > 0 && t <= end; k--) {
        messages.push({ t, sender: nightOwl });
        t += Math.round((0.3 + r() * 3) * 60000);
      }
    }
    messages.sort((a, b) => a.t - b.t);
    if (!messages.length) continue;
    const label = dateStyle === "full"
      ? `${day.getFullYear()}/${pad(month)}/${pad(day.getDate())}（${WEEKDAY[day.getDay()]}）`
      : `${day.getFullYear()}/${pad(month)}/${pad(day.getDate())}(${WEEKDAY[day.getDay()]})`;
    out.push(label);
    for (const m of messages) {
      if (new Date(m.t).getDate() !== day.getDate()) continue;
      const roll = r();
      let text;
      if (roll < (stickers[m.sender] ?? 0.06)) text = "[貼圖]";
      else if (roll < (stickers[m.sender] ?? 0.06) + (photos[m.sender] ?? 0.02)) text = "[照片]";
      else if (longWriter === m.sender && r() < 0.4) text = `${pick(r, lines)}，${pick(r, lines)}，${pick(r, lines)}`;
      else text = pick(r, lines);
      if (r() < 0.01) text = `"${text}\n${pick(r, lines)}"`;
      out.push(`${lineTime(m.t, twelveHour)}\t${m.sender}\t${text}`);
      if (r() < 0.004) out.push(`${lineTime(m.t, twelveHour)}\t\t${m.sender}已收回訊息`);
    }
    out.push("");
  }
  return out.join("\n");
}

const ARTISTS = [
  { name: "海岸線樂團", w: 6 }, { name: "午後的貓", w: 5 }, { name: "Neon Harbor", w: 0.3, riseFrom: 5 },
  { name: "林間小路", w: 3 }, { name: "星期五樂團", w: 3 }, { name: "Paper Planes", w: 2.5 },
  { name: "月光電台", w: 2 }, { name: "Blue Static", w: 2 }, { name: "南方公寓", w: 1.5 }, { name: "Tiny Lights", w: 1.5 },
];
for (let i = 1; i <= 40; i++) ARTISTS.push({ name: `獨立歌手 ${pad(i)}`, w: 0.15 });
const SONG_WORDS = ["夏天", "海風", "晚安", "城市", "星空", "雨季", "旅行", "回家", "微光", "遠方", "Lights", "Ocean", "Runaway", "Golden"];

function spotify(r, year, end) {
  const tracks = new Map();
  const items = [];
  for (const day of days(year, end)) {
    const month = day.getMonth() + 1;
    const plays = 8 + Math.floor(r() * 22);
    let t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hourIn(r), Math.floor(r() * 60)).getTime();
    for (let i = 0; i < plays && t <= end; i++) {
      const artist = weighted(r, ARTISTS, (a) => (a.riseFrom && month >= a.riseFrom ? 8 : a.w));
      if (!tracks.has(artist.name)) {
        tracks.set(artist.name, Array.from({ length: 6 }, (_, k) => `${pick(r, SONG_WORDS)}${pick(r, SONG_WORDS)} ${k + 1}`));
      }
      const list = tracks.get(artist.name);
      const track = list[Math.min(list.length - 1, Math.floor(r() * r() * list.length))];
      const ms = r() < 0.15 ? Math.floor(5000 + r() * 20000) : Math.floor(150000 + r() * 120000);
      t += ms;
      const e = new Date(t);
      items.push({
        endTime: `${e.getUTCFullYear()}-${pad(e.getUTCMonth() + 1)}-${pad(e.getUTCDate())} ${pad(e.getUTCHours())}:${pad(e.getUTCMinutes())}`,
        artistName: artist.name, trackName: track, msPlayed: ms,
      });
      if (r() < 0.08) t += Math.floor(r() * 4 * 3600000);   // a break, then the next session
    }
  }
  return JSON.stringify(items, null, 1);
}

/** The four export files, as {name, text}. */
export function demoTexts({ seed = 2026, year = new Date().getFullYear(), end = Date.now() } = {}) {
  const r = rng(seed);
  return [
    { name: "watch-history.json", text: youtube(r, year, end) },
    {
      name: "[LINE]與阿哲的聊天.txt",
      text: chatFile({
        header: "與阿哲的聊天記錄", people: ["小安", "阿哲"], year, end, perDay: 1.4, lines: CHAT_LINES, twelveHour: true,
        dateStyle: "full", r, stickers: { 小安: 0.16, 阿哲: 0.06 }, photos: { 小安: 0.02, 阿哲: 0.04 },
        starter: { name: "小安", share: 0.62 }, replyMinutes: { 小安: 1.2, 阿哲: 5 },
      }),
    },
    {
      name: "[LINE]專題小組的聊天.txt",
      text: chatFile({
        header: "專題小組的聊天記錄", people: ["小安", "阿哲", "小雯", "Kevin"], year, end, perDay: 0.8, lines: GROUP_LINES,
        twelveHour: false, dateStyle: "short", r, stickers: { 阿哲: 0.22, 小安: 0.06, 小雯: 0.03, Kevin: 0.05 },
        photos: { 小雯: 0.08, Kevin: 0.02 }, starter: { name: "小雯", share: 0.45 },
        replyMinutes: { 小安: 2, 阿哲: 6, 小雯: 3, Kevin: 9 }, nightOwl: "Kevin", longWriter: "小雯", busyMonths: [5, 6],
      }),
    },
    { name: "StreamingHistory_music_0.json", text: spotify(r, year, end) },
  ];
}

export function demoFiles(options) {
  return demoTexts(options).map(({ name, text }) => new File([text], name, { type: "text/plain" }));
}
