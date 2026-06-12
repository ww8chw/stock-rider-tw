# 股票飆仔 Stock Rider TW v2 — 加強版設計文件

**日期**：2026-06-12
**狀態**：設計定案，使用者已批准直接執行
**前置**：建立於 v1（`2026-06-12-stock-rider-tw-design.md`）之上，分支 `feat/stock-rider-tw`

## 1. 目標

把 v1（可玩的台股越野摩托車）升級為更接近 Stonk Rider 質感、且以「真實 K 線蠟燭圖」為差異化的版本。新增真實 OHLC 蠟燭、日期軸、深色發光視覺、向量手繪越野車＋騎士、迷你地圖、計時器、即時股價/漲跌幅 HUD、氮氣加速、空中特技，以及主選單的一排預設股票。

## 2. 參考來源觀察（stonkrider.com）

從實際畫面確認 Stonk Rider 的特徵，作為本版借鏡：

- 深色背景 + 單一**發光線**（非蠟燭）；摩托車直接騎在線上。
- 左上：`TICKER · 期間`、大字分數 `pts`、`Air: grounded/airborne` 狀態。
- 上方中央：計時器、`NITRO` 指示。
- 右上：**迷你地圖**（整段線圖縮圖 + 目前位置點）。
- 右下：操作圖例（↑ gas、Shift/N nitro、← wheelie、→ nose dive、Space jump、R reset、M mute）。
- 摩托車：trials/越野風格，**紅衣騎士**、輻條輪。

**差異化決策**：Stonk Rider 只畫一條線；本版（台股版）改畫**真實紅綠蠟燭 K 線**做為背景，並在其上疊一條發光收盤線當賽道，兼顧「看得到真實 K 線」與「騎起來順」。

## 3. 已確認決策（本版）

| 項目 | 決策 |
|------|------|
| 視覺風格 | 深色背景 + 發光收盤線 + 後方真實紅綠蠟燭 K 線（台股紅漲綠跌） |
| 車輛外觀 | 向量手繪越野摩托車 + 紅衣騎士（Canvas，無外部圖檔） |
| 加強功能 | 迷你地圖、氮氣 Nitro、空中特技（翹孤輪/前傾）、計時 + 即時股價/漲跌幅 HUD（四項全選） |
| 預設股票 | 加權指數、0050、006208、0056、台積電(2330)、聯發科(2454)、長榮(2603) |
| 主選單 | 一排股票按鈕卡片，點擊直接開騎 |
| 資料 | 擴充為 OHLC（開/高/低/收）+ 日期；支援指數代號 |

## 4. 資料層

### 4.1 抓取工具
擴充 `tools/fetch-data.mjs`：
- 取得 `open/high/low/close` 四個序列（Yahoo `indicators.quote[0]` already 提供）。
- 過濾掉任一價為 `null` 的交易日（避免蠟燭破圖）。
- 支援兩類代號：
  - **個股 / ETF**：URL 用 `${ticker}.TW`（如 `2330.TW`、`0050.TW`）。
  - **指數**：傳入特殊參數時用 Yahoo 原生符號 `^TWII`（URL 編碼為 `%5ETWII`），檔名存為 `TWII.json`，`name` 顯示「加權指數」。
- 寫出 JSON 形狀：
  ```json
  { "ticker": "2330", "name": "台積電",
    "dates": ["2020-01-02", ...],
    "opens": [...], "highs": [...], "lows": [...], "closes": [...] }
  ```

### 4.2 內建檔案
- 7 檔：`TWII.json`(加權指數)、`0050.json`、`006208.json`、`0056.json`、`2330.json`、`2454.json`、`2603.json`。
- `index.json`：陣列，含 `{ ticker, name }`，順序即主選單顯示順序（加權指數置首）。

### 4.3 Provider
- `BundledProvider.list()` 回傳 `index.json`。
- `BundledProvider.load(ticker)` 讀 `js/data/bundled/${ticker}.json`，回傳含 OHLC 的物件。
- 向後相容：v1 的 `closes` 欄位保留，terrain 仍可用。

## 5. 地形與蠟燭對齊（關鍵）

`terrain.js` 的 `buildTerrain(stockData, opts)`：
- 維持 v1 行為：用 `closes` 做正規化 → 平滑 → Catmull-Rom 插值 → 限制斜率 → 產生 `points / segments / coins / totalWidth`（賽道線）。
- **新增**：若 `stockData` 含 OHLC，計算並回傳 `candles` 陣列，**使用與賽道線相同的 x（每日間距 `dxPerDay`）與 y（價格→世界座標）映射**，確保蠟燭與賽道線完全對齊。每根蠟燭：
  ```js
  { x, dayIndex, openY, highY, lowY, closeY, dir } // dir: 'up'(收>=開) | 'down'(收<開)
  ```
