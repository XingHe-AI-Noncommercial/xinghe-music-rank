// ---- 投稿 ----
import { json, fail, getIP, periodStart, safe } from '../_lib.js';
import { guard, todayStart } from './_guard.js';

async function _post({ env, request }) {
  const g = await guard(env, request);
  if (g) return g;
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  let bv = String(body.bv || '').trim();
  if (!bv) return fail('请填写BV号');
  const ip = getIP(request);
  const day = todayStart();
  const cnt = (await env.DB.prepare('SELECT COUNT(*) AS c FROM tracks WHERE owner_ip=? AND created_at>=?').bind(ip, day).first()).c;
  if (cnt > 0) return json({ ok: false, error: '今天已经投过啦' });

  const title = String(body.title || '').trim();
  if (!title) return fail('请填写视频名');
  const titleJa = String(body.title_ja || '').trim();
  if (!titleJa) return fail('请填写日语名');
  const artist = String(body.artist || '').trim();
  if (!artist) return fail('请填写P主');
  const singer = String(body.singer || '').trim();
  if (!singer) return fail('请填写歌姫');
  const publishedAt = String(body.published_at || '').trim();
  if (!publishedAt) return fail('请填写发布时间');
  const author = '未知';
  const cover = '';
  const url = '';

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const period = periodStart(new Date());
  await env.DB.prepare(
    'INSERT INTO tracks(id,bv,author,title,title_ja,artist,singer,published_at,cover,url,owner_ip,status,reject_reason,score,likes,plays,period,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).bind(id, bv, author, title, titleJa, artist, singer, publishedAt, cover, url, ip, 'pending', null, 0, 0, 0, period, now).run();
  await env.DB.prepare('INSERT INTO inbox(ip,title,body,read,created_at) VALUES(?,?,?,?,?)')
    .bind(ip, '投稿已收到', '投稿已收到，等待审核', 0, now).run();
  return json({ ok: true, id, pending: true });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
