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
