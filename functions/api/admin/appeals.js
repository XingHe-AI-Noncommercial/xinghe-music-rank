// ---- 管理员：封禁申诉列表 ----
import { json, fail, requireAdmin, safe, isBanned } from '../../_lib.js';

async function ensure(env) {
  try { await env.DB.prepare('CREATE TABLE IF NOT EXISTS appeals (id TEXT PRIMARY KEY, ip TEXT, contact TEXT, message TEXT, created_at INTEGER, status TEXT DEFAULT "pending")').run(); } catch (e) {}
}

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'users'))) return fail('未授权', 401);
  await ensure(env);
  const rows = (await env.DB.prepare('SELECT id, ip, contact, message, created_at, status FROM appeals ORDER BY created_at DESC LIMIT 200').all()).results || [];
  const items = [];
  for (const r of rows) {
    items.push({ ...r, banned: await isBanned(env, r.ip || '') });
  }
  return json({ ok: true, items });
}
async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'users'))) return fail('未授权', 401);
  await ensure(env);
  const body = await request.json().catch(() => ({}));
  const id = String(body.id || '');
  if (!id) return fail('缺少 id');
  if (body.action === 'delete') {
    await env.DB.prepare('DELETE FROM appeals WHERE id=?').bind(id).run();
  } else if (body.action === 'resolve') {
    await env.DB.prepare('UPDATE appeals SET status=? WHERE id=?').bind('resolved', id).run();
  }
  return json({ ok: true });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
