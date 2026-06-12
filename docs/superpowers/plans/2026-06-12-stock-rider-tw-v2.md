# 股票飆仔 v2 加強版 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline, same session — controller has the browser preview tools needed for visual verification). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把可玩的 v1 升級為含真實 K 線蠟燭、深色發光視覺、向量越野車＋騎士、迷你地圖、計時/股價 HUD、氮氣、空中特技，以及主選單一排預設股票。

**Architecture:** 純前端 Vanilla JS ES modules，無建置。純邏輯模組（terrain、scoring）走 TDD；視覺/物理/HUD 由 controller 在瀏覽器 preview 手動驗收。座標慣例維持 Matter y = -worldY。

**Tech Stack:** Matter.js 0.19、HTML5 Canvas、Supabase（不變）、Node 內建 test runner。

**執行方式：** Inline（executing-plans）。每個任務完成後跑 `node --test tests/*.test.js`，視覺任務在 preview（serverId 之後查 `preview_list`）驗收，並 commit。

---

### Task 1: 擴充資料抓取工具支援 OHLC 與指數代號

**Files:**
- Modify: `tools/fetch-data.mjs`

- [ ] **Step 1: 改寫 fetch-data.mjs**

支援 `--index` 旗標抓 `^TWII`；其餘用 `${ticker}.TW`。輸出 OHLC。

```js
// tools/fetch-data.mjs
// 用法: node tools/fetch-data.mjs 2330 台積電
//       node tools/fetch-data.mjs TWII 加權指數 --index
import { writeFileSync } from 'node:fs';

const ticker = process.argv[2];
const name = process.argv[3] || ticker;
const isIndex = process.argv.includes('--index');
if (!ticker) { console.error('用法: node tools/fetch-data.mjs <股號> <股名> [--index]'); process.exit(1); }

const symbol = isIndex ? '%5ETWII' : `${ticker}.TW`;
const period1 = Math.floor(new Date('2020-01-01').getTime() / 1000);
const period2 = Math.floor(Date.now() / 1000);
const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}` +
  `?period1=${period1}&period2=${period2}&interval=1d`;

const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
const json = await res.json();
const result = json.chart.result[0];
const q = result.indicators.quote[0];
const rows = result.timestamp
  .map((t, i) => ({ t, o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i] }))
  .filter((d) => d.o != null && d.h != null && d.l != null && d.c != null);

