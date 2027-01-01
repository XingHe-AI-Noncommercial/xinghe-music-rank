// ---- 管理员：一键复制 BV / 快捷上架 ----
import { json, fail, requireAdmin, periodStart, safe } from '../../_lib.js';

async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'bv'))) return fail('未授权', 401);
  let body; try { body = await request.json(); } catch { return fail('无效请求'); }
  if (body.action === 'copy') {
    const rows = (await env.DB.prepare("SELECT bv FROM tracks WHERE status='approved'").all()).results || [];
    return json({ ok: true, text: rows.map(r => r.bv).join(',') });
  }
  if (body.action === 'quick') {
    const bv = String(body.bv || '').trim();
    if (!bv) return fail('请填写BV号');
    const author = '未知';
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
    const id = crypto.randomUUID();
    const period = periodStart(new Date());
    await env.DB.prepare(
      "INSERT INTO tracks(id,bv,author,title,title_ja,artist,singer,published_at,cover,url,owner_ip,status,reject_reason,score,likes,plays,period,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(id, bv, author, title, titleJa, artist, singer, publishedAt, '', '', null, 'approved', null, 0, 0, 0, period, new Date().toISOString()).run();
    return json({ ok: true, id });
  }
  return fail('参数不正确');
}
async function _get() { return fail('方法不允许', 405); }
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
