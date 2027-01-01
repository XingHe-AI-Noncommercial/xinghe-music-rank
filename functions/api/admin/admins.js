// ---- 管理员：子管理员账号管理（仅主管理员或有 admins 权限者） ----
import { json, fail, requireAdmin, ensureAdminTable, hashAdminPassword, randomToken, isValidScope, safe } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'admins'))) return fail('未授权', 401);
  await ensureAdminTable(env);
  const rows = (await env.DB.prepare('SELECT id, name, scopes, disabled, created_at, rate_limit FROM admins ORDER BY created_at DESC').all()).results || [];
  return json({
    ok: true,
    admins: rows.map(a => ({
      id: a.id, name: a.name, scopes: JSON.parse(a.scopes || '[]'), disabled: !!a.disabled, created_at: a.created_at, rateLimit: a.rate_limit || 0,
    })),
  });
}

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'admins'))) return fail('未授权', 401);
  await ensureAdminTable(env);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const action = String(body.action || '');

  if (action === 'create') {
    const name = String(body.name || '').trim();
    const password = String(body.password || '');
    if (!name) return fail('请填写管理员名称');
    if (password.length < 6) return fail('密码至少 6 位');
    const scopes = Array.isArray(body.scopes) ? body.scopes.filter(isValidScope) : [];
    if (!scopes.length) return fail('至少选择一项权限');
    const dup = await env.DB.prepare('SELECT id FROM admins WHERE name=?').bind(name).first();
    if (dup) return fail('该名称已存在');
    const id = crypto.randomUUID();
    const salt = randomToken();
    const rateLimit = Math.max(0, Math.floor(Number(body.rateLimit) || 0));
    await env.DB.prepare('INSERT INTO admins(id,name,pass_hash,salt,scopes,disabled,created_at,rate_limit) VALUES(?,?,?,?,?,0,?,?)')
      .bind(id, name, await hashAdminPassword(password, salt), salt, JSON.stringify(scopes), Date.now(), rateLimit).run();
    return json({ ok: true, id });
  }

  if (action === 'update') {
    const id = String(body.id || '');
    if (!id) return fail('缺少 id');
    const row = await env.DB.prepare('SELECT id FROM admins WHERE id=?').bind(id).first();
    if (!row) return fail('管理员不存在');
    if (Array.isArray(body.scopes)) {
      const scopes = body.scopes.filter(isValidScope);
      await env.DB.prepare('UPDATE admins SET scopes=? WHERE id=?').bind(JSON.stringify(scopes), id).run();
    }
    if (body.password) {
      if (String(body.password).length < 6) return fail('密码至少 6 位');
      const salt = randomToken();
      await env.DB.prepare('UPDATE admins SET pass_hash=?, salt=? WHERE id=?').bind(await hashAdminPassword(String(body.password), salt), salt, id).run();
    }
    if (body.disabled != null) {
      await env.DB.prepare('UPDATE admins SET disabled=? WHERE id=?').bind(body.disabled ? 1 : 0, id).run();
    }
    if (body.rateLimit != null) {
      const rateLimit = Math.max(0, Math.floor(Number(body.rateLimit) || 0));
      await env.DB.prepare('UPDATE admins SET rate_limit=? WHERE id=?').bind(rateLimit, id).run();
    }
    return json({ ok: true });
  }

  if (action === 'delete') {
    const id = String(body.id || '');
    if (!id) return fail('缺少 id');
    await env.DB.prepare('DELETE FROM admins WHERE id=?').bind(id).run();
    return json({ ok: true });
  }

  return fail('未知操作');
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
