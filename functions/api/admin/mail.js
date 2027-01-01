// ---- 管理员：邮箱设置（Resend API Key / 发件地址） ----
import { json, fail, requireAdmin, setSetting, getSetting, safe } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'mail'))) return fail('未授权', 401);
  return json({ ok: true, provider: await getSetting(env, 'mail_provider', 'brevo'), key: await getSetting(env, 'mail_api_key', ''), from: await getSetting(env, 'mail_from', 'xinghe-ai@xinghe.xyz.ci'),
    smtp_host: await getSetting(env, 'mail_smtp_host', 'smtp.zoho.com'), smtp_port: await getSetting(env, 'mail_smtp_port', '587'), smtp_user: await getSetting(env, 'mail_smtp_user', ''), smtp_pass: await getSetting(env, 'mail_smtp_pass', '') });
}
async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'mail'))) return fail('未授权', 401);
  const body = await request.json().catch(() => ({}));
  if (body.provider) await setSetting(env, 'mail_provider', String(body.provider).trim());
  await setSetting(env, 'mail_api_key', String(body.key || '').trim());
  if (body.from) await setSetting(env, 'mail_from', String(body.from).trim());
  if (body.smtp_host != null) await setSetting(env, 'mail_smtp_host', String(body.smtp_host).trim());
  if (body.smtp_port != null) await setSetting(env, 'mail_smtp_port', String(body.smtp_port).trim());
  if (body.smtp_user != null) await setSetting(env, 'mail_smtp_user', String(body.smtp_user).trim());
  if (body.smtp_pass != null) await setSetting(env, 'mail_smtp_pass', String(body.smtp_pass).trim());
  return json({ ok: true });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
