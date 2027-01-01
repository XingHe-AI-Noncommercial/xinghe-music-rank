// ---- 用户注册：校验验证码并创建账号 ----
import { json, fail, safe, emailDomainAllowed } from '../../_lib.js';
import { ensureAuthTables, hashPassword, randomToken, createSession, setUserCookie, userJSON } from '../../_auth.js';

export const onRequestPost = safe(async ({ env, request }) => {
  await ensureAuthTables(env);
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const name = String(body.name || '').trim().slice(0, 20) || email.split('@')[0];
  const password = String(body.password || '');
  const code = String(body.code || '').trim();
  if (body.adult !== true) return fail('请先确认已满 18 周岁并同意《使用条约》');

  if (!emailDomainAllowed(email)) return fail('仅支持 @qq.com / @163.com / @gmail.com / @139.com / @outlook.com 邮箱');
  if (password.length < 6) return fail('密码至少 6 位');
  const c = await env.DB.prepare('SELECT code,expires_at FROM email_codes WHERE email=? AND purpose=?').bind(email, 'verify').first();
  if (!c) return fail('请先获取验证码');
  if (Date.now() > c.expires_at) return fail('验证码已过期，请重新获取');
  if (c.code !== code) return fail('验证码错误');

  const existing = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
  if (existing) return fail('该邮箱已注册', 409);

  const salt = randomToken().slice(0, 16);
  const passHash = await hashPassword(password, salt);
  const id = randomToken();
  await env.DB.prepare('INSERT INTO users(id,email,name,pass_hash,salt,created_at) VALUES(?,?,?,?,?,?)').bind(id, email, name, passHash, salt, Date.now()).run();
  await env.DB.prepare('DELETE FROM email_codes WHERE email=? AND purpose=?').bind(email, 'verify').run();

  const token = await createSession(env, id);
  const resp = json({ ok: true, user: userJSON({ id, email, name }) });
  setUserCookie(resp, token);
  return resp;
});
