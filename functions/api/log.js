// ---- 访问日志 ----
import { json, fail, getIP, safe } from '../_lib.js';
import { guard } from './_guard.js';

async function _post({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  const ip = getIP(request);
  const ua = (request.headers.get('user-agent') || '').slice(0, 500);
  await env.DB.prepare('INSERT INTO access_logs(ip,ua,created_at) VALUES(?,?,?)').bind(ip, ua, new Date().toISOString()).run();
  return json({ ok: true });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
