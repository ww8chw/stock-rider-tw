// tools/fetch-all.mjs
// 批次抓取熱門上市股票，寫入 js/data/bundled/ 並重建 index.json。
// 用法: node tools/fetch-all.mjs
import { writeFileSync } from 'node:fs';

// 精選熱門上市股票（hot=true 會在首頁「熱門股」分區置頂）。
// index=true 代表抓加權指數（symbol 用 ^TWII）。
const STOCKS = [
  { ticker: 'TWII', name: '加權指數', hot: true, index: true },
  { ticker: '0050', name: '元大台灣50', hot: true },
  { ticker: '0056', name: '元大高股息', hot: true },
  { ticker: '00878', name: '國泰永續高股息', hot: true },
  { ticker: '006208', name: '富邦台50' },
  { ticker: '2330', name: '台積電', hot: true },
  { ticker: '2317', name: '鴻海', hot: true },
  { ticker: '2454', name: '聯發科', hot: true },
  { ticker: '2308', name: '台達電', hot: true },
  { ticker: '2382', name: '廣達', hot: true },
  { ticker: '2603', name: '長榮', hot: true },
  { ticker: '2412', name: '中華電', hot: true },
  { ticker: '2881', name: '富邦金', hot: true },
  { ticker: '2882', name: '國泰金', hot: true },
  { ticker: '3711', name: '日月光投控' },
  { ticker: '2303', name: '聯電' },
  { ticker: '2891', name: '中信金' },
  { ticker: '2886', name: '兆豐金' },
  { ticker: '2884', name: '玉山金' },
  { ticker: '2885', name: '元大金' },
  { ticker: '2892', name: '第一金' },
  { ticker: '2880', name: '華南金' },
  { ticker: '1216', name: '統一' },
  { ticker: '2002', name: '中鋼' },
  { ticker: '1301', name: '台塑' },
  { ticker: '1303', name: '南亞' },
  { ticker: '1326', name: '台化' },
  { ticker: '3008', name: '大立光' },
  { ticker: '2357', name: '華碩' },
  { ticker: '2379', name: '瑞昱' },
  { ticker: '3034', name: '聯詠' },
  { ticker: '2327', name: '國巨' },
  { ticker: '2609', name: '陽明' },
  { ticker: '2615', name: '萬海' },
  { ticker: '2207', name: '和泰車' },
  { ticker: '3045', name: '台灣大' },
  { ticker: '4904', name: '遠傳' },
  { ticker: '5871', name: '中租-KY' },
  { ticker: '2912', name: '統一超' },
  { ticker: '3231', name: '緯創' },
  { ticker: '2376', name: '技嘉' },
  { ticker: '3037', name: '欣興' },
  { ticker: '6669', name: '緯穎' },
  { ticker: '2356', name: '英業達' },
  { ticker: '2353', name: '宏碁' },
  { ticker: '2345', name: '智邦' },
  { ticker: '3017', name: '奇鋐' },
  { ticker: '2383', name: '台光電' },
  { ticker: '3661', name: '世芯-KY' },
  { ticker: '3443', name: '創意' },
  { ticker: '2049', name: '上銀' },
  { ticker: '1590', name: '亞德客-KY' },
  { ticker: '2474', name: '可成' },
  { ticker: '2301', name: '光寶科' },
  { ticker: '2324', name: '仁寶' },
  { ticker: '2347', name: '聯強' },
  { ticker: '2377', name: '微星' },
  { ticker: '2395', name: '研華' },
  { ticker: '6505', name: '台塑化' },
  { ticker: '1101', name: '台泥' },
  { ticker: '1102', name: '亞泥' },
  { ticker: '1402', name: '遠東新' },
  { ticker: '2105', name: '正新' },
  { ticker: '2201', name: '裕隆' },
  { ticker: '9904', name: '寶成' },
  { ticker: '9910', name: '豐泰' },
  { ticker: '2542', name: '興富發' },
  { ticker: '5880', name: '合庫金' },
  { ticker: '2887', name: '台新金' },
  { ticker: '2890', name: '永豐金' },
  { ticker: '2883', name: '開發金' },
  { ticker: '2801', name: '彰銀' },
  { ticker: '5876', name: '上海商銀' },
  { ticker: '2618', name: '長榮航' },
  { ticker: '2610', name: '華航' },
  { ticker: '1605', name: '華新' },
  { ticker: '2027', name: '大成鋼' },
  { ticker: '1722', name: '台肥' },
  { ticker: '6415', name: '矽力-KY' },
  { ticker: '8046', name: '南電' },
  { ticker: '4938', name: '和碩' },
  { ticker: '3023', name: '信邦' },
  { ticker: '3035', name: '智原' },
  { ticker: '6239', name: '力成' },
  { ticker: '2344', name: '華邦電' },
  { ticker: '2408', name: '南亞科' },
  { ticker: '5269', name: '祥碩' },
  { ticker: '8454', name: '富邦媒' },
  { ticker: '9921', name: '巨大' },
  { ticker: '9914', name: '美利達' },
  { ticker: '1476', name: '儒鴻' },
  { ticker: '1707', name: '葡萄王' },
  { ticker: '2727', name: '王品' },
  { ticker: '9941', name: '裕融' },
  { ticker: '2731', name: '雄獅' },
  { ticker: '6770', name: '力積電' },
  { ticker: '4919', name: '新唐' },
  { ticker: '2368', name: '金像電' },
  { ticker: '1519', name: '華城' },
  { ticker: '1513', name: '中興電' },
  { ticker: '5274', name: '信驊', otc: true }, // 上櫃股，需用 .TWO 後綴
];