- 另外回傳價格↔座標的輔助資訊，供 HUD 由 `bike.x` 反查目前日期與股價：
  ```js
  { dayToX(i), xToDay(x), priceAt(dayIndex), dates }
  ```
- 純函式、可單元測試（蠟燭數量 = 交易日數、漲跌方向正確、x 對齊賽道點、y 落在範圍內）。

## 6. 視覺（render.js）

- **背景**：深色（取代 v1 天空藍）。
- **蠟燭**：在賽道線後方畫紅綠蠟燭（實體 = 開↔收的矩形、影線 = 高↔低的細線；紅漲綠跌）。相機外的蠟燭略過不畫（效能）。
- **發光賽道線**：用 `shadowBlur` + 亮色描出收盤平滑線。
- **向量越野車 + 騎士**：取代 v1 的矩形。包含：兩個輻條輪（隨輪子角度旋轉）、避震前叉、車架三角、座墊、把手、紅衣騎士（頭/身/手臂抓把手/腿）；整體隨車身角度旋轉。氮氣啟動時車尾畫噴焰。
- **迷你地圖**（右上固定位置，不受相機 translate 影響）：整段賽道線縮圖 + 目前位置點。
- **HUD**（既有 DOM HUD 擴充）：計時器、分數、目前日期、目前股價與相對首日漲跌幅、空中狀態、氮氣油量條。

## 7. 玩法擴充

### 7.1 氮氣 Nitro
- `input` 新增 `nitro`（鍵盤 `Shift` 或 `N`；手機新增一顆 Nitro 鈕）。
- `bike.applyInput(state)`：`nitro` 為真且油量 > 0 時，對車身施加額外前向推力。
- `game` 追蹤 `nitroFuel`（0–100）：使用中遞減，未使用時緩慢回充；油量為 0 時不可加速。

### 7.2 空中特技
- 沿用既有 `leanLeft`(←) / `leanRight`(→)，但語意明確化為空中姿態控制：← 翹孤輪（車頭上抬扭矩）、→ 前傾（車頭下壓扭矩）。
- `game` 偵測「在空中」（兩輪皆未接觸地面）累積空中時間；乾淨落地（落地當下車身角度接近水平）給予空中特技獎勵分。

### 7.3 計時與即時股價
- `game` 累積 `elapsedMs`（用 clamped step 累加，與物理同步）。
- HUD 由 `bike.x` → `terrain.xToDay` → 目前日期與 `terrain.priceAt`，顯示「日期 / 股價 / 漲跌幅（相對首日收盤）」。

## 8. 計分（scoring.js）

沿用 `computeScore({distance, finished, coins, crashes, airBonus}, weights)`，**新增 `airBonus`** 項（乾淨落地累積）。`weights` 新增 `airPoints`。維持純函式與既有測試，新增空中獎勵測試。

## 9. 主選單（index.html / main.js）

- 以一排**股票按鈕卡片**取代下拉選單（保留 7 檔）。每張卡片顯示股號 + 股名；點擊即 `startGame(ticker)`。
- 卡片以安全方式建立（`createElement` + `textContent`，延續 v1 的 XSS 修正原則）。

## 10. 操作

- **桌機**：↑ 油門、↓ 煞車、← 翹孤輪/平衡、→ 前傾/平衡、空白鍵 跳、`Shift`/`N` 氮氣、`R` 重置。
- **手機**：左下平衡（← →）、右下（油門/煞車/跳/氮氣）。RWD 自適應。

## 11. 測試策略

- `terrain.js`：新增蠟燭測試（數量、漲跌方向、x 對齊賽道、y 範圍）、`xToDay/priceAt` 反查正確。
- `scoring.js`：新增 `airBonus` 計分測試。
- `fetch-data.mjs`：純資料轉換邏輯若抽出可測；實際抓取為手動執行。
- 物理 / 渲染 / 迷你地圖 / 觸控 / HUD：手動瀏覽器驗收（含 XSS 安全性：惡意股名/暱稱以文字呈現）。

## 12. 範圍與非目標

**本版包含**：上述 1–11。

**非目標（不在本版）**：音效、每日挑戰、全域統計頁、ghost 重播、ApiProvider 實際串接、後端防弊。

## 13. 與 v1 的相容性

- 既有 18 個單元測試需維持通過（terrain/scoring 變更需保持向後相容或同步更新測試）。
- Supabase 排行榜、profanity 過濾、座標系慣例（Matter y = -worldY）不變。
