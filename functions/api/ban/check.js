// ---- 封禁自查（封禁用户也要能查，故不走 guard） ----
import { json, fail, getIP, isBanned, safe } from '../../_lib.js';

async function _get({ env, request }) {
  const ip = getIP(request);
  const r = await env.DB.prepare('SELECT until FROM ip_bans WHERE ip=? ORDER BY id DESC LIMIT 1').bind(ip).first();
  const banned = await isBanned(env, ip);
  return json({ ok: true, banned, until: banned ? (r && r.until ? r.until : null) : null });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
