// js/game.js — 遊戲狀態與 Matter 世界
import { buildTerrain } from './terrain.js';
import { createBike } from './bike.js';
import { computeScore } from './scoring.js';
import { resolveEvents } from './events.js';
import { TERRAIN, SCORING } from './config.js';

const { Engine, World, Bodies, Body, Events, Composite, Vector, Vertices } = Matter;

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
    this.airStartX = 0; this.airSpin = 0; this._prevAngle = 0;
    this.popups = []; this.banner = null; this._accum = 0;

    this.terrain = buildTerrain(stockData, TERRAIN);
    this.startX = 0;

    // 歷史事件：對應到賽道 x，並取最近賽道點的高度立旗
    this.events = resolveEvents(this.terrain.dates).map((e) => {
      const x = this.terrain.dayToX(e.dayIndex);
      let best = this.terrain.points[0], bd = Infinity;
      for (const p of this.terrain.points) {
        const d = Math.abs(p.x - x);
        if (d < bd) { bd = d; best = p; }
      }
      return { x, y: best.y, emoji: e.emoji, label: e.label, triggered: false };
    });

    // 地形：用相鄰頂點建立「梯形柱」（上緣貼合賽道、左右為垂直邊、底部統一）。
    // 相鄰梯形共用一條垂直邊、不重疊也不留縫，表面連續無顛簸；
    // 舊版用旋轉矩形會在每個頂點凸起/凹陷成鋸齒，導致車輪高速時被彈飛。
    const ground = [];
    const pts = this.terrain.points;
    const GROUND_BOTTOM = 600; // 地形底（Matter y 向下為正；遠低於遊戲區）
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      // 世界 y 越大越高 → Matter 畫面 y 相反（Matter y = -worldY）
      const verts = [
        { x: a.x, y: -a.y },
        { x: b.x, y: -b.y },
        { x: b.x, y: GROUND_BOTTOM },
        { x: a.x, y: GROUND_BOTTOM },
      ];
      const c = Vertices.centre(verts); // 對齊質心，讓梯形留在原位
      const seg = Bodies.fromVertices(c.x, c.y, [verts], { isStatic: true, friction: 1, label: 'ground' }, true);
      ground.push(seg);
    }
    // 起跑平台：在賽道最左端左側補一段平地，讓兩輪先落在平面上、有助跑空間，避免後輪卡在邊緣/首根陡蠟燭
    // 同樣用梯形柱，上緣與賽道首點齊平、無段差
    const PLATFORM_W = 240;
    const px0 = pts[0].x - PLATFORM_W, ptop = -pts[0].y;
    const pverts = [
      { x: px0, y: ptop },
      { x: pts[0].x, y: ptop },
      { x: pts[0].x, y: GROUND_BOTTOM },
      { x: px0, y: GROUND_BOTTOM },
    ];
    const pc = Vertices.centre(pverts);
    const platform = Bodies.fromVertices(pc.x, pc.y, [pverts], { isStatic: true, friction: 1, label: 'ground' }, true);
    ground.push(platform);
    this.platformLeftX = px0; // 供渲染畫出起跑平台
    Composite.add(this.engine.world, ground);

    // 金幣（感測器）
    this.coinBodies = this.terrain.coins.map((c) => {
      const cb = Bodies.circle(c.x, -c.y, 12, { isStatic: true, isSensor: true, label: 'coin' });
      cb.collected = false;
      return cb;
    });
    Composite.add(this.engine.world, this.coinBodies);

    // 摩托車：生在起跑平台上（賽道起點左側），保留一段助跑距離
    const first = pts[0];
    this.bike = createBike(this.engine.world, first.x - 80, -first.y - 60);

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
    // 固定時間步：把不規則的影格時間切成等長的物理步，消除卡頓/抖動
    const FIXED = 1000 / 60;
    this._accum = (this._accum || 0) + Math.min(dtMs, 100);
    const step = Math.min(dtMs, 32); // 供計時/空中/淡出等非物理邏輯使用
    this.elapsedMs += step;

    // 氮氣：有油才生效；使用中遞減、未用時緩慢回充。不直接改 input（按鍵長按狀態不可被覆寫）。
    const wantNitro = input.nitro && this.nitroFuel > 0;
    this.nitroActive = wantNitro;
    if (wantNitro) this.nitroFuel = Math.max(0, this.nitroFuel - step * 0.05);
    else this.nitroFuel = Math.min(100, this.nitroFuel + step * 0.02);

    let steps = 0;
    while (this._accum >= FIXED && steps < 5) {
      this.bike.applyInput({ ...input, nitro: wantNitro, airborne: this.groundContacts === 0 });
      Engine.update(this.engine, FIXED);
      this._accum -= FIXED;
      steps++;
    }
    if (steps === 5) this._accum = 0; // 落後太多時丟棄積欠，避免追趕造成快轉

    // 翻車：車身角度接近上下顛倒持續一段時間
    const a = Math.abs(((this.bike.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const upside = a > 2.2 && a < 4.0;
    if (upside) { this.crashTimer += step; }
    else { this.crashTimer = 0; }
    if (this.crashTimer > 1500) { this.crashes++; this.crashTimer = 0; this.respawn(); }

    // 空中：累積時間、水平移動距離、旋轉量（供翻圈/長跳判定）
    if (this.groundContacts === 0) {
      if (this.airMs === 0) {            // 剛離地
        this.airStartX = this.bike.position.x;
        this.airSpin = 0;
        this._prevAngle = this.bike.angle;
      }
      this.airMs += step;
      let d = this.bike.angle - this._prevAngle; // 正規化角度增量到 [-π, π]
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.airSpin += d;
      this._prevAngle = this.bike.angle;
    } else {
      // 落地：水平且滯空夠久才計分
      if (this.airMs > 250) {
        const level = a < 0.5 || a > (Math.PI * 2 - 0.5);
        if (level) {
          const dist = Math.abs(this.bike.position.x - this.airStartX);
          const flips = Math.floor(Math.abs(this.airSpin) / (Math.PI * 2));
          let units = Math.round(this.airMs / 100);   // 滯空時間
          const tags = [];
          if (flips >= 1) { units += flips * 10; tags.push(`翻圈 x${flips}`); }
          if (dist > 200) { units += Math.round(dist / 30); tags.push('大跳'); }
          if (units > 0) {
            this.airBonus += units;
            const pts = units * (SCORING.airPoints || 1);
            const text = tags.length ? `${tags.join(' ')} +${pts}` : `+${pts}`;
            this.addPopup(text);
          }
        }
      }
      this.airMs = 0;
    }

    // 觸發歷史事件橫幅（騎到事件 x 第一次）
    for (const e of this.events) {
      if (!e.triggered && this.bike.position.x >= e.x) {
        e.triggered = true;
        this.banner = { emoji: e.emoji, label: e.label, untilMs: this.elapsedMs + 3000 };
      }
    }

    // 浮動加分隨時間上浮、淡出
    for (const p of this.popups) { p.age += step; p.y -= step * 0.03; }
    this.popups = this.popups.filter((p) => p.age < p.life);

    // 完賽：抵達線圖最右端
    const endX = this.terrain.totalWidth;
    if (this.bike.position.x >= endX - 30 && !this.finished) {
      this.finished = true; this.running = false;
      this.onFinish && this.onFinish(this.result());
    }
    // 掉出地形下方 → 視為翻車重生（Matter y 往下為正，超過 200 表示墜落）
    if (this.bike.position.y > 200) { this.crashes++; this.respawn(); }
  }

  // 在車身上方加一個浮動加分（世界座標，y 往上為負）
  addPopup(text) {
    this.popups.push({ text, x: this.bike.position.x, y: this.bike.position.y - 40, age: 0, life: 1200 });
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
