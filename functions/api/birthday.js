// ---- 生日贺页（公开） ----
import { json, fail, safe, requireAdmin } from '../_lib.js';
import { guard } from './_guard.js';

// date 支持 'MM-DD' 或 'YYYY-MM-DD'
function bdayInfo(dateStr, nowMs) {
  const parts = String(dateStr || '').split('-').map(Number);
  const mm = parts.length >= 3 ? parts[1] : parts[0];
  const dd = parts.length >= 3 ? parts[2] : parts[1];
  const off = 8 * 3600000;
  const bj = new Date(nowMs + off);
  const y = bj.getUTCFullYear(), mo = bj.getUTCMonth() + 1, da = bj.getUTCDate();
  const todayMid = Date.UTC(y, mo - 1, da) - off;
  const birthdayToday = (mm === mo && dd === da);
  let nextMid;
  if (birthdayToday) {
    nextMid = Date.UTC(y, mo - 1, da + 1) - off; // 今天过生日：倒计时到当天结束
  } else {
    let cand = Date.UTC(y, mm - 1, dd) - off;
    if (cand < todayMid) cand = Date.UTC(y + 1, mm - 1, dd) - off;
    nextMid = cand;
  }
  const remain = Math.max(0, nextMid - nowMs);
  const days = Math.floor(remain / 86400000);
  const rem = remain - days * 86400000;
  const pad = n => String(n).padStart(2, '0');
  const hh = Math.floor(rem / 3600000), mi = Math.floor((rem % 3600000) / 60000), ss = Math.floor((rem % 60000) / 1000);
  return {
    birthday_today: birthdayToday,
    days_left: birthdayToday ? 0 : days,
    countdown: days + '天 ' + pad(hh) + ':' + pad(mi) + ':' + pad(ss),
  };
}

async function _get({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  const url = new URL(request.url);
  const token = url.searchParams.get('token') || '';
  if (!token) return json({ ok: true, b: null });
  const row = await env.DB.prepare(
    'SELECT id, name, message, style, colors, date, created_at FROM birthdays WHERE id=?'
  ).bind(token).first();
  if (!row) return json({ ok: true, b: null });
  return json({ ok: true, b: Object.assign({}, row, bdayInfo(row.date, Date.now())) });
}
async function _post({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  if (!(await requireAdmin(env, request))) return fail('仅管理员可创建生日贺页', 403);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const name = String(body.name || '').trim();
  const date = String(body.date || '').trim();
  if (!name || !date) return fail('请填写昵称和日期');
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO birthdays(id,name,message,style,colors,date,created_at) VALUES(?,?,?,?,?,?,?)')
    .bind(id, name, String(body.message || ''), String(body.style || 'classic'), String(body.colors || ''), date, new Date().toISOString()).run();
  return json({ ok: true, token: id, url: '/birthday.html?token=' + id });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
