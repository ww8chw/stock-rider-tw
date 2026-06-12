// tools/fetch-data.mjs
// 用法: node tools/fetch-data.mjs 2330 台積電
//       node tools/fetch-data.mjs TWII 加權指數 --index
import { writeFileSync } from 'node:fs';

const ticker = process.argv[2];
const name = process.argv[3] || ticker;
const isIndex = process.argv.includes('--index');
if (!ticker) { console.error('用法: node tools/fetch-data.mjs <股號> <股名> [--index]'); process.exit(1); }

const symbol = isIndex ? '%5ETWII' : `${ticker}.TW`;
const period1 = Math.floor(new Date('2020-01-01').getTime() / 1000);
const period2 = Math.floor(Date.now() / 1000);
const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}` +
  `?period1=${period1}&period2=${period2}&interval=1d`;

const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
const json = await res.json();
const result = json.chart.result[0];
const q = result.indicators.quote[0];
const rows = result.timestamp
  .map((t, i) => ({ t, o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i] }))
  .filter((d) => d.o != null && d.h != null && d.l != null && d.c != null);

const r2 = (x) => Math.round(x * 100) / 100;
const out = {
  ticker, name,
  dates: rows.map((d) => new Date(d.t * 1000).toISOString().slice(0, 10)),
  opens: rows.map((d) => r2(d.o)),
  highs: rows.map((d) => r2(d.h)),
  lows: rows.map((d) => r2(d.l)),
  closes: rows.map((d) => r2(d.c)),
};
writeFileSync(`js/data/bundled/${ticker}.json`, JSON.stringify(out));
console.log(`已寫入 ${ticker}.json，共 ${out.closes.length} 個交易日`);
