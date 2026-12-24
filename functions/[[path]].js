// ---- 兜底 404：没有匹配到的路径一律返回 404 ----
// 静态页面与更具体的 Functions 优先；这里只接住未匹配的路径。
import { json } from './_lib.js';

const HTML = [
  '<!doctype html><html lang="zh-CN"><head>',
  '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
  '<meta name="theme-color" content="#f4f1e8"><title>404 · 页面不存在 · 星河音浪榜</title>',
  '<link rel="stylesheet" href="/assets/style.css">',
  '<style>.e404{text-align:center;padding-top:72px}.e404 .star{font-size:64px;color:var(--accent);text-shadow:4px 4px 0 rgba(17,17,15,.10)}',
  '.e404 h1{font-size:56px;margin:10px 0 6px;letter-spacing:.10em;color:var(--ink);text-shadow:4px 4px 0 rgba(17,17,15,.10)}',
  '.e404 .s{color:var(--muted);margin:0 0 22px;font-size:14px}</style>',
  '</head><body class="th-classic">',
  '<div class="wrap e404"><div class="star">✦</div><h1>404</h1>',
  '<p class="s">页面不存在，或已经移动 / 删除</p>',
  '<a class="btn" href="/">← 返回首页</a></div></body></html>'
].join('\n');

export async function onRequest({ request }) {
  const p = new URL(request.url).pathname;
  if (p.indexOf('/api/') === 0) return json({ ok: false, error: '接口不存在' }, 404);
  return new Response(HTML, { status: 404, headers: { 'content-type': 'text/html;charset=utf-8' } });
}
