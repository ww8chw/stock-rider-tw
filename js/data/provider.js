// js/data/provider.js — 資料層 adapter
const BASE = 'js/data/bundled/';

export class BundledProvider {
  async list() {
    const res = await fetch(BASE + 'index.json');
    return res.json(); // [{ticker,name,file}]
  }
  async load(ticker) {
    const items = await this.list();
    const meta = items.find((s) => s.ticker === ticker);
    if (!meta) throw new Error(`找不到內建股票 ${ticker}`);
    const res = await fetch(BASE + meta.file);
    const data = await res.json();
    return {
      ticker: data.ticker, name: data.name, dates: data.dates,
      opens: data.opens, highs: data.highs, lows: data.lows, closes: data.closes,
    };
  }
}

// 預留：之後串台股 API（需處理 CORS / proxy）
export class ApiProvider {
  async list() { throw new Error('ApiProvider 尚未實作'); }
  async load(/* ticker */) { throw new Error('ApiProvider 尚未實作'); }
}

export function getProvider() {
  return new BundledProvider();
}
