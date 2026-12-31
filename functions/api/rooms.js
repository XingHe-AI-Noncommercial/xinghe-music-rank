// 国家外部模拟器 —— 房间：创建（每日上限）/ 加入 / 列表
import { json, fail, loadGame, saveGame, todayStart, createRoomGame, isDevKey, ensureTables } from '../_game/server.js';
import { addPlayer, snapshot } from '../_game/game.js';

export async function onRequestPost({ env, request }) {
  await ensureTables(env);
  const body = await request.json().catch(() => ({}));
  const action = body.action;

  if (action === 'create') {
    const dev = await isDevKey(env, body.devKey);
    if (!dev) {
      const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM rooms WHERE is_dev=0 AND created_at>=?').bind(todayStart()).first();
      if ((row.n || 0) >= 2) return fail('今日房间已达上限(2个)，明天再来或填开发者密钥');
    }
    const { game, hostId } = createRoomGame(env, { name: body.name, playerName: body.playerName, playerId: body.playerId });
    await env.DB.prepare('INSERT INTO rooms(id,name,created_by,created_at,is_dev) VALUES(?,?,?,?,?)')
      .bind(game.id, String(body.name || '未命名房间').slice(0, 40), body.playerName || '房主', Date.now(), dev ? 1 : 0).run();
    await env.DB.prepare('INSERT INTO games(id,room_id,state,updated_at) VALUES(?,?,?,?)').bind(game.id, game.id, JSON.stringify(game), Date.now()).run();
    return json({ ok: true, roomId: game.id, gameId: game.id, playerId: hostId, dev });
  }

  if (action === 'join') {
    const game = await loadGame(env, body.roomId);
    if (!game) return fail('房间不存在');
    if (game.status !== 'lobby') return fail('对局已开始，无法加入');
    const r = addPlayer(game, { name: body.playerName || '玩家', id: body.playerId });
    if (!r.ok) return fail(r.error);
    await saveGame(env, game);
    return json({ ok: true, roomId: game.id, gameId: game.id, playerId: r.id, players: Object.values(game.players).map(p => ({ id: p.id, name: p.name, countryId: p.countryId })) });
  }

  return fail('未知操作');
}

export async function onRequestGet({ env, request }) {
  await ensureTables(env);
  const url = new URL(request.url);
  const roomId = url.searchParams.get('room');
  if (roomId) {
    const game = await loadGame(env, roomId);
    if (!game) return fail('房间不存在', 404);
    return json({ ok: true, roomId, status: game.status, players: Object.values(game.players).map(p => ({ id: p.id, name: p.name, countryId: p.countryId, isHost: p.isHost })), snapshot: snapshot(game, null) });
  }
  const rows = (await env.DB.prepare('SELECT id,name,created_at,is_dev FROM rooms ORDER BY created_at DESC LIMIT 50').all()).results || [];
  const rooms = [];
  for (const r of rows) {
    const game = await loadGame(env, r.id);
    rooms.push({ id: r.id, name: r.name, created_at: r.created_at, is_dev: !!r.is_dev, status: game ? game.status : 'ended', players: game ? Object.keys(game.players).length : 0 });
  }
  return json({ ok: true, rooms });
}
