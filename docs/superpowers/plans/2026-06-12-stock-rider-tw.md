# 股票飆仔 Stock Rider TW Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 一個純前端網頁遊戲，把台股自 2020 起的日 K 線變成越野賽道，玩家騎摩托車跑完並挑戰每檔股票的 Supabase 雲端排行榜。

**Architecture:** 純前端 Vanilla JS（ES modules，無建置步驟），物理用 Matter.js（CDN），渲染用 HTML5 Canvas。純邏輯模組（地形數學、計分、不雅字過濾、排行榜判定）與副作用模組（物理、渲染、輸入、Supabase）分離，前者用 `node --test` 做 TDD，後者手動遊玩驗證。資料層與排行榜層皆採 adapter 模式：內建 JSON + 預留台股 API；Supabase 共享排行榜。

**Tech Stack:** HTML5 Canvas、Matter.js（CDN）、@supabase/supabase-js（CDN）、ES Modules、Node 內建 test runner（`node --test`，僅測純邏輯，零 npm 依賴）。

---

## File Structure

```
index.html                      入口、Canvas、CDN、UI 容器
css/style.css                   版面、HUD、彈窗、手機觸控按鈕、RWD
js/main.js                      啟動 + 狀態機（選股→遊玩→結算）+ UI 綁定
js/config.js                    全域常數（Supabase keys、地形參數、計分權重）
js/data/provider.js             DataProvider 介面 + BundledProvider + ApiProvider 骨架
js/data/bundled/2330.json       台積電 自2020 日收盤
js/data/bundled/2454.json       聯發科
js/data/bundled/2603.json       長榮
js/data/bundled/index.json      內建股票清單（股號→股名、檔名）
js/terrain.js                   純邏輯：prices → 正規化 → 平滑 → 頂點/斜率/顏色/金幣
js/scoring.js                   純邏輯：計分公式
js/profanity.js                 純邏輯：中英不雅字過濾
js/leaderboard-core.js          純邏輯：前三名判定
js/leaderboard.js               Leaderboard 介面 + SupabaseLeaderboard（副作用）
js/input.js                     鍵盤 + 觸控 → 抽象輸入狀態
js/bike.js                      Matter 摩托車（雙輪+車身+約束）
js/game.js                      GameLoop、地形剛體、相機、碰撞、金幣、翻車、計分整合
js/render.js                    Canvas 繪製：地形(紅綠)、車、金幣、HUD、特效
tools/fetch-data.mjs            產生內建 JSON 的 node 腳本（自 Yahoo 抓 .TW 日線）
tests/profanity.test.js
tests/terrain.test.js
tests/scoring.test.js
tests/leaderboard-core.test.js
docs/SUPABASE_SETUP.md          建立 scores 表與 RLS 的步驟
```

每個檔案單一職責；純邏輯模組不依賴 DOM / Matter / 網路，可獨立測試。

---

## Task 1: 專案骨架與本機伺服器

**Files:**
- Create: `index.html`
- Create: `css/style.css`
- Create: `js/config.js`
- Create: `.gitignore`

- [ ] **Step 1: 建立 `.gitignore`**

```
.DS_Store
node_modules/
*.log
```

- [ ] **Step 2: 建立 `js/config.js`（先放預設值，Supabase 之後填）**

```js
// js/config.js
export const SUPABASE_URL = ''; // Task 12 填入
export const SUPABASE_ANON_KEY = ''; // Task 12 填入

export const TERRAIN = {
  dxPerDay: 14,        // 每個交易日的水平像素
  worldHeight: 520,    // 價格正規化後的高度範圍（像素）
  baseY: 80,           // 地形底部留白
  smoothWindow: 5,     // 移動平均視窗
  subdivisions: 6,     // 相鄰兩日之間插值點數（越大越平滑）
  maxSlope: 1.6,       // 限制相鄰頂點最大 |dy/dx|，避免太陡卡車
};

export const SCORING = {
  finishBonus: 1000,
  coinPoints: 50,
  crashPenalty: 200,
};

export const COLORS = {
  up: '#e23b3b',       // 台股紅漲
  down: '#1f9d55',     // 台股綠跌
  sky: '#0d1117',
  bike: '#f4c542',
  coin: '#ffd54f',
  hud: '#e6edf3',
};
```

- [ ] **Step 3: 建立 `index.html`**

```html
<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <title>股票飆仔 Stock Rider TW</title>
  <link rel="stylesheet" href="css/style.css" />
  <script src="https://cdn.jsdelivr.net/npm/matter-js@0.19.0/build/matter.min.js"></script>
</head>
<body>
  <canvas id="game"></canvas>

  <!-- 選股畫面 -->
  <div id="menu" class="overlay">
    <h1>股票飆仔</h1>
    <p>把台股線圖騎起來</p>
    <select id="stockSelect"></select>
    <button id="startBtn">開始飆車</button>
  </div>

  <!-- HUD -->
  <div id="hud" class="hidden">
    <span id="hudStock"></span>
    <span id="hudDistance">距離 0</span>
    <span id="hudCoins">金幣 0</span>
    <span id="hudScore">分數 0</span>
  </div>

  <!-- 手機觸控 -->
  <div id="touch" class="hidden">
    <div class="touch-left">
      <button data-act="leanLeft">◀</button>
      <button data-act="leanRight">▶</button>
    </div>
    <div class="touch-right">
      <button data-act="brake">煞</button>
      <button data-act="jump">跳</button>
      <button data-act="throttle">油</button>
    </div>
  </div>

  <!-- 結算 -->
  <div id="result" class="overlay hidden">
    <h2 id="resultTitle"></h2>
    <p id="resultScore"></p>
    <div id="nicknameBox" class="hidden">
      <p>恭喜進入前三名！輸入暱稱：</p>
      <input id="nicknameInput" maxlength="12" placeholder="暱稱" />
      <p id="nicknameError" class="error hidden"></p>
      <button id="submitScoreBtn">送出</button>
    </div>
    <h3>排行榜</h3>
    <ol id="leaderboardList"></ol>
    <button id="retryBtn">再來一次</button>
    <button id="menuBtn">換股票</button>
  </div>

  <script type="module" src="js/main.js"></script>
</body>
</html>
```

