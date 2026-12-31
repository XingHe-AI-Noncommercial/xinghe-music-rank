// 世界版图：真实国家，领土为「游戏压缩值」(km²)，总量约 1.7 万 km²，
// 满战力(100) 数分钟内可推完，匹配「20 分钟一局、30 秒打下一国」。
// 数值均可再调。
export const MAP = [
  { id: 'CN', name: '中国',   flag: '🇨🇳', territory: 1800, population: 14000, neighbors: ['RU', 'IN', 'TH', 'KR', 'JP'] },
  { id: 'US', name: '美国',   flag: '🇺🇸', territory: 1600, population: 33000, neighbors: ['CA', 'MX'] },
  { id: 'RU', name: '俄罗斯', flag: '🇷🇺', territory: 1500, population: 14400, neighbors: ['CN', 'DE', 'TR'] },
  { id: 'IN', name: '印度',   flag: '🇮🇳', territory: 1500, population: 14000, neighbors: ['CN', 'TH', 'ID'] },
  { id: 'BR', name: '巴西',   flag: '🇧🇷', territory: 1300, population: 21000, neighbors: ['MX', 'NG'] },
  { id: 'CA', name: '加拿大', flag: '🇨🇦', territory: 1100, population: 3800, neighbors: ['US'] },
  { id: 'AU', name: '澳大利亚', flag: '🇦🇺', territory: 1000, population: 2600, neighbors: ['ID'] },
  { id: 'ID', name: '印尼',   flag: '🇮🇩', territory: 900, population: 27000, neighbors: ['AU', 'TH', 'IN'] },
  { id: 'MX', name: '墨西哥', flag: '🇲🇽', territory: 800, population: 12800, neighbors: ['US', 'BR'] },
  { id: 'JP', name: '日本',   flag: '🇯🇵', territory: 700, population: 12500, neighbors: ['CN', 'KR'] },
  { id: 'EG', name: '埃及',   flag: '🇪🇬', territory: 650, population: 10400, neighbors: ['TR', 'NG'] },
  { id: 'TR', name: '土耳其', flag: '🇹🇷', territory: 650, population: 8400, neighbors: ['RU', 'EG', 'DE'] },
  { id: 'NG', name: '尼日利亚', flag: '🇳🇬', territory: 600, population: 21000, neighbors: ['EG', 'BR'] },
  { id: 'TH', name: '泰国',   flag: '🇹🇭', territory: 550, population: 7100, neighbors: ['CN', 'IN', 'ID'] },
  { id: 'DE', name: '德国',   flag: '🇩🇪', territory: 550, population: 8300, neighbors: ['RU', 'FR', 'TR'] },
  { id: 'FR', name: '法国',   flag: '🇫🇷', territory: 550, population: 6700, neighbors: ['DE', 'GB', 'ES'] },
  { id: 'ES', name: '西班牙', flag: '🇪🇸', territory: 500, population: 4700, neighbors: ['FR', 'IT'] },
  { id: 'GB', name: '英国',   flag: '🇬🇧', territory: 480, population: 6700, neighbors: ['FR'] },
  { id: 'IT', name: '意大利', flag: '🇮🇹', territory: 450, population: 5900, neighbors: ['ES', 'FR'] },
  { id: 'KR', name: '韩国',   flag: '🇰🇷', territory: 350, population: 5100, neighbors: ['CN', 'JP'] },
];

export const MAP_BY_ID = Object.fromEntries(MAP.map(c => [c.id, c]));
export const TOTAL_TERRITORY = MAP.reduce((s, c) => s + c.territory, 0);
