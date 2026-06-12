// js/scoring.js — 純邏輯
export function computeScore({ distance, finished, coins, crashes }, weights) {
  const base = Math.round(distance);
  const finishBonus = finished ? weights.finishBonus : 0;
  const coinPoints = coins * weights.coinPoints;
  const crashPenalty = crashes * weights.crashPenalty;
  return Math.max(0, base + finishBonus + coinPoints - crashPenalty);
}
