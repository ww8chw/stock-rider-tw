import test from 'node:test';
import assert from 'node:assert';
import { isClean, sanitize } from '../js/profanity.js';

test('正常暱稱放行', () => {
  assert.strictEqual(isClean('飆股小王子'), true);
  assert.strictEqual(isClean('SpeedKing'), true);
});

test('中文不雅字擋下', () => {
  assert.strictEqual(isClean('幹你娘'), false);
  assert.strictEqual(isClean('智障玩家'), false);
});

test('英文不雅字擋下（大小寫不敏感）', () => {
  assert.strictEqual(isClean('FUCKyou'), false);
  assert.strictEqual(isClean('a_shit_name'), false);
});

test('空字串視為不合法', () => {
  assert.strictEqual(isClean(''), false);
  assert.strictEqual(isClean('   '), false);
});

test('sanitize 去頭尾空白並截斷 12 字', () => {
  assert.strictEqual(sanitize('  abc  '), 'abc');
  assert.strictEqual(sanitize('一二三四五六七八九十一二三'), '一二三四五六七八九十一二');
});
