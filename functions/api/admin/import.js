// ---- 管理员：批量导入 ----
import { json, fail, requireAdmin, periodStart, resolveBv, biliMeta, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  const items = Array.isArray(body.items) ? body.items : [];
  const direct = body.direct ? 'approved' : 'pending';
  const period = periodStart(new Date());
  const now = new Date().toISOString();
  let n = 0, err = 0;
  for (const it of items) {
    if (!it) continue;
    let bv = String(it.bv || '').trim();
    if (!bv) bv = await resolveBv(it.url || it.link || '') || '';
    if (!bv) { err++; continue; }
    let author = String(it.author || '').trim();
    let title = String(it.title || '').trim();
    let cover = String(it.cover || '').trim();
    let url = String(it.url || '').trim();
    if (!title || !author || !cover || !url) {
      try {
        const meta = await biliMeta(bv);
        if (meta) {
          if (!author) author = meta.author || '';
          if (!title) title = meta.title || '';
          if (!cover) cover = meta.cover || '';
          if (!url) url = meta.url || '';
        }
      } catch {}
    }
    await env.DB.prepare(
      "INSERT INTO tracks(id,bv,author,title,title_ja,artist,singer,cover,url,owner_ip,status,reject_reason,score,likes,plays,period,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(crypto.randomUUID(), bv, author || '未知', title || '未知', String(it.title_ja || ''), String(it.artist || ''), String(it.singer || ''), cover, url, null, direct, null, 0, 0, 0, period, now).run();
    n++;
  }
  return json({ ok: true, count: n, skipped: err });
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
