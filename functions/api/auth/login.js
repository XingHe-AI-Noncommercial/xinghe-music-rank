// ---- 用户登录：邮箱 + 密码 ----
import { json, fail, safe, getIP, isBanned } from '../../_lib.js';
import { ensureAuthTables, hashPassword, createSession, setUserCookie, userJSON, isUserBanned, getUserBan } from '../../_auth.js';

export const onRequestPost = safe(async ({ env, request }) => {
  await ensureAuthTables(env);
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!email || !password) return fail('请输入邮箱和密码');
  if (await isBanned(env, getIP(request))) return json({ ok: false, banned: true, error: '您已被封禁' }, 403);

  const u = await env.DB.prepare('SELECT id,email,name,pass_hash,salt FROM users WHERE email=?').bind(email).first();
  if (!u) return fail('邮箱或密码错误', 401);
  const h = await hashPassword(password, u.salt);
  if (h !== u.pass_hash) return fail('邮箱或密码错误', 401);
  if (await isUserBanned(env, u.id)) {
    const b = await getUserBan(env, u.id);
    return json({ ok: false, banned: true, error: '账号已被封禁', reason: (b && b.reason) || '' }, 403);
  }

  const token = await createSession(env, u.id);
  const resp = json({ ok: true, user: userJSON(u) });
  setUserCookie(resp, token);
  return resp;
});
