// ---- 管理员：维护模式开关 ----
import { json, fail, requireAdmin, setSetting, getSetting, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'settings'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  await setSetting(env, 'maintenance', body.on ? '1' : '0');
  return json({ ok: true });
}
// 读取真实维护状态（刷新后不再依赖本地会话）
async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'settings'))) return fail('未授权', 401);
  return json({ ok: true, on: (await getSetting(env, 'maintenance', '0')) === '1' });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
