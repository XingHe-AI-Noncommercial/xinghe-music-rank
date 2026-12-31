// 国家外部模拟器 —— 服务端共享工具（挂在音乐站下，用同一 D1，自动建游戏表）
import { createGame, addPlayer } from './game.js';

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
export function fail(msg, status = 400) {
  return json({ ok: false, error: msg }, status);
}
export function todayStart(now = Date.now()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// 自动建游戏表（幂等，避免用户手动跑迁移）
let ensured = false;
export async function ensureTables(env) {
  if (ensured) return;
  try {
    const row = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='rooms'").first();
    if (!row) {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, is_dev INTEGER NOT NULL DEFAULT 0)').run();
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, room_id TEXT NOT NULL, state TEXT NOT NULL, updated_at INTEGER NOT NULL)').run();
    }
  } catch (e) { /* 表已存在或权限问题，忽略 */ }
  ensured = true;
}

export async function loadGame(env, gameId) {
  if (!gameId) return null;
  const row = await env.DB.prepare('SELECT state FROM games WHERE id=?').bind(gameId).first();
  return row ? JSON.parse(row.state) : null;
}

export async function saveGame(env, game) {
  await env.DB.prepare('UPDATE games SET state=?, updated_at=? WHERE id=?').bind(JSON.stringify(game), Date.now(), game.id).run();
}

// 开发者密钥：env.ADMIN_PASSWORD 或音乐站管理员密码(settings.__admin_password)
export async function isDevKey(env, key) {
  if (!key) return false;
  if (env.ADMIN_PASSWORD && key === env.ADMIN_PASSWORD) return true;
  try {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key='__admin_password'").first();
    return !!row && row.value === key;
  } catch (e) { return false; }
}

export function createRoomGame(env, { name, playerName, playerId }) {
  const game = createGame({});
  const host = addPlayer(game, { name: playerName || '房主', id: playerId });
  if (host.ok) game.players[host.id].isHost = true;
  return { game, hostId: host.ok ? host.id : null };
}
