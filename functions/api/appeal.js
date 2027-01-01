// ---- 封禁申诉（被封禁用户提交） ----
import { json, fail, safe, getIP } from '../_lib.js';
import { ensureAuthTables } from '../_auth.js';

let ensured = false;
async function ensureAppeals(env) {
  if (ensured) return;
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS appeals (id TEXT PRIMARY KEY, ip TEXT, contact TEXT, message TEXT, created_at INTEGER, status TEXT DEFAULT "pending")').run();
  } catch (e) { /* 已存在 */ }
  ensured = true;
}

export const onRequestPost = safe(async ({ env, request }) => {
  await ensureAuthTables(env);
  await ensureAppeals(env);
  const body = await request.json().catch(() => ({}));
  const message = String(body.message || '').trim();
  const contact = String(body.contact || '').trim().slice(0, 100);
  if (message.length < 5) return fail('请填写申诉内容（至少 5 个字）');
  if (message.length > 2000) return fail('申诉内容过长（最多 2000 字）');
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO appeals(id,ip,contact,message,created_at,status) VALUES(?,?,?,?,?,?)')
    .bind(id, getIP(request), contact, message, Date.now(), 'pending').run();
  return json({ ok: true, message: '申诉已提交，我们会在 24 小时内处理' });
});
