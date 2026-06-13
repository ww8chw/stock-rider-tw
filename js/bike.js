// js/bike.js — Matter 摩托車（Hill-Climb 風格）
const { Bodies, Body, Composite, Constraint } = Matter;

export function createBike(world, x, y) {
  const group = Body.nextGroup(true); // 同車零件不互相碰撞
  const wheelOpts = { friction: 1, frictionStatic: 2, density: 0.03, collisionFilter: { group } };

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

  const MAX_SPEED = 3.6;    // 輪子角速度硬上限（保險用）
  const NITRO_MAX_SPEED = 4.8; // 氮氣時放寬上限
  const SLIP = 0.8;        // 後輪允許的打滑量：目標轉速 = 純滾動(v/r) + SLIP；越大加速越猛但越容易彈飛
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
          // 純後輪驅動：只給後輪轉速，前輪完全自由滾動。
          // 前輪不出力 → 不會在斜坡上抓地把車頭撬起後仰翻圈（打滾）。
          const rearTarget = Math.min(topSpeed, body.velocity.x / WHEEL_R + SLIP);
          if (rearWheel.angularVelocity < rearTarget) Body.setAngularVelocity(rearWheel, Math.min(rearTarget, rearWheel.angularVelocity + 0.5));
        }
        if (s.brake) {
          Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity * 0.85);
          Body.setAngularVelocity(frontWheel, frontWheel.angularVelocity * 0.85);
        }
        // 氮氣：水平往前猛衝（不只是提高極速）。施力在兩個輪子（貼地處），
        // 避免從車身上方施力把車頭/車尾掀起來。油量由 game 控管，耗盡時 game 會把 s.nitro 設為 false。
        if (s.nitro) {
          Body.applyForce(rearWheel, rearWheel.position, { x: 0.05, y: 0 });
          Body.applyForce(frontWheel, frontWheel.position, { x: 0.05, y: 0 });
        }
      }
      // 接地防翻穩定器：後輪驅動的扭矩會把車頭撬起 → 連續後仰翻圈（打滾／開頭就翻）。
      // 只在傾角超過 DEAD(~26°) 才介入，把車身拉回；一般可騎地形坡度 ≤22° 不受影響。
      if (!s.airborne) {
        let an = ((body.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (an > Math.PI) an -= Math.PI * 2; // 正規化到 [-π, π]
        const DEAD = 0.35;
        if (Math.abs(an) > DEAD) {
          const over = an - Math.sign(an) * DEAD;
          Body.setAngularVelocity(body, body.angularVelocity - over * 0.2);
        }
      }
      // 姿勢控制（空中也能調整以利平穩落地）
      if (s.leanLeft) Body.setAngularVelocity(body, body.angularVelocity - LEAN);
      if (s.leanRight) Body.setAngularVelocity(body, body.angularVelocity + LEAN);
      if (s.jump && !s.airborne && Math.abs(body.angularVelocity) < 0.2) {
        Body.applyForce(body, body.position, { x: 0, y: -0.09 });
      }
    },
    get position() { return body.position; },
    get angle() { return body.angle; },
  };
}
