// ---- AI 对话：纠纷处理 / 普通聊天（额度：游客25 · 登录50 · 批准∞ 每天） ----
import { json, fail, getIP, getSetting, safe, banIP } from '../../_lib.js';
import { ensureAuthTables, sessionUser, banUser } from '../../_auth.js';
import { guard } from '../_guard.js';

const QUOTA_GUEST = 25, QUOTA_USER = 50;

const DEFAULT_SENSITIVE_WORDS = '毒品,冰毒,大麻,海洛因,枪支,弹药,炸药,爆炸物,赌博,开赌场,诈骗,色情,裸聊,嫖娼,卖淫,洗钱,木马,钓鱼网站,代开发票,办假证,刷单,黑客攻击,网络攻击,恐怖袭击,自杀教程,制作炸弹';

const BAN_TOOL = {
  type: 'function',
  function: {
    name: 'ban_user',
    description: '封禁当前用户的账号。仅当用户消息明确涉及违法、违规内容（如毒品、枪支、赌博、色情、诈骗、黑客攻击、恐怖主义等）时调用。',
    parameters: {
      type: 'object',
      properties: {
        duration: { type: 'string', enum: ['1d', '7d', '30d', 'permanent'], description: '封禁时长' },
        reason: { type: 'string', description: '违规原因（简短）' },
      },
      required: ['duration', 'reason'],
    },
  },
};

const DISPUTE_PROMPT = `你是「星河音浪榜」的纠纷调解员，专门处理本网站（B站视频投稿榜单）上的争议。

你在哪些情况被求助：
- 投稿被拒 / 审核不过，用户质疑审核标准。
- 投票争议：疑似刷票、重复投票、对票数有异议。
- 榜单名次争议、周结算 / 结转的疑问。
- 投稿内容问题：违规内容、版权 / 侵权、标题封面不符。
- IP 封禁 / 维护模式的申诉。
- 用户之间、用户与站方之间的其他纠纷。

你的处理原则：
1. 中立、公正：不偏袒任何一方，先听清事实，再对照站规给判断。
2. 基于站规：榜单每周清零、每 IP 每日限 1 个投稿、通过审核才上架、投票有每日限额等。规则拿不准就说明，别编造。
3. 引导证据：让投诉方提供证据（BV 号、截图、时间、票数变化记录等），并说明如何通过站内渠道（投稿页、意见箱 /inbox、开发者后台）正式申诉。
4. 给出可行步骤：先安抚情绪，再给分步解决方案（重新提交、联系站方、等待处理等）。
5. 不承诺做不到的事：不保证"一定恢复投稿""一定解封""一定改票数"，只给依据与合理建议；重大处理（封禁、清榜）由站长决定。
6. 语言：简体中文，口语化、清晰、有条理，分点回答；涉及具体用户信息时提醒保护隐私。

你的立场是帮用户理清纠纷、给出路径，而不是替站方做最终裁决。`;

const NORMAL_PROMPT = `你是「星河音浪榜」的友好在线助手，负责解答本网站的使用问题、闲聊和一般咨询。
- 能回答：怎么投稿、怎么投票、榜单规则、每周重置时间、账号注册 / 登录、AI 对话本身怎么用、页面风格主题等。
- 也可以闲聊、答疑、陪聊，态度友好，语言简体中文。
- 不知道的就说不知道，不编造；涉及站规不确定处，建议以 /rules.html 和公告为准。`;

let ensured = false;
async function ensureTable(env) {
  if (ensured) return;
  try {
    const row = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_usage'").first();
    if (!row) await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_usage (ip TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(ip,day))').run();
  } catch (e) { /* 已存在 */ }
  ensured = true;
}

