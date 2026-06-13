// js/bike.js — Matter 摩托車（Hill-Climb 風格）
const { Bodies, Body, Composite, Constraint } = Matter;

export function createBike(world, x, y) {
  const group = Body.nextGroup(true); // 同車零件不互相碰撞
  const wheelOpts = { friction: 1, frictionStatic: 2, density: 0.03, collisionFilter: { group } };

  const rearWheel = Bodies.circle(x - 22, y, 16, { ...wheelOpts, label: 'wheel' });
  const frontWheel = Bodies.circle(x + 22, y, 16, { ...wheelOpts, label: 'wheel' });
  const body = Bodies.rectangle(x, y - 8, 64, 16, {
    density: 0.008, collisionFilter: { group }, label: 'chassis',
    chamfer: { radius: 6 },
  });

  const stiff = 0.7, len = 0;
  const mk = (a, b, px) => Constraint.create({
    bodyA: a, bodyB: b, pointA: { x: px, y: 8 }, length: len, stiffness: stiff, damping: 0.2,
  });
  const c1 = mk(body, rearWheel, -22);
  const c2 = mk(body, frontWheel, 22);
  // 第二組約束限制懸吊水平位移
  const c3 = Constraint.create({ bodyA: body, bodyB: rearWheel, pointA: { x: -22, y: -2 }, length: 18, stiffness: 0.3 });
  const c4 = Constraint.create({ bodyA: body, bodyB: frontWheel, pointA: { x: 22, y: -2 }, length: 18, stiffness: 0.3 });

  Composite.add(world, [rearWheel, frontWheel, body, c1, c2, c3, c4]);

  const MAX_SPEED = 3.6;    // 後輪角速度上限（馬力再 ×3：陡坡更有勁、爬升更快）
  const NITRO_MAX_SPEED = 4.8; // 氮氣時放寬上限
  const LEAN = 0.06;

  return {
    body, rearWheel, frontWheel,
    applyInput(s) {
      const topSpeed = s.nitro ? NITRO_MAX_SPEED : MAX_SPEED;
      if (s.throttle) {
        // 兩輪驅動：前後輪同時加速，牽引力分散貼地，不會只靠後輪扭力把車頭掀飛
        if (rearWheel.angularVelocity < topSpeed) Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity + 0.5);
        if (frontWheel.angularVelocity < topSpeed) Body.setAngularVelocity(frontWheel, frontWheel.angularVelocity + 0.5);
      }
      if (s.brake) {
        Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity * 0.85);
        Body.setAngularVelocity(frontWheel, frontWheel.angularVelocity * 0.85);
      }
      // 氮氣：沿車身朝前施加額外推力（油量由 game 控管，耗盡時 game 會把 s.nitro 設為 false）
      if (s.nitro) {
        const a = body.angle;
        Body.applyForce(body, body.position, { x: Math.cos(a) * 0.015, y: Math.sin(a) * 0.015 });
      }
      if (s.leanLeft) Body.setAngularVelocity(body, body.angularVelocity - LEAN);
      if (s.leanRight) Body.setAngularVelocity(body, body.angularVelocity + LEAN);
      if (s.jump && Math.abs(body.angularVelocity) < 0.2) {
        Body.applyForce(body, body.position, { x: 0, y: -0.09 });
      }
    },
    get position() { return body.position; },
    get angle() { return body.angle; },
  };
}
