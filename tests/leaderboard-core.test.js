import test from 'node:test';
import assert from 'node:assert';
import { qualifiesTop3, insertEntry } from '../js/leaderboard-core.js';

test('排行榜不滿 3 筆一律可進榜', () => {
  assert.strictEqual(qualifiesTop3(10, []), true);
  assert.strictEqual(qualifiesTop3(10, [{ score: 100 }, { score: 50 }]), true);
});

test('分數高於第三名才進前三', () => {
  const top = [{ score: 300 }, { score: 200 }, { score: 100 }];
  assert.strictEqual(qualifiesTop3(150, top), true);
  assert.strictEqual(qualifiesTop3(100, top), false);
  assert.strictEqual(qualifiesTop3(99, top), false);
});

test('insertEntry 依分數插入並維持降冪', () => {
  const top = [{ score: 300 }, { score: 100 }];
  const out = insertEntry({ score: 200, nickname: 'a' }, top);
  assert.deepStrictEqual(out.map((e) => e.score), [300, 200, 100]);
});
