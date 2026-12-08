# 年度回顧

選題清單「題目三：個人年度回顧」的參考實作。匯入自己從 YouTube、LINE、Spotify 下載的個人資料，自動產生像限時動態一樣一頁一頁播放的年度回顧，最後可以下載分享圖卡。

**所有分析都在瀏覽器裡完成，資料傳不出去。** 頁面的 Content-Security-Policy 設定了 `connect-src 'none'`，瀏覽器會擋下這個頁面發出的任何網路連線，連對自己伺服器的連線也會被擋。這一點實際測試過，向外部網址或本機伺服器發出的 `fetch` 都會失敗。

## 啟動

只需要 Python 和一個新版瀏覽器（Chrome、Edge、Firefox 或 Safari），不用安裝任何套件。

```bash
python run.py --open
```

或雙擊 `start.bat`。網址是 http://127.0.0.1:5630/ 。沒有資料的話，可以按「沒有資料？先看示範」，會產生一年份的虛構資料。

> 不能直接雙擊 `index.html` 開啟：瀏覽器不允許從本機檔案啟動 Web Worker，所以一定要透過 `run.py`。

## 支援的資料

| 來源 | 檔案 | 怎麼取得 |
| --- | --- | --- |
| YouTube 觀看紀錄 | `watch-history.json`（或 `.html`） | Google Takeout 只勾「YouTube 和 YouTube Music」，ZIP 直接拖進來 |
| LINE 聊天記錄 | 每個聊天室一個 `.txt` | 聊天室選單 →「其他設定」→「傳送聊天記錄」 |
| Spotify 聽歌紀錄 | `StreamingHistory_music_*.json` 或 `Streaming_History_Audio_*.json` | 帳戶的隱私設定 →「下載你的資料」，ZIP 直接拖進來 |

ZIP 檔不用解壓縮。程式只會讀出需要的那幾個檔案，就算是幾 GB 的 Takeout 封存檔也不會整個載入。

## 年度回顧的內容

- **YouTube**：看了幾支影片、最常看的頻道、什麼時段看、每月趨勢、最長連續天數、今年的轉折（某頻道從幾月開始突然變常看）、重播最多次的影片
- **LINE**：和誰聊最多、誰比較主動、回覆速度、最常說的詞、聊天時段；群組會有頒獎典禮，獎項包括話最多、話題王、句點王、深夜王、貼圖王、秒回王、長文王、攝影師
- **Spotify**：總聽歌分鐘、最常聽的歌手與歌曲、聽歌時段、今年的新歡
- **年度人格**：用固定規則判斷，例如「深夜派・鐵粉型」，每一項都附上根據的數字
- **分享圖卡**：1080×1920 PNG，用 Canvas 在瀏覽器裡畫出來

播放時，點畫面右邊到下一頁，點左邊回上一頁。按住畫面可以暫停，鍵盤可以用方向鍵、空白鍵和 Esc 操作。

## 架構

```
檔案（拖曳）──▶ main.js ──▶ worker.js（背景執行，不卡畫面）
                              ├─ core/zip.js       讀 ZIP：只解壓需要的檔案
                              ├─ core/sources.js   外掛清單與自動辨識
                              ├─ plugins/*.js      各來源的解析與統計
                              └─ core/persona.js   年度人格
          ◀── 統計結果（純資料）
main.js ──▶ ui/story.js + ui/slides.js + ui/charts.js（故事播放）
        └─▶ ui/card.js（分享圖卡）
```

每種資料來源是一個外掛（`plugins/youtube.js`、`line.js`、`spotify.js`），都提供同一組函式：

| 函式 | 用途 |
| --- | --- |
| `match` / `sniff` | 從檔名或內容認出這是哪種匯出檔 |
| `parse` | 原始檔案轉成紀錄 |
| `merge` | 多個檔案合併 |
| `analyze` | 算出某一年的統計 |
| `summary` | 總覽頁的卡片 |
| `slides` | 故事的投影片內容（只描述資料，不碰畫面） |

新增資料來源只要寫一個外掛，再加到 `core/sources.js` 的清單裡，不用改其他程式。

## 測試

```bash
npm test                      # 或 node --test "tests/*.test.mjs"
python -m unittest discover -s tests -p "test_*.py"
```

- Node 測試（10 個）：統計工具、斷詞、YouTube 的 JSON 和 HTML（含中英文日期）、LINE 的 12 小時制和 24 小時制格式（含多行訊息、系統訊息）、群組頒獎、Spotify 兩種格式、ZIP 讀取，以及示範資料的完整流程
- Python 測試（2 個）：伺服器有送出 CSP、拒絕其他 Host、不能讀到 `app/` 以外的檔案

## 已知限制

- YouTube 匯出檔沒有觀看時長，只能算「幾支影片」
- LINE 匯出格式會隨 App 版本與語言改變，目前支援繁體中文（手機）和英文格式；其他格式可以加在 `plugins/line.js` 的規則裡
- 斷詞用瀏覽器內建的 `Intl.Segmenter`，偶爾會切出奇怪的詞
- 年度人格是規則式判斷。選題清單提到可以用 LLM 產生描述，但要把資料送到外部，會違反「資料不離開電腦」的設計。如果要做，只能送統計摘要，而且要另外放寬 CSP
