// ---- 管理员：用户列表 / 批准与取消批准 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';
import { ensureAuthTables } from '../../_auth.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  await ensureAuthTables(env);
  const { results } = await env.DB.prepare('SELECT id, email, name, approved, created_at FROM users ORDER BY created_at DESC LIMIT 500').all();
  return json({ ok: true, users: results.map(u => ({ id: u.id, email: u.email, name: u.name, approved: !!u.approved, created_at: u.created_at })) });
}
async function _post({ env, request }) {
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  await ensureAuthTables(env);
  const body = await request.json().catch(() => ({}));
  const id = String(body.id || '');
  const approved = body.approved ? 1 : 0;
  if (!id) return fail('缺少用户 id');
  await env.DB.prepare('UPDATE users SET approved=? WHERE id=?').bind(approved, id).run();
  return json({ ok: true });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
