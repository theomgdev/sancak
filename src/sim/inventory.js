// What the player carries, summed up for the inventory screen: goods with weight and a fair guess at
// their worth (the prices you last saw in markets, else the usual price), and the bag of gear.
import { GOODS, FOOD_IDS } from '../data/goods.js';
import { ITEMS } from '../data/items.js';
import { cargoWeight, carryCapacity, foodDays } from './player.js';

const CAT_ORDER = { food: 0, animal: 1, raw: 2, processed: 3, luxury: 4 };
export const CAT_NAME = { food: 'Erzak', animal: 'Hayvan', raw: 'Ham mal', processed: 'İşlenmiş mal', luxury: 'Kıymetli mal' };

// the going price: mean of the prices remembered from the last 60 days, and the best market seen
export function knownPrice(g, gid) {
  const mem = g.player?.priceMemory || {};
  let sum = 0, n = 0, best = null;
  for (const m of Object.values(mem)) {
    const v = m?.prices?.[gid]; if (!v || g.day - (m.day ?? 0) > 60) continue;
    sum += v; n++;
    if (!best || v > best.price) best = { price: v, name: m.name, day: m.day };
  }
  return { price: n ? Math.round(sum / n) : (GOODS[gid]?.basePrice || 0), seen: n, best };
}

export function goodsRows(g) {
  const rows = [];
  for (const [gid, count] of Object.entries(g.player.inventory.goods || {})) {
    const G = GOODS[gid]; if (!G || count <= 0) continue;
    const kp = knownPrice(g, gid);
    rows.push({ id: gid, name: G.name, category: G.category, food: FOOD_IDS.includes(gid), count, weight: (G.weight || 1) * count, unit: kp.price, value: kp.price * count, seen: kp.seen, best: kp.best, desc: G.desc });
  }
  return rows.sort((a, b) => (CAT_ORDER[a.category] ?? 9) - (CAT_ORDER[b.category] ?? 9) || b.value - a.value);
}

export function itemRows(g) {
  return (g.player.inventory.items || []).map(e => ({ e, it: ITEMS[e.id] })).filter(x => x.it)
    .map(({ e, it }) => ({ id: e.id, it, count: e.count, weight: (it.weight || 1) * e.count, value: (it.price || 0) * e.count }));
}

export function inventorySummary(g) {
  const goods = goodsRows(g), items = itemRows(g);
  const w = cargoWeight(g), cap = carryCapacity(g);
  return {
    goods, items,
    weight: w, capacity: cap, over: w > cap,
    goodsValue: goods.reduce((a, r) => a + r.value, 0),
    itemsValue: items.reduce((a, r) => a + r.value, 0),
    foodDays: foodDays(g),
  };
}

export function dropGood(g, gid, n) {
  const inv = g.player.inventory.goods; const have = inv[gid] || 0;
  const k = Math.min(have, Math.max(0, n | 0)); if (!k) return 0;
  inv[gid] = have - k; if (!inv[gid]) delete inv[gid];
  return k;
}
