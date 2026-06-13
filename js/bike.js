// js/bike.js — Matter 摩托車（Hill-Climb 風格）
const { Bodies, Body, Composite, Constraint } = Matter;

export function createBike(world, x, y) {
  const group = Body.nextGroup(true); // 同車零件不互相碰撞
  const wheelOpts = { friction: 1.3, frictionStatic: 2.5, density: 0.03, collisionFilter: { group } };

  const WHEEL_R = 16;
  const rearWheel = Bodies.circle(x - 22, y, WHEEL_R, { ...wheelOpts, label: 'wheel' });
  const frontWheel = Bodies.circle(x + 22, y, WHEEL_R, { ...wheelOpts, label: 'wheel' });
  const body = Bodies.rectangle(x, y - 8, 64, 16, {
    density: 0.008, collisionFilter: { group }, label: 'chassis',
    chamfer: { radius: 6 },
  });

  const stiff = 0.7, len = 0;
  const mk = (a, b, px) => Constraint.create({
    bodyA: a, bodyB: b, pointA: { x: px, y: 8 }, length: len, stiffness: stiff, damping: 0.7,
  });
  const c1 = mk(body, rearWheel, -22);
  const c2 = mk(body, frontWheel, 22);
  // 第二組約束限制懸吊水平位移
  const c3 = Constraint.create({ bodyA: body, bodyB: rearWheel, pointA: { x: -22, y: -2 }, length: 18, stiffness: 0.3 });
  const c4 = Constraint.create({ bodyA: body, bodyB: frontWheel, pointA: { x: 22, y: -2 }, length: 18, stiffness: 0.3 });

  Composite.add(world, [rearWheel, frontWheel, body, c1, c2, c3, c4]);

  const MAX_SPEED = 10.8;   // 輪子角速度硬上限（保險用）：兩倍上限（原 5.4）；實際很少觸頂，主要由 REAR_ACCEL 決定加速
  const NITRO_MAX_SPEED = 13.6; // 氮氣時放寬上限
  const SLIP = 0.85;       // 後輪打滑量：目標轉速 = 純滾動(v/r) + SLIP；越大加速越猛、爬坡越有力但越容易彈飛
  const FRONT_SLIP = 0.65; // 前輪打滑量（略小於後輪）：維持兩輪抓地與速度，後輪仍稍微主導
  const REAR_ACCEL = 1.2;  // 後輪每步轉速增量＝引擎扭矩/加速度（兩倍馬力）；偏後輪 → 推力偏後、不會把車頭壓下往前倒
  const FRONT_ACCEL = 0.6; // 前輪加速增量刻意維持低：前輪驅動會把車頭往下挖 → 高速往前倒，故不隨後輪加倍
  const TARGET_PITCH = -0.30; // 接地自動平衡的目標傾角（負=車頭上揚/後輪著地）；由平衡力主導姿態，與驅動力解耦
  const JUMP_V = 17;       // 跳躍瞬間上拋速度（兩倍）
  const LEAN = 0.06;

  return {
    body, rearWheel, frontWheel,
    applyInput(s) {
      const topSpeed = s.nitro ? NITRO_MAX_SPEED : MAX_SPEED;
      if (s.airborne) {
        // 空中：把兩輪轉速貼合行進速度（純滾動 ω = v / r）。
        // 否則油門會讓輪子在空中持續轉到極速，落地瞬間胎面遠快於車身 → 摩擦力暴衝把車彈飛。
        const rollOmega = body.velocity.x / WHEEL_R;
        Body.setAngularVelocity(rearWheel, rollOmega);
        Body.setAngularVelocity(frontWheel, rollOmega);
      } else {
        if (s.throttle) {
          // 兩輪驅動但後輪主導：兩輪都出力保留抓地，後輪打滑量較大 → 推力偏後 → 車頭微揚、後輪著地。
          const roll = body.velocity.x / WHEEL_R;
          const rearTarget = Math.min(topSpeed, roll + SLIP);
          const frontTarget = Math.min(topSpeed, roll + FRONT_SLIP);
          if (rearWheel.angularVelocity < rearTarget) Body.setAngularVelocity(rearWheel, Math.min(rearTarget, rearWheel.angularVelocity + REAR_ACCEL));
          if (frontWheel.angularVelocity < frontTarget) Body.setAngularVelocity(frontWheel, Math.min(frontTarget, frontWheel.angularVelocity + FRONT_ACCEL));
        }
        if (s.brake) {
          Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity * 0.85);
          Body.setAngularVelocity(frontWheel, frontWheel.angularVelocity * 0.85);
        }
        // 氮氣：水平往前猛衝（不只是提高極速）。施力在兩個輪子（貼地處），
        // 避免從車身上方施力把車頭/車尾掀起來。油量由 game 控管，耗盡時 game 會把 s.nitro 設為 false。
        if (s.nitro) {
          Body.applyForce(rearWheel, rearWheel.position, { x: 0.10, y: 0 });
          Body.applyForce(frontWheel, frontWheel.position, { x: 0.10, y: 0 });
        }
      }
      // 接地自動平衡：後輪驅動的扭矩會持續把車頭撬起 → 永遠單輪翹著（打滾／只剩一輪著地）。
      // 關鍵：目標傾角要「相對坡面」而非絕對水平。用兩輪連線估出當下地面坡度，
      // 再加一份後輪著地偏置（TARGET_PITCH，負=車頭上揚）。否則在爬坡時，鎖定絕對角度
      // 會把車頭往坡下壓 → 變成前輪挖地。改成相對坡面後，上坡也維持後輪確實著地。
      if (!s.airborne) {
        const slope = Math.atan2(
          frontWheel.position.y - rearWheel.position.y,  // Matter y 向下為正：上坡時前輪較高 → 此值<0
          frontWheel.position.x - rearWheel.position.x,
        );
        // 上坡（slope<0）：目標跟著坡面再加一份較小的後仰偏置 → 後輪確實著地，但不過度翹頭以免衝過坡頂彈飛。
        // 下坡/平地：夾在絕對 TARGET_PITCH，不跟著坡面把車頭往下栽，否則高速下坡會往前翻。
        const target = Math.min(slope + TARGET_PITCH * 0.5, TARGET_PITCH);
        let d = body.angle - target;                     // 正規化角度差到 [-π, π]
        d = ((d % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        Body.setAngularVelocity(body, body.angularVelocity - d * 0.34);
      }
      // 姿勢控制（空中也能調整以利平穩落地）
      if (s.leanLeft) Body.setAngularVelocity(body, body.angularVelocity - LEAN);
      if (s.leanRight) Body.setAngularVelocity(body, body.angularVelocity + LEAN);
      // 跳躍：整台車（車身＋兩輪）瞬間給一個上拋速度，明顯彈起。只在接地時生效，
      // 一旦離地 s.airborne 變 true 就停止，避免空中連續觸發。
      if (s.jump && !s.airborne) {
        for (const b of [body, rearWheel, frontWheel]) {
          Body.setVelocity(b, { x: b.velocity.x, y: -JUMP_V });
        }
      }
    },
    get position() { return body.position; },
    get angle() { return body.angle; },
  };
}
