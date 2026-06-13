// js/main.js — 狀態機與 UI
import { getProvider } from './data/provider.js';
import { Game } from './game.js';
import { Renderer } from './render.js';
import { createInput } from './input.js';
import { SupabaseLeaderboard } from './leaderboard.js';

const provider = getProvider();
const renderer = new Renderer(document.getElementById('game'));
const input = createInput();
const game = new Game();
const leaderboard = new SupabaseLeaderboard();

const el = (id) => document.getElementById(id);
let currentStock = null;
let allStocks = [];
let rafId = null;
let lastT = 0;

function makeStockCard(s) {
  const card = document.createElement('button');
  card.className = s.hot ? 'stock-card hot' : 'stock-card';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = s.name;
  const ticker = document.createElement('span');
  ticker.className = 'ticker';
  ticker.textContent = s.ticker;
  card.append(name, ticker);
  card.addEventListener('click', () => startGame(s.ticker));
  return card;
}

function makeSection(title, list) {
  const sec = document.createElement('div');
  sec.className = 'stock-section';
  const h = document.createElement('h3');
  h.className = 'section-title';
  h.textContent = title;
  const grid = document.createElement('div');
  grid.className = 'stock-grid';
  for (const s of list) grid.appendChild(makeStockCard(s));
  sec.append(h, grid);
  return sec;
}

// 熱門區置頂順序：加權指數 → 0050 → 台積電，其餘熱門股依原順序接在後面。
const PINNED = ['TWII', '0050', '2330'];

async function initMenu() {
  const stocks = await provider.list();
  allStocks = stocks;
  const cards = el('stockCards');
  cards.replaceChildren();
  const hot = stocks
    .filter((s) => s.hot)
    .sort((a, b) => {
      const ia = PINNED.indexOf(a.ticker), ib = PINNED.indexOf(b.ticker);
      return (ia < 0 ? PINNED.length : ia) - (ib < 0 ? PINNED.length : ib);
    });
  const rest = stocks.filter((s) => !s.hot);
  if (hot.length) cards.appendChild(makeSection('🔥 熱門股', hot));
  if (rest.length) cards.appendChild(makeSection('全部上市股', rest));
}

function searchStock() {
  const q = el('searchInput').value.trim();
  const err = el('searchError');
  if (!q) return;
  const lower = q.toLowerCase();
  const match =
    allStocks.find((s) => s.ticker.toLowerCase() === lower) ||      // 股號完全相符
    allStocks.find((s) => s.name === q) ||                          // 名稱完全相符
    allStocks.find((s) => s.ticker.toLowerCase().includes(lower) || s.name.includes(q)); // 部分相符
  if (!match) {
    err.textContent = `找不到「${q}」，請確認股號或名稱`;
    err.classList.remove('hidden');
    return;
  }
  err.classList.add('hidden');
  startGame(match.ticker);
}

async function startGame(ticker) {
  currentStock = await provider.load(ticker);
  game.start(currentStock);
  game.onFinish = onFinish;
  el('menu').classList.add('hidden');
  el('result').classList.add('hidden');
  el('hud').classList.remove('hidden');
  el('gameControls').classList.remove('hidden');
  el('dateLabel').classList.remove('hidden');
  el('eventBanner').classList.add('hidden');
  if (window.innerWidth < 900) el('touch').classList.remove('hidden');
  else el('keyLegend').classList.remove('hidden'); // 桌機顯示按鍵說明；手機用觸控鈕
  el('hudStock').textContent = `${currentStock.ticker} ${currentStock.name}`;
  lastT = performance.now();
  cancelAnimationFrame(rafId);
  loop(lastT);
}

function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function loop(t) {
  const dt = t - lastT; lastT = t;
  game.update(input, dt);
  renderer.draw(game);
  el('hudDistance').textContent = `距離 ${game.distance}`;
  el('hudCoins').textContent = `金幣 ${game.coinsCollected}`;
  el('hudScore').textContent = `分數 ${game.result().score}`;
  el('hudTime').textContent = fmtTime(game.elapsedMs);

  const info = game.currentInfo();
  el('hudDate').textContent = info.date;
  el('hudPrice').textContent = info.price ? info.price.toFixed(2) : '';
  const pctEl = el('hudPct');
  pctEl.textContent = `${info.pct >= 0 ? '+' : ''}${info.pct.toFixed(1)}%`;
  pctEl.classList.toggle('up', info.pct >= 0);
  pctEl.classList.toggle('down', info.pct < 0);
  el('hudAir').classList.toggle('hidden', !info.airborne);
  el('nitroFill').style.width = `${game.nitroFuel}%`;
  el('dateLabel').textContent = info.date;

  const banner = el('eventBanner');
  if (game.banner && game.elapsedMs < game.banner.untilMs) {
    banner.textContent = `${game.banner.emoji} ${game.banner.label}`;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }

  if (game.running) rafId = requestAnimationFrame(loop);
}

async function onFinish(result) {
  cancelAnimationFrame(rafId);
  showResult(result);
}

function hideGameUI() {
  el('hud').classList.add('hidden');
  el('touch').classList.add('hidden');
  el('keyLegend').classList.add('hidden');
  el('gameControls').classList.add('hidden');
  el('dateLabel').classList.add('hidden');
  el('eventBanner').classList.add('hidden');
}

function quitToMenu() {
  game.running = false;
  cancelAnimationFrame(rafId);
  hideGameUI();
  el('result').classList.add('hidden');
  el('menu').classList.remove('hidden');
}

async function showResult(result) {
  hideGameUI();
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
  const list = el('leaderboardList');
  list.replaceChildren();
  if (!rows.length) {
    const li = document.createElement('li');
    li.textContent = '尚無紀錄（或排行榜未設定）';
    list.appendChild(li);
    return;
  }
  for (const r of rows) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = r.nickname;
    const score = document.createElement('span');
    score.textContent = String(Number(r.score) || 0);
    li.append(name, score);
    list.appendChild(li);
  }
}

el('searchBtn').addEventListener('click', searchStock);
el('searchInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); searchStock(); }
});

el('retryBtn').addEventListener('click', () => startGame(currentStock.ticker));
el('menuBtn').addEventListener('click', quitToMenu);
el('restartBtn').addEventListener('click', () => startGame(currentStock.ticker));
el('quitBtn').addEventListener('click', quitToMenu);

// 鍵盤快捷鍵：遊戲進行中按 R 重來
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && game.running && currentStock) {
    e.preventDefault();
    startGame(currentStock.ticker);
  }
});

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

window.addEventListener('resize', () => {
  if (game.running && window.innerWidth < 900) el('touch').classList.remove('hidden');
});

initMenu();
