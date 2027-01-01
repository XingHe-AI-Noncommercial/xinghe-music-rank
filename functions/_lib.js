// ---- 星河音浪榜 · 核心库（周期 / IP / 会话 / 封禁 / 设置 / B站） ----

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
export function fail(msg, status = 400) {
  return json({ ok: false, error: msg }, status);
}

export const ALLOWED_EMAIL_DOMAINS = ['qq.com', '163.com', 'gmail.com', '139.com', 'outlook.com'];
export function emailDomainAllowed(email) {
  const e = String(email || '').trim().toLowerCase();
  const at = e.lastIndexOf('@');
  if (at < 0) return false;
  return ALLOWED_EMAIL_DOMAINS.includes(e.slice(at + 1));
}
export function getIP(request) {
  const h = request.headers || {};
  return (h.get && (h.get('cf-connecting-ip') || h.get('x-forwarded-for') || '').split(',')[0].trim()) || '0.0.0.0';
}

// 每周周期：以 2024-01-01（周一）为原点，每 7 天一个周期，周期标识为起始日 YYYY-MM-DD
const EP = Date.UTC(2024, 0, 1);
export function periodStart(iso) {
  const d = new Date(iso);
  const dow = (d.getUTCDay() + 6) % 7;
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow));
  const days = Math.floor((mon.getTime() - EP) / 86400000);
  const bi = Math.floor(days / 7);
  return new Date(EP + bi * 7 * 86400000).toISOString().slice(0, 10);
}

// 掩码 BV：BV1xx1234567 → BV1xx***67
export function maskBv(bv) {
  if (!bv) return '';
  if (bv.length <= 6) return bv.slice(0, 2) + '***';
  return bv.slice(0, 5) + '***' + bv.slice(-2);
}

// ---- 四键互动（复古计分：1播放=1万 · 1点赞=2万 · 1收藏=3万 · 1投币=4万） ----
export const KINDS = ['play', 'like', 'collect', 'coin'];
export const UNIT = { play: 10000, like: 20000, collect: 30000, coin: 40000 };
export const DAILY = { play: 10, like: 5, collect: 3, coin: 1 };

// ---- Bili-Board 计分（时间修正 t + 加权）----
// t = lg( e^(Δ天/14) + 1 ) + 1 ；Δ天 = 投稿日期 − (周期开始前一天)
export function biliT(publishedAt, periodStart) {
  const pub = new Date((publishedAt || periodStart) + 'T00:00:00Z').getTime();
  const ps = new Date(periodStart + 'T00:00:00Z').getTime();
  const delta = (pub - (ps - 86400000)) / 86400000;
  return Math.log10(Math.exp(delta / 14) + 1) + 1;
}
// 最终得分 = 播放基数(播放×t) + 点赞×3 + 硬币×30 + 收藏×15 (+管理员调分)
export function biliScore(plays, likes, collects, coins, publishedAt, periodStart, adjust) {
  const t = biliT(publishedAt, periodStart);
  return Math.floor((plays || 0) * t) + (likes || 0) * 3 + (coins || 0) * 30 + (collects || 0) * 15 + (adjust || 0);
}

// 解析「北京时间」时间串（如 2026-12-25T20:00）；无时区后缀则按 +08:00
export function parseCnTime(v) {
  if (!v) return NaN;
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(String(v))) return new Date(v).getTime();
  return new Date(String(v) + '+08:00').getTime();
}
// 开发者无限投票窗口是否生效（now ∈ [start, end)）
export async function isDevInfinite(env) {
  const start = await getSetting(env, 'dev_inf_start', '');
  const end = await getSetting(env, 'dev_inf_end', '');
  if (!start || !end) return false;
  const s = parseCnTime(start), e = parseCnTime(end), n = Date.now();
  return !Number.isNaN(s) && !Number.isNaN(e) && s <= n && n < e;
}

// 单首禁票：vote_banned=1 且（永久 或 未到解封时间）
export function isBannedNow(voteBanned, until) {
  if (!voteBanned) return false;
  if (!until) return true;
  const t = new Date(until).getTime();
  return Number.isNaN(t) ? true : t > Date.now();
}

