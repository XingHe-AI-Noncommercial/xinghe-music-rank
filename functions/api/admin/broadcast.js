// ---- 管理员：站内广播 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'settings'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const text = String(body.text || '').trim();
  if (!text) return fail('内容不能为空');
  const rows = (await env.DB.prepare(
    'SELECT DISTINCT owner_ip AS ip FROM tracks WHERE owner_ip IS NOT NULL AND owner_ip <> \'\''
  ).all()).results || [];
  const now = new Date().toISOString();
  let n = 0;
  for (const r of rows) {
    if (!r.ip) continue;
    await env.DB.prepare('INSERT INTO inbox(ip,title,body,read,created_at) VALUES(?,?,?,?,?)').bind(r.ip, '站内广播', text, 0, now).run();
    n++;
  }
  return json({ ok: true, count: n });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
