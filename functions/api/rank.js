// ---- 当前周期榜单（四键互动：播放/点赞/收藏/投币；Bili-Board 计分） ----
import { json, fail, getSetting, periodStart, maskBv, isBannedNow, isFastVote, UNIT, KINDS, DAILY, biliT, biliScore, getIP, safe, carryPeriod } from '../_lib.js';
import { guard, todayStart } from './_guard.js';

async function _get({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  await carryPeriod(env);
  const period = periodStart(new Date());
  const rows = (await env.DB.prepare(
    `SELECT t.id, t.bv, t.author, t.title, t.title_ja, t.artist, t.singer, t.published_at,
            t.vote_banned, t.vote_ban_until, t.adjust_points, t.created_at,
            COALESCE(v.p_plays, 0) AS p_plays,
            COALESCE(v.p_likes, 0) AS p_likes,
            COALESCE(v.p_collects, 0) AS p_collects,
            COALESCE(v.p_coins, 0) AS p_coins,
            COALESCE(v.total, 0) AS score
     FROM tracks t
     LEFT JOIN (
       SELECT track_id,
         SUM(CASE WHEN vtype='play'    THEN points ELSE 0 END) AS p_plays,
         SUM(CASE WHEN vtype='like'    THEN points ELSE 0 END) AS p_likes,
         SUM(CASE WHEN vtype='collect' THEN points ELSE 0 END) AS p_collects,
         SUM(CASE WHEN vtype='coin'    THEN points ELSE 0 END) AS p_coins,
         SUM(points) AS total
       FROM votes WHERE period = ? GROUP BY track_id
     ) v ON v.track_id = t.id
     WHERE t.status = 'approved' AND t.period = ?`
  ).bind(period, period).all()).results || [];
  const list = rows.map(r => {
    const plays = Math.floor((r.p_plays || 0) / UNIT.play);
    const likes = Math.floor((r.p_likes || 0) / UNIT.like);
    const collects = Math.floor((r.p_collects || 0) / UNIT.collect);
    const coins = Math.floor((r.p_coins || 0) / UNIT.coin);
    return {
      id: r.id,
      bv: r.bv || '',
      bv_mask: maskBv(r.bv),
      author: r.author,
      title: r.title,
      title_ja: r.title_ja || '',
      artist: r.artist || '',
      singer: r.singer || '',
      published_at: r.published_at || '',
      plays, likes, collects, coins,
      t: biliT(r.published_at, period),
      adjust_points: r.adjust_points || 0,
      score: biliScore(plays, likes, collects, coins, r.published_at, period, r.adjust_points),
      banned: isBannedNow(r.vote_banned, r.vote_ban_until),
      created_at: r.created_at,
    };
  });
  list.sort((a, b) => (b.score - a.score) || (a.created_at < b.created_at ? -1 : 1));
  const items = list.map((it, i) => { const o = Object.assign({}, it); o.rank = i + 1; return o; });
  // 今日剩余额度（按请求 IP）
  const ip = getIP(request);
  const day = todayStart();
  const usedRows = (await env.DB.prepare('SELECT vtype, COUNT(*) c FROM votes WHERE voter_ip=? AND created_at>=? GROUP BY vtype').bind(ip, day).all()).results || [];
  const usedBy = {}; usedRows.forEach(u => { usedBy[u.vtype] = u.c; });
  const remaining = {};
  KINDS.forEach(k => { const lim = DAILY[k]; const u = usedBy[k] || 0; remaining[k] = { used: u, limit: lim, left: Math.max(0, lim - u) }; });
  const voteOpen = (await getSetting(env, 'vote_open', '1')) === '1';
  return json({ ok: true, vote_open: voteOpen, fast: isFastVote(), count: items.length, period_start: period, remaining, items });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
