// Refugee columns: after a village burns, some of its families take the road to the nearest town of
// their realm. They are slow, hungry and unarmed. You can feed them, settle them on your own land,
// take volunteers from their young men, or strip them of the little they carried. Bandits see them too.
import { t as Tt } from '../i18n/index.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import { PEASANTS, recruitsFor } from '../data/troops.js';
import { addTroops, removeTroops, troopCount } from './game.js';

export const MAX_COLUMNS = 6;          // at once, in the whole world
export const COLUMN_DAYS = 20;         // a column that never arrives scatters
export const COLUMN_SPEED = 0.65;
export const FEED_DAYS = 2;            // what "give them bread" costs you: two days of their hunger

export function columnsOut(g) { return Object.values(g.parties).filter(p => p.kind === 'refugee').length; }
// where they go: the nearest town of the village's own realm, else the market town it belongs to
export function refugeTown(g, v) {
  const k = g.kingdomOfSettlement(v);
  let best = null, bd = Infinity;
  for (const s of Object.values(g.settlements)) {
    if (s.kind !== 'town' || s.siege) continue;
    if (k && g.kingdomOfSettlement(s)?.id !== k.id) continue;
    const d = Math.hypot(s.x - v.x, s.y - v.y); if (d < bd) { bd = d; best = s; }
  }
  return best || g.settlements[v.boundTo] || null;
}
export function spawnColumn(g, v) {
  if (columnsOut(g) >= MAX_COLUMNS) return null;
  const to = refugeTown(g, v); if (!to) return null;
  const rng = new RNG(hash(g.day, hashStr(v.id), 41));
  const n = Math.max(6, Math.min(36, Math.round(v.hearth / 25) + rng.int(0, 6)));
  const p = g.makeParty('refugee', v.x + 1.5, v.y + 1.5, { home: v.id, name: Tt('{p1} göçmenleri', { p1: v.name }) });
  addTroops(p, PEASANTS[0], Math.ceil(n * 0.5)); addTroops(p, PEASANTS[1] || PEASANTS[0], Math.floor(n * 0.5));
  p.dest = to.id; p.left = g.day; p.mode = 'refugee'; p.gold = n * 2; p.culture = v.culture;
  return p;
}
// they reach the town: the town grows a little, the column is gone
export function columnArrives(g, p, s) {
  const n = troopCount(p);
  s.prosperity = (s.prosperity || 0) + n * 0.5;
  g.removeParty(p);
  return n;
}

// ---- what you can do -------------------------------------------------------------------------------
export function feedNeed(p) { return Math.max(1, Math.ceil(troopCount(p) * 0.05 * FEED_DAYS)); }
export function settleTargets(g, pp) {
  const c = g.clans[g.player.clan]; if (!c) return [];
  return (c.fiefs || []).map(id => g.settlements[id]).filter(s => s && (s.kind === 'village' || s.kind === 'town'))
    .sort((a, b) => Math.hypot(a.x - pp.x, a.y - pp.y) - Math.hypot(b.x - pp.x, b.y - pp.y));
}
export function settleColumn(g, p, s) {
  const n = troopCount(p);
  if (s.kind === 'village') s.hearth = (s.hearth || 0) + n * 3; else s.prosperity = (s.prosperity || 0) + n * 2;
  g.removeParty(p);
  return n;
}
export function volunteers(g, p) {
  const n = troopCount(p);
  const id = recruitsFor(p.culture || g.settlements[p.home]?.culture)[0] || PEASANTS[0];
  return { id, n: Math.floor(n / 4) };
}
export function takeVolunteers(g, p, pp, room) {
  const v = volunteers(g, p); const k = Math.min(v.n, room); if (k <= 0) return 0;
  removeTroops(p, PEASANTS[0], k); if (!troopCount(p)) g.removeParty(p);
  addTroops(pp, v.id, k);
  return k;
}
export function robColumn(g, p) {
  const take = Math.max(10, p.gold || 0);
  g.player.gold += take; p.gold = 0;
  const kid = g.kingdomOfSettlement(g.settlements[p.home])?.id;
  if (kid) { g.player.crimes ||= {}; g.player.crimes[kid] = (g.player.crimes[kid] || 0) + 10; }
  return take;
}
// food units the player carries, and handing some over (cheapest first)
export function foodCarried(g, FOOD_IDS, GOODS) { return FOOD_IDS.reduce((a, id) => a + (g.player.inventory.goods[id] || 0) * (GOODS[id].foodValue || 1), 0); }
export function giveFood(g, units, FOOD_IDS, GOODS) {
  const inv = g.player.inventory.goods; let left = units;
  for (const id of [...FOOD_IDS].sort((a, b) => GOODS[a].basePrice - GOODS[b].basePrice)) {
    while (left > 0 && (inv[id] || 0) > 0) { inv[id]--; left -= GOODS[id].foodValue || 1; if (!inv[id]) delete inv[id]; }
  }
  return left <= 0;
}
