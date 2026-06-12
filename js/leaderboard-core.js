// js/leaderboard-core.js — 純邏輯，topScores 須為降冪排序
export function qualifiesTop3(score, topScores) {
  if (topScores.length < 3) return true;
  return score > topScores[2].score;
}

export function insertEntry(entry, topScores) {
  const out = [...topScores, entry].sort((a, b) => b.score - a.score);
  return out;
}
