// ---- 管理员：批量导入 ----
import { json, fail, requireAdmin, periodStart, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'tracks'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const items = Array.isArray(body.items) ? body.items : [];
  const direct = body.direct ? 'approved' : 'pending';
  const period = periodStart(new Date());
  const now = new Date().toISOString();
  let n = 0, err = 0;
  for (const it of items) {
    if (!it) continue;
    const bv = String(it.bv || '').trim();
    if (!bv) { err++; continue; }
    const author = String(it.author || '').trim() || '未知';
    const title = String(it.title || '').trim();
    const titleJa = String(it.title_ja || '').trim();
    const artist = String(it.artist || '').trim();
    const singer = String(it.singer || '').trim();
    const publishedAt = String(it.published_at || '').trim();
    const url = String(it.url || '').trim();
    if (!title || !titleJa || !artist || !singer || !publishedAt || !url) { err++; continue; }
    const cover = '';
    await env.DB.prepare(
      "INSERT INTO tracks(id,bv,author,title,title_ja,artist,singer,published_at,cover,url,owner_ip,status,reject_reason,score,likes,plays,period,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(crypto.randomUUID(), bv, author, title, titleJa, artist, singer, publishedAt, cover, url, null, direct, null, 0, 0, 0, period, now).run();
    n++;
  }
  return json({ ok: true, count: n, skipped: err });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
