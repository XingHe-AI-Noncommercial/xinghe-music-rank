// ---- 投稿 ----
import { json, fail, getIP, periodStart, biliMeta, resolveBv, safe } from '../_lib.js';
import { guard, todayStart } from './_guard.js';

async function _post({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  let bv = String(body.bv || '').trim();
  if (!bv) bv = (await resolveBv(body.url || '')) || '';
  if (!bv) return fail('请填写BV号或视频链接');
  const ip = getIP(request);
  const day = todayStart();
  const cnt = (await env.DB.prepare('SELECT COUNT(*) AS c FROM tracks WHERE owner_ip=? AND created_at>=?').bind(ip, day).first()).c;
  if (cnt > 0) return json({ ok: false, error: '今天已经投过啦' });

  let meta = null;
  try { meta = await biliMeta(bv); } catch (e) {}
  const author = String(body.author || '').trim() || (meta && meta.author) || '未知';
  const title = String(body.title || '').trim() || (meta && meta.title) || '未知';
  const cover = (meta && meta.cover) || '';
  const url = (meta && meta.url) || '';
  const titleJa = String(body.title_ja || '').trim();
  const artist = String(body.artist || '').trim();
  const singer = String(body.singer || '').trim();

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const period = periodStart(new Date());
  await env.DB.prepare(
    'INSERT INTO tracks(id,bv,author,title,title_ja,artist,singer,cover,url,owner_ip,status,reject_reason,score,likes,plays,period,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).bind(id, bv, author, title, titleJa, artist, singer, cover, url, ip, 'pending', null, 0, 0, 0, period, now).run();
  await env.DB.prepare('INSERT INTO inbox(ip,title,body,read,created_at) VALUES(?,?,?,?,?)')
    .bind(ip, '投稿已收到', '投稿已收到，等待审核', 0, now).run();
  return json({ ok: true, id, pending: true });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
