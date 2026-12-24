// ---- 管理员：一键复制 BV / 快捷上架 ----
import { json, fail, requireAdmin, periodStart, biliMeta, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  if (body.action === 'copy') {
    const rows = (await env.DB.prepare("SELECT bv FROM tracks WHERE status='approved'").all()).results || [];
    return json({ ok: true, text: rows.map(r => r.bv).join(',') });
  }
  if (body.action === 'quick') {
    const bv = String(body.bv || '').trim();
    if (!bv) return fail('请填写BV号');
    let author = String(body.author || '').trim();
    let title = String(body.title || '').trim();
    let cover = '', url = '';
    try {
      const meta = await biliMeta(bv);
      if (meta) {
        if (!author) author = meta.author || '';
        if (!title) title = meta.title || '';
        cover = meta.cover || '';
        url = meta.url || '';
      }
    } catch (e) {}
    const id = crypto.randomUUID();
    const period = periodStart(new Date());
    await env.DB.prepare(
      "INSERT INTO tracks(id,bv,author,title,title_ja,artist,singer,cover,url,owner_ip,status,reject_reason,score,likes,plays,period,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(id, bv, author || '未知', title || '未知', String(body.title_ja || ''), String(body.artist || ''), String(body.singer || ''), cover, url, null, 'approved', null, 0, 0, 0, period, new Date().toISOString()).run();
    return json({ ok: true, id });
  }
  return fail('参数不正确');
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
