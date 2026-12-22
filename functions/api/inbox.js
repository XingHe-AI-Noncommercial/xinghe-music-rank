// ---- 收件箱 ----
import { json, fail, getIP, safe } from '../_lib.js';
import { guard } from './_guard.js';

async function _get({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  const url = new URL(request.url);
  const ip = url.searchParams.get('ip') || getIP(request);
  const rows = (await env.DB.prepare(
    'SELECT id, title, body, read, created_at FROM inbox WHERE ip=? ORDER BY created_at DESC'
  ).bind(ip).all()).results || [];
  return json({ ok: true, items: rows });
}
async function _post({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const ids = Array.isArray(body.ids) ? body.ids.filter(Boolean) : [];
  let n = 0;
  if (ids.length) {
    const ph = ids.map(() => '?').join(',');
    const r = await env.DB.prepare('UPDATE inbox SET read=1 WHERE id IN (' + ph + ')').bind(...ids).run();
    n = (r && r.meta && r.meta.changes) || 0;
  }
  return json({ ok: true, updated: n });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
