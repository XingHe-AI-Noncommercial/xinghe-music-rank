// 国家外部模拟器 —— 核心引擎（纯状态操作，可在 node / 浏览器复用）
// 规则：每秒打掉领土 = 战力值(1~100) km² × 抵抗系数；人口死亡；赚钱买道具；多国联合打一国；
//       无人认领国家由内置 AI 接管；占领全部领土胜，否则时间到领土最多者胜。
import { MAP, MAP_BY_ID, TOTAL_TERRITORY } from './world-map.js';

export const MAX_PLAYERS = 20;
export const DURATION_MS = 20 * 60 * 1000;      // 一局 20 分钟
export const TICK_MS = 1000;                     // 心跳 1 秒
export const COMBAT_POWER_MIN = 1;
export const COMBAT_POWER_MAX = 100;
export const START_COMBAT_POWER = 40;            // 初始战力
export const START_MONEY = 500;
export const MONEY_RATE = 0.02;                  // 每 km² 每秒赚的钱
export const ATTRITION_RATE = 0.6;               // 每秒被杀人口 = 攻方战力 × 该系数
export const ITEMS = {
  military:  { name: '军备',   desc: '战力 +5',      cost: 1000, effect: 'combat' },
  reinforce: { name: '增员',   desc: '人口 +30%',    cost: 500,  effect: 'population' },
  defense:   { name: '防御工事', desc: '人口死亡 -30%', cost: 700,  effect: 'defense' },
};

let seq = 0;
const uid = (p) => (p || 'x') + '_' + (++seq) + '_' + Date.now().toString(36);

// 抵抗系数：对方完全不抵抗(defenderPower=0) → 1（满速）；双方相等 → 0.5。
export function resistanceFactor(attackerPower, defenderPower) {
  if (defenderPower <= 0) return 1;
  return attackerPower / (attackerPower + defenderPower);
}
// 防守方有效战力：受人口影响，人口越少越弱（人口会死亡 → 越打越快）。
function effectiveDefense(c) {
  const popRatio = Math.max(0, c.population) / Math.max(1, c.maxPopulation);
  return c.combatPower * (0.5 + 0.5 * popRatio);
}
// 每秒打掉领土(km²)
function ratePerSec(attacker, defender) {
  return attacker.combatPower * resistanceFactor(attacker.combatPower, effectiveDefense(defender));
}

export function createGame(opts = {}) {
  const startMs = opts.startMs || Date.now();
  const game = {
    id: opts.id || uid('game'),
    roomId: opts.roomId || null,
    status: 'lobby',                 // lobby | playing | ended
    startMs,
    endMs: startMs + DURATION_MS,
    lastTickMs: startMs,
    countries: {},
    players: {},
    attacks: [],                     // { from, to, ms }
    messages: [],
    winner: null,
    winnerBy: null,                  // 'conquest' | 'time'
    log: [],
  };
  for (const c of MAP) {
    game.countries[c.id] = {
      id: c.id, name: c.name, flag: c.flag,
      territory: c.territory, maxTerritory: c.territory,
      population: c.population, maxPopulation: c.population,
      combatPower: START_COMBAT_POWER,
      money: START_MONEY,
      owner: null,                   // null=无人认领(内置AI)，否则 playerId
      defenseLevel: 0,
    };
  }
  return game;
}

export function addPlayer(game, opts = {}) {
  if (game.status !== 'lobby') return { ok: false, error: '对局已开始' };
  if (Object.keys(game.players).length >= MAX_PLAYERS) return { ok: false, error: '房间已满(20人)' };
  const id = opts.id || uid('p');
  game.players[id] = { id, name: opts.name || '玩家', countryId: null, isHost: !!opts.isHost, isAI: !!opts.isAI, connected: true };
  return { ok: true, id };
}

export function assignCountry(game, playerId, countryId) {
  const p = game.players[playerId]; const c = game.countries[countryId];
  if (!p || !c) return { ok: false, error: '参数不正确' };
  if (game.status !== 'lobby') return { ok: false, error: '对局已开始' };
  if (c.owner && c.owner !== playerId) return { ok: false, error: '该国家已被选走' };
  // 同一玩家只能占一个国家
  for (const pid in game.players) {
    if (game.players[pid].countryId === countryId && pid !== playerId) return { ok: false, error: '该国家已被选走' };
  }
  if (p.countryId) { const old = game.countries[p.countryId]; if (old) old.owner = null; }
  p.countryId = countryId; c.owner = playerId;
  return { ok: true };
}

