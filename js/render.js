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
