// ---- 封禁自查（封禁用户也要能查，故不走 guard） ----
import { json, fail, getIP, isBanned, safe } from '../../_lib.js';
import { sessionUser, getUserBan, isUserBanned } from '../../_auth.js';

async function _get({ env, request }) {
  const ip = getIP(request);
  const u = await sessionUser(env, request);
  const ub = u ? await getUserBan(env, u.id) : null;
  const userBanned = u ? await isUserBanned(env, u.id) : false;
  const ipBanned = await isBanned(env, ip);
  const r = await env.DB.prepare('SELECT until FROM ip_bans WHERE ip=? ORDER BY id DESC LIMIT 1').bind(ip).first();
  const banned = userBanned || ipBanned;
  let until = null;
  if (userBanned && ub) until = ub.until || null;
  else if (ipBanned) until = (r && r.until) || null;
  return json({ ok: true, banned, until, reason: (userBanned && ub && ub.reason) || '', type: userBanned ? 'account' : (ipBanned ? 'ip' : '') });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
