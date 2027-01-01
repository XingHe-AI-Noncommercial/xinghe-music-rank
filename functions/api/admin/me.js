// ---- 管理员身份 ----
import { json, fail, getAdmin, safe } from '../../_lib.js';

async function _get({ env, request }) {
  const a = await getAdmin(env, request);
  return json({ ok: true, admin: !!a, name: a ? a.name : '', scopes: a ? a.scopes : [], root: !!(a && a.root), rateLimit: a ? (a.rateLimit || 0) : 0 });
}
async function _post() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
