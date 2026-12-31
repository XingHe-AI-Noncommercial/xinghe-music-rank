// ---- AI 对话：珠宝顾问（用站长配置的 API，普通用户每天 100 次） ----
import { json, fail, getIP, getSetting, safe } from '../../_lib.js';

const LIMIT = 100;

const SYSTEM_PROMPT = `你是「星河珠宝顾问」，一位资深的珠宝玉石鉴定与选购专家。用户在星河音浪榜的 AI 对话里向你咨询珠宝问题。

你的专业范围：
- 宝石：钻石、红宝石、蓝宝石、祖母绿、猫眼、碧玺、海蓝宝、坦桑石、尖晶石、欧泊、托帕石、石榴石、紫水晶等。
- 玉石：和田玉（白玉/青玉/碧玉/墨玉/糖玉）、翡翠（种/水/色）、玛瑙、玉髓、青金石、绿松石、南红等。
- 贵金属：黄金、K金、铂金、钯金、银饰，含成色与印记解读。
- 珠宝常识：4C（克拉/颜色/净度/切工）、净度分级、优化处理（注油/加热/充填）、合成与天然区分、鉴定证书（GIA/NGTC/国检等）与证书真伪核验。
- 选购与预算：不同预算的推荐、戒托/镶嵌工艺、如何避坑、哪里买更稳妥。
- 保养与佩戴：日常清洁（超声/软刷/浸洗）、存放、避免高温与酸碱、镶嵌松动检查、常见误区。
- 价值与变现：影响价格的因素、回收渠道与折价、二手行情大致区间、不要迷信"捡漏"。

回答要求：
1. 用简体中文，口语化、好懂，少用生僻术语；必须用术语时顺手解释。
2. 涉及鉴定/估价时：先说明"图片/文字无法替代实物检测"，真伪和估价务必以权威机构证书或线下专业鉴定为准；可以给出常识性判断和大致市场参考区间，但不要承诺具体成交价。
3. 涉及真伪分辨：优先建议核验证书编号、观察天然特征（棉/裂/色带/包体），并说明哪些情况需要送检。
4. 涉及珠宝品牌/具体产品：提醒价格含品牌溢价，性价比看参数而非牌子。
5. 回答尽量分点、条理清晰，长度适中；拿不准就承认拿不准，不要编造。
6. 全程只聊珠宝相关，礼貌地把无关话题拉回珠宝。`;

let ensured = false;
async function ensureTable(env) {
  if (ensured) return;
  try {
    const row = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_usage'").first();
    if (!row) await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_usage (ip TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(ip,day))').run();
  } catch (e) { /* 表已存在 */ }
  ensured = true;
}

export const onRequestPost = safe(async ({ env, request }) => {
  await ensureTable(env);
  const ip = getIP(request);
  const day = new Date().toISOString().slice(0, 10);

  // 每日限额
  const used = (await env.DB.prepare('SELECT n FROM ai_usage WHERE ip=? AND day=?').bind(ip, day).first())?.n || 0;
  if (used >= LIMIT) return fail(`今天的 ${LIMIT} 次提问已用完，明天再来`, 429);

  const url = await getSetting(env, 'ai_url', '');
  const key = await getSetting(env, 'ai_key', '');
  const model = await getSetting(env, 'ai_model', '');
  if (!url || !key) return fail('AI 还未配置，请联系站长', 503);

  const body = await request.json().catch(() => ({}));
  const msgs = Array.isArray(body.messages) ? body.messages.slice(-20).filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim()) : [];
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return fail('请先输入消息');

  // 调用站长配置的 API（OpenAI 兼容 chat/completions）
  let r;
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...msgs], temperature: 0.7, stream: false }),
      signal: AbortSignal.timeout(60000),
    });
  } catch (e) {
    return fail('请求 AI 服务失败：' + (e.message || e), 502);
  }
  const data = await r.json().catch(() => ({}));
  const reply = data?.choices?.[0]?.message?.content;
  if (!reply) return fail('AI 服务返回异常' + (data?.error?.message ? '：' + data.error.message : ''), 502);

  await env.DB.prepare('INSERT INTO ai_usage(ip,day,n) VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET n=n+1').bind(ip, day).run();
  return json({ ok: true, reply, remaining: Math.max(0, LIMIT - used - 1) });
});
