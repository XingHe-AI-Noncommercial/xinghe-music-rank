// ---- 当前登录用户 / 退出 ----
import { json, fail, safe } from '../../_lib.js';
import { ensureAuthTables, sessionUser, deleteSession, userJSON } from '../../_auth.js';

export const onRequestGet = safe(async ({ env, request }) => {
  await ensureAuthTables(env);
  const u = await sessionUser(env, request);
  return json({ ok: true, user: u ? userJSON(u) : null });
});
export const onRequestPost = safe(async ({ env, request }) => {
  await ensureAuthTables(env);
  await deleteSession(env, request);
  const resp = json({ ok: true });
  resp.headers.set('Set-Cookie', 'xh_user=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  return resp;
});
