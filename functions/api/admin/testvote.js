// ---- 管理员：开发者测试投票（仅无限窗口内生效，绕过每日额度） ----
import { json, fail, requireAdmin, periodStart, KINDS, UNIT, isDevInfinite, safe, carryPeriod } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'vote'))) return fail('未授权', 401);
  await carryPeriod(env);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const id = body.id;
  if (!id) return fail('参数不正确');
  const kind = String(body.kind || '').trim();
  if (!KINDS.includes(kind)) return fail('互动类型不正确');
  if (!(await isDevInfinite(env))) return fail('无限投票未开启');
  const period = periodStart(new Date());
  const track = await env.DB.prepare('SELECT id, status, period, vote_banned, vote_ban_until FROM tracks WHERE id=?').bind(id).first();
  if (!track) return fail('投稿不存在');
  if (track.status !== 'approved') return fail('该投稿未通过审核');
  if (track.period !== period) return fail('该投稿不在当前周期');
  const n = Math.min(Math.max(parseInt(body.n, 10) || 1, 1), 100);
  const ins = env.DB.prepare('INSERT INTO votes(track_id,voter_ip,vtype,points,period,created_at) VALUES(?,?,?,?,?,?)');
  for (let i = 0; i < n; i++) ins.bind(id, 'dev-test', kind, UNIT[kind], period, new Date().toISOString()).run();
  return json({ ok: true, added: n, kind, unit: UNIT[kind] });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
