// ---- 管理员：发布公告 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'settings'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const content = String(body.content || '').trim();
  if (!content) return fail('内容不能为空');
  await env.DB.prepare('INSERT INTO announcements(content,created_at) VALUES(?,?)').bind(content, new Date().toISOString()).run();
  return json({ ok: true });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
