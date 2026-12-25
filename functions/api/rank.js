// ---- 当前周期榜单（四键互动：播放/点赞/收藏/投币） ----
import { json, fail, getSetting, periodStart, maskBv, isBannedNow, isFastVote, UNIT, safe } from '../_lib.js';
import { guard } from './_guard.js';

async function _get({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  const period = periodStart(new Date());
  const rows = (await env.DB.prepare(
    `SELECT t.id, t.bv, t.author, t.title, t.title_ja, t.artist, t.singer, t.published_at,
            t.vote_banned, t.vote_ban_until, t.adjust_points,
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
     WHERE t.status = 'approved' AND t.period = ?
     ORDER BY (COALESCE(v.total, 0) + COALESCE(t.adjust_points, 0)) DESC, t.created_at ASC`
  ).bind(period, period).all()).results || [];
  const items = rows.map((r, i) => ({
    id: r.id,
    bv: r.bv || '',
    bv_mask: maskBv(r.bv),
    author: r.author,
    title: r.title,
    title_ja: r.title_ja || '',
    artist: r.artist || '',
    singer: r.singer || '',
    published_at: r.published_at || '',
    plays: Math.floor((r.p_plays || 0) / UNIT.play),
    likes: Math.floor((r.p_likes || 0) / UNIT.like),
    collects: Math.floor((r.p_collects || 0) / UNIT.collect),
    coins: Math.floor((r.p_coins || 0) / UNIT.coin),
    adjust_points: r.adjust_points || 0,
    score: (r.score || 0) + (r.adjust_points || 0),
    rank: i + 1,
    banned: isBannedNow(r.vote_banned, r.vote_ban_until),
  }));
  const voteOpen = (await getSetting(env, 'vote_open', '1')) === '1';
  return json({ ok: true, vote_open: voteOpen, fast: isFastVote(), count: items.length, period_start: period, items });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
