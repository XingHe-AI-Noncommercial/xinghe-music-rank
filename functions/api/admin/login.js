// ---- 管理员登录（支持主管理员 + 多管理员） ----
import { json, fail, getSetting, setSetting, issueSession, hashAdminPassword, ensureAdminTable, safe } from '../../_lib.js';

async function _post({ env, request }) {
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const password = String(body.password == null ? '' : body.password);
  const name = String(body.name == null ? '' : body.name).trim();

  let adminId = 'root';
  if (name && name !== 'root' && name !== '主管理员') {
    await ensureAdminTable(env);
    const a = await env.DB.prepare('SELECT id, pass_hash, salt, disabled FROM admins WHERE name=?').bind(name).first();
    if (!a) return fail('管理员不存在', 401);
    if (a.disabled) return fail('该管理员已停用', 401);
    if ((await hashAdminPassword(password, a.salt)) !== a.pass_hash) return fail('密码错误', 401);
    adminId = a.id;
  } else {
    const current = await getSetting(env, '__admin_password', '');
    if (current) {
      if (password !== current) return fail('密码错误', 401);
    } else {
      // 首次设置管理员密码
      await setSetting(env, '__admin_password', password);
    }
  }

  if (!(await getSetting(env, '__session_secret', ''))) {
    await setSetting(env, '__session_secret', crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, ''));
  }
  const token = await issueSession(env, request, adminId);
  const resp = json({ ok: true });
  // requireAdmin 读取时用 decodeURIComponent，这里对称地做 URL 编码，保证 cookie 值合法
  resp.headers.set('Set-Cookie', 'xh_session=' + encodeURIComponent(token) + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800');
  return resp;
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
