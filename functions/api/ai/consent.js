// ---- AI 聊天记录授权（同意/不同意，仅记录选择） ----
import { json, fail, getIP, safe } from '../../_lib.js';
import { ensureAuthTables, sessionUser } from '../../_auth.js';

let ensured = false;
async function ensure(env) {
  if (ensured) return;
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_consent (key TEXT PRIMARY KEY, agree INTEGER NOT NULL, updated_at INTEGER NOT NULL)').run();
  } catch (e) { /* 已存在 */ }
  ensured = true;
}
function keyOf(user, ip) { return user ? 'u:' + user.id : 'ip:' + ip; }

async function _get({ env, request }) {
  await ensureAuthTables(env);
  await ensure(env);
  const user = await sessionUser(env, request);
  const key = keyOf(user, getIP(request));
  const row = await env.DB.prepare('SELECT agree FROM ai_consent WHERE key=?').bind(key).first();
  return json({ ok: true, agree: row ? !!row.agree : null });
}

async function _post({ env, request }) {
  await ensureAuthTables(env);
  await ensure(env);
  const body = await request.json().catch(() => ({}));
  const agree = body.agree === true || body.agree === 'true';
  const user = await sessionUser(env, request);
  const key = keyOf(user, getIP(request));
  await env.DB.prepare('INSERT INTO ai_consent(key,agree,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET agree=excluded.agree, updated_at=excluded.updated_at')
    .bind(key, agree ? 1 : 0, Date.now()).run();
  return json({ ok: true, agree });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
