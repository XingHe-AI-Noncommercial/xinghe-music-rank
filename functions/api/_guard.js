// ---- 共享守卫：维护模式 + IP 封禁 + 账号封禁 ----
import { json, fail, getIP, getSetting, isBanned, requireAdmin, recordUserIP } from '../_lib.js';
import { sessionUser, isUserBanned } from '../_auth.js';

// 北京时间「今天」的起始时刻（ISO 字符串），用于每日限额
export function todayStart() {
  const off = 8 * 3600000;
  const bj = new Date(Date.now() + off);
  return new Date(Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate()) - off).toISOString();
}

// 守卫：被封 IP 或账号 → 403；维护中且非管理员 → 403。通过返回 null。
export async function guard(env, request) {
  const ip = getIP(request);
  if (await isBanned(env, ip)) {
    return json({ ok: false, banned: true, error: '您已被封禁' }, 403);
  }
  const u = await sessionUser(env, request);
  if (u) {
    try { await recordUserIP(env, u.id, ip); } catch (e) { /* 记录失败不阻塞 */ }
    if (await isUserBanned(env, u.id)) {
      return json({ ok: false, banned: true, error: '账号已被封禁' }, 403);
    }
  }
  if ((await getSetting(env, 'maintenance', '0')) === '1' && !(await requireAdmin(env, request))) {
    return fail('网站维护中', 403);
  }
  return null;
}
