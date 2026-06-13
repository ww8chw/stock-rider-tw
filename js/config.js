// js/config.js
export const SUPABASE_URL = ''; // Task 12 填入
export const SUPABASE_ANON_KEY = ''; // Task 12 填入

export const TERRAIN = {
  dxPerDay: 10,        // 每個交易日的水平像素：壓縮水平讓漲跌坡度更陡更明顯
  worldHeight: 4200,   // 價格正規化後的高度範圍（像素）：拉大讓斜率更接近真實 K 線
  baseY: 80,           // 地形底部留白
  smoothWindow: 7,     // 7 日移動平均平滑賽道（K 線蠟燭仍用原始 OHLC，不受影響）
  subdivisions: 12,    // 相鄰兩日之間插值點數（越大越平滑）：加大讓陡坡頂變圓滑，斜率拉陡後才不會一直彈飛
  maxSlope: 0.48,      // 跑道最大斜率（≈26°）：拉陡 1.5 倍讓漲跌坡度感受更強；配合 subdivisions 圓化坡頂避免騰空過多
  candleScale: 1.4,    // 蠟燭以收盤為錨點放大倍率（worldHeight 已變大，K 棒維持約 2 倍）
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
