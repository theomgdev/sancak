// Lightweight market arithmetic shared by the merchant and the quest log.
// Keep the market painter and its CSS lazy when only a quote is needed.
import { dist } from '../core/rng.js';
import { marketPrice } from '../sim/player.js';

function villageProsperity(s) { return Math.max(500, Math.min(3200, (s.hearth || 300) * 3)); }
function villageMid(sim, vs, town, gid) {
  const own = sim.price(vs, gid);
  if (!town) return own;
  const tp = sim.price(town, gid);
  // A village sells what it makes a touch above the town rate at most, and buys anything else below it.
  return Math.max(1, vs.makes.has(gid) ? Math.min(own, Math.round(tp * 1.05)) : Math.min(own, Math.round(tp * 0.85)));
}
// The market a village looks to: its bound fief if that is a town, else the nearest town.
export function referenceTown(g, s) {
  const b = s.boundTo && g.settlements[s.boundTo];
  if (b && b.kind === 'town' && b.market) return b;
  let best = null, bd = Infinity;
  for (const t of Object.values(g.settlements)) if (t.kind === 'town' && t.market) { const d = dist(t.x, t.y, s.x, s.y); if (d < bd) { bd = d; best = t; } }
  return best;
}
export function tradeVenue(g, sim, s) {
  if (s.kind !== 'village') return { real: s, s, sim, village: false, stock: s.market || (s.market = {}) };
  s.store ||= {};
  const town = referenceTown(g, s);
  const proxy = { id: s.id, name: s.name, kind: 'village', culture: s.culture, seed: s.seed, market: s.store, prosperity: villageProsperity(s), makes: new Set((s.produces || []).map(p => p.good)) };
  const vsim = { price: (vs, gid) => villageMid(sim, vs, town, gid), partySpeed: p => sim.partySpeed(p) };
  return { real: s, s: proxy, sim: vsim, village: true, town, stock: s.store };
}
// Simulate moving `delta` units (positive = buy) without touching state.
export function quoteGoods(g, v, gid, delta, budget = g.player.gold) {
  const stock = { ...v.s.market };
  const fake = { ...v.s, market: stock };
  let gold = budget, have = availableUnits(g, gid), n = 0, total = 0, limit = null;
  if (delta > 0) {
    for (let i = 0; i < delta; i++) {
      if ((stock[gid] || 0) < 1) { limit = 'stock'; break; }
      const pr = marketPrice(g, v.sim, fake, gid, true);
      if (gold < pr) { limit = 'gold'; break; }
      gold -= pr; total += pr; stock[gid] -= 1; n++;
    }
  } else {
    for (let i = 0; i < -delta; i++) {
      if (have < 1) { limit = 'cargo'; break; }
      const pr = marketPrice(g, v.sim, fake, gid, false);
      total += pr; stock[gid] = (stock[gid] || 0) + 1; have--; n++;
    }
  }
  return { n, total, avg: n ? total / n : 0, limit, buying: delta > 0 };
}
// Healing can consume a fraction of a stack. Markets trade in whole units.
export function availableUnits(g, gid) {
  return Math.floor(g.player.inventory.goods[gid] || 0);
}
