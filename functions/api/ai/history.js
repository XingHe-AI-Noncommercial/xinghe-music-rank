// ---- AI 聊天记录：仅保留最近一天 ----
import { json, fail, safe, getIP } from '../../_lib.js';
import { ensureAuthTables, sessionUser } from '../../_auth.js';

let ensured = false;
async function ensure(env) {
  if (ensured) return;
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_chat (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, mode TEXT NOT NULL DEFAULT \'\', role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL)').run();
  } catch (e) { /* 已存在 */ }
  ensured = true;
}
function whoOf(user, request) { return user ? 'u:' + user.id : getIP(request); }

async function _get({ env, request }) {
  await ensureAuthTables(env);
  await ensure(env);
  const user = await sessionUser(env, request);
  if (!user) return fail('请先登录', 401);
  const who = whoOf(user, request);
  const cutoff = Date.now() - 86400000;
  await env.DB.prepare('DELETE FROM ai_chat WHERE created_at < ?').bind(cutoff).run();
  const { results } = await env.DB.prepare('SELECT role, content, created_at FROM ai_chat WHERE key=? AND created_at>=? ORDER BY id ASC LIMIT 200')
    .bind(who, cutoff).all();
  const messages = (results || []).map(r => ({ role: r.role === 'assistant' ? 'assistant' : 'user', content: r.content }));
  return json({ ok: true, messages, retention: '1d' });
}

async function _post({ env, request }) {
  await ensureAuthTables(env);
  await ensure(env);
  const user = await sessionUser(env, request);
  if (!user) return fail('请先登录', 401);
  const body = await request.json().catch(() => ({}));
  if (body.action === 'clear') {
    await env.DB.prepare('DELETE FROM ai_chat WHERE key=?').bind(whoOf(user, request)).run();
    return json({ ok: true });
  }
  return fail('未知操作');
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