// 快速投票：每天北京时间 12:00–12:02，所有互动得分 ×3
export function isFastVote() {
  const n = new Date();
  const min = ((n.getUTCHours() + 8) % 24) * 60 + n.getUTCMinutes();
  return min >= 720 && min < 722;
}

export async function getSetting(env, key, def = null) {
  const r = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(key).first();
  return r ? r.value : def;
}
export async function setSetting(env, key, value) {
  await env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key, value).run();
}
// 每周结转：把已通过审核的歌曲周期滚动到当前周期（歌曲保留、分数清零=只统计本周期投票）
// 幂等：每个周期只执行一次；失败不影响本次请求。
export async function carryPeriod(env) {
  try {
    const cur = periodStart(new Date());
    if ((await getSetting(env, '__carry_period', '')) === cur) return;
    await env.DB.prepare("UPDATE tracks SET period=? WHERE status='approved' AND period<>?").bind(cur, cur).run();
    await setSetting(env, '__carry_period', cur);
  } catch (e) { /* 结转失败不阻塞请求 */ }
}
// ---- IP 规范化与 IPv6 网段匹配 ----
export function normalizeIP(ip) {
  let s = String(ip || '').trim().toLowerCase();
  if (s.startsWith('::ffff:')) s = s.slice(7);
  return s;
}
function ipv6Groups(ip) {
  const s = normalizeIP(ip);
  if (!s.includes(':')) return null;
  let parts = s.split('::');
  const parse = (str) => (str ? str.split(':') : []);
  let head = parse(parts[0]), tail = parts.length > 1 ? parse(parts[1]) : [];
  if (parts.length > 2) return null;
  const groups = [];
  for (const g of head.concat(tail)) {
    if (g === '') return null;
    if (g.includes('.')) {
      const nums = g.split('.').map(Number);
      if (nums.length !== 4 || nums.some(n => !(n >= 0 && n <= 255))) return null;
      groups.push(((nums[0] << 8) | nums[1]).toString(16), ((nums[2] << 8) | nums[3]).toString(16));
    } else {
      if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
      groups.push(g);
    }
  }
  const missing = 8 - groups.length;
  if (missing < 0) return null;
  if (parts.length === 2) {
    const idx = head.length;
    const expanded = groups.slice(0, idx).concat(new Array(missing).fill('0'), groups.slice(idx));
    return expanded.map(g => g.padStart(4, '0'));
  }
  if (groups.length !== 8) return null;
  return groups.map(g => g.padStart(4, '0'));
}
export function ipv6Prefix64(ip) {
  const g = ipv6Groups(ip);
  if (!g) return '';
  return g.slice(0, 4).join(':');
}
// 占位 / 内网 IP：不能作为封禁对象，否则会误封所有人
export function isPlaceholderIP(ip) {
  const s = normalizeIP(ip);
  if (!s) return true;
  if (s === '0.0.0.0' || s === '::' || s === 'unknown') return true;
  if (s === '::1' || s.startsWith('127.')) return true;
  if (s.startsWith('10.') || s.startsWith('192.168.') || s.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(s)) return true;
  return false;
}
// 两个 IP 是否视为同一封禁对象：完全相同（IPv4 与 IPv6 分别精确匹配，不再按网段误伤）
export function ipMatches(stored, current) {
  const a = normalizeIP(stored), b = normalizeIP(current);
  if (!a || !b) return false;
  if (isPlaceholderIP(a) || isPlaceholderIP(b)) return false;
  return a === b;
}
export async function isBanned(env, ip) {
  if (isPlaceholderIP(ip)) return false;
  const rows = (await env.DB.prepare('SELECT ip, until FROM ip_bans').all()).results || [];
  const now = Date.now();
  for (const r of rows) {
    if (!ipMatches(r.ip, ip)) continue;
    if (!r.until || new Date(r.until).getTime() > now) return true;
  }
  return false;
}

