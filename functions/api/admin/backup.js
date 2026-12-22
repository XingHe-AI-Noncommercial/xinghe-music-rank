// ---- 管理员：全量备份 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  const all = async (t) => (await env.DB.prepare('SELECT * FROM ' + t).all()).results || [];
  const data = {
    tracks: await all('tracks'),
    votes: await all('votes'),
    ip_bans: await all('ip_bans'),
    announcements: await all('announcements'),
    inbox: await all('inbox'),
    birthdays: await all('birthdays'),
    settings: await all('settings'),
    access_logs: await all('access_logs'),
  };
  return json({ ok: true, data });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