export function startGame(game, now = Date.now()) {
  if (game.status !== 'lobby') return { ok: false, error: '对局已开始' };
  const players = Object.values(game.players).filter(p => p.countryId);
  if (players.length < 2) return { ok: false, error: '至少 2 名玩家选好国家才能开始' };
  game.status = 'playing'; game.startMs = now; game.endMs = now + DURATION_MS; game.lastTickMs = now;
  game.log.push('对局开始，限时 20 分钟');
  return { ok: true };
}

// ---- 命令 ----
export function attack(game, fromCountryId, targetCountryId) {
  if (game.status !== 'playing') return { ok: false, error: '对局未开始' };
  const a = game.countries[fromCountryId], t = game.countries[targetCountryId];
  if (!a || !t) return { ok: false, error: '国家不存在' };
  if (fromCountryId === targetCountryId) return { ok: false, error: '不能攻打自己' };
  if (!a.owner) return { ok: false, error: '无人认领国家由 AI 控制' };
  if (t.owner === a.owner) return { ok: false, error: '不能攻打友军' };
  if (areAllied(game, fromCountryId, targetCountryId)) return { ok: false, error: '你们是同盟' };
  if (!game.attacks.some(x => x.from === fromCountryId && x.to === targetCountryId))
    game.attacks.push({ from: fromCountryId, to: targetCountryId, ms: game.lastTickMs });
  return { ok: true };
}

export function cancelAttack(game, fromCountryId, targetCountryId) {
  game.attacks = game.attacks.filter(x => !(x.from === fromCountryId && x.to === targetCountryId));
  return { ok: true };
}

export function buyItem(game, countryId, itemId) {
  if (game.status !== 'playing') return { ok: false, error: '对局未开始' };
  const c = game.countries[countryId]; const item = ITEMS[itemId];
  if (!c || !item) return { ok: false, error: '参数不正确' };
  if (c.money < item.cost) return { ok: false, error: '钱不够' };
  c.money -= item.cost;
  if (item.effect === 'combat') c.combatPower = Math.min(COMBAT_POWER_MAX, c.combatPower + 5);
  else if (item.effect === 'population') { c.maxPopulation = Math.round(c.maxPopulation * 1.3); c.population = Math.round(c.population * 1.3); }
  else if (item.effect === 'defense') c.defenseLevel += 1;
  return { ok: true };
}

export function ally(game, fromCountryId, targetCountryId) {
  if (game.status !== 'playing') return { ok: false, error: '对局未开始' };
  if (fromCountryId === targetCountryId) return { ok: false, error: '不能与自己结盟' };
  const a = game.countries[fromCountryId], t = game.countries[targetCountryId];
  if (!a || !t) return { ok: false, error: '国家不存在' };
  if (!a.allies) a.allies = []; if (!t.allies) t.allies = [];
  if (a.allies.includes(targetCountryId)) return { ok: false, error: '已是同盟' };
  a.allies.push(targetCountryId); t.allies.push(fromCountryId);
  // 解除互相间的攻击
  game.attacks = game.attacks.filter(x => !((x.from === fromCountryId && x.to === targetCountryId) || (x.from === targetCountryId && x.to === fromCountryId)));
  return { ok: true };
}

export function areAllied(game, a, b) {
  const ca = game.countries[a]; if (!ca) return false;
  return !!(ca.allies && ca.allies.includes(b));
}

export function sendMessage(game, fromCountryId, toCountryId, text) {
  if (!game.countries[fromCountryId] || !game.countries[toCountryId]) return { ok: false, error: '国家不存在' };
  const s = String(text || '').trim().slice(0, 300);
  if (!s) return { ok: false, error: '内容为空' };
  game.messages.push({ from: fromCountryId, to: toCountryId, text: s, ms: game.lastTickMs });
  return { ok: true };
}

