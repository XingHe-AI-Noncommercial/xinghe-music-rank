// ---- 开发者模式：复制前 20 名（本周/上周排名、在榜周数、最高排名、周环比、四键互动） ----
import { json, fail, periodStart, UNIT, safe, requireAdmin } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  const P0 = periodStart(new Date());
  const N = 26; // 往前 26 个周期（约一年）
  const p0 = new Date(P0 + 'T00:00:00Z');
  const periods = [];
  for (let i = 0; i < N; i++) periods.push(new Date(p0.getTime() - i * 14 * 86400000).toISOString().slice(0, 10));
  const ph = periods.map(() => '?').join(',');

  const tracks = (await env.DB.prepare(
    `SELECT id, bv, title, title_ja, artist, singer, published_at, period, adjust_points
     FROM tracks WHERE status='approved' AND period IN (${ph})`
  ).bind(...periods).all()).results || [];
  const votes = (await env.DB.prepare(
    `SELECT track_id, period,
        SUM(CASE WHEN vtype='play'    THEN points ELSE 0 END) p_plays,
        SUM(CASE WHEN vtype='like'    THEN points ELSE 0 END) p_likes,
        SUM(CASE WHEN vtype='collect' THEN points ELSE 0 END) p_collects,
        SUM(CASE WHEN vtype='coin'    THEN points ELSE 0 END) p_coins,
        SUM(points) total
     FROM votes WHERE period IN (${ph}) GROUP BY track_id, period`
  ).bind(...periods).all()).results || [];

  const voteBy = new Map(); // `${period}|${track_id}` -> 投票合计
  for (const v of votes) voteBy.set(v.period + '|' + v.track_id, v);

  const perPeriod = new Map(); // period -> [{bv, score, ...}]（已按得分排序）
  for (const t of tracks) {
    const v = voteBy.get(t.period + '|' + t.id);
    const score = (v ? v.total : 0) + (t.adjust_points || 0);
    if (!perPeriod.has(t.period)) perPeriod.set(t.period, []);
    perPeriod.get(t.period).push({
      bv: t.bv, title: t.title, title_ja: t.title_ja || '', artist: t.artist || '',
      singer: t.singer || '', published_at: t.published_at || '', score,
      p_plays: v ? v.p_plays : 0, p_likes: v ? v.p_likes : 0,
      p_collects: v ? v.p_collects : 0, p_coins: v ? v.p_coins : 0,
    });
  }
  for (const arr of perPeriod.values()) arr.sort((a, b) => b.score - a.score);

  const histBy = new Map(); // bv -> [{period, rank}]
  for (const [period, arr] of perPeriod) {
    arr.forEach((it, idx) => {
      if (!histBy.has(it.bv)) histBy.set(it.bv, []);
      histBy.get(it.bv).push({ period, rank: idx + 1 });
    });
  }

  const P1 = periods[1];
  const cur = (perPeriod.get(P0) || []).slice(0, 20);
  const items = cur.map((it, i) => {
    const h = histBy.get(it.bv) || [];
    const curRank = i + 1;
    const prev = h.find(x => x.period === P1);
    let weeks = 0;
    for (let k = 0; k < N; k++) { if (h.some(x => x.period === periods[k])) weeks++; else break; }
    const best = h.length ? Math.min(...h.map(x => x.rank)) : curRank;
    return {
      rank: curRank,
      last_rank: prev ? prev.rank : null,
      weeks: weeks,
      best_rank: best,
      change: prev ? curRank - prev.rank : null, // 负数 = 上升
      plays: Math.floor(it.p_plays / UNIT.play),
      likes: Math.floor(it.p_likes / UNIT.like),
      collects: Math.floor(it.p_collects / UNIT.collect),
      coins: Math.floor(it.p_coins / UNIT.coin),
      title: it.title, title_ja: it.title_ja, bv: it.bv,
      artist: it.artist, singer: it.singer, published_at: it.published_at,
      score: it.score,
    };
  });
  return json({ ok: true, period_start: P0, items });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
