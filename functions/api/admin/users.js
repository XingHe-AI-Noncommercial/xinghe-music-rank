// ---- 管理员：用户列表 / 批准与取消批准 / 账号封禁与解封 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';
import { ensureAuthTables, getUserBan, isUserBanned, banUser, unbanUser } from '../../_auth.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'users'))) return fail('未授权', 401);
  await ensureAuthTables(env);
  const { results } = await env.DB.prepare('SELECT id, email, name, approved, created_at FROM users ORDER BY created_at DESC LIMIT 500').all();
  const users = [];
  for (const u of results) {
    const b = await getUserBan(env, u.id);
    const banned = await isUserBanned(env, u.id);
    users.push({ id: u.id, email: u.email, name: u.name, approved: !!u.approved, created_at: u.created_at, banned, banUntil: banned && b ? (b.until || null) : null, banReason: banned && b ? (b.reason || '') : '' });
  }
  return json({ ok: true, users });
}

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'users'))) return fail('未授权', 401);
  await ensureAuthTables(env);
  const body = await request.json().catch(() => ({}));
  const id = String(body.id || '');
  if (!id) return fail('缺少用户 id');

  const action = String(body.action || '');
  if (action === 'ban') {
    const ttl = String(body.until || '');
    let until = null;
    if (ttl === '1d') until = new Date(Date.now() + 86400000).toISOString();
    else if (ttl === '7d') until = new Date(Date.now() + 7 * 86400000).toISOString();
    else if (ttl === '30d') until = new Date(Date.now() + 30 * 86400000).toISOString();
    else if (ttl === 'perm' || ttl === 'permanent' || ttl === '') until = null;
    else if (/^\d{4}-\d{2}-\d{2}/.test(ttl)) until = new Date(ttl).toISOString();
    else return fail('无效的封禁时长');
    await banUser(env, id, until, String(body.reason || '').trim());
    return json({ ok: true });
  }
  if (action === 'unban') {
    await unbanUser(env, id);
    return json({ ok: true });
  }

  const approved = body.approved ? 1 : 0;
  await env.DB.prepare('UPDATE users SET approved=? WHERE id=?').bind(approved, id).run();
  return json({ ok: true });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
