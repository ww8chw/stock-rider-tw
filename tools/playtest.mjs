// tools/playtest.mjs — 無頭(headless)自動試玩，量化「騎得順不順」
// 預覽分頁的 requestAnimationFrame 會被瀏覽器節流，無法真的跑起來；
// 但 Game 是用 Engine.update 手動步進物理，所以可以在 Node 直接驅動、客觀量測。
//
// 用法：node tools/playtest.mjs [ticker] [seconds]
//   node tools/playtest.mjs 2330 90
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// 載入與遊戲相同版本的 Matter（UMD），掛上 global 供各模組的 `const {..} = Matter` 使用
globalThis.Matter = require('./vendor/matter.min.js');

const { Game } = await import('../js/game.js');
const { TERRAIN } = await import('../js/config.js');

// 可由環境變數覆寫 TERRAIN 欄位來掃參數（直接改 import 進來的同一個物件）
for (const key of ['maxSlope', 'smoothWindow', 'dxPerDay', 'subdivisions', 'worldHeight']) {
  const ev = process.env[key.toUpperCase()];
  if (ev != null) TERRAIN[key] = Number(ev);
}

const ticker = process.argv[2] || '2330';
const seconds = Number(process.argv[3] || 90);
const mode = process.argv[4] || 'full'; // full | coast | gentle
const stock = JSON.parse(readFileSync(resolve(__dirname, `../js/data/bundled/${ticker}.json`), 'utf8'));

const NONE = { throttle: false, brake: false, jump: false, leanLeft: false, leanRight: false, nitro: false };
// 操作腳本
function scriptedInput(elapsedMs) {
  if (mode === 'coast') return { ...NONE }; // 完全不踩油門，純靠重力滑下坡，隔離「地形顛簸」
  if (mode === 'gentle') return { ...NONE, throttle: elapsedMs % 600 < 200 }; // 點放油門，低速
  const cyc = elapsedMs % 4000; // full：一路油門 + 每 4 秒放氮氣 1.5 秒
  return { ...NONE, throttle: true, nitro: cyc < 1500 };
}

const game = new Game();
game.start(stock);

// 幾何式離地判定：用賽道頂點線性內插出地表 y，比對輪子實際高度（比碰撞配對計數可靠）
const TPTS = game.terrain.points;
function surfaceWorldY(x) {
  if (x <= TPTS[0].x) return TPTS[0].y;
  if (x >= TPTS[TPTS.length - 1].x) return TPTS[TPTS.length - 1].y;
  // 點是等距 dxPerDay/subdivisions，直接估索引再線掃微調
  let lo = 0, hi = TPTS.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (TPTS[mid].x <= x) lo = mid; else hi = mid; }
  const a = TPTS[lo], b = TPTS[hi];
  const t = (x - a.x) / ((b.x - a.x) || 1);
  return a.y + (b.y - a.y) * t;
}
const WHEEL_R = 16;
function wheelClearance(w) {
  // Matter y 向下為正；地表 Matter y = -worldY；輪底 = w.position.y + R
  const surfMatterY = -surfaceWorldY(w.position.x);
  return surfMatterY - (w.position.y + WHEEL_R); // >0 表示輪底在地表上方（離地）
}

const FIXED = 1000 / 60;
const totalSteps = Math.round((seconds * 1000) / FIXED);

// 量測指標
let airSteps = 0;
let episodes = 0;            // 騰空次數（落地→起飛的轉換）
let prevAir = false;
let takeoffY = 0;           // 該次騰空起跳時的 y（Matter y 向下為正）
let curMinY = 0;            // 該次騰空期間最高點（y 最小）
let curMaxUpV = 0;          // 該次騰空起跳的最大上衝速度（-vy）
const launchHeights = [];   // 每次騰空獲得的高度（px）
const takeoffSpeeds = [];   // 每次騰空的上衝速度
let speedSum = 0, speedN = 0;

for (let i = 0; i < totalSteps; i++) {
  const input = scriptedInput(game.elapsedMs);
  game.update(input, FIXED);
  if (!game.running) break;

  const b = game.bike.body;
  // 幾何離地：兩輪輪底都離地表 > 6px 才算真正騰空
  const air = wheelClearance(game.bike.rearWheel) > 6 && wheelClearance(game.bike.frontWheel) > 6;
  if (air) {
    airSteps++;
    if (!prevAir) { // 剛起飛
      episodes++;
      takeoffY = b.position.y;
      curMinY = b.position.y;
      curMaxUpV = Math.max(0, -b.velocity.y);
    } else {
      curMinY = Math.min(curMinY, b.position.y);
      curMaxUpV = Math.max(curMaxUpV, -b.velocity.y);
    }
  } else if (prevAir) { // 剛落地，結算這次騰空
    launchHeights.push(takeoffY - curMinY); // y 向下為正，故起跳y - 最高點y = 上升高度
    takeoffSpeeds.push(curMaxUpV);
  }
  prevAir = air;

  speedSum += Math.abs(b.velocity.x);
  speedN++;
}

const steps = speedN || 1;
const avg = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const max = (a) => a.length ? Math.max(...a) : 0;
const pctl = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

// 賽道斜率分布（|dy/dx|）
let maxAbsSlope = 0, slopeSum = 0, slopeN = 0;
const tp = game.terrain.points;
for (let i = 1; i < tp.length; i++) {
  const dx = tp[i].x - tp[i - 1].x;
  if (dx <= 0) continue;
  const sl = Math.abs((tp[i].y - tp[i - 1].y) / dx);
  maxAbsSlope = Math.max(maxAbsSlope, sl); slopeSum += sl; slopeN++;
}

const report = {
  股票: `${stock.ticker} ${stock.name}`,
  參數: `maxSlope=${TERRAIN.maxSlope} smooth=${TERRAIN.smoothWindow} dx=${TERRAIN.dxPerDay} SLIP`,
  賽道最大斜率: maxAbsSlope.toFixed(2),
  賽道平均斜率: (slopeSum / (slopeN || 1)).toFixed(3),
  完賽: game.finished,
  模擬秒數: (steps * FIXED / 1000).toFixed(1),
  距離: game.distance,
  賽道總長: Math.round(game.terrain.totalWidth),
  翻車次數: game.crashes,
  平均水平速度: (speedSum / steps).toFixed(2),
  騰空比例: (airSteps / steps * 100).toFixed(1) + '%',
  騰空次數: episodes,
  每千步騰空次數: (episodes / steps * 1000).toFixed(1),
  平均彈起高度: avg(launchHeights).toFixed(1),
  最大彈起高度: max(launchHeights).toFixed(1),
  '彈起高度P90': pctl(launchHeights, 0.9).toFixed(1),
  平均上衝速度: avg(takeoffSpeeds).toFixed(2),
  最大上衝速度: max(takeoffSpeeds).toFixed(2),
};

console.log(JSON.stringify(report, null, 2));