- [ ] **Step 4: 建立 `css/style.css`**

```css
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 100%; height: 100%; overflow: hidden; background: #0d1117;
  font-family: -apple-system, "PingFang TC", "Microsoft JhengHei", sans-serif; color: #e6edf3; }
#game { display: block; width: 100vw; height: 100vh; }
.hidden { display: none !important; }

.overlay { position: fixed; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 14px;
  background: rgba(13,17,23,0.92); text-align: center; padding: 20px; }
.overlay h1 { font-size: 40px; color: #e23b3b; }
.overlay button, .overlay select, .overlay input {
  font-size: 18px; padding: 10px 18px; border-radius: 10px; border: none; }
.overlay button { background: #e23b3b; color: #fff; cursor: pointer; }
.overlay select, .overlay input { background: #161b22; color: #e6edf3; border: 1px solid #30363d; }
.error { color: #ff7b72; font-size: 14px; }

#hud { position: fixed; top: 10px; left: 10px; display: flex; gap: 16px;
  font-size: 16px; background: rgba(0,0,0,0.4); padding: 8px 14px; border-radius: 8px; }

#touch { position: fixed; inset: auto 0 0 0; bottom: 20px; display: flex;
  justify-content: space-between; padding: 0 24px; pointer-events: none; }
#touch .touch-left, #touch .touch-right { display: flex; gap: 14px; pointer-events: auto; }
#touch button { width: 64px; height: 64px; border-radius: 50%; border: none;
  font-size: 22px; background: rgba(226,59,59,0.85); color: #fff; user-select: none; }

#leaderboardList { text-align: left; max-width: 320px; }
#leaderboardList li { padding: 4px 0; display: flex; justify-content: space-between; }

@media (min-width: 900px) { #touch { display: none !important; } }
```

- [ ] **Step 5: 驗證可開啟**

Run: `python3 -m http.server 8000`
開瀏覽器 `http://localhost:8000`，預期：看到「股票飆仔」選單（下拉與排行榜尚空，主控台會因 main.js 還沒建立而報錯，下一個 Task 處理）。

- [ ] **Step 6: Commit**

```bash
git add index.html css/style.css js/config.js .gitignore
git commit -m "feat: 專案骨架、HTML/CSS 版面與設定檔"
```

---

## Task 2: 不雅字過濾 `profanity.js`（TDD）

**Files:**
- Create: `js/profanity.js`
- Test: `tests/profanity.test.js`

- [ ] **Step 1: 寫失敗測試 `tests/profanity.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert';
import { isClean, sanitize } from '../js/profanity.js';

test('正常暱稱放行', () => {
  assert.strictEqual(isClean('飆股小王子'), true);
  assert.strictEqual(isClean('SpeedKing'), true);
});

test('中文不雅字擋下', () => {
  assert.strictEqual(isClean('幹你娘'), false);
  assert.strictEqual(isClean('智障玩家'), false);
});

test('英文不雅字擋下（大小寫不敏感）', () => {
  assert.strictEqual(isClean('FUCKyou'), false);
  assert.strictEqual(isClean('a_shit_name'), false);
});

test('空字串視為不合法', () => {
  assert.strictEqual(isClean(''), false);
  assert.strictEqual(isClean('   '), false);
});

test('sanitize 去頭尾空白並截斷 12 字', () => {
  assert.strictEqual(sanitize('  abc  '), 'abc');
  assert.strictEqual(sanitize('一二三四五六七八九十一二三'), '一二三四五六七八九十一二');
});
```

- [ ] **Step 2: 執行確認失敗**

Run: `node --test tests/profanity.test.js`
Expected: FAIL（`Cannot find module ... js/profanity.js`）

- [ ] **Step 3: 實作 `js/profanity.js`**

```js
// js/profanity.js — 純邏輯，無副作用
const BLACKLIST = [
  // 中文
  '幹','幹你','幹妳','靠北','靠杯','他媽','她媽','你媽','妳媽','婊','賤','機掰','雞掰',
  '操你','操妳','去死','智障','白痴','白癡','低能','垃圾','廢物','滾蛋','王八','婊子','賤人',
  // 英文
  'fuck','shit','bitch','asshole','dick','cunt','bastard','slut','whore','nigger','faggot','retard',
];

export function sanitize(nickname) {
  return (nickname ?? '').trim().slice(0, 12);
}

export function isClean(nickname) {
  const name = sanitize(nickname);
  if (name.length === 0) return false;
  const lower = name.toLowerCase();
  return !BLACKLIST.some((w) => lower.includes(w));
}
```

- [ ] **Step 4: 執行確認通過**

Run: `node --test tests/profanity.test.js`
Expected: PASS（5 tests）

- [ ] **Step 5: Commit**

```bash
git add js/profanity.js tests/profanity.test.js
git commit -m "feat: 中英文不雅字暱稱過濾（TDD）"
```

---

## Task 3: 地形數學 `terrain.js`（TDD）

**Files:**
- Create: `js/terrain.js`
- Test: `tests/terrain.test.js`

職責：把價格序列轉成可騎賽道。輸出 `{ points, segments, coins, totalWidth }`，全部用「世界座標」（x 向右遞增、y 越大越高）。不接觸 Matter / Canvas。