const r2 = (x) => Math.round(x * 100) / 100;
const out = {
  ticker, name,
  dates: rows.map((d) => new Date(d.t * 1000).toISOString().slice(0, 10)),
  opens: rows.map((d) => r2(d.o)),
  highs: rows.map((d) => r2(d.h)),
  lows: rows.map((d) => r2(d.l)),
  closes: rows.map((d) => r2(d.c)),
};
writeFileSync(`js/data/bundled/${ticker}.json`, JSON.stringify(out));
console.log(`已寫入 ${ticker}.json，共 ${out.closes.length} 個交易日`);
```

- [ ] **Step 2: 驗證可抓單檔**

Run: `node tools/fetch-data.mjs 2330 台積電`
Expected: 輸出「已寫入 2330.json，共 NNNN 個交易日」，且 `2330.json` 含 opens/highs/lows/closes。

- [ ] **Step 3: Commit**

```bash
git add tools/fetch-data.mjs
git commit -m "feat: fetch OHLC and support index ticker"
```

---

### Task 2: 重新抓取全部 7 檔資料 + index.json

**Files:**
- Create/Modify: `js/data/bundled/{TWII,0050,006208,0056,2330,2454,2603}.json`
- Modify: `js/data/bundled/index.json`

- [ ] **Step 1: 抓取全部**

```bash
node tools/fetch-data.mjs TWII 加權指數 --index
node tools/fetch-data.mjs 0050 元大台灣50
node tools/fetch-data.mjs 006208 富邦台50
node tools/fetch-data.mjs 0056 元大高股息
node tools/fetch-data.mjs 2330 台積電
node tools/fetch-data.mjs 2454 聯發科
node tools/fetch-data.mjs 2603 長榮
```

Expected: 7 個 JSON 皆寫入，各 NNNN 交易日。

- [ ] **Step 2: 更新 index.json（順序＝選單順序）**

```json
[
  { "ticker": "TWII", "name": "加權指數" },
  { "ticker": "0050", "name": "元大台灣50" },
  { "ticker": "006208", "name": "富邦台50" },
  { "ticker": "0056", "name": "元大高股息" },
  { "ticker": "2330", "name": "台積電" },
  { "ticker": "2454", "name": "聯發科" },
  { "ticker": "2603", "name": "長榮" }
]
```

- [ ] **Step 3: Commit**

```bash
git add js/data/bundled/
git commit -m "feat: bundle 7 stocks with OHLC (index, ETFs, large caps)"
```

---

### Task 3: terrain.js 輸出蠟燭與 day/price 反查（TDD）

**Files:**
- Modify: `js/terrain.js`
- Test: `tests/terrain.test.js`

- [ ] **Step 1: 寫失敗測試**

在 `tests/terrain.test.js` 追加：給含 OHLC 的 stockData，`buildTerrain` 回傳 `candles`（長度 = 交易日數）、每根 `dir` 正確（收>=開為 up）、`candle.x` 等於對應 `dayToX(i)`、`highY >= closeY/openY >= lowY`；`xToDay(dayToX(i)) === i`；`priceAt(i) === closes[i]`。

```js
test('蠟燭數量、方向、對齊與反查', () => {
  const data = {
    closes: [10, 12, 11, 13],
    opens:  [9, 11, 12, 11],
    highs:  [11, 13, 12.5, 13.5],
    lows:   [8.5, 10.5, 10.5, 10.5],
    dates:  ['2020-01-01','2020-01-02','2020-01-03','2020-01-06'],
  };
  const t = buildTerrain(data, TERRAIN);
  assert.equal(t.candles.length, 4);
  assert.equal(t.candles[0].dir, 'up');   // 10>=9
  assert.equal(t.candles[2].dir, 'down'); // 11<12
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.abs(t.candles[i].x - t.dayToX(i)) < 1e-6);
    assert.ok(t.candles[i].highY >= t.candles[i].lowY);
    assert.equal(t.xToDay(t.dayToX(i)), i);
    assert.equal(t.priceAt(i), data.closes[i]);
  }
});
```

- [ ] **Step 2: 跑測試確認失敗**

Run: `node --test tests/terrain.test.js`
Expected: FAIL（`candles`/`dayToX`/`xToDay`/`priceAt` undefined）。

- [ ] **Step 3: 實作**

`buildTerrain` 接受 `stockData`（物件，含 `closes` 及選配 OHLC）。維持既有以 `closes` 產生賽道線的邏輯。新增：以同一個 `dxPerDay`（`opts.dxPerDay`）做 `dayToX(i) = i * dxPerDay`，價格→y 用既有正規化函式 `priceToY`。輸出：

```js
const dayToX = (i) => i * opts.dxPerDay;
const xToDay = (x) => Math.max(0, Math.min(closes.length - 1, Math.round(x / opts.dxPerDay)));
const priceAt = (i) => closes[Math.max(0, Math.min(closes.length - 1, i))];
const hasOHLC = data.opens && data.highs && data.lows;
const candles = hasOHLC ? closes.map((c, i) => ({
  x: dayToX(i), dayIndex: i,
  openY: priceToY(data.opens[i]), highY: priceToY(data.highs[i]),
  lowY: priceToY(data.lows[i]), closeY: priceToY(c),
  dir: c >= data.opens[i] ? 'up' : 'down',
})) : [];
return { points, segments, coins, totalWidth, candles, dayToX, xToDay, priceAt, dates: data.dates || [] };
```

注意：若呼叫端原本傳 `stockData.closes`（陣列），需同步改為傳整個 `stockData`。

- [ ] **Step 4: 跑測試確認通過**

Run: `node --test tests/terrain.test.js`
Expected: PASS（含既有 6 測試）。

- [ ] **Step 5: 更新 game.js 呼叫端**

`js/game.js` 中 `buildTerrain(stockData.closes, TERRAIN)` 改為 `buildTerrain(stockData, TERRAIN)`。

- [ ] **Step 6: 全測試 + Commit**

```bash
node --test tests/*.test.js
git add js/terrain.js js/game.js tests/terrain.test.js
git commit -m "feat: terrain exposes candles + day/price lookup, aligned to track"
```

---

### Task 4: scoring.js 新增空中特技獎勵（TDD）

**Files:**
- Modify: `js/scoring.js`
- Modify: `js/config.js`
- Test: `tests/scoring.test.js`

- [ ] **Step 1: 寫失敗測試**

```js
test('空中特技獎勵計入分數', () => {
  const w = { finishBonus: 1000, coinPoints: 50, crashPenalty: 200, airPoints: 5 };
  const base = computeScore({ distance: 100, finished: false, coins: 0, crashes: 0, airBonus: 0 }, w);
  const withAir = computeScore({ distance: 100, finished: false, coins: 0, crashes: 0, airBonus: 10 }, w);
  assert.equal(withAir - base, 50); // 10 * airPoints
});
```

- [ ] **Step 2: 跑測試確認失敗**

Run: `node --test tests/scoring.test.js`
Expected: FAIL（airBonus 未計入）。

- [ ] **Step 3: 實作**

`js/scoring.js` 加入 `airBonus`：
```js
export function computeScore({ distance, finished, coins, crashes, airBonus = 0 }, w) {
  const score = distance
    + (finished ? w.finishBonus : 0)
    + coins * w.coinPoints
    + airBonus * (w.airPoints || 0)
    - crashes * w.crashPenalty;
  return Math.max(0, Math.round(score));
}
```
`js/config.js` 的 `SCORING` 加 `airPoints: 5`。

- [ ] **Step 4: 跑測試確認通過 + Commit**

Run: `node --test tests/*.test.js`  Expected: PASS（全部）。
```bash
git add js/scoring.js js/config.js tests/scoring.test.js
git commit -m "feat: add air-trick bonus to scoring"
```

---

### Task 5: render.js — 深色主題 + 蠟燭 + 發光賽道線

**Files:**
- Modify: `js/render.js`
- Modify: `js/config.js`（COLORS：sky 改深色、新增 glow、candleUp/candleDown、wick）

- [ ] **Step 1: 深色背景 + 蠟燭 + 發光線**

`draw(game)` 內，在地形分段之前/之後：
- 背景填深色（如 `#0d1117`）。
- 畫 `game.terrain.candles`：只畫相機可視範圍（`x` 介於 `camX-20` 與 `camX+W+20`）。實體矩形 `min(openY,closeY)..max(openY,closeY)`（記得畫面 y = -worldY）、影線 `highY..lowY`；up 紅、down 綠。蠟燭寬度 `dxPerDay*0.6`。
- 賽道線：沿用 segments，但加 `ctx.shadowBlur`/`shadowColor` 做發光，線色用亮青或沿用紅綠。畫完線後 `ctx.shadowBlur = 0`。

- [ ] **Step 2: 瀏覽器驗收**

`preview_list` 取得 stockrider serverId → 開 http://localhost:8766 → 選一檔 → 確認：深色背景、後方紅綠蠟燭、發光賽道線、車仍正常騎在線上。`preview_screenshot` 比對。

- [ ] **Step 3: Commit**

```bash
git add js/render.js js/config.js
git commit -m "feat: dark theme, candlestick chart, glowing track line"
```

---

### Task 6: render.js — 向量越野摩托車 + 騎士

**Files:**
- Modify: `js/render.js`（`drawBike`）

- [ ] **Step 1: 重畫 drawBike**

取代矩形。畫：兩個輻條輪（外胎環 + 內圈 + 數條輻條，隨 `wheel.angle` 旋轉）、避震前叉（前輪到車身的斜線雙管）、車架三角 + 座墊、把手、紅衣騎士（頭圓、軀幹、雙臂連到把手、雙腿屈膝）。整體相對 `bike.body.position` 並 `rotate(bike.body.angle)`。氮氣啟動（`game.nitroActive`）時於車尾畫橘黃噴焰三角。

- [ ] **Step 2: 瀏覽器驗收**

確認車看起來像越野摩托車＋騎士、隨地形傾斜旋轉合理、輪子轉動。`preview_screenshot`。

- [ ] **Step 3: Commit**

```bash
git add js/render.js
git commit -m "feat: vector motocross bike with rider"
```

---

### Task 7: render.js — 右上迷你地圖

**Files:**
- Modify: `js/render.js`

- [ ] **Step 1: 畫迷你地圖**

在 `ctx.restore()` 之後（螢幕固定座標，不受相機影響）畫一塊右上角面板：半透明底；把 `terrain.points`（或 candles 的 closeY）整段壓縮到面板寬高內畫成折線；用紅點標出目前 `bike.x / totalWidth` 對應位置。

- [ ] **Step 2: 瀏覽器驗收**

確認右上出現整段縮圖且位置點隨前進移動。`preview_screenshot`。

- [ ] **Step 3: Commit**

```bash
git add js/render.js
git commit -m "feat: minimap with position indicator"
```

---

### Task 8: 氮氣 — input.js + bike.js

**Files:**
- Modify: `js/input.js`
- Modify: `js/bike.js`

- [ ] **Step 1: input 加 nitro**

`createInput()` 回傳物件加 `nitro: false`。鍵盤：`Shift`(ShiftLeft/ShiftRight) 或 `KeyN` → nitro。觸控 `data-act="nitro"` → nitro。

- [ ] **Step 2: bike 套用 nitro 推力**

`applyInput(state)`：原本油門邏輯不變；若 `state.nitro && state.nitroAvailable !== false` 則施加額外前向力（沿車身朝前的向量，較大係數）。注意 nitro 油量由 game 控制：bike 只看 `state.nitro`，game 在油量為 0 時把 `state.nitro` 視為無效（見 Task 9）。

- [ ] **Step 3: 瀏覽器驗收（與 Task 9 合併驗收）**

- [ ] **Step 4: Commit**

```bash
git add js/input.js js/bike.js
git commit -m "feat: nitro input + bike boost force"
```

---

### Task 9: game.js — 氮氣油量、空中時間、計時、股價反查

**Files:**
- Modify: `js/game.js`

- [ ] **Step 1: 狀態欄位**

`start()` 重置：`this.nitroFuel = 100; this.elapsedMs = 0; this.airBonus = 0; this.airMs = 0; this.nitroActive = false;`

- [ ] **Step 2: update 邏輯**

在現有 clamped `step` 基礎上：
- `this.elapsedMs += step;`
- 氮氣：`const wantNitro = input.nitro && this.nitroFuel > 0; this.nitroActive = wantNitro; if (wantNitro) { this.nitroFuel = Math.max(0, this.nitroFuel - step * 0.05); } else { this.nitroFuel = Math.min(100, this.nitroFuel + step * 0.02); }` 並把實際可用旗標傳給 bike（例如 `input.nitro = wantNitro` 後再 `applyInput`，或在 applyInput 前覆寫）。
- 空中偵測：用 `this.bike.rearWheel`/`frontWheel` 是否接觸 ground 判斷（沿用 collision 或以 y 與地形距離近似）。在空中時 `this.airMs += step`；落地當下若車身角度接近水平（`a < 0.4` 或接近 2π）則 `this.airBonus += Math.round(this.airMs / 100); this.airMs = 0;`，否則 `this.airMs = 0`。
- `result()` 帶入 `airBonus: this.airBonus`。

- [ ] **Step 3: 對外查詢方法**

```js
currentInfo() {
  const i = this.terrain.xToDay(this.bike.position.x);
  const price = this.terrain.priceAt(i);
  const first = this.terrain.priceAt(0);
  const pct = first ? ((price - first) / first) * 100 : 0;
  return { date: this.terrain.dates[i] || '', price, pct, airborne: this.airMs > 0 };
}
```

- [ ] **Step 4: 瀏覽器驗收**

氮氣加速有感、油量會耗盡與回充；跳起後落地乾淨有加分。`preview_eval` 檢查 `game.nitroFuel`、`game.airBonus`、`game.currentInfo()`。

- [ ] **Step 5: Commit**

```bash
git add js/game.js
git commit -m "feat: nitro fuel, air-time bonus, timer, price lookup"
```

---

### Task 10: HUD 擴充 — 計時/股價/漲跌幅/空中/氮氣條

**Files:**
- Modify: `index.html`（HUD 區塊新增元素）
- Modify: `css/style.css`（氮氣條樣式、HUD 版面）
- Modify: `js/main.js`（loop 內更新）

- [ ] **Step 1: index.html HUD 元素**

HUD 內新增：`#hudTime`、`#hudPrice`、`#hudPct`、`#hudAir`，以及氮氣條容器 `#nitroBar`（內含 `#nitroFill`）。

- [ ] **Step 2: css 樣式**

`#nitroBar` 外框 + `#nitroFill` 寬度依百分比；`.up`/`.down` 文字色（紅/綠）。

- [ ] **Step 3: main.js loop 更新**

`loop(t)` 內：
```js
el('hudTime').textContent = `時間 ${(game.elapsedMs/1000).toFixed(1)}s`;
const info = game.currentInfo();
el('hudPrice').textContent = `${info.date} ${info.price}`;
const pctEl = el('hudPct');
pctEl.textContent = `${info.pct >= 0 ? '+' : ''}${info.pct.toFixed(1)}%`;
pctEl.className = info.pct >= 0 ? 'up' : 'down';
el('hudAir').textContent = info.airborne ? '空中' : '';
el('nitroFill').style.width = `${game.nitroFuel}%`;
```

- [ ] **Step 4: 瀏覽器驗收 + XSS 確認**

HUD 數值即時更新；日期/股價以 textContent 呈現（安全）。`preview_screenshot`。

- [ ] **Step 5: Commit**

```bash
git add index.html css/style.css js/main.js
git commit -m "feat: HUD timer, live price/percent, air status, nitro bar"
```

---

### Task 11: 主選單股票按鈕卡片

**Files:**
- Modify: `index.html`（選單區塊：以容器取代/輔助下拉）
- Modify: `css/style.css`（卡片樣式）
- Modify: `js/main.js`（`initMenu` 改建卡片、點擊開騎）

- [ ] **Step 1: index.html 容器**

選單新增 `#stockCards` 容器（保留 `#stockSelect` 亦可隱藏，或移除並改用卡片）。

- [ ] **Step 2: css 卡片樣式**

`.stock-card` 紅綠券商風、可點擊、hover 效果；RWD 自動換行（grid/flex-wrap）。

- [ ] **Step 3: main.js 安全建卡**

`initMenu()` 用 `createElement` 建每張卡（股號 + 股名，textContent），`addEventListener('click', () => startGame(s.ticker))`。

- [ ] **Step 4: 瀏覽器驗收**

選單顯示 7 張卡片、點擊任一直接開騎；股名以文字呈現（安全）。`preview_screenshot`。

- [ ] **Step 5: Commit**

```bash
git add index.html css/style.css js/main.js
git commit -m "feat: main menu stock cards"
```

---

### Task 12: 手機觸控新增氮氣鈕與特技對應

**Files:**
- Modify: `index.html`（觸控區新增 nitro 鈕）
- Modify: `css/style.css`（必要時）

- [ ] **Step 1: 新增 nitro 觸控鈕**

`#touch` 右側群組新增 `<button data-act="nitro">氮</button>`；input.js 既有 `data-act` 綁定即會生效（Task 8）。

- [ ] **Step 2: 瀏覽器驗收（縮窄視窗）**

`preview_resize` 縮到 <900px → 觸控鈕出現含氮氣鈕；點氮氣會加速。

- [ ] **Step 3: Commit**

```bash
git add index.html css/style.css
git commit -m "feat: mobile nitro button"
```

---

### Task 13: 全測試、完整手動驗收、最終審查

**Files:**
- 視審查結果而定

- [ ] **Step 1: 全單元測試**

Run: `node --test tests/*.test.js`
Expected: 全 PASS（含新增蠟燭、airBonus 測試）。

- [ ] **Step 2: 完整手動驗收清單**

- 7 檔（含加權指數）皆可選且可正常開騎。
- 深色背景 + 紅綠蠟燭 + 發光賽道線 + 向量越野車＋騎士。
- 迷你地圖位置點隨前進移動。
- HUD：計時、日期、股價、漲跌幅（紅綠）、空中狀態、氮氣條。
- 氮氣加速有感、油量耗盡/回充；跳躍落地乾淨加分。
- 觸控（縮窄視窗）含氮氣鈕。
- 完賽進排行榜 → 暱稱輸入 → XSS 安全（惡意暱稱以文字呈現）。

- [ ] **Step 3: 最終 code review**

對整段變更做安全/品質審查（XSS、效能：蠟燭/迷你地圖只畫可視範圍、無未用死碼）。修正後再驗收。

- [ ] **Step 4: 收尾**

使用 superpowers:finishing-a-development-branch 呈現選項。
