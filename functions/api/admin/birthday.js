import { json, fail, requireAdmin, safe } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'birthday'))) return fail('未授权', 401);
  const rows = (await env.DB.prepare('SELECT id,name,message,style,colors,date,created_at FROM birthdays ORDER BY created_at DESC').all()).results || [];
  return json({ ok: true, items: rows });
}
async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'birthday'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  if (body.action === 'remove' && body.id) {
    await env.DB.prepare('DELETE FROM birthdays WHERE id=?').bind(body.id).run();
    return json({ ok: true });
  }
  if (body.action === 'clear') {
    await env.DB.prepare('DELETE FROM birthdays').run();
    return json({ ok: true });
  }
  return fail('参数不正确');
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
