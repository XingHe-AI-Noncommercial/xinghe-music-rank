// ---- 管理员：投稿审核 / 删除 / 批量 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  const url = new URL(request.url);
  const status = (url.searchParams.get('status') || '').trim();
  let rows;
  if (status) {
    rows = (await env.DB.prepare('SELECT * FROM tracks WHERE status=? ORDER BY created_at DESC').bind(status).all()).results || [];
  } else {
    rows = (await env.DB.prepare('SELECT * FROM tracks ORDER BY created_at DESC').all()).results || [];
  }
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
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const action = body.action;
  if (action === 'approve' || action === 'reject' || action === 'delete') {
    const id = body.id;
    if (!id) return fail('参数不正确');
    if (action === 'approve') {
      await env.DB.prepare("UPDATE tracks SET status='approved', reject_reason=NULL WHERE id=?").bind(id).run();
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
        await env.DB.prepare("UPDATE tracks SET status='approved', reject_reason=NULL WHERE id=?").bind(id).run();
      }
    } else {
      for (const id of ids) await _rejectOne(env, id, reason);
    }
    return json({ ok: true, count: ids.length });
  }
  return fail('参数不正确');
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
