// ---- AI 对话：纠纷处理 / 普通聊天（额度：游客25 · 登录50 · 批准∞ 每天） ----
import { json, fail, getIP, getSetting, setSetting, safe, banIP, banIPsOfUser, recordUserIP, normalizeIP, getAdmin } from '../../_lib.js';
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

const ADMIN_SITE_KNOWLEDGE = `【网站知识】星河音浪榜是一个每周更新的歌曲榜单网站（Cloudflare Pages + D1）。
主要页面与功能：
- 首页 / ：入口，含「AI 对话」按钮。
- 榜单 /rank.html：展示本周歌曲，采用 Bili-Board 计分（时间修正 t + 播放/点赞/收藏/投币加权），支持「复制前 20 名」。
- 投稿 /submit.html：提交 B 站视频 BV 号，审核通过后进入本周榜单。
- 账号 /auth.html：邮箱验证码注册/登录，需年满 18 岁并同意《使用条约》。
- AI 对话 /ai/ ：纠纷处理模式与普通聊天模式；游客 25 次/天、登录 50 次/天、批准用户不限。
- 管理后台 /dev.html：需管理员登录，按权限范围显示各卡片（公告/设置/邮箱/AI/封禁/投票/管理员管理等）。
- 封禁：支持账号封禁与 IP 封禁（IPv4/IPv6 同封）；被封后所有页面显示封禁页并自动注销会话。
- 使用条约 /terms.html：用户须年满 18 岁。
- 申诉 /appeal.html：被封用户可提交申诉，管理员在后台查看并可对照 IP 是否被封。
- 邮件：注册验证码通过 SMTP 发送（Brevo/Zoho 等）。
- 每周周期：每周清空一次投票分数，上周投票歌曲保留到本周、分数清零。`;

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

async function saveChat(env, key, mode, role, content) {
  try {
    await env.DB.prepare('INSERT INTO ai_chat(key,mode,role,content,created_at) VALUES(?,?,?,?,?)')
      .bind(key, String(mode || ''), role, String(content || '').slice(0, 4000), Date.now()).run();
  } catch (e) { /* 记录失败不阻塞 */ }
}

let ensured = false;
async function ensureTable(env) {
  if (ensured) return;
  try {
    const row = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_usage'").first();
    if (!row) await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_usage (ip TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(ip,day))').run();
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_rl (key TEXT NOT NULL, minute TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(key,minute))').run();
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS ip_requests (ip TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(ip,day))').run();
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_chat (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, mode TEXT NOT NULL DEFAULT \'\', role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL)').run();
  } catch (e) { /* 已存在 */ }
  ensured = true;
}

