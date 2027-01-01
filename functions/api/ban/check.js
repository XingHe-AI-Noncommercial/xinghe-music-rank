// ---- 封禁自查（封禁用户也要能查，故不走 guard） ----
import { json, fail, getIP, isBanned, safe, ipMatches } from '../../_lib.js';
import { sessionUser, getUserBan, isUserBanned, getUserToken } from '../../_auth.js';

async function _get({ env, request }) {
  const ip = getIP(request);
  const u = await sessionUser(env, request);
  const ub = u ? await getUserBan(env, u.id) : null;
  const userBanned = u ? await isUserBanned(env, u.id) : false;
  const ipBanned = await isBanned(env, ip);
  const rows = (await env.DB.prepare('SELECT ip, until, reason FROM ip_bans').all()).results || [];
  const hit = rows.filter(r => ipMatches(r.ip, ip)).sort((a, b) => (a.until ? new Date(a.until).getTime() : Infinity) - (b.until ? new Date(b.until).getTime() : Infinity))[0];
  const banned = userBanned || ipBanned;
  let until = null;
  if (userBanned && ub) until = ub.until || null;
  else if (ipBanned) until = (hit && hit.until) || null;
  const resp = json({ ok: true, banned, until, reason: (userBanned && ub && ub.reason) || (hit && hit.reason) || '', type: userBanned ? 'account' : (ipBanned ? 'ip' : '') });
  // 被封禁后自动注销登录会话
  if (banned) {
    const token = getUserToken(request);
    if (token) {
      try { await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(token).run(); } catch (e) { /* ignore */ }
      resp.headers.set('Set-Cookie', 'xh_user=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    }
  }
  return resp;
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
