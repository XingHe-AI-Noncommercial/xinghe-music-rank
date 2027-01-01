// ---- 管理员：投票开关 ----
import { json, fail, requireAdmin, setSetting, getSetting, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'vote'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  await setSetting(env, 'vote_open', body.open ? '1' : '0');
  return json({ ok: true });
}
// 读取真实投票开关状态
async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'vote'))) return fail('未授权', 401);
  return json({ ok: true, open: (await getSetting(env, 'vote_open', '1')) === '1' });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