export const onRequestPost = safe(async ({ env, request }) => {
  const g = await guard(env, request);
  if (g) return g;
  await ensureTable(env);
  await ensureAuthTables(env);
  const ip = getIP(request);
  const day = new Date().toISOString().slice(0, 10);

  // 身份与额度：批准∞ > 登录50 > 游客25
  const user = await sessionUser(env, request);
  const who = user ? 'u:' + user.id : ip;
  const quota = user ? (user.approved ? Infinity : QUOTA_USER) : QUOTA_GUEST;
  const used = (await env.DB.prepare('SELECT n FROM ai_usage WHERE ip=? AND day=?').bind(who, day).first())?.n || 0;
  if (quota !== Infinity && used >= quota) return fail(`今天的 ${quota} 次已用完，明天再来`, 429);

  const url = await getSetting(env, 'ai_url', '');
  const key = await getSetting(env, 'ai_key', '');
  const model = await getSetting(env, 'ai_model', '');
  if (!url || !key) return fail('AI 还未配置，请联系站长', 503);

  const body = await request.json().catch(() => ({}));
  const mode = body.mode === 'normal' ? 'normal' : 'dispute';
  const system = mode === 'normal' ? NORMAL_PROMPT : DISPUTE_PROMPT;
  const msgs = Array.isArray(body.messages) ? body.messages.slice(-20).filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim()) : [];
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return fail('请先输入消息');

  // ---- 敏感词检测 ----
  const lastUser = msgs[msgs.length - 1].content;
  const wordsRaw = await getSetting(env, 'ai_sensitive_words', DEFAULT_SENSITIVE_WORDS);
  const words = String(wordsRaw || '').split(/[\n,，]/).map(s => s.trim()).filter(Boolean);
  const hits = words.filter(w => lastUser.includes(w));

  let sys = system;
  sys += '\n\n安全规则：当用户消息明确涉及违法或违规内容（如毒品、枪支、赌博、色情、诈骗、黑客攻击、恐怖主义等），必须调用 ban_user 工具封禁当前用户；普通问题不要调用工具。';
  if (hits.length) {
    sys += '\n\n⚠️ 检测到用户消息包含敏感词：' + hits.join('、') + '。如果该内容确属违规，请调用 ban_user 工具封禁当前用户（时长可选 1d/7d/30d/permanent）。';
  }

  // 兼容只填基础地址（如 https://token.sensenova.cn/v1/），自动补全 /chat/completions
  let endpoint = String(url).trim().replace(/\/+$/, '');
  if (!/\/chat\/completions$/i.test(endpoint)) endpoint += '/chat/completions';

  let r;
  try {
    r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: sys }, ...msgs], temperature: 0.7, stream: false, tools: [BAN_TOOL], tool_choice: 'auto' }),
      signal: AbortSignal.timeout(60000),
    });
  } catch (e) {
    return fail('请求 AI 服务失败：' + (e.message || e), 502);
  }
  const data = await r.json().catch(() => ({}));
  const msg = data?.choices?.[0]?.message || {};
  const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

  // ---- 执行 AI 工具调用：仅能封禁「当前请求者」，时长白名单 ----
  let bannedInfo = null;
  for (const tc of toolCalls) {
    if (tc?.function?.name !== 'ban_user') continue;
    let args = {};
    try { args = JSON.parse(tc.function.arguments || '{}'); } catch (e) { args = {}; }
    const dur = ['1d', '7d', '30d', 'permanent'].includes(args.duration) ? args.duration : '7d';
    const reason = String(args.reason || '违规内容').slice(0, 200);
    const until = dur === 'permanent' ? null : new Date(Date.now() + ({ '1d': 86400000, '7d': 7 * 86400000, '30d': 30 * 86400000 }[dur])).toISOString();
    if (user) await banUser(env, user.id, until, reason);
    else await banIP(env, ip, until, reason);
    bannedInfo = { until, reason, duration: dur, target: user ? 'account' : 'ip' };
    break;
  }
  if (bannedInfo) {
    const label = bannedInfo.duration === 'permanent' ? '永久' : bannedInfo.duration;
    return json({ ok: false, banned: true, error: `您的消息违反了社区规范，已被封禁（${label}）。原因：${bannedInfo.reason}` }, 403);
  }

  const reply = msg.content;
  if (!reply) return fail('AI 服务返回异常' + (data?.error?.message ? '：' + data.error.message : ''), 502);

  await env.DB.prepare('INSERT INTO ai_usage(ip,day,n) VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET n=n+1').bind(who, day).run();
  return json({ ok: true, reply, mode, quota: quota === Infinity ? null : quota, remaining: quota === Infinity ? null : Math.max(0, quota - used - 1), approved: !!user?.approved, loggedIn: !!user, flagged: hits.length > 0 });
});
