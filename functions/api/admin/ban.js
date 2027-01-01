// ---- 管理员：IP 封禁管理（IPv4 / IPv6 一起封，并同步封禁关联账号） ----
import { json, fail, requireAdmin, safe, banIP, normalizeIP, usersOfIP, getIP } from '../../_lib.js';
import { banUser, unbanUser } from '../../_auth.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'ipban'))) return fail('未授权', 401);
  const rows = (await env.DB.prepare('SELECT id, ip, until, reason, created_at FROM ip_bans ORDER BY id DESC').all()).results || [];
  return json({ ok: true, items: rows, myIp: normalizeIP(getIP(request)) });
}

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'ipban'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const ip = String(body.ip || '').trim();
  if (!ip) return fail('请填写IP');
  // 解封：删除该 IP 的全部封禁记录，保证「最新一条判断」逻辑不再命中
  if (body.action === 'unban') {
    await env.DB.prepare('DELETE FROM ip_bans WHERE ip=?').bind(normalizeIP(ip)).run();
    for (const uid of await usersOfIP(env, ip)) await unbanUser(env, uid);
    return json({ ok: true });
  }
  const rawUntil = String(body.until || '').trim();
  const until = rawUntil || null; // 空串 = 永久封禁
  const reason = String(body.reason || '').trim();
  await banIP(env, ip, until, reason);
  // 同步封禁该 IP 关联的注册账号（并自动注销其会话）
  const uids = await usersOfIP(env, ip);
  for (const uid of uids) await banUser(env, uid, until, reason);
  return json({ ok: true, bannedUsers: uids.length });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
