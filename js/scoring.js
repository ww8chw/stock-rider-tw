// js/scoring.js — 純邏輯
export function computeScore({ distance, finished, coins, crashes, airBonus = 0 }, weights) {
  const base = Math.round(distance);
  const finishBonus = finished ? weights.finishBonus : 0;
  const coinPoints = coins * weights.coinPoints;
  const airPoints = airBonus * (weights.airPoints || 0);
  const crashPenalty = crashes * weights.crashPenalty;
  return Math.max(0, base + finishBonus + coinPoints + airPoints - crashPenalty);
}