- [ ] **Step 1: 寫失敗測試 `tests/terrain.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert';
import { buildTerrain } from '../js/terrain.js';

const opts = { dxPerDay: 10, worldHeight: 100, baseY: 0, smoothWindow: 3, subdivisions: 4, maxSlope: 5 };

test('x 嚴格遞增', () => {
  const { points } = buildTerrain([10, 12, 8, 15, 9, 20], opts);
  for (let i = 1; i < points.length; i++) {
    assert.ok(points[i].x > points[i - 1].x, `x 應遞增 @${i}`);
  }
});

test('y 落在 [baseY, baseY+worldHeight] 範圍內', () => {
  const { points } = buildTerrain([10, 50, 30, 90, 5, 60], opts);
  for (const p of points) {
    assert.ok(p.y >= opts.baseY - 1e-6 && p.y <= opts.baseY + opts.worldHeight + 1e-6);
  }
});

test('最大斜率受 maxSlope 限制', () => {
  const tight = { ...opts, maxSlope: 0.5 };
  const { points } = buildTerrain([0, 1000, 0, 1000], tight);
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = Math.abs(points[i].y - points[i - 1].y);
    assert.ok(dy / dx <= tight.maxSlope + 1e-6, `斜率超標 @${i}`);
  }
});

test('上漲段標紅、下跌段標綠', () => {
  const { segments } = buildTerrain([10, 20, 10], { ...opts, smoothWindow: 1, subdivisions: 1 });
  const ups = segments.filter((s) => s.dir === 'up');
  const downs = segments.filter((s) => s.dir === 'down');
  assert.ok(ups.length > 0 && downs.length > 0);
});

test('金幣放在局部高點且不超過點數', () => {
  const { coins, points } = buildTerrain([10, 30, 10, 40, 10], opts);
  assert.ok(coins.length >= 1);
  assert.ok(coins.length < points.length);
});

test('單一價格不崩潰（平坦地形）', () => {
  const { points } = buildTerrain([42, 42, 42, 42], opts);
  assert.ok(points.length > 0);
  for (const p of points) assert.ok(Number.isFinite(p.y));
});
```

- [ ] **Step 2: 執行確認失敗**

Run: `node --test tests/terrain.test.js`
Expected: FAIL（找不到模組）

- [ ] **Step 3: 實作 `js/terrain.js`**

```js
// js/terrain.js — 純邏輯：價格序列 → 可騎賽道頂點
// 世界座標：x 向右遞增，y 越大代表地勢越高。

function movingAverage(values, window) {
  if (window <= 1) return values.slice();
  const half = Math.floor(window / 2);
  return values.map((_, i) => {
    let sum = 0, n = 0;
    for (let k = i - half; k <= i + half; k++) {
      if (k >= 0 && k < values.length) { sum += values[k]; n++; }
    }
    return sum / n;
  });
}

// Catmull-Rom：在 p1,p2 之間插值，p0/p3 為前後控制點
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

export function buildTerrain(prices, opts) {
  const { dxPerDay, worldHeight, baseY, smoothWindow, subdivisions, maxSlope } = opts;

  // 1. 正規化價格到 [baseY, baseY+worldHeight]
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1; // 防除以 0（平坦）
  const normY = prices.map((p) => baseY + ((p - min) / range) * worldHeight);

  // 2. 移動平均平滑
  const smoothY = movingAverage(normY, smoothWindow);

  // 3. Catmull-Rom 細分，讓頂點圓滑、不卡尖角
  const dense = [];
  for (let i = 0; i < smoothY.length - 1; i++) {
    const y0 = smoothY[Math.max(0, i - 1)];
    const y1 = smoothY[i];
    const y2 = smoothY[i + 1];
    const y3 = smoothY[Math.min(smoothY.length - 1, i + 2)];
    const steps = Math.max(1, subdivisions);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const x = (i + t) * dxPerDay;
      const y = catmullRom(y0, y1, y2, y3, t);
      dense.push({ x, y });
    }
  }
  dense.push({ x: (smoothY.length - 1) * dxPerDay, y: smoothY[smoothY.length - 1] });

  // 4. 斜率限制：超過 maxSlope 就把該點 y 拉回界限，並夾在範圍內
  const points = [dense[0]];
  for (let i = 1; i < dense.length; i++) {
    const prev = points[i - 1];
    const dx = dense[i].x - prev.x;
    let y = dense[i].y;
    const maxDy = maxSlope * dx;
    if (y - prev.y > maxDy) y = prev.y + maxDy;
    else if (prev.y - y > maxDy) y = prev.y - maxDy;
    y = Math.max(baseY, Math.min(baseY + worldHeight, y));
    points.push({ x: dense[i].x, y });
  }

  // 5. 分段顏色（依斜率方向）
  const segments = [];
  for (let i = 1; i < points.length; i++) {
    const dy = points[i].y - points[i - 1].y;
    const dir = dy > 0.01 ? 'up' : dy < -0.01 ? 'down' : 'flat';
    segments.push({ x1: points[i - 1].x, y1: points[i - 1].y, x2: points[i].x, y2: points[i].y, dir });
  }

  // 6. 金幣：局部高點（前後皆較低）
  const coins = [];
  for (let i = 2; i < points.length - 2; i++) {
    if (points[i].y > points[i - 2].y && points[i].y > points[i + 2].y) {
      coins.push({ x: points[i].x, y: points[i].y + 30 });
      i += 3; // 避免相鄰金幣太密
    }
  }

  return { points, segments, coins, totalWidth: points[points.length - 1].x };
}
```

- [ ] **Step 4: 執行確認通過**

Run: `node --test tests/terrain.test.js`
Expected: PASS（6 tests）

- [ ] **Step 5: Commit**

```bash
git add js/terrain.js tests/terrain.test.js
git commit -m "feat: 地形數學（正規化+平滑+斜率限制+金幣，TDD）"
```

---

## Task 4: 計分 `scoring.js`（TDD）

**Files:**
- Create: `js/scoring.js`
- Test: `tests/scoring.test.js`

- [ ] **Step 1: 寫失敗測試 `tests/scoring.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert';
import { computeScore } from '../js/scoring.js';

const W = { finishBonus: 1000, coinPoints: 50, crashPenalty: 200 };

test('基本距離分數', () => {
  assert.strictEqual(computeScore({ distance: 1234, finished: false, coins: 0, crashes: 0 }, W), 1234);
});

test('完賽加成 + 金幣', () => {
  assert.strictEqual(computeScore({ distance: 500, finished: true, coins: 3, crashes: 0 }, W), 500 + 1000 + 150);
});

test('翻車扣分', () => {
  assert.strictEqual(computeScore({ distance: 800, finished: false, coins: 0, crashes: 2 }, W), 400);
});

test('分數不為負', () => {
  assert.strictEqual(computeScore({ distance: 100, finished: false, coins: 0, crashes: 10 }, W), 0);
});
```

- [ ] **Step 2: 執行確認失敗**

Run: `node --test tests/scoring.test.js`
Expected: FAIL（找不到模組）

- [ ] **Step 3: 實作 `js/scoring.js`**

