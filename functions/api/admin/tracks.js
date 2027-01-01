// ---- 管理员：投稿审核 / 删除 / 批量 ----
import { json, fail, requireAdmin, UNIT, biliScore, safe, periodStart } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'tracks'))) return fail('未授权', 401);
  const url = new URL(request.url);
  const status = (url.searchParams.get('status') || '').trim();
  let rows;
  const base = `SELECT t.*,
       COALESCE((SELECT SUM(points) FROM votes v WHERE v.track_id=t.id AND v.period=t.period), 0) AS vote_score,
       (SELECT COALESCE(SUM(CASE WHEN vtype='play'    THEN points END),0) FROM votes v WHERE v.track_id=t.id AND v.period=t.period) AS p_plays,
       (SELECT COALESCE(SUM(CASE WHEN vtype='like'    THEN points END),0) FROM votes v WHERE v.track_id=t.id AND v.period=t.period) AS p_likes,
       (SELECT COALESCE(SUM(CASE WHEN vtype='collect' THEN points END),0) FROM votes v WHERE v.track_id=t.id AND v.period=t.period) AS p_collects,
       (SELECT COALESCE(SUM(CASE WHEN vtype='coin'    THEN points END),0) FROM votes v WHERE v.track_id=t.id AND v.period=t.period) AS p_coins
     FROM tracks t`;
  if (status) {
    rows = (await env.DB.prepare(base + ' WHERE t.status=? ORDER BY t.created_at DESC').bind(status).all()).results || [];
  } else {
    rows = (await env.DB.prepare(base + ' ORDER BY t.created_at DESC').all()).results || [];
  }
  rows = rows.map(r => {
    const plays = Math.floor((r.p_plays || 0) / UNIT.play);
    const likes = Math.floor((r.p_likes || 0) / UNIT.like);
    const collects = Math.floor((r.p_collects || 0) / UNIT.collect);
    const coins = Math.floor((r.p_coins || 0) / UNIT.coin);
    return Object.assign({}, r, {
      live_score: biliScore(plays, likes, collects, coins, r.published_at, r.period, r.adjust_points),
    });
  });
  return json({ ok: true, items: rows });
}

async function _rejectOne(env, id, reason) {
  const t = await env.DB.prepare('SELECT owner_ip FROM tracks WHERE id=?').bind(id).first();
  await env.DB.prepare("UPDATE tracks SET status='rejected', reject_reason=? WHERE id=?").bind(reason, id).run();
  if (t && t.owner_ip) {
    await env.DB.prepare('INSERT INTO inbox(ip,title,body,read,created_at) VALUES(?,?,?,?,?)')
      .bind(t.owner_ip, '投稿被拒绝', '投稿被拒绝：' + reason, 0, new Date().toISOString()).run();
  }
}

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'tracks'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const action = body.action;
  if (action === 'approve' || action === 'reject' || action === 'delete') {
    const id = body.id;
    if (!id) return fail('参数不正确');
    if (action === 'approve') {
      // 审核通过即归入当前周期（否则上周投稿本周审核的歌曲不会出现在本期榜单）
      await env.DB.prepare("UPDATE tracks SET status='approved', reject_reason=NULL, period=? WHERE id=?").bind(periodStart(new Date()), id).run();
      return json({ ok: true });
    }
    if (action === 'delete') {
      await env.DB.prepare('DELETE FROM votes WHERE track_id=?').bind(id).run();
      await env.DB.prepare('DELETE FROM tracks WHERE id=?').bind(id).run();
      return json({ ok: true });
    }
    const reason = String(body.reason || '').trim() || '未填写理由';
    await _rejectOne(env, id, reason);
    return json({ ok: true });
  }
  if (action === 'bulk') {
    const ids = Array.isArray(body.ids) ? body.ids.filter(Boolean) : [];
    const decision = body.decision === 'approve' ? 'approve' : (body.decision === 'reject' ? 'reject' : null);
    if (!decision || !ids.length) return fail('参数不正确');
    const reason = String(body.reason || '').trim() || '未填写理由';
    if (decision === 'approve') {
      for (const id of ids) {
        await env.DB.prepare("UPDATE tracks SET status='approved', reject_reason=NULL, period=? WHERE id=?").bind(periodStart(new Date()), id).run();
      }
    } else {
      for (const id of ids) await _rejectOne(env, id, reason);
    }
    return json({ ok: true, count: ids.length });
  }
  if (action === 'clear_approved') {
    // 清空榜单：删除所有已上架曲目及其投票
    await env.DB.prepare("DELETE FROM votes WHERE track_id IN (SELECT id FROM tracks WHERE status='approved')").run();
    const r = await env.DB.prepare("DELETE FROM tracks WHERE status='approved'").run();
    return json({ ok: true, count: (r && ((r.meta && r.meta.changes) || r.changes)) || 0 });
  }
  if (action === 'adjust') {
    // 改分：管理员手动调整本周分数（叠加到互动得分之上）
    const id = body.id;
    if (!id) return fail('参数不正确');
    const points = Number.isFinite(Number(body.points)) ? Math.trunc(Number(body.points)) : NaN;
    if (!Number.isFinite(points)) return fail('分数不正确');
    await env.DB.prepare('UPDATE tracks SET adjust_points=? WHERE id=?').bind(points, id).run();
    return json({ ok: true, adjust_points: points });
  }
  if (action === 'ban') {
    // 禁票：vote_banned=1；until 为空=永久，否则为到期时间（ISO）
    const id = body.id;
    if (!id) return fail('参数不正确');
    const until = String(body.until || '').trim();
    if (until && Number.isNaN(new Date(until).getTime())) return fail('期限不正确');
    await env.DB.prepare('UPDATE tracks SET vote_banned=1, vote_ban_until=? WHERE id=?').bind(until || null, id).run();
    return json({ ok: true, until: until || null });
  }
  if (action === 'unban') {
    // 解禁票
    const id = body.id;
    if (!id) return fail('参数不正确');
    await env.DB.prepare('UPDATE tracks SET vote_banned=0, vote_ban_until=NULL WHERE id=?').bind(id).run();
    return json({ ok: true });
  }
  return fail('参数不正确');
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
