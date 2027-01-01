// ---- 用户注册：发送邮箱验证码 ----
import { json, fail, safe, emailDomainAllowed } from '../../_lib.js';
import { ensureAuthTables, sendMail, randomToken } from '../../_auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const onRequestPost = safe(async ({ env, request }) => {
  await ensureAuthTables(env);
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const name = String(body.name || '').trim().slice(0, 20) || email.split('@')[0];
  const password = String(body.password || '');

  if (!EMAIL_RE.test(email)) return fail('邮箱格式不正确');
  if (!emailDomainAllowed(email)) return fail('仅支持 @qq.com / @163.com / @gmail.com / @139.com / @outlook.com 邮箱');
  if (password.length < 6) return fail('密码至少 6 位');

  const existing = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
  if (existing) return fail('该邮箱已注册，直接登录即可', 409);

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expires = Date.now() + 10 * 60 * 1000;
  await env.DB.prepare('INSERT INTO email_codes(email,code,purpose,expires_at) VALUES(?,?,?,?) ON CONFLICT(email,purpose) DO UPDATE SET code=?, expires_at=?')
    .bind(email, code, 'verify', expires, code, expires).run();

  const sent = await sendMail(env, email, '星河音浪榜 · 注册验证码',
    '<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px">' +
    '<h2 style="margin:0 0 8px">✦ 星河音浪榜</h2>' +
    '<p>你好 ' + name + '，注册验证码：</p>' +
    '<p style="font-size:30px;letter-spacing:8px;font-weight:bold;margin:16px 0">' + code + '</p>' +
    '<p style="color:#888">10 分钟内有效。如非本人操作，请忽略本邮件。</p></div>');
  if (!sent.ok) return fail(sent.error, 502);

  return json({ ok: true, message: '验证码已发送到 ' + email, email });
});