```js
// js/scoring.js — 純邏輯
export function computeScore({ distance, finished, coins, crashes }, weights) {
  const base = Math.round(distance);
  const finishBonus = finished ? weights.finishBonus : 0;
  const coinPoints = coins * weights.coinPoints;
  const crashPenalty = crashes * weights.crashPenalty;
  return Math.max(0, base + finishBonus + coinPoints - crashPenalty);
}
```

- [ ] **Step 4: 執行確認通過**

Run: `node --test tests/scoring.test.js`
Expected: PASS（4 tests）

- [ ] **Step 5: Commit**

```bash
git add js/scoring.js tests/scoring.test.js
git commit -m "feat: 計分公式（TDD）"
```

---

## Task 5: 排行榜判定 `leaderboard-core.js`（TDD）

**Files:**
- Create: `js/leaderboard-core.js`
- Test: `tests/leaderboard-core.test.js`

- [ ] **Step 1: 寫失敗測試 `tests/leaderboard-core.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert';
import { qualifiesTop3, insertEntry } from '../js/leaderboard-core.js';

test('排行榜不滿 3 筆一律可進榜', () => {
  assert.strictEqual(qualifiesTop3(10, []), true);
  assert.strictEqual(qualifiesTop3(10, [{ score: 100 }, { score: 50 }]), true);
});

test('分數高於第三名才進前三', () => {
  const top = [{ score: 300 }, { score: 200 }, { score: 100 }];
  assert.strictEqual(qualifiesTop3(150, top), true);
  assert.strictEqual(qualifiesTop3(100, top), false);
  assert.strictEqual(qualifiesTop3(99, top), false);
});

test('insertEntry 依分數插入並維持降冪', () => {
  const top = [{ score: 300 }, { score: 100 }];
  const out = insertEntry({ score: 200, nickname: 'a' }, top);
  assert.deepStrictEqual(out.map((e) => e.score), [300, 200, 100]);
});
```

- [ ] **Step 2: 執行確認失敗**

Run: `node --test tests/leaderboard-core.test.js`
Expected: FAIL（找不到模組）

- [ ] **Step 3: 實作 `js/leaderboard-core.js`**

```js
// js/leaderboard-core.js — 純邏輯，topScores 須為降冪排序
export function qualifiesTop3(score, topScores) {
  if (topScores.length < 3) return true;
  return score > topScores[2].score;
}

export function insertEntry(entry, topScores) {
  const out = [...topScores, entry].sort((a, b) => b.score - a.score);
  return out;
}
```

- [ ] **Step 4: 執行確認通過**

Run: `node --test tests/leaderboard-core.test.js`
Expected: PASS（3 tests）

- [ ] **Step 5: Commit**

```bash
git add js/leaderboard-core.js tests/leaderboard-core.test.js
git commit -m "feat: 排行榜前三名判定（TDD）"
```

---

## Task 6: 內建股票資料與 DataProvider

**Files:**
- Create: `tools/fetch-data.mjs`
- Create: `js/data/bundled/index.json`
- Create: `js/data/bundled/2330.json`（由腳本產生）
- Create: `js/data/provider.js`

- [ ] **Step 1: 寫資料抓取腳本 `tools/fetch-data.mjs`**

從 Yahoo Finance chart API 抓 `.TW` 日線（node 端無 CORS 問題），自 2020-01-01 起。

```js
// tools/fetch-data.mjs
// 用法: node tools/fetch-data.mjs 2330 台積電
import { writeFileSync } from 'node:fs';

const ticker = process.argv[2];
const name = process.argv[3] || ticker;
if (!ticker) { console.error('用法: node tools/fetch-data.mjs <股號> <股名>'); process.exit(1); }

const period1 = Math.floor(new Date('2020-01-01').getTime() / 1000);
const period2 = Math.floor(Date.now() / 1000);
const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}.TW` +
  `?period1=${period1}&period2=${period2}&interval=1d`;

const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
const json = await res.json();
const result = json.chart.result[0];
const closes = result.indicators.quote[0].close
  .map((c, i) => ({ c, t: result.timestamp[i] }))
  .filter((d) => d.c != null);

const out = {
  ticker, name,
  dates: closes.map((d) => new Date(d.t * 1000).toISOString().slice(0, 10)),
  closes: closes.map((d) => Math.round(d.c * 100) / 100),
};
writeFileSync(`js/data/bundled/${ticker}.json`, JSON.stringify(out));
console.log(`已寫入 ${ticker}.json，共 ${out.closes.length} 個交易日`);
```

- [ ] **Step 2: 產生三檔內建資料**

Run:
```bash
node tools/fetch-data.mjs 2330 台積電
node tools/fetch-data.mjs 2454 聯發科
node tools/fetch-data.mjs 2603 長榮
```
Expected: 各印出「已寫入 …，共 1xxx 個交易日」。

若網路抓取失敗（Yahoo 擋），備援：手動建立 `js/data/bundled/2330.json` 內含合成資料以利開發，格式同上（`{ticker,name,dates:[],closes:[]}`），closes 至少 300 筆。

- [ ] **Step 3: 建立 `js/data/bundled/index.json`**

```json
[
  { "ticker": "2330", "name": "台積電", "file": "2330.json" },
  { "ticker": "2454", "name": "聯發科", "file": "2454.json" },
  { "ticker": "2603", "name": "長榮", "file": "2603.json" }
]
```

- [ ] **Step 4: 實作 `js/data/provider.js`**

```js
// js/data/provider.js — 資料層 adapter
const BASE = 'js/data/bundled/';

export class BundledProvider {
  async list() {
    const res = await fetch(BASE + 'index.json');
    return res.json(); // [{ticker,name,file}]
  }
  async load(ticker) {
    const items = await this.list();
    const meta = items.find((s) => s.ticker === ticker);
    if (!meta) throw new Error(`找不到內建股票 ${ticker}`);
    const res = await fetch(BASE + meta.file);
    const data = await res.json();
    return { ticker: data.ticker, name: data.name, dates: data.dates, closes: data.closes };
  }
}

// 預留：之後串台股 API（需處理 CORS / proxy）
export class ApiProvider {
  async list() { throw new Error('ApiProvider 尚未實作'); }
  async load(/* ticker */) { throw new Error('ApiProvider 尚未實作'); }
}

