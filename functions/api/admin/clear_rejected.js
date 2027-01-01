// ---- 管理员：清理被拒投稿 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'tracks'))) return fail('未授权', 401);
  await env.DB.prepare("DELETE FROM votes WHERE track_id IN (SELECT id FROM tracks WHERE status='rejected')").run();
  const r = await env.DB.prepare("DELETE FROM tracks WHERE status='rejected'").run();
  const n = (r && ((r.meta && r.meta.changes) || r.changes)) || 0;
  return json({ ok: true, count: n });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
