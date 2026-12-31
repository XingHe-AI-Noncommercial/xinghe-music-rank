// 国家外部模拟器 —— 对局：轮询快照 / 下指令
import { json, fail, loadGame, saveGame, ensureTables } from '../_game/server.js';
import { tick, snapshot, startGame, assignCountry, attack, cancelAttack, buyItem, ally, sendMessage } from '../_game/game.js';

export async function onRequestGet({ env, request }) {
  await ensureTables(env);
  const url = new URL(request.url);
  const game = await loadGame(env, url.searchParams.get('game'));
  if (!game) return fail('对局不存在', 404);
  const player = url.searchParams.get('player');
  const me = game.players[player] || null;
  tick(game);
  await saveGame(env, game);
  return json({ ok: true, ...snapshot(game, me ? me.countryId : null) });
}

export async function onRequestPost({ env, request }) {
  await ensureTables(env);
  const body = await request.json().catch(() => ({}));
  const game = await loadGame(env, body.game);
  if (!game) return fail('对局不存在', 404);
  const p = game.players[body.player];
  if (!p) return fail('你不在对局中');

  let r = { ok: false, error: '未知操作' };
  const a = body.action;
  if (a === 'assign') r = assignCountry(game, body.player, body.country);
  else if (a === 'start') r = startGame(game);
  else if (a === 'attack') r = attack(game, body.from, body.to);
  else if (a === 'cancel') r = cancelAttack(game, body.from, body.to);
  else if (a === 'buy') r = buyItem(game, body.country, body.item);
  else if (a === 'ally') r = ally(game, body.from, body.to);
  else if (a === 'message') r = sendMessage(game, body.from, body.to, body.text);
  else return fail('未知操作');

  tick(game);
  await saveGame(env, game);
  return json({ ok: true, ...r, ...snapshot(game, p.countryId) });
}