export function getProvider() {
  return new BundledProvider();
}
```

- [ ] **Step 5: 驗證資料可載入**

Run: `python3 -m http.server 8000`，於瀏覽器主控台執行：
```js
const { getProvider } = await import('/js/data/provider.js');
console.log(await getProvider().load('2330'));
```
Expected: 印出 `{ticker:'2330', name:'台積電', dates:[...], closes:[...]}`。

- [ ] **Step 6: Commit**

```bash
git add tools/fetch-data.mjs js/data/
git commit -m "feat: 內建台股資料抓取腳本與 DataProvider adapter"
```

---

## Task 7: 輸入 `input.js`（鍵盤 + 觸控）

**Files:**
- Create: `js/input.js`

職責：把鍵盤與觸控按鈕統一成可讀的輸入狀態物件 `{ throttle, brake, leanLeft, leanRight, jump }`（布林）。

- [ ] **Step 1: 實作 `js/input.js`**

```js
// js/input.js — 統一鍵盤 / 觸控輸入
export function createInput() {
  const state = { throttle: false, brake: false, leanLeft: false, leanRight: false, jump: false };

  const keyMap = {
    ArrowUp: 'throttle', ArrowDown: 'brake',
    ArrowLeft: 'leanLeft', ArrowRight: 'leanRight',
    Space: 'jump',
  };

  function onKey(down) {
    return (e) => {
      const act = keyMap[e.code];
      if (act) { state[act] = down; e.preventDefault(); }
    };
  }
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));

  // 觸控按鈕（index.html 內 data-act）
  document.querySelectorAll('#touch button[data-act]').forEach((btn) => {
    const act = btn.dataset.act;
    const set = (v) => (e) => { state[act] = v; e.preventDefault(); };
    btn.addEventListener('touchstart', set(true), { passive: false });
    btn.addEventListener('touchend', set(false), { passive: false });
    btn.addEventListener('mousedown', set(true));
    btn.addEventListener('mouseup', set(false));
    btn.addEventListener('mouseleave', set(false));
  });

  return state;
}
```

- [ ] **Step 2: Commit**

```bash
git add js/input.js
git commit -m "feat: 統一鍵盤與觸控輸入"
```

---

## Task 8: 摩托車 `bike.js`（Matter，手動驗證）

**Files:**
- Create: `js/bike.js`

職責：建立摩托車剛體（後輪馬達驅動 + 車身 + 前輪），提供 `applyInput(state)` 與位置/角度查詢。

- [ ] **Step 1: 實作 `js/bike.js`**

```js
// js/bike.js — Matter 摩托車（Hill-Climb 風格）
const { Bodies, Body, Composite, Constraint } = Matter;

export function createBike(world, x, y) {
  const group = Body.nextGroup(true); // 同車零件不互相碰撞
  const wheelOpts = { friction: 0.9, frictionStatic: 2, density: 0.02, collisionFilter: { group } };

  const rearWheel = Bodies.circle(x - 22, y, 16, { ...wheelOpts, label: 'wheel' });
  const frontWheel = Bodies.circle(x + 22, y, 16, { ...wheelOpts, label: 'wheel' });
  const body = Bodies.rectangle(x, y - 8, 64, 16, {
    density: 0.008, collisionFilter: { group }, label: 'chassis',
    chamfer: { radius: 6 },
  });

  const stiff = 0.7, len = 0;
  const mk = (a, b, px) => Constraint.create({
    bodyA: a, bodyB: b, pointA: { x: px, y: 8 }, length: len, stiffness: stiff, damping: 0.2,
  });
  const c1 = mk(body, rearWheel, -22);
  const c2 = mk(body, frontWheel, 22);
  // 第二組約束限制懸吊水平位移
  const c3 = Constraint.create({ bodyA: body, bodyB: rearWheel, pointA: { x: -22, y: -2 }, length: 18, stiffness: 0.3 });
  const c4 = Constraint.create({ bodyA: body, bodyB: frontWheel, pointA: { x: 22, y: -2 }, length: 18, stiffness: 0.3 });

  Composite.add(world, [rearWheel, frontWheel, body, c1, c2, c3, c4]);

  const MAX_SPEED = 0.55;   // 後輪角速度上限
  const TORQUE = 0.0009;
  const LEAN = 0.06;

  return {
    body, rearWheel, frontWheel,
    applyInput(s) {
      if (s.throttle && rearWheel.angularVelocity < MAX_SPEED) {
        Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity + 0.08);
      }
      if (s.brake) {
        Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity * 0.85);
      }
      if (s.leanLeft) Body.setAngularVelocity(body, body.angularVelocity - LEAN);
      if (s.leanRight) Body.setAngularVelocity(body, body.angularVelocity + LEAN);
      if (s.jump && Math.abs(body.angularVelocity) < 0.2) {
        Body.applyForce(body, body.position, { x: 0, y: -0.06 });
      }
    },
    get position() { return body.position; },
    get angle() { return body.angle; },
  };
}
```

- [ ] **Step 2: 手動驗證留待 Task 9/10**（bike 需地形與渲染才看得到，於 Task 10 一併驗證）

- [ ] **Step 3: Commit**

```bash
git add js/bike.js
git commit -m "feat: Matter 摩托車剛體與輸入驅動"
```

---

## Task 9: 遊戲核心 `game.js`（Matter，手動驗證）

**Files:**
- Create: `js/game.js`

職責：建立 Matter 引擎、把 `terrain.js` 的頂點轉成地形剛體、放置金幣感測器、放車、相機跟隨、偵測金幣/翻車/完賽、累計距離與分數。對外提供 `start(stockData)`、每幀回呼 `onFrame`、`onFinish`。

- [ ] **Step 1: 實作 `js/game.js`**

```js
// js/game.js — 遊戲狀態與 Matter 世界
import { buildTerrain } from './terrain.js';
import { createBike } from './bike.js';
import { computeScore } from './scoring.js';
import { TERRAIN, SCORING } from './config.js';

const { Engine, World, Bodies, Body, Events, Composite, Vector } = Matter;

export class Game {
  constructor() {
    this.engine = Engine.create();
    this.engine.gravity.y = 1;
    this.running = false;
    this.coinsCollected = 0;
    this.crashes = 0;
    this.crashTimer = 0;
    this.finished = false;
  }

