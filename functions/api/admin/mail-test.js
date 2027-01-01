// ---- 管理员：测试发信（诊断 SMTP 连通性，逐步返回结果） ----
import { json, fail, requireAdmin, getSetting, safe } from '../../_lib.js';

export const onRequestGet = safe(async ({ env, request }) => {
  if (!(await requireAdmin(env, request, 'mail'))) return fail('未授权', 401);
  const provider = await getSetting(env, 'mail_provider', 'brevo');
  const from = await getSetting(env, 'mail_from', 'xinghe-ai@xinghe.xyz.ci');
  const isSmtp = provider === 'zoho' || provider === 'qq' || provider === '163' || provider === 'gmail';
  const defHost = provider === 'qq' ? 'smtp.qq.com' : (provider === '163' ? 'smtp.163.com' : (provider === 'gmail' ? 'smtp.gmail.com' : 'smtp.zoho.com'));
  const host = await getSetting(env, 'mail_smtp_host', defHost);
  const port = parseInt(await getSetting(env, 'mail_smtp_port', '587'), 10) || 587;
  const user = await getSetting(env, 'mail_smtp_user', '');
  const pass = await getSetting(env, 'mail_smtp_pass', '');
  const steps = [];
  const base = { provider, host, port, user, from, steps };
  if (!isSmtp) {
    // API 型服务商（brevo / sendgrid / resend）：校验 API Key 是否有效
    const key = await getSetting(env, 'mail_api_key', '');
    if (!key) return json({ ok: false, ...base, note: '未配置 API Key（请先在邮箱设置里填写并保存）' });
    const urls = {
      brevo: 'https://api.brevo.com/v3/account',
      sendgrid: 'https://api.sendgrid.com/v3/user/account',
      resend: 'https://api.resend.com/domains',
    };
    const url = urls[provider];
    if (!url) return json({ ok: false, ...base, note: '未知服务商：' + provider });
    let r;
    try {
      r = await fetch(url, {
        headers: provider === 'brevo' ? { 'api-key': key } : { authorization: 'Bearer ' + key },
        signal: AbortSignal.timeout(15000),
      });
    } catch (e) {
      return json({ ok: false, ...base, reach: false, error: '请求失败：' + (e.message || String(e)) });
    }
    const text = await r.text().catch(() => '');
    steps.push('API 校验 ' + provider + ' → HTTP ' + r.status + ' ' + text.slice(0, 160));
    if (!r.ok) return json({ ok: false, ...base, reach: false, error: 'API Key 无效或被拒（HTTP ' + r.status + '）：' + text.slice(0, 160) });
    return json({ ok: true, ...base, reach: true, auth: true, note: 'API Key 有效（' + provider + '）' });
  }
  if (!user || !pass) return json({ ok: false, ...base, note: '未配置 smtp_user/smtp_pass（邮箱/授权码或应用专用密码）' });
  let sock;
  try {
    const { connect } = await import('cloudflare:sockets');
    sock = connect({ hostname: host, port }, { secureTransport: 'starttls' });
    let reader = sock.readable.getReader();
    let writer = sock.writable.getWriter();
    const enc = new TextEncoder(), dec = new TextDecoder();
    let buf = '';
    async function line(ms) {
      while (!buf.includes('\n')) {
        const r = await Promise.race([reader.read(), new Promise((_, rej) => setTimeout(() => rej(new Error('连接超时(>' + ms + 'ms)，云环境可能不放行该端口')), ms))]);
        if (r.done) throw new Error('连接被服务端关闭');
        buf += dec.decode(r.value);
      }
      const i = buf.indexOf('\n'); const l = buf.slice(0, i); buf = buf.slice(i + 1); return l.trim();
    }
    async function cmd(s, expect, ms) {
      await writer.write(enc.encode(s + '\r\n'));
      let l = await line(ms || 12000);
      const code = parseInt(l.slice(0, 3), 10);
      let full = l;
      while (l[3] === '-') { l = await line(ms || 12000); full += ' / ' + l; }
      steps.push(s.split(' ')[0] + ' → ' + full.slice(0, 110));
      if (expect && code !== expect) throw new Error('期望 ' + expect + '，实际 ' + full.slice(0, 110));
      return full;
    }
    steps.push('TCP 连接 ' + host + ':' + port);
    const banner = await line(12000);
    steps.push('BANNER → ' + banner.slice(0, 64));
    await cmd('EHLO xinghe.xyz.ci', 250);
    await cmd('STARTTLS', 220);
    sock = sock.startTls(); // 返回新 socket，旧 reader/writer 失效
    reader = sock.readable.getReader();
    writer = sock.writable.getWriter();
    buf = '';
    steps.push('TLS 升级 ✓');
    await cmd('EHLO xinghe.xyz.ci', 250);
    await cmd('AUTH LOGIN', 334);
    await cmd(btoa(user), 334);
    await cmd(btoa(pass), 235);
    steps.push('AUTH LOGIN ✓（邮箱+密码正确）');
    await cmd('QUIT', 221);
    return json({ ok: true, ...base, reach: true, auth: true });
  } catch (e) {
    try { if (sock) await sock.close(); } catch (_) { /* 忽略 */ }
    return json({ ok: false, ...base, reach: false, error: (e.message || String(e)) });
  }
});
