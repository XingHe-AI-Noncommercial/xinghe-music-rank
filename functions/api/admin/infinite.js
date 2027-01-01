// ---- 管理员：开发者无限投票窗口配置 ----
import { json, fail, requireAdmin, setSetting, getSetting, isDevInfinite, parseCnTime, safe } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'settings'))) return fail('未授权', 401);
  const start = await getSetting(env, 'dev_inf_start', '');
  const end = await getSetting(env, 'dev_inf_end', '');
  return json({ ok: true, start: start || '', end: end || '', active: await isDevInfinite(env) });
}
async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'settings'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const start = String(body.start || '').trim();
  const end = String(body.end || '').trim();
  if (start && end && parseCnTime(start) >= parseCnTime(end)) return fail('结束时间须晚于开始时间');
  await setSetting(env, 'dev_inf_start', start);
  await setSetting(env, 'dev_inf_end', end);
  return json({ ok: true, active: await isDevInfinite(env) });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
