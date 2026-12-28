// ---- 四键互动（播放 / 点赞 / 收藏 / 投币） ----
import { json, fail, getIP, getSetting, periodStart, KINDS, DAILY, UNIT, isBannedNow, isFastVote, safe, carryPeriod } from '../_lib.js';
import { guard, todayStart } from './_guard.js';

async function _post({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  await carryPeriod(env);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const id = body.id;
  if (!id) return fail('参数不正确');
  const kind = String(body.kind || '').trim();
  if (!KINDS.includes(kind)) return fail('互动类型不正确');
  if ((await getSetting(env, 'vote_open', '1')) !== '1') return json({ ok: false, error: '投票暂未开放' });

  const period = periodStart(new Date());
  const track = await env.DB.prepare('SELECT id, status, period, vote_banned, vote_ban_until FROM tracks WHERE id=?').bind(id).first();
  if (!track) return fail('投稿不存在');
  if (track.status !== 'approved') return fail('该投稿未通过审核');
  if (track.period !== period) return fail('该投稿不在当前周期');
  if (isBannedNow(track.vote_banned, track.vote_ban_until)) return json({ ok: false, banned: true, error: '该曲目已被禁票' }, 403);

  const ip = getIP(request);
  const limit = DAILY[kind];
  const day = todayStart();
  const used = (await env.DB.prepare('SELECT COUNT(*) AS c FROM votes WHERE voter_ip=? AND vtype=? AND created_at>=?').bind(ip, kind, day).first()).c;
  if (used >= limit) return json({ ok: false, limited: true, error: '今日额度已用完' });

  const recent = (await env.DB.prepare('SELECT voter_ip FROM votes WHERE track_id=? ORDER BY id DESC LIMIT 5').bind(id).all()).results || [];
  if (recent.length >= 5 && recent.every(v => v.voter_ip === ip)) {
    return json({ ok: false, error: '同一首最多连续投5票' });
  }

  const fast = isFastVote();
  const points = UNIT[kind] * (fast ? 3 : 1);
  await env.DB.prepare('INSERT INTO votes(track_id,voter_ip,vtype,points,period,created_at) VALUES(?,?,?,?,?,?)')
    .bind(id, ip, kind, points, period, new Date().toISOString()).run();
  return json({ ok: true, used: used + 1, limit, left: limit - (used + 1), fast });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
