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
    this.nitroFuel = 100; this.elapsedMs = 0; this.airBonus = 0; this.airMs = 0;
    this.nitroActive = false; this.groundContacts = 0;

    this.terrain = buildTerrain(stockData, TERRAIN);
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

    // 碰撞：吃金幣 + 追蹤輪胎接地數（判斷空中）
    Events.on(this.engine, 'collisionStart', (ev) => {
      for (const pair of ev.pairs) {
        const coin = [pair.bodyA, pair.bodyB].find((b) => b.label === 'coin' && !b.collected);
        if (coin) { coin.collected = true; this.coinsCollected++; }
        const labels = [pair.bodyA.label, pair.bodyB.label];
        if (labels.includes('wheel') && labels.includes('ground')) this.groundContacts++;
      }
    });
    Events.on(this.engine, 'collisionEnd', (ev) => {
      for (const pair of ev.pairs) {
        const labels = [pair.bodyA.label, pair.bodyB.label];
        if (labels.includes('wheel') && labels.includes('ground')) {
          this.groundContacts = Math.max(0, this.groundContacts - 1);
        }
      }
    });

    this.running = true;
  }

  update(input, dtMs) {
    if (!this.running) return;
    const step = Math.min(dtMs, 32);
    this.elapsedMs += step;

    // 氮氣：有油才生效；使用中遞減、未用時緩慢回充。不直接改 input（按鍵長按狀態不可被覆寫）。
    const wantNitro = input.nitro && this.nitroFuel > 0;
    this.nitroActive = wantNitro;
    if (wantNitro) this.nitroFuel = Math.max(0, this.nitroFuel - step * 0.05);
    else this.nitroFuel = Math.min(100, this.nitroFuel + step * 0.02);

    this.bike.applyInput({ ...input, nitro: wantNitro });
    Engine.update(this.engine, step);

    // 翻車：車身角度接近上下顛倒持續一段時間
    const a = Math.abs(((this.bike.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const upside = a > 2.2 && a < 4.0;
    if (upside) { this.crashTimer += step; }
    else { this.crashTimer = 0; }
    if (this.crashTimer > 1500) { this.crashes++; this.crashTimer = 0; this.respawn(); }

    // 空中時間與乾淨落地獎勵
    if (this.groundContacts === 0) {
      this.airMs += step;
    } else {
      if (this.airMs > 250) {
        const level = a < 0.4 || a > (Math.PI * 2 - 0.4); // 落地時車身接近水平
        if (level) this.airBonus += Math.round(this.airMs / 100);
      }
      this.airMs = 0;
    }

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

  // 由 bike.x 反查目前日期、股價、相對首日漲跌幅，供 HUD 使用
  currentInfo() {
    const i = this.terrain.xToDay(this.bike.position.x);
    const price = this.terrain.priceAt(i);
    const first = this.terrain.priceAt(0);
    const pct = first ? ((price - first) / first) * 100 : 0;
    return { date: this.terrain.dates[i] || '', price, pct, airborne: this.airMs > 0 };
  }

  result() {
    return {
      distance: this.distance,
      finished: this.finished,
      coins: this.coinsCollected,
      crashes: this.crashes,
      airBonus: this.airBonus,
      score: computeScore({ distance: this.distance, finished: this.finished, coins: this.coinsCollected, crashes: this.crashes, airBonus: this.airBonus }, SCORING),
    };
  }
}
