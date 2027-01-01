// ---- 管理员：网络连通性测试（Worker 访问外网） ----
import { json, fail, requireAdmin, safe } from '../../_lib.js';

export const onRequestGet = safe(async ({ env, request }) => {
  if (!(await requireAdmin(env, request, 'net'))) return fail('未授权', 401);
  const targets = [
    { name: 'GitHub API', url: 'https://api.github.com' },
    { name: 'Google', url: 'https://www.google.com' },
    { name: 'Baidu', url: 'https://www.baidu.com' },
    { name: 'Zoho', url: 'https://www.zoho.com' },
    { name: 'Resend', url: 'https://api.resend.com' },
    { name: 'ipify(出站IP)', url: 'https://api.ipify.org?format=json' },
    { name: 'SenseNova AI', url: 'https://token.sensenova.cn/v1/models', anyOk: true },
  ];
  const results = [];
  for (const t of targets) {
    const t0 = Date.now();
    try {
      const r = await fetch(t.url, { method: 'GET', signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'XingHe-Music-Rank-NetTest/1.0' } });
      const ms = Date.now() - t0;
      let body = '';
      if (t.name === 'ipify(出站IP)') body = await r.text().catch(() => '');
      const ok = t.anyOk ? (r.status > 0) : r.ok;
      results.push({ name: t.name, url: t.url, ok, status: r.status, ms, body: body.slice(0, 120) });
    } catch (e) {
      results.push({ name: t.name, url: t.url, ok: false, error: (e.message || String(e)).slice(0, 120), ms: Date.now() - t0 });
    }
  }
  return json({ ok: true, results });
});