  start(stockData) {
    World.clear(this.engine.world, false);
    Engine.clear(this.engine);
    this.coinsCollected = 0; this.crashes = 0; this.crashTimer = 0; this.finished = false;

    this.terrain = buildTerrain(stockData.closes, TERRAIN);
    this.startX = 0;

    // 地形：用相鄰頂點建立一連串細長矩形（貼合斜坡）
    const ground = [];
    const pts = this.terrain.points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      // 世界 y 越大越高 → Matter 畫面 y 需相反，這裡統一用「Matter y = -worldY」
      const seg = Bodies.rectangle(cx, -cy, len, 24, { isStatic: true, friction: 1, angle: -angle, label: 'ground' });
      ground.push(seg);
    }
    Composite.add(this.engine.world, ground);

    // 金幣（感測器）
    this.coinBodies = this.terrain.coins.map((c) => {
      const cb = Bodies.circle(c.x, -c.y, 12, { isStatic: true, isSensor: true, label: 'coin' });
      cb.collected = false;
      return cb;
    });
    Composite.add(this.engine.world, this.coinBodies);

    // 摩托車
    const first = pts[0];
    this.bike = createBike(this.engine.world, first.x + 20, -first.y - 60);

    // 碰撞：吃金幣
    Events.on(this.engine, 'collisionStart', (ev) => {
      for (const pair of ev.pairs) {
        const coin = [pair.bodyA, pair.bodyB].find((b) => b.label === 'coin' && !b.collected);
        if (coin) { coin.collected = true; this.coinsCollected++; }
      }
    });

