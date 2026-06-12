// js/render.js — Canvas 繪製（深色 + 真實 K 線蠟燭 + 發光賽道線 + 向量越野車 + 迷你地圖）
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

    this.drawGround(ctx, game.terrain, camY, H);
    this.drawCandles(ctx, game.terrain, camX, W);
    this.drawTrackLine(ctx, game.terrain);
    this.drawCoins(ctx, game.coinBodies);
    this.drawBike(ctx, game.bike, game.nitroActive);

    ctx.restore();

    this.drawMinimap(ctx, game, W, H);
  }

  // 真實 K 線蠟燭（紅漲綠跌；實體=開↔收、影線=高↔低）。螢幕 y = -worldY。
  drawCandles(ctx, terrain, camX, W) {
    const candles = terrain.candles;
    if (!candles || !candles.length) return;
    const spacing = candles.length > 1 ? candles[1].x - candles[0].x : 14;
    const bodyW = Math.max(2, spacing * 0.6);
    const left = camX - 40, right = camX + W + 40;
    for (const c of candles) {
      if (c.x < left || c.x > right) continue;
      const color = c.dir === 'up' ? COLORS.up : COLORS.down;
      // 影線
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(c.x, -c.highY);
      ctx.lineTo(c.x, -c.lowY);
      ctx.stroke();
      // 實體
      const topY = -Math.max(c.openY, c.closeY);
      const botY = -Math.min(c.openY, c.closeY);
      ctx.fillStyle = color;
      ctx.fillRect(c.x - bodyW / 2, topY, bodyW, Math.max(1, botY - topY));
    }
  }

  // 賽道下方填色（深色塊，營造地面；畫在蠟燭之下）
  drawGround(ctx, terrain, camY, H) {
    const pts = terrain.points;
    if (!pts || !pts.length) return;
    ctx.fillStyle = COLORS.ground;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, -pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, -p.y);
    ctx.lineTo(pts[pts.length - 1].x, camY + H);
    ctx.lineTo(pts[0].x, camY + H);
    ctx.closePath();
    ctx.fill();
  }

  // 發光賽道線（騎乘表面；畫在蠟燭之上）
  drawTrackLine(ctx, terrain) {
    const pts = terrain.points;
    if (!pts || !pts.length) return;
    ctx.save();
    ctx.shadowColor = COLORS.track;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = COLORS.track;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, -pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, -p.y);
    ctx.stroke();
    ctx.restore();
  }

  drawCoins(ctx, coinBodies) {
    for (const c of coinBodies) {
      if (c.collected) continue;
      ctx.save();
      ctx.shadowColor = COLORS.coin;
      ctx.shadowBlur = 10;
      ctx.fillStyle = COLORS.coin;
      ctx.beginPath();
      ctx.arc(c.position.x, c.position.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 向量越野摩托車 + 紅衣騎士
  drawBike(ctx, bike, nitroActive) {
    const drawWheel = (w) => {
      ctx.save();
      ctx.translate(w.position.x, w.position.y);
      ctx.rotate(w.angle);
      // 外胎
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
      // 內圈
      ctx.fillStyle = '#333';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      // 輻條
      ctx.strokeStyle = '#9aa4ad'; ctx.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.stroke();
      }
      // 輪轂
      ctx.fillStyle = '#cdd5dd';
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    drawWheel(bike.rearWheel);
    drawWheel(bike.frontWheel);

    // 車身 / 騎士（以車身為原點，隨車身角度旋轉）
    ctx.save();
    ctx.translate(bike.body.position.x, bike.body.position.y);
    ctx.rotate(bike.body.angle);

    // 氮氣噴焰（車尾）
    if (nitroActive) {
      ctx.fillStyle = COLORS.nitro;
      ctx.beginPath();
      ctx.moveTo(-30, 2);
      ctx.lineTo(-30 - (12 + Math.random() * 10), 0);
      ctx.lineTo(-30, -4);
      ctx.closePath();
      ctx.fill();
    }

    // 避震前叉（前輪方向）
    ctx.strokeStyle = '#cdd5dd'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(30, 16); ctx.stroke();
    // 後避震
    ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(-30, 16); ctx.stroke();

    // 車架 + 油箱 + 座墊
    ctx.fillStyle = COLORS.bike;
    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.lineTo(18, -2);
    ctx.lineTo(18, 6);
    ctx.lineTo(-30, 8);
    ctx.closePath();
    ctx.fill();
    // 座墊
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(-30, -6, 22, 6);
    // 把手
    ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(22, -2); ctx.lineTo(30, -10); ctx.stroke();

    // 騎士（紅衣）
    ctx.fillStyle = COLORS.rider;
    // 軀幹
    ctx.save();
    ctx.translate(-6, -10);
    ctx.rotate(-0.3);
    ctx.fillRect(-5, -10, 12, 18);
    ctx.restore();
    // 頭 + 安全帽
    ctx.fillStyle = '#f0d9b5';
    ctx.beginPath(); ctx.arc(2, -22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.rider;
    ctx.beginPath(); ctx.arc(2, -23, 6, Math.PI, 0); ctx.fill();
    // 手臂 → 把手
    ctx.strokeStyle = COLORS.rider; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(26, -6); ctx.stroke();
    // 腿 → 踏板
    ctx.strokeStyle = '#1f2a44'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(-2, 8); ctx.stroke();

    ctx.restore();
  }

  // 右上迷你地圖（螢幕固定座標）
  drawMinimap(ctx, game, W, H) {
    const pts = game.terrain.points;
    if (!pts || !pts.length) return;
    const pw = Math.min(200, W * 0.32), ph = 70, pad = 16;
    const px0 = W - pw - pad, py0 = pad;

    ctx.save();
    // 面板
    ctx.fillStyle = 'rgba(13,17,23,0.7)';
    ctx.strokeStyle = 'rgba(230,237,243,0.25)';
    ctx.lineWidth = 1;
    ctx.fillRect(px0, py0, pw, ph);
    ctx.strokeRect(px0, py0, pw, ph);

    // 計算 y 範圍
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
    const rangeY = (maxY - minY) || 1;
    const totalW = game.terrain.totalWidth || 1;
    const mapX = (x) => px0 + (x / totalW) * pw;
    const mapY = (y) => py0 + ph - ((y - minY) / rangeY) * ph;

    // 折線（取樣降密度）
    const stride = Math.max(1, Math.floor(pts.length / 200));
    ctx.strokeStyle = COLORS.track;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mapX(pts[0].x), mapY(pts[0].y));
    for (let i = stride; i < pts.length; i += stride) ctx.lineTo(mapX(pts[i].x), mapY(pts[i].y));
    ctx.stroke();

    // 目前位置點：以 bike.x 比例找最接近的賽道點求高度
    const bx = Math.max(0, Math.min(totalW, game.bike.position.x));
    const idx = Math.round((bx / totalW) * (pts.length - 1));
    ctx.fillStyle = COLORS.coin;
    ctx.beginPath();
    ctx.arc(mapX(bx), mapY(pts[idx].y), 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
