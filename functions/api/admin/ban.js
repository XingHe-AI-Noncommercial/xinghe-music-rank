// ---- 管理员：IP 封禁管理 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'ipban'))) return fail('未授权', 401);
  const rows = (await env.DB.prepare('SELECT id, ip, until, reason, created_at FROM ip_bans ORDER BY id DESC').all()).results || [];
  return json({ ok: true, items: rows });
}

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'ipban'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const ip = String(body.ip || '').trim();
  if (!ip) return fail('请填写IP');
  // 解封：删除该 IP 的全部封禁记录，保证「最新一条判断」逻辑不再命中
  if (body.action === 'unban') {
    await env.DB.prepare('DELETE FROM ip_bans WHERE ip=?').bind(ip).run();
    return json({ ok: true });
  }
  const rawUntil = String(body.until || '').trim();
  const until = rawUntil || null; // 空串 = 永久封禁
  const reason = String(body.reason || '').trim();
  const now = new Date().toISOString();
  const existing = await env.DB.prepare('SELECT id FROM ip_bans WHERE ip=? ORDER BY id DESC LIMIT 1').bind(ip).first();
  if (existing) {
    await env.DB.prepare('UPDATE ip_bans SET until=?, reason=?, created_at=? WHERE id=?').bind(until, reason, now, existing.id).run();
  } else {
    await env.DB.prepare('INSERT INTO ip_bans(ip,until,reason,created_at) VALUES(?,?,?,?)').bind(ip, until, reason, now).run();
  }
  return json({ ok: true });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