    this.running = true;
  }

  update(input, dtMs) {
    if (!this.running) return;
    this.bike.applyInput(input);
    Engine.update(this.engine, Math.min(dtMs, 32));

    // 翻車：車身角度接近上下顛倒持續一段時間
    const a = Math.abs(((this.bike.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const upside = a > 2.2 && a < 4.0;
    if (upside) { this.crashTimer += dtMs; }
    else { this.crashTimer = 0; }
    if (this.crashTimer > 1500) { this.crashes++; this.crashTimer = 0; this.respawn(); }

    // 完賽：抵達線圖最右端
    const endX = this.terrain.totalWidth;
    if (this.bike.position.x >= endX - 30 && !this.finished) {
      this.finished = true; this.running = false;
      this.onFinish && this.onFinish(this.result());
    }
    // 掉出地形下方 → 視為翻車重生
    if (-this.bike.position.y < -200) { this.crashes++; this.respawn(); }
  }

  respawn() {
    const x = Math.max(0, this.bike.position.x - 40);
    Body.setPosition(this.bike.body, { x, y: this.bike.body.position.y - 120 });
    Body.setVelocity(this.bike.body, { x: 0, y: 0 });
    Body.setAngle(this.bike.body, 0);
    Body.setAngularVelocity(this.bike.body, 0);
  }

  get distance() { return Math.max(0, Math.round(this.bike.position.x - this.startX)); }

  result() {
    return {
      distance: this.distance,
      finished: this.finished,
      coins: this.coinsCollected,
      crashes: this.crashes,
      score: computeScore({ distance: this.distance, finished: this.finished, coins: this.coinsCollected, crashes: this.crashes }, SCORING),
    };
  }
}
```

- [ ] **Step 2: 手動驗證留待 Task 10**（需 render 才看得到）

- [ ] **Step 3: Commit**

```bash
git add js/game.js
git commit -m "feat: 遊戲核心（地形剛體、金幣、翻車、完賽、計分整合）"
```

---

## Task 10: 渲染 `render.js`（Canvas，手動驗證）

**Files:**
- Create: `js/render.js`

職責：每幀依相機位置畫天空、地形（紅漲綠跌）、金幣、摩托車、HUD。Matter 世界 y 已是「畫面向下為正」（前一 Task 用 -worldY 存入），故直接畫。

- [ ] **Step 1: 實作 `js/render.js`**

```js
// js/render.js — Canvas 繪製
import { COLORS } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  draw(game) {
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    ctx.fillStyle = COLORS.sky;
    ctx.fillRect(0, 0, W, H);

    // 相機：跟隨車，車置於畫面左 1/3、垂直置中
    const bike = game.bike.position;
    const camX = bike.x - W / 3;
    const camY = bike.y - H / 2;
    ctx.save();
    ctx.translate(-camX, -camY);

    // 地形分段（Matter y 已向下為正；segment 的 dir 來自世界座標，up=紅 down=綠）
    const segs = game.terrain.segments;
    for (const s of segs) {
      const color = s.dir === 'up' ? COLORS.up : s.dir === 'down' ? COLORS.down : '#555';
      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(s.x1, -s.y1);
      ctx.lineTo(s.x2, -s.y2);
      ctx.stroke();
      // 往下填滿到地底
      ctx.fillStyle = color + '22';
      ctx.beginPath();
      ctx.moveTo(s.x1, -s.y1);
      ctx.lineTo(s.x2, -s.y2);
      ctx.lineTo(s.x2, camY + H);
      ctx.lineTo(s.x1, camY + H);
      ctx.closePath();
      ctx.fill();
    }

    // 金幣
    for (const c of game.coinBodies) {
      if (c.collected) continue;
      ctx.fillStyle = COLORS.coin;
      ctx.beginPath();
      ctx.arc(c.position.x, c.position.y, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // 摩托車
    this.drawBike(ctx, game.bike);

    ctx.restore();
  }

  drawBike(ctx, bike) {
    const drawWheel = (w) => {
      ctx.save();
      ctx.translate(w.position.x, w.position.y);
      ctx.rotate(w.angle);
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#888'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
      ctx.restore();
    };
    drawWheel(bike.rearWheel);
    drawWheel(bike.frontWheel);
    ctx.save();
    ctx.translate(bike.body.position.x, bike.body.position.y);
    ctx.rotate(bike.body.angle);
    ctx.fillStyle = COLORS.bike;
    ctx.fillRect(-32, -8, 64, 16);
    ctx.restore();
  }
}
```

- [ ] **Step 2: 手動整合驗證（暫時 harness）**

在瀏覽器主控台執行：
```js
const { getProvider } = await import('/js/data/provider.js');
const { Game } = await import('/js/game.js');
const { Renderer } = await import('/js/render.js');
const { createInput } = await import('/js/input.js');
const data = await getProvider().load('2330');
const game = new Game(); game.start(data);
const r = new Renderer(document.getElementById('game'));
const input = createInput();
let last = performance.now();
(function loop(t){ const dt=t-last; last=t; game.update(input, dt); r.draw(game); requestAnimationFrame(loop); })(last);
```
Expected: 看到台積電紅綠地形與摩托車，按 ↑ 可前進、↓ 煞車、← → 平衡。確認車能跑、不會卡在尖點（驗證平滑生效）。若車陷入地形，調整 `config.js` 的 `maxSlope`（調小）或地形矩形厚度。

- [ ] **Step 3: Commit**

```bash
git add js/render.js
git commit -m "feat: Canvas 渲染（紅綠地形、金幣、摩托車、相機跟隨）"
```

---

## Task 11: 主流程 `main.js`（狀態機 + UI）

**Files:**
- Create: `js/main.js`

職責：填入選股下拉、串接 GameLoop、HUD 更新、結算彈窗、再玩/換股。排行榜串接於 Task 12（此處先留 stub）。

- [ ] **Step 1: 實作 `js/main.js`**

```js
// js/main.js — 狀態機與 UI
import { getProvider } from './data/provider.js';
import { Game } from './game.js';
import { Renderer } from './render.js';
import { createInput } from './input.js';

const provider = getProvider();
const renderer = new Renderer(document.getElementById('game'));
const input = createInput();
const game = new Game();

const el = (id) => document.getElementById(id);
let currentStock = null;
let rafId = null;
let lastT = 0;

async function initMenu() {
  const stocks = await provider.list();
  const sel = el('stockSelect');
  sel.innerHTML = stocks.map((s) => `<option value="${s.ticker}">${s.ticker} ${s.name}</option>`).join('');
}

async function startGame(ticker) {
  currentStock = await provider.load(ticker);
  game.start(currentStock);
  game.onFinish = onFinish;
  el('menu').classList.add('hidden');
  el('result').classList.add('hidden');
  el('hud').classList.remove('hidden');
  if (window.innerWidth < 900) el('touch').classList.remove('hidden');
  el('hudStock').textContent = `${currentStock.ticker} ${currentStock.name}`;
  lastT = performance.now();
  cancelAnimationFrame(rafId);
  loop(lastT);
}

function loop(t) {
  const dt = t - lastT; lastT = t;
  game.update(input, dt);
  renderer.draw(game);
  el('hudDistance').textContent = `距離 ${game.distance}`;
  el('hudCoins').textContent = `金幣 ${game.coinsCollected}`;
  el('hudScore').textContent = `分數 ${game.result().score}`;
  if (game.running) rafId = requestAnimationFrame(loop);
}

async function onFinish(result) {
  cancelAnimationFrame(rafId);
  showResult(result);
}

function showResult(result) {
  el('hud').classList.add('hidden');
  el('touch').classList.add('hidden');
  el('result').classList.remove('hidden');
  el('resultTitle').textContent = result.finished ? '抵達現價，完賽！' : '結束';
  el('resultScore').textContent = `分數 ${result.score}（距離 ${result.distance}、金幣 ${result.coins}、翻車 ${result.crashes}）`;
  el('nicknameBox').classList.add('hidden');
  el('leaderboardList').innerHTML = '';
  // 排行榜整合於 Task 12
  window.__lastResult = result;
}

el('startBtn').addEventListener('click', () => startGame(el('stockSelect').value));
el('retryBtn').addEventListener('click', () => startGame(currentStock.ticker));
el('menuBtn').addEventListener('click', () => {
  el('result').classList.add('hidden');
  el('menu').classList.remove('hidden');
});

initMenu();
```

- [ ] **Step 2: 手動驗證完整流程**

Run: `python3 -m http.server 8000` → 開頁面 → 選台積電 → 開始 → 騎到底 → 看到結算分數 → 再來一次 / 換股票都正常。
Expected: 全流程無錯誤，HUD 即時更新。

- [ ] **Step 3: Commit**

```bash
git add js/main.js
git commit -m "feat: 主流程狀態機與 UI（選股、HUD、結算、再玩）"
```

---

## Task 12: Supabase 共享排行榜

**Files:**
- Create: `docs/SUPABASE_SETUP.md`
- Create: `js/leaderboard.js`
- Modify: `index.html`（加入 supabase-js CDN）
- Modify: `js/config.js`（填入 URL/KEY）
- Modify: `js/main.js`（結算時讀寫排行榜 + 暱稱輸入）

- [ ] **Step 1: 撰寫 `docs/SUPABASE_SETUP.md`**

````markdown
# Supabase 設定

1. 建立專案，於 Project Settings → API 取得 `Project URL` 與 `anon public key`。
2. SQL Editor 執行：

```sql
create table scores (
  id uuid primary key default gen_random_uuid(),
  ticker text not null,
  nickname text not null,
  score int not null check (score >= 0 and score <= 1000000),
  distance int not null default 0,
  finished bool not null default false,
  created_at timestamptz default now()
);
alter table scores enable row level security;

-- 任何人可讀
create policy "read all" on scores for select using (true);
-- 任何人可新增（基本款；嚴格防弊需後端驗證）
create policy "insert any" on scores for insert with check (
  char_length(nickname) between 1 and 12 and score >= 0
);
```

3. 把 URL 與 anon key 填入 `js/config.js`。
````

- [ ] **Step 2: 於 `index.html` `</head>` 前加入 supabase CDN**

```html
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
```

- [ ] **Step 3: 實作 `js/leaderboard.js`**

```js
// js/leaderboard.js — Supabase 共享排行榜
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { qualifiesTop3 } from './leaderboard-core.js';
import { isClean, sanitize } from './profanity.js';

export class SupabaseLeaderboard {
  constructor() {
    this.enabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
    if (this.enabled) {
      this.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
  }

  async top(ticker, limit = 10) {
    if (!this.enabled) return [];
    const { data, error } = await this.client
      .from('scores').select('nickname, score, distance, finished')
      .eq('ticker', ticker).order('score', { ascending: false }).limit(limit);
    if (error) { console.error(error); return []; }
    return data;
  }

  async qualifies(ticker, score) {
    const top = await this.top(ticker, 3);
    return qualifiesTop3(score, top);
  }

  // 回傳 { ok, error }
  async submit(ticker, rawNickname, result) {
    if (!this.enabled) return { ok: false, error: '排行榜未設定' };
    const nickname = sanitize(rawNickname);
    if (!isClean(nickname)) return { ok: false, error: '暱稱不合規或含不雅字' };
    const { error } = await this.client.from('scores').insert({
      ticker, nickname, score: result.score, distance: result.distance, finished: result.finished,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
}
```

- [ ] **Step 4: 修改 `js/main.js` 串接排行榜**

在 import 區加入：
```js
import { SupabaseLeaderboard } from './leaderboard.js';
```
在建立 `game` 後加入：
```js
const leaderboard = new SupabaseLeaderboard();
```
把 `showResult` 改成：
```js
async function showResult(result) {
  el('hud').classList.add('hidden');
  el('touch').classList.add('hidden');
  el('result').classList.remove('hidden');
  el('resultTitle').textContent = result.finished ? '抵達現價，完賽！' : '結束';
  el('resultScore').textContent = `分數 ${result.score}（距離 ${result.distance}、金幣 ${result.coins}、翻車 ${result.crashes}）`;
  window.__lastResult = result;

  const isTop3 = await leaderboard.qualifies(currentStock.ticker, result.score);
  el('nicknameBox').classList.toggle('hidden', !isTop3);
  el('nicknameError').classList.add('hidden');
  await refreshLeaderboard();
}

async function refreshLeaderboard() {
  const rows = await leaderboard.top(currentStock.ticker, 10);
  el('leaderboardList').innerHTML = rows.length
    ? rows.map((r) => `<li><span>${r.nickname}</span><span>${r.score}</span></li>`).join('')
    : '<li>尚無紀錄（或排行榜未設定）</li>';
}
```
新增送出暱稱按鈕事件（檔尾）：
```js
el('submitScoreBtn').addEventListener('click', async () => {
  const name = el('nicknameInput').value;
  const res = await leaderboard.submit(currentStock.ticker, name, window.__lastResult);
  if (!res.ok) {
    el('nicknameError').textContent = res.error;
    el('nicknameError').classList.remove('hidden');
    return;
  }
  el('nicknameBox').classList.add('hidden');
  await refreshLeaderboard();
});
```

- [ ] **Step 5: 手動驗證**

填好 `config.js` 後：跑遊戲拿高分 → 結算出現暱稱框 → 輸入正常暱稱送出 → 排行榜出現該筆；輸入不雅字 → 顯示錯誤不送出；未設定 Supabase 時 → 排行榜顯示「尚無紀錄」、不崩潰。

- [ ] **Step 6: Commit**

```bash
git add docs/SUPABASE_SETUP.md js/leaderboard.js index.html js/config.js js/main.js
git commit -m "feat: Supabase 每股共享排行榜與前三名暱稱送出"
```

---

## Task 13: 手機觸控與 RWD 收尾

**Files:**
- Modify: `css/style.css`
- Modify: `js/main.js`（依視窗大小切換觸控顯示已在 startGame；補 resize 時重判）

- [ ] **Step 1: 在 `js/main.js` 加入視窗縮放時切換觸控**

於 `initMenu()` 呼叫前加入：
```js
window.addEventListener('resize', () => {
  if (game.running && window.innerWidth < 900) el('touch').classList.remove('hidden');
});
```

- [ ] **Step 2: 手動驗證（手機或瀏覽器裝置模擬）**

用 Chrome DevTools 切到手機尺寸 → 進遊戲 → 右下油門/煞車/跳、左下左右平衡可操作、按鈕不擋畫面、不會誤觸縮放。

- [ ] **Step 3: Commit**

```bash
git add css/style.css js/main.js
git commit -m "feat: 手機觸控與 RWD 收尾"
```

---

## Task 14: 全測試與最終驗證

- [ ] **Step 1: 跑全部單元測試**

Run: `node --test tests/*.test.js`（注意：用 glob 形式；`node --test tests/` 目錄形式在部分 Node 版本會誤判失敗）
Expected: profanity(5) + terrain(6) + scoring(4) + leaderboard-core(3) = 18 全 PASS。

- [ ] **Step 2: 完整手動驗收清單**

- [ ] 三檔內建股票皆能載入並產生可騎地形（自 2020 起）
- [ ] 摩托車不卡尖點（平滑生效）、能完賽
- [ ] HUD 距離/金幣/分數即時更新
- [ ] 翻車會重生並計入翻車數、扣分
- [ ] 完賽結算分數正確
- [ ] 前三名跳暱稱框、不雅字被擋、正常暱稱進榜
- [ ] 換股票各自獨立排行榜
- [ ] 手機觸控可玩

- [ ] **Step 3: Commit（若有微調）**

```bash
git add -A
git commit -m "chore: 最終驗證與微調"
```

---

## Self-Review 結果

**Spec coverage：** 資料混合(C)→Task6；完整街機(計分/金幣/特效/翻車)→Task3,4,9,10；桌機+手機(B)→Task7,13；紅綠配色(A)→Task3,10；方案1技術棧→全程；每股雲端排行榜(B)+Supabase(A)→Task12；暱稱+過濾→Task2,12；2020起日K→Task6;平滑防卡→Task3。皆有對應任務。

**Placeholder scan：** 無 TBD/TODO；ApiProvider 為「預留骨架」屬 spec 明列的未來工作，非佔位。

**Type consistency：** `buildTerrain`→`{points,segments,coins,totalWidth}` 於 game.js 一致使用；`computeScore(result, weights)` 簽章一致；`qualifiesTop3(score, topScores[{score}])` 一致；Game 對外 `start/update/result/onFinish/coinsCollected/distance/bike/terrain/coinBodies` 在 render.js/main.js 使用一致。

**已知限制（spec 已載明）：** 純前端無法完全防改分；嚴格防弊與台股即時 API 列為未來工作。
