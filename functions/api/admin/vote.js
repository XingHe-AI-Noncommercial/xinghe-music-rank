// ---- 管理员：投票开关 ----
import { json, fail, requireAdmin, setSetting, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  await setSetting(env, 'vote_open', body.open ? '1' : '0');
  return json({ ok: true });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
