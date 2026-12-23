// ---- 当前周期榜单 ----
import { json, fail, getSetting, periodStart, maskBv, safe } from '../_lib.js';
import { guard } from './_guard.js';

async function _get({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  const period = periodStart(new Date());
  const rows = (await env.DB.prepare(
    `SELECT t.id, t.bv, t.author, t.title, t.title_ja, t.artist, t.singer, t.likes, t.plays,
            COALESCE(v.total, 0) AS score
     FROM tracks t
     LEFT JOIN (SELECT track_id, SUM(points) AS total FROM votes WHERE period = ? GROUP BY track_id) v
       ON v.track_id = t.id
     WHERE t.status = 'approved' AND t.period = ?
     ORDER BY score DESC, t.created_at ASC`
  ).bind(period, period).all()).results || [];
  const items = rows.map((r, i) => ({
    id: r.id,
    bv_mask: maskBv(r.bv),
    author: r.author,
    title: r.title,
    title_ja: r.title_ja || '',
    artist: r.artist || '',
    singer: r.singer || '',
    score: r.score,
    rank: i + 1,
    likes: r.likes,
    plays: r.plays,
  }));
  const voteOpen = (await getSetting(env, 'vote_open', '1')) === '1';
  return json({ ok: true, vote_open: voteOpen, count: items.length, period_start: period, items });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
