// tools/fetch-data.mjs
// 用法: node tools/fetch-data.mjs 2330 台積電
import { writeFileSync } from 'node:fs';

const ticker = process.argv[2];
const name = process.argv[3] || ticker;
if (!ticker) { console.error('用法: node tools/fetch-data.mjs <股號> <股名>'); process.exit(1); }

const period1 = Math.floor(new Date('2020-01-01').getTime() / 1000);
const period2 = Math.floor(Date.now() / 1000);
const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}.TW` +
  `?period1=${period1}&period2=${period2}&interval=1d`;

const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
const json = await res.json();
const result = json.chart.result[0];
const closes = result.indicators.quote[0].close
  .map((c, i) => ({ c, t: result.timestamp[i] }))
  .filter((d) => d.c != null);

const out = {
  ticker, name,
  dates: closes.map((d) => new Date(d.t * 1000).toISOString().slice(0, 10)),
  closes: closes.map((d) => Math.round(d.c * 100) / 100),
};
writeFileSync(`js/data/bundled/${ticker}.json`, JSON.stringify(out));
console.log(`已寫入 ${ticker}.json，共 ${out.closes.length} 個交易日`);
