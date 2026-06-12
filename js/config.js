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
  airPoints: 5,        // 每單位空中特技獎勵
};

export const COLORS = {
  up: '#e23b3b',       // 台股紅漲
  down: '#1f9d55',     // 台股綠跌
  sky: '#0d1117',      // 深色背景
  track: '#38bdf8',    // 發光賽道線（霓虹青）
  ground: '#161b22',   // 賽道下方填色
  wick: '#8b949e',     // 蠟燭影線
  bike: '#f4c542',
  rider: '#e23b3b',    // 紅衣騎士
  nitro: '#ff8c1a',    // 氮氣噴焰
  coin: '#ffd54f',
  hud: '#e6edf3',
};