const period1 = Math.floor(new Date('2020-01-01').getTime() / 1000);
const period2 = Math.floor(Date.now() / 1000);
const r2 = (x) => Math.round(x * 100) / 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOne(s) {
  const symbol = s.index ? '%5ETWII' : `${s.ticker}.${s.otc ? 'TWO' : 'TW'}`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}` +
    `?period1=${period1}&period2=${period2}&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const result = json.chart?.result?.[0];
  if (!result) throw new Error('無資料');
  const q = result.indicators.quote[0];
  const rows = result.timestamp
    .map((t, i) => ({ t, o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i] }))
    .filter((d) => d.o != null && d.h != null && d.l != null && d.c != null);
  if (rows.length < 100) throw new Error(`資料過少 (${rows.length})`);
  const out = {
    ticker: s.ticker, name: s.name,
    dates: rows.map((d) => new Date(d.t * 1000).toISOString().slice(0, 10)),
    opens: rows.map((d) => r2(d.o)),
    highs: rows.map((d) => r2(d.h)),
    lows: rows.map((d) => r2(d.l)),
    closes: rows.map((d) => r2(d.c)),
  };
  writeFileSync(`js/data/bundled/${s.ticker}.json`, JSON.stringify(out));
  return { n: rows.length, lastClose: out.closes[out.closes.length - 1] };
}

const index = [];
let okN = 0, failN = 0;
for (const s of STOCKS) {
  try {
    const { n, lastClose } = await fetchOne(s);
    const entry = { ticker: s.ticker, name: s.name, file: `${s.ticker}.json` };
    if (s.hot) entry.hot = true;
    if (!s.index) entry._lastClose = lastClose; // 暫存最新股價，用來推算股王股后（加權指數排除）
    index.push(entry);
    okN++;
    console.log(`✓ ${s.ticker} ${s.name} (${n} 交易日)`);
  } catch (e) {
    failN++;
    console.error(`✗ ${s.ticker} ${s.name}: ${e.message}`);
  }
  await sleep(350); // 避免 Yahoo 限流
}

// 股王股后：最新收盤價最高的兩檔個股，自動置入熱門股。
const ranked = index.filter((e) => e._lastClose != null)
  .sort((a, b) => b._lastClose - a._lastClose);
const [king, queen] = ranked;
if (king) { king.hot = true; console.log(`👑 股王 ${king.ticker} ${king.name} (${king._lastClose})`); }
if (queen) { queen.hot = true; console.log(`👸 股后 ${queen.ticker} ${queen.name} (${queen._lastClose})`); }
for (const e of index) delete e._lastClose; // 暫存欄位不寫進 index.json

writeFileSync('js/data/bundled/index.json', JSON.stringify(index, null, 2) + '\n');
console.log(`\n完成：成功 ${okN}、失敗 ${failN}，index.json 共 ${index.length} 檔`);
