import test from 'node:test';
import assert from 'node:assert';
import { resolveEvents } from '../js/events.js';

const events = [
  { date: '2020-03-19', emoji: '📉', label: 'A' },
  { date: '2021-05-15', emoji: '🚨', label: 'B' },
  { date: '2030-01-01', emoji: '🔮', label: '未來（超出範圍）' },
];

test('只回傳落在日期範圍內的事件', () => {
  const dates = ['2020-01-02', '2020-03-19', '2020-06-01', '2021-12-31'];
  const out = resolveEvents(dates, events);
  assert.strictEqual(out.length, 2);
  assert.deepStrictEqual(out.map((e) => e.label), ['A', 'B']);
});

test('對應到第一個 >= 事件日的交易日索引', () => {
  // 事件日 2020-03-19 缺交易日，應落到 2020-03-20
  const dates = ['2020-03-18', '2020-03-20', '2020-03-23'];
  const out = resolveEvents(dates, [events[0]]);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].dayIndex, 1);
  assert.strictEqual(out[0].date, '2020-03-20');
});

test('空陣列不崩潰', () => {
  assert.deepStrictEqual(resolveEvents([], events), []);
  assert.deepStrictEqual(resolveEvents(undefined, events), []);
});
