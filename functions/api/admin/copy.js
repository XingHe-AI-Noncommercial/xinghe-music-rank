// ---- 开发者模式：复制前 20 名（本周/上周排名、在榜周数、最高排名、周环比增长率、四键互动；Bili-Board 计分） ----
import { json, fail, periodStart, UNIT, biliScore, safe, requireAdmin, carryPeriod } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'overview'))) return fail('未授权', 401);
  await carryPeriod(env);
  const P0 = periodStart(new Date());
  const N = 26; // 往前 26 个周期（约一年）
  const p0 = new Date(P0 + 'T00:00:00Z');
  const periods = [];
  for (let i = 0; i < N; i++) periods.push(new Date(p0.getTime() - i * 7 * 86400000).toISOString().slice(0, 10));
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

  const tracksById = new Map();
  for (const t of tracks) tracksById.set(t.id, t);
  const makeItem = (t, v, p) => {
    const plays = Math.floor((v ? v.p_plays : 0) / UNIT.play);
    const likes = Math.floor((v ? v.p_likes : 0) / UNIT.like);
    const collects = Math.floor((v ? v.p_collects : 0) / UNIT.collect);
    const coins = Math.floor((v ? v.p_coins : 0) / UNIT.coin);
    return {
      bv: t.bv, title: t.title, title_ja: t.title_ja || '', artist: t.artist || '',
      singer: t.singer || '', published_at: t.published_at || '',
      score: biliScore(plays, likes, collects, coins, t.published_at, p, t.adjust_points),
      plays, likes, collects, coins,
    };
  };
  const perPeriod = new Map(); // period -> [{...}]（已按得分排序）
  // 当前周期：全部在榜歌曲（含本周 0 票的，分数按本周投票）
  const curArr = tracks.map(t => makeItem(t, voteBy.get(P0 + '|' + t.id), P0));
  curArr.sort((a, b) => b.score - a.score);
  perPeriod.set(P0, curArr);
  // 历史周期：以投票记录为准（tracks.period 已滚动，历史归属改用 votes.period）
  for (let i = 1; i < N; i++) {
    const p = periods[i];
    const arr = [];
    for (const [key, v] of voteBy) {
      if (key.slice(0, p.length + 1) !== p + '|') continue;
      const t = tracksById.get(key.slice(p.length + 1));
      if (t) arr.push(makeItem(t, v, p));
    }
    arr.sort((a, b) => b.score - a.score);
    perPeriod.set(p, arr);
  }

  const histBy = new Map(); // bv -> [{period, rank, score}]
  for (const [period, arr] of perPeriod) {
    arr.forEach((it, idx) => {
      if (!histBy.has(it.bv)) histBy.set(it.bv, []);
      histBy.get(it.bv).push({ period, rank: idx + 1, score: it.score });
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
    // 周环比增长率 = (本周得分 − 上周得分) / 上周得分 × 100%
    let growth = null;
    if (prev && prev.score > 0) growth = Math.round((it.score - prev.score) / prev.score * 1000) / 10;
    return {
      rank: curRank,
      last_rank: prev ? prev.rank : null,
      weeks: weeks,
      best_rank: best,
      growth: growth, // 百分比数值（+15.3 表示 +15.3%）
      plays: it.plays, likes: it.likes, collects: it.collects, coins: it.coins,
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
