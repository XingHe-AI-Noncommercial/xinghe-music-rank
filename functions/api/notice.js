// ---- 公告 ----
import { json, fail, safe } from '../_lib.js';
import { guard } from './_guard.js';

async function _get({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  const rows = (await env.DB.prepare('SELECT id, content, created_at FROM announcements ORDER BY created_at DESC').all()).results || [];
  return json({ ok: true, items: rows });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
