// 生日创建门禁 / 删除 / 404 兜底 验证
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { onRequestPost as bdayPost } from '../functions/api/birthday.js';
import { onRequestGet as bdayGet } from '../functions/api/birthday.js';
import { onRequestPost as loginPost } from '../functions/api/admin/login.js';
import { onRequestPost as adminBdayPost } from '../functions/api/admin/birthday.js';
import { onRequest as notFound } from '../functions/[[path]].js';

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

db.prepare("INSERT INTO settings(key,value) VALUES('__admin_password','pw') ON CONFLICT(key) DO UPDATE SET value='pw'").run();
db.prepare("INSERT INTO settings(key,value) VALUES('__session_secret','sec') ON CONFLICT(key) DO UPDATE SET value='sec'").run();

// 未登录创建 → 403
let r = await bdayPost({ env, request: req('/api/birthday', { method: 'POST', body: { name: '小明', date: '06-15' } }) });
let j = await r.json();
ok('未登录创建被拒(403)', r.status === 403 && j.ok === false);

// 管理员登录
const lr = await loginPost({ env, request: req('/api/admin/login', { method: 'POST', body: { password: 'pw' } }) });
const cookie = (lr.headers.get('set-cookie') || '').match(/xh_session=([^;]+)/)[0];
ok('管理员登录成功', !!cookie);

// 管理员创建 → ok + token
r = await bdayPost({ env, request: req('/api/birthday', { method: 'POST', body: { name: '小明', date: '06-15', message: '生日快乐' } , cookie }) });
j = await r.json();
ok('管理员创建成功', j.ok === true && !!j.token);
const token = j.token;

// 寿星查看（公开，无 cookie）
r = await bdayGet({ env, request: req('/api/birthday?token=' + encodeURIComponent(token)) });
j = await r.json();
ok('寿星可公开查看贺页', j.ok === true && j.b && j.b.name === '小明');

// 删除（管理员）
r = await adminBdayPost({ env, request: req('/api/admin/birthday', { method: 'POST', body: { action: 'remove', id: token }, cookie }) });
ok('管理员删除成功', (await r.json()).ok === true);

// 删除后查看 → b null
r = await bdayGet({ env, request: req('/api/birthday?token=' + encodeURIComponent(token)) });
j = await r.json();
ok('删除后贺页不存在', j.ok === true && j.b === null);

// 404 兜底
r = await notFound({ request: req('/no-such-page') });
ok('无效路径返回404 HTML', r.status === 404 && (r.headers.get('content-type') || '').includes('text/html'));
r = await notFound({ request: req('/api/nope') });
j = await r.json();
ok('无效接口返回404 JSON', r.status === 404 && j.ok === false);

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
