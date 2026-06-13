// js/terrain.js — 純邏輯：價格序列 → 可騎賽道頂點
// 世界座標：x 向右遞增，y 越大代表地勢越高。

function movingAverage(values, window) {
  if (window <= 1) return values.slice();
  const half = Math.floor(window / 2);
  return values.map((_, i) => {
    let sum = 0, n = 0;
    for (let k = i - half; k <= i + half; k++) {
      if (k >= 0 && k < values.length) { sum += values[k]; n++; }
    }
    return sum / n;
  });
}

// Catmull-Rom：在 p1,p2 之間插值，p0/p3 為前後控制點
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

export function buildTerrain(input, opts) {
  const { dxPerDay, worldHeight, baseY, smoothWindow, subdivisions, maxSlope } = opts;

  // 接受純收盤陣列（向後相容）或含 OHLC 的 stockData 物件
  const data = Array.isArray(input) ? { closes: input } : input;
  const prices = data.closes;

  // 1. 正規化價格到 [baseY, baseY+worldHeight]（蠟燭沿用同一映射以對齊賽道線）
  //    採對數刻度：長期暴漲股（如長榮 22→560）的每日%波動才會等比例可見，早期不會被壓成一條線。
  const safeLog = (p) => Math.log(Math.max(p, 1e-6)); // 防 log(0)/負值（實際股價不會發生）
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const logMin = safeLog(min);
  const logRange = (safeLog(max) - logMin) || 1; // 防除以 0（平坦）
  const priceToY = (p) => baseY + ((safeLog(p) - logMin) / logRange) * worldHeight;
  const normY = prices.map(priceToY);

  // 2. 移動平均平滑
  const smoothY = movingAverage(normY, smoothWindow);

  // 3. Catmull-Rom 細分，讓頂點圓滑、不卡尖角
  const dense = [];
  for (let i = 0; i < smoothY.length - 1; i++) {
    const y0 = smoothY[Math.max(0, i - 1)];
    const y1 = smoothY[i];
    const y2 = smoothY[i + 1];
    const y3 = smoothY[Math.min(smoothY.length - 1, i + 2)];
    const steps = Math.max(1, subdivisions);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const x = (i + t) * dxPerDay;
      const y = catmullRom(y0, y1, y2, y3, t);
      dense.push({ x, y });
    }
  }
  dense.push({ x: (smoothY.length - 1) * dxPerDay, y: smoothY[smoothY.length - 1] });

  // 4. 斜率限制：超過 maxSlope 就把該點 y 拉回界限，並夾在範圍內
  const points = [dense[0]];
  for (let i = 1; i < dense.length; i++) {
    const prev = points[i - 1];
    const dx = dense[i].x - prev.x;
    let y = dense[i].y;
    const maxDy = maxSlope * dx;
    if (y - prev.y > maxDy) y = prev.y + maxDy;
    else if (prev.y - y > maxDy) y = prev.y - maxDy;
    y = Math.max(baseY, Math.min(baseY + worldHeight, y));
    points.push({ x: dense[i].x, y });
  }

  // 5. 分段顏色（依斜率方向）
  const segments = [];
  for (let i = 1; i < points.length; i++) {
    const dy = points[i].y - points[i - 1].y;
    const dir = dy > 0.01 ? 'up' : dy < -0.01 ? 'down' : 'flat';
    segments.push({ x1: points[i - 1].x, y1: points[i - 1].y, x2: points[i].x, y2: points[i].y, dir });
  }

  // 6. 金幣：局部高點（前後皆較低）
  const coins = [];
  for (let i = 2; i < points.length - 2; i++) {
    if (points[i].y > points[i - 2].y && points[i].y > points[i + 2].y) {
      coins.push({ x: points[i].x, y: points[i].y + 30 });
      i += 3; // 避免相鄰金幣太密
    }
  }

  // 7. 蠟燭（與賽道線同一 x/y 映射），供渲染真實 K 線
  const dayToX = (i) => i * dxPerDay;
  const xToDay = (x) => Math.max(0, Math.min(prices.length - 1, Math.round(x / dxPerDay)));
  const priceAt = (i) => prices[Math.max(0, Math.min(prices.length - 1, i))];
  const hasOHLC = Array.isArray(data.opens) && Array.isArray(data.highs) && Array.isArray(data.lows);
  const candles = hasOHLC ? prices.map((c, i) => ({
    x: dayToX(i),
    dayIndex: i,
    openY: priceToY(data.opens[i]),
    highY: priceToY(data.highs[i]),
    lowY: priceToY(data.lows[i]),
    closeY: priceToY(c),
    dir: c >= data.opens[i] ? 'up' : 'down',
  })) : [];

  return {
    points, segments, coins,
    totalWidth: points[points.length - 1].x,
    candles, dayToX, xToDay, priceAt,
    priceToY, minPrice: min, maxPrice: max, // 供背景價格級距橫線使用
    dates: data.dates || [],
  };
}