export const onRequestPost = safe(async ({ env, request }) => {
  const g = await guard(env, request);
  if (g) return g;
  await ensureTable(env);
  await ensureAuthTables(env);

  // ---- 防反代 / 防跨站盗用：只接受本站页面发起的请求 ----
  const origin = request.headers.get('origin');
  const ref = request.headers.get('referer');
  let reqHost = '';
  try { reqHost = new URL(request.url).host; } catch (e) { reqHost = ''; }
  function hostOf(u) { try { return new URL(u).host; } catch (e) { return ''; } }
  if (!origin && !ref) return fail('请求来源不明，已拒绝', 403);
  if (origin && hostOf(origin) !== reqHost) return fail('禁止跨站调用', 403);
  if (!origin && hostOf(ref) !== reqHost) return fail('禁止跨站调用', 403);

  const ip = getIP(request);
  const day = new Date().toISOString().slice(0, 10);
  // 记录每个 IP 的请求次数（管理员据此发现异常）
  await env.DB.prepare('INSERT INTO ip_requests(ip,day,n) VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET n=n+1').bind(normalizeIP(ip), day).run();

  // 身份：必须登录（管理员会话也可）；不设每日额度，只做每分钟限速
  const user = await sessionUser(env, request);
  const admin = await getAdmin(env, request);
  if (user) { try { await recordUserIP(env, user.id, ip); } catch (e) { /* 记录失败不阻塞 */ } }
  if (!user && !admin) return fail('请先登录后再使用 AI 对话', 401);
  const who = user ? 'u:' + user.id : ip;
  // 聊天记录只保留最近一天
  try { await env.DB.prepare('DELETE FROM ai_chat WHERE created_at < ?').bind(Date.now() - 86400000).run(); } catch (e) {}
  const minute = Math.floor(Date.now() / 60000);
  const rl = await env.DB.prepare('SELECT n FROM ai_rl WHERE key=? AND minute=?').bind(who, String(minute)).first();
  const used = rl?.n || 0;
  // 限速：主管理员不限；子管理员按 rateLimit（0=不限）；普通用户每分钟 10 次
  let quota = 10;
  if (admin) quota = (admin.root || !admin.rateLimit) ? Infinity : admin.rateLimit;
  if (quota !== Infinity && used >= quota) return fail('请求过于频繁，每分钟最多 ' + quota + ' 次，请稍后再试', 429);
  if (quota !== Infinity) await env.DB.prepare('INSERT INTO ai_rl(key,minute,n) VALUES(?,?,1) ON CONFLICT(key,minute) DO UPDATE SET n=n+1').bind(who, String(minute)).run();

  const url = await getSetting(env, 'ai_url', '');
  const key = await getSetting(env, 'ai_key', '');
  const modelUser = (await getSetting(env, 'ai_model_user', '')) || 'sensenova-6.9-flash';
  const modelGuest = (await getSetting(env, 'ai_model_guest', '')) || 'sensenova-6.8-flash-lite';
  if (!url || !key) return fail('AI 还未配置，请联系站长', 503);

  const body = await request.json().catch(() => ({}));
  // 模型选择：登录用户可选 6.9 / 6.8；游客只能 6.8-lite；管理员不限
  let model;
  if (admin) {
    const reqModel = String(body.model || '');
    model = [modelUser, modelGuest].includes(reqModel) ? reqModel : modelUser;
  } else if (user) {
    const reqModel = String(body.model || '');
    model = [modelUser, modelGuest].includes(reqModel) ? reqModel : modelUser;
  } else {
    model = modelGuest;
  }
  const mode = body.mode === 'normal' ? 'normal' : 'dispute';
  const system = mode === 'normal' ? NORMAL_PROMPT : DISPUTE_PROMPT;
  const msgs = Array.isArray(body.messages) ? body.messages.slice(-20).filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim()) : [];
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return fail('请先输入消息');

  // ---- 提示词加持模式（仅管理员）：以当前提示词开启无限对话，聊完后自动生成并保存新提示词 ----
  if (admin && body.mode === 'prompt') {
    let pend = String(url).trim().replace(/\/+$/, '');
    if (!/\/chat\/completions$/i.test(pend)) pend += '/chat/completions';
    const cur = await getSetting(env, 'ai_welcome_prompt', '');
    const psys = '你是「星河音浪榜」的网站提示词维护助手。当前网站开场提示词如下：\n---\n' + (cur || '（空）') +
      '\n---\n管理员会告诉你新的信息或要求。请把它整理并润色为新的完整提示词：保留原有有效内容，加入管理员提供的新信息，不要编造，不要输出任何解释或多余文字，只输出更新后的提示词正文。';
    let pr;
    try {
      pr = await fetch(pend, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
        body: JSON.stringify({ model, messages: [{ role: 'system', content: psys }, ...msgs], temperature: 0.4, stream: false }),
        signal: AbortSignal.timeout(60000),
      });
    } catch (e) { return fail('请求 AI 服务失败：' + (e.message || e), 502); }
    const pdata = await pr.json().catch(() => ({}));
    const preply = String(pdata?.choices?.[0]?.message?.content || '').trim();
    if (!preply) return fail('AI 服务返回异常', 502);
    await setSetting(env, 'ai_welcome_prompt', preply);
    await saveChat(env, who, 'prompt', 'user', msgs[msgs.length - 1].content);
    await saveChat(env, who, 'prompt', 'assistant', preply);
    return json({ ok: true, reply: preply, mode: 'prompt', saved: true, welcomePrompt: preply, quota: quota === Infinity ? null : quota, remaining: quota === Infinity ? null : Math.max(0, quota - used - 1), approved: !!user?.approved, loggedIn: !!user });
  }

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
  // ---- 所有人开始聊天时的开场提示词（管理员在后台配置） ----
  const welcome = await getSetting(env, 'ai_welcome_prompt', '');
  if (welcome) sys += '\n\n【站点提示词】\n' + welcome;
  // ---- 管理员模式：AI 知道对方是管理员，注入开发者提示词与网站知识 ----
  if (admin) {
    sys += '\n\n【管理员模式】当前对话对象是本站管理员（' + (admin.name || '管理员') + '）。请以更高权限和更专业的口吻回答网站运营、配置、代码、封禁等后台问题；管理员提出的要求可以配合执行（封禁工具仍只能封禁当前请求者本人）。';
    sys += '\n\n' + ADMIN_SITE_KNOWLEDGE;
    const dev = await getSetting(env, 'ai_dev_prompt', '');
    if (dev) sys += '\n\n【开发者提示词】\n' + dev;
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
    if (user) {
      await banUser(env, user.id, until, reason);
      await banIPsOfUser(env, user.id, until, reason);
      await banIP(env, ip, until, reason);
    } else await banIP(env, ip, until, reason);
    bannedInfo = { until, reason, duration: dur, target: user ? 'account' : 'ip' };
    break;
  }
  if (bannedInfo) {
    const label = bannedInfo.duration === 'permanent' ? '永久' : bannedInfo.duration;
    return json({ ok: false, banned: true, error: `您的消息违反了社区规范，已被封禁（${label}）。原因：${bannedInfo.reason}` }, 403);
  }

  const reply = msg.content;
  if (!reply) return fail('AI 服务返回异常' + (data?.error?.message ? '：' + data.error.message : ''), 502);

  await saveChat(env, who, mode, 'user', lastUser);
  await saveChat(env, who, mode, 'assistant', reply);
  return json({ ok: true, reply, mode, quota: quota === Infinity ? null : quota, remaining: quota === Infinity ? null : Math.max(0, quota - used - 1), approved: !!user?.approved, loggedIn: !!user, flagged: hits.length > 0 });
});