// ---- 用户 IP 记录（封账号时一起封其 IPv4 / IPv6） ----
let userIpsEnsured = false;
export async function ensureUserIps(env) {
  if (userIpsEnsured) return;
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS user_ips (user_id TEXT NOT NULL, ip TEXT NOT NULL, last_seen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,ip))').run();
  } catch (e) { /* 已存在 */ }
  userIpsEnsured = true;
}
export async function recordUserIP(env, userId, ip) {
  if (!userId || !ip) return;
  await ensureUserIps(env);
  await env.DB.prepare('INSERT INTO user_ips(user_id,ip,last_seen) VALUES(?,?,?) ON CONFLICT(user_id,ip) DO UPDATE SET last_seen=excluded.last_seen')
    .bind(userId, normalizeIP(ip), Date.now()).run();
}
export async function banIPsOfUser(env, userId, until, reason) {
  await ensureUserIps(env);
  const rows = (await env.DB.prepare('SELECT ip FROM user_ips WHERE user_id=?').bind(userId).all()).results || [];
  for (const r of rows) await banIP(env, r.ip, until, reason);
  return rows.map(r => r.ip);
}
export async function usersOfIP(env, ip) {
  await ensureUserIps(env);
  const rows = (await env.DB.prepare('SELECT user_id, ip FROM user_ips').all()).results || [];
  return rows.filter(r => ipMatches(r.ip, ip)).map(r => r.user_id);
}

// ---- 管理员会话（cookie 签名） ----
const enc = (s) => new TextEncoder().encode(s);
function b64u(bytes) { return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64d(str) { const b = atob(str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function hmac(data, secret) {
  const key = await crypto.subtle.importKey('raw', enc(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc(data)));
}
async function sign(payload, secret) {
  const sig = b64u(await hmac(payload, secret));
  return payload + '.' + sig;
}
async function verify(token, secret) {
  const i = token.lastIndexOf('.');
  if (i < 0) return null;
  const payload = token.slice(0, i), sig = token.slice(i + 1);
  const expect = b64u(await hmac(payload, secret));
  if (sig !== expect) return null;
  try { return JSON.parse(payload); } catch { return null; }
}
export async function login(env, password) {
  const ok = password === (await getSetting(env, '__admin_password', ''));
  return ok;
}
export async function issueSession(env, request, adminId) {
  const secret = (await getSetting(env, '__session_secret', '')) || 'xinghe-secret';
  const payload = JSON.stringify({ i: getIP(request), e: Date.now() + 86400000 * 7, a: adminId || 'root' });
  const token = await sign(payload, secret);
  return token;
}

// ---- 管理员权限范围（类似 GitHub 令牌，可自选） ----
export const ADMIN_SCOPES = [
  { key: 'overview', label: '总览' },
  { key: 'tracks', label: '投稿/歌曲管理' },
  { key: 'users', label: '用户管理（批准/封禁/解封）' },
  { key: 'ipban', label: 'IP 封禁' },
  { key: 'settings', label: '站点设置（公告/广播/维护/无限投票）' },
  { key: 'mail', label: '邮箱设置与测试' },
  { key: 'ai', label: 'AI 配置' },
  { key: 'net', label: '网络测试' },
  { key: 'backup', label: '备份' },
  { key: 'birthday', label: '生日祝福' },
  { key: 'vote', label: '投票管理/测试' },
  { key: 'bv', label: 'BV 工具' },
  { key: 'admins', label: '管理员管理' },
];
const ADMIN_SCOPE_KEYS = ADMIN_SCOPES.map(s => s.key);

let adminsEnsured = false;
export async function ensureAdminTable(env) {
  if (adminsEnsured) return;
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS admins (id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL, salt TEXT NOT NULL, scopes TEXT NOT NULL DEFAULT '[]', disabled INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, rate_limit INTEGER NOT NULL DEFAULT 0)").run();
    try { await env.DB.prepare('ALTER TABLE admins ADD COLUMN rate_limit INTEGER NOT NULL DEFAULT 0').run(); } catch (e2) { /* 已有该列 */ }
  } catch (e) { /* 已存在 */ }
  adminsEnsured = true;
}
async function sha256hex(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export async function hashAdminPassword(password, salt) { return sha256hex(salt + '::' + password); }
export function randomToken() { return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, ''); }

// 返回当前管理员信息；未登录/已停用/会话无效 → null
export async function getAdmin(env, request) {
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)xh_session=([^;]+)/);
  if (!m) return null;
  const secret = (await getSetting(env, '__session_secret', '')) || 'xinghe-secret';
  const p = await verify(decodeURIComponent(m[1]), secret);
  if (!p || p.e < Date.now()) return null;
  if (p.i !== getIP(request)) return null;
  const aid = p.a || 'root';
  if (aid === 'root') {
    const ok = await login(env, (await getSetting(env, '__admin_password', '')));
    if (!ok) return null;
    return { id: 'root', name: '主管理员', scopes: ['*'], root: true, rateLimit: 0 };
  }
  await ensureAdminTable(env);
  const a = await env.DB.prepare('SELECT id, name, scopes, disabled, rate_limit FROM admins WHERE id=?').bind(aid).first();
  if (!a || a.disabled) return null;
  let scopes = [];
  try { scopes = JSON.parse(a.scopes || '[]'); } catch (e) { scopes = []; }
  return { id: a.id, name: a.name, scopes, root: false, rateLimit: a.rate_limit || 0 };
}

