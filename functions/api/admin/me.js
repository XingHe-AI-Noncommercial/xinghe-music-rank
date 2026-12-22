// ---- 管理员身份 ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';

async function _get({ env, request }) {
  return json({ ok: true, admin: await requireAdmin(env, request) });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
