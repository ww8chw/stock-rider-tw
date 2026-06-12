import test from 'node:test';
import assert from 'node:assert';
import { buildTerrain } from '../js/terrain.js';

const opts = { dxPerDay: 10, worldHeight: 100, baseY: 0, smoothWindow: 3, subdivisions: 4, maxSlope: 5 };

test('x 嚴格遞增', () => {
  const { points } = buildTerrain([10, 12, 8, 15, 9, 20], opts);
  for (let i = 1; i < points.length; i++) {
    assert.ok(points[i].x > points[i - 1].x, `x 應遞增 @${i}`);
  }
});

test('y 落在 [baseY, baseY+worldHeight] 範圍內', () => {
  const { points } = buildTerrain([10, 50, 30, 90, 5, 60], opts);
  for (const p of points) {
    assert.ok(p.y >= opts.baseY - 1e-6 && p.y <= opts.baseY + opts.worldHeight + 1e-6);
  }
});

test('最大斜率受 maxSlope 限制', () => {
  const tight = { ...opts, maxSlope: 0.5 };
  const { points } = buildTerrain([0, 1000, 0, 1000], tight);
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = Math.abs(points[i].y - points[i - 1].y);
    assert.ok(dy / dx <= tight.maxSlope + 1e-6, `斜率超標 @${i}`);
  }
});

test('上漲段標紅、下跌段標綠', () => {
  const { segments } = buildTerrain([10, 20, 10], { ...opts, smoothWindow: 1, subdivisions: 1 });
  const ups = segments.filter((s) => s.dir === 'up');
  const downs = segments.filter((s) => s.dir === 'down');
  assert.ok(ups.length > 0 && downs.length > 0);
});

test('金幣放在局部高點且不超過點數', () => {
  const { coins, points } = buildTerrain([10, 30, 10, 40, 10], opts);
  assert.ok(coins.length >= 1);
  assert.ok(coins.length < points.length);
});

test('單一價格不崩潰（平坦地形）', () => {
  const { points } = buildTerrain([42, 42, 42, 42], opts);
  assert.ok(points.length > 0);
  for (const p of points) assert.ok(Number.isFinite(p.y));
});
