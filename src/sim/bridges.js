// Bridges that fall and rise again. A storm (or a spring flood) can carry away the bridge beside a town
// or castle near the player: the river must then be waded at a ford or swum, every party re-routes, the
// 3D map shows the broken span. The town rebuilds it in time, or the player pays the masons and is
// remembered for it: the toll keeper waves them through for good and the lord does not forget.
import { t as Tt } from '../i18n/index.js';
import { addRenown, addTrait, changeRelation } from './player.js';
import { remember } from './memory.js';
import { DAYS_PER_YEAR } from './calendar.js';

// Preserve the annual risk budget of the old 84-day year. A repair still
// takes actual working days, not a fixed fraction of the year.
const wetDayRisk = p => 1 - (1-p)**(84/DAYS_PER_YEAR);
export const WASH = { storm: wetDayRisk(.2), flood: wetDayRisk(.05) };
export const STYLE_RISK = { stone: 0.35, pointed: 0.45, timber: 1, boats: 1.4 };
export const DOWN_DAYS = { stone: [12, 22], pointed: [12, 20], timber: [6, 11], boats: [3, 5] };
export const NEAR = 420;     // only bridges in the player's part of the world fall (where it is seen and felt)
export const SPARE = 30;     // a bridge just mended stands at least this many days

export function bridgeOf(g, s) {
  if (!s || (s.kind !== 'town' && s.kind !== 'castle') || !g.world?.siteBridge) return null;
  return g.world.siteBridge(s);
}
export const isBridgeOut = (g, s) => !!s && (s.bridgeOut || 0) > g.day;
export function bridgesDown(g) { return Object.values(g.settlements || {}).filter(s => isBridgeOut(g, s)); }

// mirror the game's state into the world (bridgeOn, path costs, map tiles all read it from there)
export function syncBridgesOut(g) {
  if (!g.world?.setBridgesOut) return false;
  return g.world.setBridgesOut(bridgesDown(g).map(s => s.id));
}

export function repairCost(br) {
  const base = { boats: 90, timber: 170, pointed: 340, stone: 400 }[br?.style] || 300;
  return Math.round((base + (br?.len || 10) * 3) / 10) * 10;
}

// The same weather makes the crossing hard and threatens the bridge.
// Clear spring days no longer slow every ford for three straight months.
export function springFlood(g,x,y,weather) {
  if (g.season !== 'spring') return false;
  weather ??= g.weatherAt?.(x,y);
  return weather === 'rain' || weather === 'storm';
}

export function washoutChance(g, s, br) {
  if (!br || isBridgeOut(g, s)) return 0;
  if (s.bridgeFixed != null && g.day - s.bridgeFixed < SPARE) return 0;
  const w = g.weatherAt ? g.weatherAt(br.cx, br.cy) : 'clear';
  const base = w === 'storm' ? WASH.storm : springFlood(g,br.cx,br.cy,w) ? WASH.flood : 0;
  const maintained = s.waqf?.kind === 'bridge' && s.waqf.open !== false;
  return base * (STYLE_RISK[br.style] || 1) * (maintained ? .5 : 1);
}

// once a day: fallen bridges past their time stand again, and a storm may take one more
export function bridgeDay(g, rng) {
  const out = { fell: null, rebuilt: [] };
  for (const s of Object.values(g.settlements || {})) {
    if (s.bridgeOut != null && s.bridgeOut <= g.day) {
      delete s.bridgeOut; delete s.bridgeCause; delete s.bridgeCommission; s.bridgeFixed = g.day;
      out.rebuilt.push(s);
      g.notifyFrom?.(s.x, s.y, Tt('{p1} köprüsü yeniden ayağa kalktı; ustalar son kalası da çaktı.', { p1: s.name }), 'info', { type: 'settlement', id: s.id });
    }
  }
  const pp = g.parties?.[g.player?.partyId];
  if (pp && g.settlementsNear) {
    const near = g.settlementsNear(pp.x, pp.y, NEAR, ['town', 'castle']).sort((a, b) => Math.hypot(a.x - pp.x, a.y - pp.y) - Math.hypot(b.x - pp.x, b.y - pp.y));
    for (const s of near) {
      const br = bridgeOf(g, s), c = washoutChance(g, s, br); if (!c) continue;
      if (!rng.chance(c)) continue;
      const [a, b] = DOWN_DAYS[br.style] || [8, 14];
      s.bridgeOut = g.day + a + Math.floor(rng.next() * (b - a + 1));
      s.bridgeCause = g.weatherAt(br.cx, br.cy) === 'storm' ? 'storm' : 'flood';
      out.fell = s;
      const close = Math.hypot(br.cx - pp.x, br.cy - pp.y) < 160;
      const text = s.bridgeCause === 'storm'
        ? Tt('{p1} köprüsünü fırtınanın kabardığı nehir alıp götürdü. Artık oradan ancak sığlıktan ya da yüzerek geçilir.', { p1: s.name })
        : Tt('Bahar seli {p1} köprüsünün ortasını söküp götürdü. Nehri sığlıktan geçmek gerekecek.', { p1: s.name });
      if (close) g.notify(text, 'war', { type: 'settlement', id: s.id }, true);
      else g.notifyFrom?.(s.x, s.y, text, 'war', { type: 'settlement', id: s.id }, false);
      g.chronicle?.(Tt('{p1} köprüsü yıkıldı.', { p1: s.name }));
      break; // one bridge a day is news enough
    }
  }
  if (out.fell || out.rebuilt.length) syncBridgesOut(g);
  return out;
}

// what the player can do about a fallen bridge at its town or castle
export function repairOffer(g, s) {
  if (!isBridgeOut(g, s) || s.bridgeCommission===g.day) return null;
  const br = bridgeOf(g, s); if (!br) return null;
  return { br, cost: repairCost(br), days: s.bridgeOut - g.day, canPay: (g.player?.gold || 0) >= repairCost(br) };
}
export function repairBridge(g, s, overnight=false) {
  const o = repairOffer(g, s); if (!o || !o.canPay) return null;
  g.player.gold -= o.cost;
  if (overnight && g.hour >= 2) { s.bridgeOut = g.day + 1; s.bridgeCommission = g.day; }
  else { delete s.bridgeOut; delete s.bridgeCause; s.bridgeFixed = g.day; }
  s.bridgePatron = g.player.clan;
  (g.player.bridges ||= []).includes(s.id) || g.player.bridges.push(s.id);
  s.prosperity = Math.round((s.prosperity || 1000) + 20);
  addRenown(g, 4, Tt('{p1} köprüsü', { p1: s.name }));
  addTrait(g, 'generosity', 2);
  for (const n of s.notables || []) changeRelation(g, n, 4);
  const lord = g.heroes?.[g.clans?.[s.owner]?.leader];
  if (lord && s.owner !== g.player.clan) { changeRelation(g, lord, 5); remember(g, lord, 'bridge', s.name); }
  g.chronicle?.(Tt('{p1} köprüsünü {p2} kendi kesesinden onarttı.', { p1: s.name, p2: g.heroes?.[g.player.heroId]?.name || '' }));
  syncBridgesOut(g);
  return o;
}
