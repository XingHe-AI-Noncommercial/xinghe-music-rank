// ---- 管理员：AI 对话配置（API 地址 / 密钥 / 模型 / 敏感词） ----
import { json, fail, requireAdmin, setSetting, getSetting, safe } from '../../_lib.js';

async function _get({ env, request }) {
  if (!(await requireAdmin(env, request, 'ai'))) return fail('未授权', 401);
  return json({
    ok: true,
    url: await getSetting(env, 'ai_url', ''),
    key: await getSetting(env, 'ai_key', ''),
    model: await getSetting(env, 'ai_model', ''),
    words: await getSetting(env, 'ai_sensitive_words', ''),
  });
}
async function _post({ env, request }) {
  if (!(await requireAdmin(env, request, 'ai'))) return fail('未授权', 401);
  const body = await request.json().catch(() => ({}));
  await setSetting(env, 'ai_url', String(body.url || '').trim());
  await setSetting(env, 'ai_key', String(body.key || '').trim());
  await setSetting(env, 'ai_model', String(body.model || '').trim());
  if (body.words != null) await setSetting(env, 'ai_sensitive_words', String(body.words).trim());
  return json({ ok: true });
}
export const onRequestGet = safe(_get);
export const onRequestPost = safe(_post);
