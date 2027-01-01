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
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS user_bans (user_id TEXT PRIMARY KEY, until TEXT, reason TEXT, created_at INTEGER NOT NULL DEFAULT 0)').run();
  } catch (e) { /* 已存在 */ }
  ensured = true;
}

// ---- 账号封禁（永久 until=null；临时 until=ISO 时间） ----
export async function getUserBan(env, userId) {
  if (!userId) return null;
  try {
    return await env.DB.prepare('SELECT user_id, until, reason, created_at FROM user_bans WHERE user_id=?').bind(userId).first();
  } catch (e) { return null; }
}
export async function isUserBanned(env, userId) {
  const b = await getUserBan(env, userId);
  if (!b) return false;
  if (!b.until) return true;
  return new Date(b.until).getTime() > Date.now();
}
export async function banUser(env, userId, until, reason) {
  await ensureAuthTables(env);
  const untilVal = until ? String(until) : null;
  await env.DB.prepare('INSERT INTO user_bans(user_id,until,reason,created_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET until=excluded.until, reason=excluded.reason, created_at=excluded.created_at')
    .bind(userId, untilVal, String(reason || ''), Date.now()).run();
  // 封号后立即注销该账号所有登录会话
  await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(userId).run();
}
export async function unbanUser(env, userId) {
  await env.DB.prepare('DELETE FROM user_bans WHERE user_id=?').bind(userId).run();
}

async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export async function hashPassword(password, salt) { return sha256(salt + '::' + password); }
export function randomToken() { return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, ''); }

// SMTP 发信（STARTTLS，cloudflare:sockets）—— 用于 Zoho 等 SMTP 服务
async function sendSMTP({ host, port, user, pass, from, to, subject, html }) {
  let socket, writer, reader;
  const enc = new TextEncoder(), dec = new TextDecoder();
  let buf = '';
  async function readResp() {
    while (!buf.includes('\n')) {
      const { value, done } = await Promise.race([
        reader.read(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('SMTP 连接超时（可能云环境不放行该端口）')), 12000)),
      ]);
      if (done) throw new Error('连接被服务端关闭');
      buf += dec.decode(value);
    }
    let line = buf.slice(0, buf.indexOf('\n'));
    buf = buf.slice(buf.indexOf('\n') + 1);
    const code = parseInt(line.slice(0, 3), 10);
    if (line[3] === '-') {
      while (true) {
        while (!buf.includes('\n')) {
          const { value, done } = await Promise.race([
            reader.read(),
            new Promise((_, rej) => setTimeout(() => rej(new Error('SMTP 连接超时（可能云环境不放行该端口）')), 12000)),
          ]);
          if (done) throw new Error('连接被服务端关闭');
          buf += dec.decode(value);
        }
        const l = buf.slice(0, buf.indexOf('\n'));
        buf = buf.slice(buf.indexOf('\n') + 1);
        if (l[3] === ' ') break;
      }
    }
    return { code, line };
  }
  async function cmd(s, expect) {
    await writer.write(enc.encode(s + '\r\n'));
    const r = await readResp();
    if (expect && r.code !== expect) throw new Error('SMTP ' + r.code + '：' + r.line);
    return r;
  }
  try {
    const { connect } = await import('cloudflare:sockets');
    socket = connect({ hostname: host, port }, { secureTransport: 'starttls' });
    writer = socket.writable.getWriter();
    reader = socket.readable.getReader();
    await readResp(); // 220 greeting
    await cmd('EHLO xinghe.xyz.ci', 250);
    await cmd('STARTTLS', 220);
    socket = socket.startTls(); // startTls 返回新 socket，旧的 reader/writer 失效
    writer = socket.writable.getWriter();
    reader = socket.readable.getReader();
    buf = '';
    await cmd('EHLO xinghe.xyz.ci', 250);
    await cmd('AUTH LOGIN', 334);
    await cmd(btoa(user), 334);
    await cmd(btoa(pass), 235);
    await cmd('MAIL FROM:<' + from + '>', 250);
    await cmd('RCPT TO:<' + to + '>', 250);
    await cmd('DATA', 354);
    const msg = 'From: ' + from + '\r\nTo: ' + to + '\r\nSubject: ' + String(subject).replace(/\r?\n/g, ' ') + '\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n' + html + '\r\n.\r\n';
    await writer.write(enc.encode(msg));
    const done = await readResp(); // 250 邮件已接受
    if (done.code !== 250) throw new Error('SMTP ' + done.code + '：' + done.line);
    await cmd('QUIT', 221);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'SMTP 发送失败：' + (e.message || e) };
  } finally {
    try { if (socket) await socket.close(); } catch (e) { /* 忽略 */ }
  }
}

// 邮件发送（支持 brevo / sendgrid / resend / zoho，读 settings.mail_provider）
export async function sendMail(env, to, subject, html) {
  const provider = (await getSetting(env, 'mail_provider', 'brevo')) || 'brevo';
  const from = await getSetting(env, 'mail_from', 'xinghe-ai@xinghe.xyz.ci');
  if (provider === 'zoho' || provider === 'qq' || provider === '163' || provider === 'gmail') {
    const user = await getSetting(env, 'mail_smtp_user', '');
    const pass = await getSetting(env, 'mail_smtp_pass', '');
    if (!user || !pass) return { ok: false, error: '未配置 SMTP 账号（邮箱/授权码或应用专用密码）' };
    const defHost = provider === 'qq' ? 'smtp.qq.com' : (provider === '163' ? 'smtp.163.com' : (provider === 'gmail' ? 'smtp.gmail.com' : 'smtp.zoho.com'));
    const host = await getSetting(env, 'mail_smtp_host', defHost);
    const port = parseInt(await getSetting(env, 'mail_smtp_port', '587'), 10) || 587;
    return sendSMTP({ host, port, user, pass, from, to, subject, html });
  }
  const key = await getSetting(env, 'mail_api_key', '');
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
