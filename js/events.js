// js/events.js — 歷史市場事件（純資料 + 純對應邏輯）
// 日期皆為 ISO 'YYYY-MM-DD'，可直接字串比較（升序）。

export const MARKET_EVENTS = [
  { date: '2020-01-21', emoji: '🦠', label: '台灣首例新冠確診' },
  { date: '2020-03-19', emoji: '📉', label: '全球封城・股市熔斷' },
  { date: '2020-03-23', emoji: '🏦', label: '聯準會降息至零' },
  { date: '2021-05-15', emoji: '🚨', label: '雙北三級警戒' },
  { date: '2022-01-05', emoji: '🚀', label: '台股創 18619 高點' },
  { date: '2022-03-17', emoji: '📈', label: '聯準會啟動升息' },
  { date: '2022-10-25', emoji: '🐻', label: '升息熊市低點' },
  { date: '2023-03-10', emoji: '💥', label: '矽谷銀行倒閉' },
  { date: '2023-05-25', emoji: '🤖', label: 'AI 浪潮・輝達引爆' },
  { date: '2024-01-13', emoji: '🗳️', label: '台灣總統大選' },
  { date: '2025-04-07', emoji: '⚡', label: '川普對等關稅股災' },
];

// dates：升序 'YYYY-MM-DD' 交易日陣列。
// 回傳落在 [first, last] 範圍內的事件，對應到「第一個 >= 事件日」的交易日索引。
export function resolveEvents(dates, events = MARKET_EVENTS) {
  if (!dates || !dates.length) return [];
  const first = dates[0], last = dates[dates.length - 1];
  const out = [];
  for (const ev of events) {
    if (ev.date < first || ev.date > last) continue;
    let idx = dates.findIndex((d) => d >= ev.date);
    if (idx < 0) idx = dates.length - 1;
    out.push({ dayIndex: idx, date: dates[idx], emoji: ev.emoji, label: ev.label });
  }
  return out;
}
