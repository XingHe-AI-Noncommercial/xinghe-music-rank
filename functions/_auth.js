// ---- 用户邮箱注册/登录 · 共享工具（D1 + Resend 邮件 + 会话） ----
import { json, fail, getSetting } from './_lib.js';

let ensured = false;
export async function ensureAuthTables(env) {
  if (ensured) return;
  try {
    const row = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").first();
    if (!row) {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, pass_hash TEXT NOT NULL, salt TEXT NOT NULL, approved INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)').run();
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)').run();
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS email_codes (email TEXT NOT NULL, code TEXT NOT NULL, purpose TEXT NOT NULL DEFAULT "verify", expires_at INTEGER NOT NULL, PRIMARY KEY(email, purpose))').run();
    } else {
      try { await env.DB.prepare('ALTER TABLE users ADD COLUMN approved INTEGER NOT NULL DEFAULT 0').run(); } catch (e) { /* 列已存在 */ }
    }
  } catch (e) { /* 已存在 */ }
  ensured = true;
}

async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export async function hashPassword(password, salt) { return sha256(salt + '::' + password); }
export function randomToken() { return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, ''); }

// 邮件发送（支持 resend / brevo / sendgrid，读 settings.mail_provider）
export async function sendMail(env, to, subject, html) {
  const provider = (await getSetting(env, 'mail_provider', 'brevo')) || 'brevo';
  const key = await getSetting(env, 'mail_api_key', '');
  const from = await getSetting(env, 'mail_from', 'xinghe-ai@xinghe.xyz.ci');
  if (!key) return { ok: false, error: '邮件服务未配置，请站长在开发后台设置 API Key' };
  let url, headers, body;
  if (provider === 'resend') {
    url = 'https://api.resend.com/emails';
    headers = { 'content-type': 'application/json', authorization: 'Bearer ' + key };
    body = JSON.stringify({ from, to, subject, html });
  } else if (provider === 'sendgrid') {
    url = 'https://api.sendgrid.com/v3/mail/send';
    headers = { 'content-type': 'application/json', authorization: 'Bearer ' + key };
    body = JSON.stringify({ from: { email: from }, personalizations: [{ to: [{ email: to }] }], subject, content: [{ type: 'text/html', value: html }] });
  } else { // brevo
    url = 'https://api.brevo.com/v3/smtp/email';
    headers = { 'content-type': 'application/json', 'api-key': key };
    body = JSON.stringify({ sender: { email: from }, to: [{ email: to }], subject, htmlContent: html });
  }
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(30000) });
  } catch (e) { return { ok: false, error: '邮件发送失败：' + (e.message || e) }; }
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    return { ok: false, error: '邮件发送失败（' + provider + ' ' + r.status + '）：' + (d.message || d.error || (Array.isArray(d.errors) ? d.errors.map(e => e.message).join(';') : '') || '') };
  }
  return { ok: true };
}

// 会话
export function setUserCookie(resp, token) {
  resp.headers.set('Set-Cookie', 'xh_user=' + token + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000');
}
export function getUserToken(request) {
  const c = request.headers.get('cookie') || '';
  const m = c.match(/(?:^|;\s*)xh_user=([^;]+)/);
  return m ? m[1] : null;
}
export async function sessionUser(env, request) {
  const token = getUserToken(request);
  if (!token) return null;
  const row = await env.DB.prepare('SELECT u.id, u.email, u.name, u.approved FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>?').bind(token, Date.now()).first();
  return row || null;
}
export async function createSession(env, userId) {
  const token = randomToken();
  await env.DB.prepare('INSERT INTO sessions(token,user_id,created_at,expires_at) VALUES(?,?,?,?)').bind(token, userId, Date.now(), Date.now() + 2592000000).run();
  return token;
}
export async function deleteSession(env, request) {
  const token = getUserToken(request);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(token).run();
}

// 用户响应体（去掉敏感字段）
export function userJSON(u) { return { id: u.id, email: u.email, name: u.name || u.email.split('@')[0], approved: !!u.approved }; }
export { json, fail };
