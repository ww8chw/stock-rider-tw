// js/leaderboard.js — Supabase 共享排行榜
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { qualifiesTop3 } from './leaderboard-core.js';
import { isClean, sanitize } from './profanity.js';

export class SupabaseLeaderboard {
  constructor() {
    this.enabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
    if (this.enabled) {
      this.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
  }

  async top(ticker, limit = 10) {
    if (!this.enabled) return [];
    const { data, error } = await this.client
      .from('scores').select('nickname, score, distance, finished')
      .eq('ticker', ticker).order('score', { ascending: false }).limit(limit);
    if (error) { console.error(error); return []; }
    return data;
  }

  async qualifies(ticker, score) {
    const top = await this.top(ticker, 3);
    return qualifiesTop3(score, top);
  }

  // 回傳 { ok, error }
  async submit(ticker, rawNickname, result) {
    if (!this.enabled) return { ok: false, error: '排行榜未設定' };
    const nickname = sanitize(rawNickname);
    if (!isClean(nickname)) return { ok: false, error: '暱稱不合規或含不雅字' };
    const { error } = await this.client.from('scores').insert({
      ticker, nickname, score: result.score, distance: result.distance, finished: result.finished,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
}
