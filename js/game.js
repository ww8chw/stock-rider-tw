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
      // 地形矩形厚 24，往下移半厚度(12)使「頂面」對齊渲染的頂點線，避免車子看起來浮空
      const seg = Bodies.rectangle(cx, -cy + 12, len, 24, { isStatic: true, friction: 1, angle: -angle, label: 'ground' });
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
    const step = Math.min(dtMs, 32);
    this.bike.applyInput(input);
    Engine.update(this.engine, step);

    // 翻車：車身角度接近上下顛倒持續一段時間
    const a = Math.abs(((this.bike.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const upside = a > 2.2 && a < 4.0;
    if (upside) { this.crashTimer += step; }
    else { this.crashTimer = 0; }
    if (this.crashTimer > 1500) { this.crashes++; this.crashTimer = 0; this.respawn(); }

    // 完賽：抵達線圖最右端
    const endX = this.terrain.totalWidth;
    if (this.bike.position.x >= endX - 30 && !this.finished) {
      this.finished = true; this.running = false;
      this.onFinish && this.onFinish(this.result());
    }
    // 掉出地形下方 → 視為翻車重生（Matter y 往下為正，超過 200 表示墜落）
    if (this.bike.position.y > 200) { this.crashes++; this.respawn(); }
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
