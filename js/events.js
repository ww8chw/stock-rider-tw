// js/events.js — 歷史市場事件（純資料 + 純對應邏輯）
// 日期皆為 ISO 'YYYY-MM-DD'，可直接字串比較（升序）。

export const MARKET_EVENTS = [
  { date: '2020-01-21', emoji: '🦠', label: '台灣首例新冠確診' },
  { date: '2020-03-19', emoji: '📉', label: '全球封城・股市熔斷' },
  { date: '2020-03-23', emoji: '🏦', label: '聯準會降息至零' },
  { date: '2020-04-20', emoji: '🛢️', label: '國際油價跌至負值' },
  { date: '2020-11-09', emoji: '💉', label: '輝瑞疫苗捷報・股市大漲' },
  { date: '2021-01-27', emoji: '🦍', label: 'GameStop 散戶軋空大戰' },
  { date: '2021-04-28', emoji: '📈', label: '台股首破 17000 點' },
  { date: '2021-05-15', emoji: '🚨', label: '雙北三級警戒' },
  { date: '2021-05-19', emoji: '🔴', label: '全國升三級警戒' },
  { date: '2021-07-22', emoji: '🇨🇳', label: '中國監管・中概股重挫' },
  { date: '2021-07-27', emoji: '🔓', label: '三級降二級・微解封' },
  { date: '2022-01-05', emoji: '🚀', label: '台股創 18619 高點' },
  { date: '2022-02-24', emoji: '💣', label: '俄烏戰爭爆發' },
  { date: '2022-03-17', emoji: '📈', label: '聯準會啟動升息' },
  { date: '2022-06-13', emoji: '🐻', label: '美股正式進入熊市' },
  { date: '2022-09-28', emoji: '💷', label: '英債危機・全球債市動盪' },
  { date: '2022-10-13', emoji: '🛬', label: '邊境解封・免隔離入境' },
  { date: '2022-10-25', emoji: '🐻', label: '升息熊市低點' },
  { date: '2022-11-11', emoji: '💸', label: 'FTX 加密交易所崩盤' },
  { date: '2023-03-10', emoji: '💥', label: '矽谷銀行倒閉' },
  { date: '2023-03-19', emoji: '🇨🇭', label: '瑞士信貸遭併購' },
  { date: '2023-05-05', emoji: '😷', label: 'WHO 解除疫情緊急狀態' },
  { date: '2023-05-25', emoji: '🤖', label: 'AI 浪潮・輝達引爆' },
  { date: '2023-07-26', emoji: '🏔️', label: '聯準會升息至 22 年高點' },
  { date: '2023-10-07', emoji: '⚔️', label: '以巴衝突爆發' },
  { date: '2024-01-13', emoji: '🗳️', label: '台灣總統大選' },
  { date: '2024-03-21', emoji: '🎉', label: '台股首破 2 萬點' },
  { date: '2024-04-14', emoji: '🚀', label: '伊朗首次空襲以色列' },
  { date: '2024-06-18', emoji: '👑', label: '輝達市值登全球第一' },
  { date: '2024-08-05', emoji: '📉', label: '日圓套利平倉・全球股災' },
  { date: '2024-09-18', emoji: '✂️', label: '聯準會四年來首次降息' },
  { date: '2024-09-19', emoji: '🏠', label: '台灣央行第七波房貸管制' },
  { date: '2024-10-01', emoji: '🚀', label: '伊朗飛彈襲擊以色列' },
  { date: '2024-11-06', emoji: '🇺🇸', label: '川普當選美國總統' },
  { date: '2025-01-27', emoji: '🐳', label: 'DeepSeek 衝擊・AI 股重挫' },
  { date: '2025-04-02', emoji: '📜', label: '川普宣布對等關稅' },
  { date: '2025-04-07', emoji: '⚡', label: '對等關稅股災・台股重挫' },
  { date: '2025-04-09', emoji: '⏸️', label: '關稅暫緩 90 天・股市反彈' },
  { date: '2025-06-22', emoji: '🪖', label: '川普下令空襲伊朗核設施' },
  { date: '2025-06-23', emoji: '🛢️', label: '伊朗封鎖荷姆茲海峽' },
  { date: '2026-01-05', emoji: '🎊', label: '台股首破 3 萬點' },
  { date: '2026-05-04', emoji: '🏆', label: '台股首破 4 萬點' },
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
