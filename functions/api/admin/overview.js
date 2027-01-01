// ---- 管理员总览统计 ----
import { json, fail, requireAdmin, periodStart, safe } from '../../_lib.js';
import { todayStart } from '../_guard.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'overview'))) return fail('未授权', 401);
  const now = new Date().toISOString();
  const period = periodStart(new Date());
  const day = todayStart();
  const c = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).first()).c;
  const stats = {
    pending: await c("SELECT COUNT(*) AS c FROM tracks WHERE status='pending'"),
    approved: await c("SELECT COUNT(*) AS c FROM tracks WHERE status='approved'"),
    rejected: await c("SELECT COUNT(*) AS c FROM tracks WHERE status='rejected'"),
    votes_today: await c('SELECT COUNT(*) AS c FROM votes WHERE created_at>=?', day),
    tracks_period: await c('SELECT COUNT(*) AS c FROM tracks WHERE created_at>=?', period),
    banned_count: await c("SELECT COUNT(*) AS c FROM ip_bans WHERE until IS NULL OR until='' OR until>?", now),
  };
  return json({ ok: true, stats });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
