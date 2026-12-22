// ---- 管理员登出 ----
import { json, fail, safe } from '../../_lib.js';

async function _post() {
  const resp = json({ ok: true });
  resp.headers.set('Set-Cookie', 'xh_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  return resp;
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
