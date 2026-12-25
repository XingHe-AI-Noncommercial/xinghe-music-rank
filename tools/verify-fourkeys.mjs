// 四键投票端到端验证（node:sqlite 内存库，不走网络）
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { periodStart, UNIT, isFastVote, biliScore } from '../functions/_lib.js';
import { onRequestPost as votePost } from '../functions/api/vote.js';
import { onRequestGet as rankGet } from '../functions/api/rank.js';
import { onRequestPost as loginPost } from '../functions/api/admin/login.js';
import { onRequestPost as adminTracksPost } from '../functions/api/admin/tracks.js';
import { onRequestGet as adminTracksGet } from '../functions/api/admin/tracks.js';

const db = new DatabaseSync(':memory:');
db.exec(fs.readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
const env = { DB: { prepare(sql) { const st = db.prepare(sql); return { bind(...a) { return { first() { return st.get(...a) ?? undefined; }, all() { return { results: st.all(...a) ?? [] }; }, run() { return st.run(...a); } }; }, first() { return st.get() ?? undefined; }, all() { return { results: st.all() ?? [] }; }, run() { return st.run(); } }; } } };

let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗ FAIL:', name); } }
function req(path, { method = 'GET', body = null, ip = '1.2.3.4', cookie = '' } = {}) {
  const h = { 'cf-connecting-ip': ip };
  if (cookie) h.cookie = cookie;
  if (body !== null) h['content-type'] = 'application/json';
  return new Request('http://x' + path, { method, headers: h, body: body !== null ? JSON.stringify(body) : undefined });
}

// 准备：管理密码 + 会话密钥
db.prepare("INSERT INTO settings(key,value) VALUES('__admin_password','pw') ON CONFLICT(key) DO UPDATE SET value='pw'").run();
db.prepare("INSERT INTO settings(key,value) VALUES('__session_secret','sec') ON CONFLICT(key) DO UPDATE SET value='sec'").run();
db.prepare("UPDATE settings SET value='1' WHERE key='vote_open'").run();

// 登录拿 cookie
const loginResp = await loginPost({ env, request: req('/api/admin/login', { method: 'POST', body: { password: 'pw' } }) });
const setCookie = loginResp.headers.get('set-cookie') || '';
const cookie = setCookie.match(/xh_session=([^;]+)/)[0];
ok('管理员登录成功', setCookie.includes('xh_session='));

// 上架一首曲目（当前周期）
const period = periodStart(new Date());
const now = new Date().toISOString();
db.prepare("INSERT INTO tracks(id,bv,author,title,title_ja,artist,singer,owner_ip,status,adjust_points,period,created_at) VALUES('T1','BV1xx0000001','UP主A','测试曲','テスト曲','P主X','歌姫Y','9.9.9.9','approved',5000,?,?)").run(period, now);

const mult = isFastVote() ? 3 : 1;
// 四键各投一次
let r = await votePost({ env, request: req('/api/vote', { method: 'POST', body: { id: 'T1', kind: 'play' } }) });
ok('播放+1万', (await r.json()).ok === true);
r = await votePost({ env, request: req('/api/vote', { method: 'POST', body: { id: 'T1', kind: 'like' } }) });
ok('点赞+2万', (await r.json()).ok === true);
r = await votePost({ env, request: req('/api/vote', { method: 'POST', body: { id: 'T1', kind: 'collect' } }) });
ok('收藏+3万', (await r.json()).ok === true);
r = await votePost({ env, request: req('/api/vote', { method: 'POST', body: { id: 'T1', kind: 'coin' } }) });
ok('投币+4万', (await r.json()).ok === true);

// 投币每日限额 1 次 → 第二次应受限
r = await votePost({ env, request: req('/api/vote', { method: 'POST', body: { id: 'T1', kind: 'coin' } }) });
let j = await r.json();
ok('投币超限被拒', j.limited === true);

// 非法 kind 拒绝
r = await votePost({ env, request: req('/api/vote', { method: 'POST', body: { id: 'T1', kind: 'normal' } }) });
ok('非法互动类型被拒', (await r.json()).ok === false);

// 榜单校验
r = await rankGet({ env, request: req('/api/rank') });
j = await r.json();
const it = j.items && j.items[0];
ok('榜单返回1条', j.items.length === 1);
ok('播放计数=1', it.plays === 1);
ok('点赞计数=1', it.likes === 1);
ok('收藏计数=1', it.collects === 1);
ok('投币计数=1', it.coins === 1);
const expected = biliScore(1 * mult, 1 * mult, 1 * mult, 1 * mult, null, period, 5000);
ok('总分=Bili计分+改分 (' + expected + ')', it.score === expected);
ok('改分显示=5000', it.adjust_points === 5000);
ok('未禁票', it.banned === false);

// 禁票
r = await adminTracksPost({ env, request: req('/api/admin/tracks', { method: 'POST', body: { action: 'ban', id: 'T1', until: new Date(Date.now() + 86400000).toISOString() }, cookie }) });
ok('管理端禁票成功', (await r.json()).ok === true);
r = await rankGet({ env, request: req('/api/rank') });
j = await r.json();
ok('榜单显示已禁票', j.items[0].banned === true);
r = await votePost({ env, request: req('/api/vote', { method: 'POST', body: { id: 'T1', kind: 'play' } }) });
j = await r.json();
ok('禁票后投票被拒(403)', r.status === 403 && j.banned === true);

// 解禁
r = await adminTracksPost({ env, request: req('/api/admin/tracks', { method: 'POST', body: { action: 'unban', id: 'T1' }, cookie }) });
ok('管理端解禁成功', (await r.json()).ok === true);
r = await votePost({ env, request: req('/api/vote', { method: 'POST', body: { id: 'T1', kind: 'play' } }) });
ok('解禁后可再投播放', (await r.json()).ok === true);

// 改分为负
r = await adminTracksPost({ env, request: req('/api/admin/tracks', { method: 'POST', body: { action: 'adjust', id: 'T1', points: -10000 }, cookie }) });
ok('管理端改分成功', (await r.json()).ok === true);
r = await rankGet({ env, request: req('/api/rank') });
j = await r.json();
const expected2 = biliScore(2 * mult, 1 * mult, 1 * mult, 1 * mult, null, period, -10000);
ok('改分后总分正确 (' + expected2 + ')', j.items[0].score === expected2);

// 后台曲目接口：字段名 items + 实时分
r = await adminTracksGet({ env, request: req('/api/admin/tracks', { cookie }) });
j = await r.json();
ok('后台曲目列表返回 items 字段', Array.isArray(j.items));
ok('后台实时分正确 (' + expected2 + ')', j.items.some(function (x) { return x.live_score === expected2; }));

console.log('\n结果:', pass, '通过,', fail, '失败');
process.exit(fail ? 1 : 0);