export async function requireAdmin(env, request, scope) {
  const a = await getAdmin(env, request);
  if (!a) return false;
  if (!scope) return true;
  return a.scopes.includes('*') || a.scopes.includes(scope);
}
export function isValidScope(s) { return ADMIN_SCOPE_KEYS.includes(s); }

// 封禁一个 IP（与 admin/ban.js 同一张表与更新逻辑）
export async function banIP(env, ip, until, reason) {
  const norm = normalizeIP(ip);
  if (!norm || isPlaceholderIP(norm)) return;
  const untilVal = until ? String(until) : null;
  const now = new Date().toISOString();
  const existing = await env.DB.prepare('SELECT id FROM ip_bans WHERE ip=? ORDER BY id DESC LIMIT 1').bind(norm).first();
  if (existing) {
    await env.DB.prepare('UPDATE ip_bans SET until=?, reason=?, created_at=? WHERE id=?').bind(untilVal, String(reason || ''), now, existing.id).run();
  } else {
    await env.DB.prepare('INSERT INTO ip_bans(ip,until,reason,created_at) VALUES(?,?,?,?)').bind(norm, untilVal, String(reason || ''), now).run();
  }
}

// ---- B站 元数据 ----
export async function biliMeta(bv) {
  const api = 'https://api.bilibili.com/x/web-interface/view?bvid=' + encodeURIComponent(bv);
  const r = await fetch(api, { headers: { 'user-agent': 'Mozilla/5.0', referer: 'https://www.bilibili.com' } });
  const j = await r.json();
  if (j.code !== 0 || !j.data) return null;
  return { author: j.data.owner && j.data.owner.name, title: j.data.title, cover: j.data.pic, url: j.data.bvid ? ('https://www.bilibili.com/video/' + j.data.bvid) : '' };
}

// 从任意输入（BV 号 / 视频链接 / b23.tv 短链 / av 号链接）解析出 BV 号
export async function resolveBv(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  const m = s.match(/BV[0-9A-Za-z]{8,}/);
  if (m) return m[0];
  if (!/^https?:\/\//.test(s)) return null;
  try {
    const r = await fetch(s, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0' } });
    const url = r.url || s;
    const m2 = url.match(/BV[0-9A-Za-z]{8,}/);
    if (m2) return m2[0];
    const av = url.match(/\/video\/av(\d+)/) || url.match(/[?&]aid=(\d+)/);
    if (av) {
      const j = await (await fetch('https://api.bilibili.com/x/web-interface/view?aid=' + av[1], { headers: { 'user-agent': 'Mozilla/5.0' } })).json();
      if (j.code === 0 && j.data && j.data.bvid) return j.data.bvid;
    }
  } catch {}
  return null;
}

export function safe(fn) {
  return async function (ctx) {
    try { return await fn(ctx); }
    catch (e) { return fail((e && e.message) || '内部错误', 500); }
  };
}
