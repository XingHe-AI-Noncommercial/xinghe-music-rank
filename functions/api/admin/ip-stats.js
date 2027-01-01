// ---- 管理员：IP 请求次数统计（AI 聊天记录） ----
import { json, fail, requireAdmin, safe, isBanned } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'ipban'))) return fail('未授权', 401);
  const today = new Date().toISOString().slice(0, 10);
  let rows = [];
  try {
    rows = (await env.DB.prepare(
      'SELECT ip, SUM(n) AS total, SUM(CASE WHEN day=? THEN n ELSE 0 END) AS today, MAX(day) AS last_day FROM ip_requests GROUP BY ip ORDER BY total DESC LIMIT 300'
    ).bind(today).all()).results || [];
  } catch (e) { rows = []; }
  const items = [];
  for (const r of rows) {
    items.push({ ip: r.ip, total: r.total, today: r.today, last_day: r.last_day, banned: await isBanned(env, r.ip) });
  }
  return json({ ok: true, items });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