// ---- 心跳：推进世界 ----
export function tick(game, now = Date.now()) {
  if (game.status !== 'playing') return game;
  // 胜负检查始终执行（即使 dt<=0 也能触发时间到结束）
  checkWin(game, now);
  let dt = (now - game.lastTickMs) / 1000;
  if (dt <= 0) return game;
  game.lastTickMs = now;

  // 经济：按领土赚钱
  for (const id in game.countries) {
    const c = game.countries[id];
    if (c.owner) c.money += c.territory * MONEY_RATE * dt;
  }

  // 攻击结算（多国联合：同一目标的所有攻方战力叠加；领土归最高战力攻方）
  const byTarget = {};
  for (const atk of game.attacks) {
    (byTarget[atk.to] = byTarget[atk.to] || []).push(atk);
  }
  for (const to in byTarget) {
    const target = game.countries[to];
    const attackers = byTarget[to].map(x => game.countries[x.from]).filter(Boolean);
    if (!attackers.length) continue;
    const totalPower = attackers.reduce((s, a) => s + a.combatPower, 0);
    const lead = attackers.reduce((best, a) => (a.combatPower > best.combatPower ? a : best), attackers[0]);
    const totalRate = totalPower * resistanceFactor(totalPower, effectiveDefense(target));   // 联合战力打同一目标
    const transfer = Math.min(target.territory, totalRate * dt);
    lead.territory += transfer;   // 攻方领土增长不设上限（可越打越大）
    target.territory -= transfer;
    // 人口死亡（防守方）；防御工事减伤
    const attrition = totalPower * ATTRITION_RATE * (1 - 0.3 * target.defenseLevel) * dt;
    target.population = Math.max(0, target.population - attrition);

    if (target.territory <= 0.001) {
      // 征服：领土归最高战力攻方，所有权转移
      target.territory = 0;
      target.owner = lead.owner;
      game.log.push(`${lead.name} 征服了 ${target.name}`);
      // 解除对该目标的攻击
      game.attacks = game.attacks.filter(x => x.to !== to);
    }
  }

  // 无人认领国家：内置 AI 轻微发展（人口回升、少量战力），不主动攻（防被白打太惨）
  for (const id in game.countries) {
    const c = game.countries[id];
    if (c.owner === null) {
      c.population = Math.min(c.maxPopulation, c.population + c.maxPopulation * 0.0005 * dt);
    }
  }

  // 胜负
  checkWin(game, now);
  return game;
}

function checkWin(game, now) {
  if (game.status !== 'playing') return;
  // 占领全部领土
  const owned = Object.values(game.countries);
  const ownerSet = new Set(owned.filter(c => c.territory > 0.001).map(c => c.owner).filter(Boolean));
  if (ownerSet.size === 1 && owned.every(c => c.territory <= 0.001 || c.owner === [...ownerSet][0])) {
    game.status = 'ended'; game.winner = [...ownerSet][0]; game.winnerBy = 'conquest';
    return;
  }
  // 时间到：领土最多者胜
  if (now >= game.endMs) {
    const agg = {};
    for (const c of owned) {
      if (!c.owner) continue;
      agg[c.owner] = (agg[c.owner] || 0) + c.territory;
    }
    let best = null, bestT = -1;
    for (const pid in agg) if (agg[pid] > bestT) { best = pid; bestT = agg[pid]; }
    game.status = 'ended'; game.winner = best; game.winnerBy = 'time';
  }
}

// ---- 快照（客户端视图）----
export function snapshot(game, viewerCountryId) {
  const now = Date.now();
  const c = game.countries[viewerCountryId] || null;
  return {
    status: game.status,
    endMs: game.endMs,
    now,
    secondsLeft: Math.max(0, Math.ceil((game.endMs - now) / 1000)),
    winner: game.winner,
    winnerBy: game.winnerBy,
    myCountryId: viewerCountryId,
    myMoney: c ? Math.floor(c.money) : 0,
    myCombatPower: c ? c.combatPower : 0,
    myPopulation: c ? Math.floor(c.population) : 0,
    myTerritory: c ? Math.floor(c.territory) : 0,
    countries: Object.values(game.countries).map(cc => ({
      id: cc.id, name: cc.name, flag: cc.flag,
      territory: Math.floor(cc.territory), maxTerritory: cc.maxTerritory,
      population: Math.floor(cc.population),
      combatPower: cc.combatPower, money: Math.floor(cc.money),
      owner: cc.owner, ownerName: cc.owner ? (game.players[cc.owner]?.name || '?') : null,
      isAI: cc.owner === null,
    })),
    attacks: game.attacks.map(a => ({ from: a.from, to: a.to })),
    messages: game.messages.filter(m => viewerCountryId && (m.to === viewerCountryId || m.from === viewerCountryId)),
    log: game.log.slice(-8),
  };
}
