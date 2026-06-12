import test from 'node:test';
import assert from 'node:assert';
import { computeScore } from '../js/scoring.js';

const W = { finishBonus: 1000, coinPoints: 50, crashPenalty: 200 };

test('基本距離分數', () => {
  assert.strictEqual(computeScore({ distance: 1234, finished: false, coins: 0, crashes: 0 }, W), 1234);
});

test('完賽加成 + 金幣', () => {
  assert.strictEqual(computeScore({ distance: 500, finished: true, coins: 3, crashes: 0 }, W), 500 + 1000 + 150);
});

test('翻車扣分', () => {
  assert.strictEqual(computeScore({ distance: 800, finished: false, coins: 0, crashes: 2 }, W), 400);
});

test('分數不為負', () => {
  assert.strictEqual(computeScore({ distance: 100, finished: false, coins: 0, crashes: 10 }, W), 0);
});

test('空中特技獎勵計入分數', () => {
  const w = { ...W, airPoints: 5 };
  const base = computeScore({ distance: 100, finished: false, coins: 0, crashes: 0, airBonus: 0 }, w);
  const withAir = computeScore({ distance: 100, finished: false, coins: 0, crashes: 0, airBonus: 10 }, w);
  assert.strictEqual(withAir - base, 50);
});
