// Sancak — ownership economy: town workshops and player caravans.
// Pure functions over the game state; UI lives in src/ui/commerce.js.
import { t as Tt } from '../i18n/index.js';
import { WORKSHOPS, WORKSHOP_INDEX, GOODS, GOOD_IDS } from '../data/goods.js';
import { CARAVAN } from '../data/troops.js';
import { RNG, hash, clamp } from '../core/rng.js';
import { addTroops, troopCount } from './game.js';
import { perkEffects } from './player.js';

export const MAX_WS_LEVEL = 3;

export function workshopSlots(s) { return clamp(2 + Math.floor((s.prosperity || 2000) / 2600), 2, 5); }

// Towns open their workshops lazily (old saves and new towns alike). The mix leans on what the
// town's own villages grow, so a wool valley ends up with weavers and an olive coast with presses.
export function ensureWorkshops(g, s) {
  if (s.kind !== 'town' || s.wsInit) return s.workshops || [];
  s.wsInit = true;
  s.workshops = s.workshops || [];
  const r = new RNG(hash(s.seed >>> 0, 991));
  const local = new Set();
  for (const vid of s.villages || []) for (const p of g.settlements[vid]?.produces || []) local.add(typeof p === 'string' ? p : p.good);
  const weightOf = w => 1 + w.inputs.filter(i => local.has(i.good)).length * 4;
  const owners = (s.notables || []).filter(n => n.type === 'merchant' || n.type === 'artisan');
  const n = workshopSlots(s) - (r.chance(0.35) ? 1 : 0);
  const pool = WORKSHOPS.slice();
  for (let i = 0; i < n && pool.length; i++) {
    const w = r.weighted(pool, weightOf);
    pool.splice(pool.indexOf(w), 1);
    s.workshops.push({ type: w.id, level: r.chance(0.25) ? 2 : 1, owner: owners.length ? r.pick(owners).id : null, lastProfit: 0, history: [] });
  }
  return s.workshops;
}

// One working day. Each level runs one batch; inputs come from the town market first, and
// whatever is missing is hauled in from the countryside at a premium. Wages, rent and guild dues
// take a cut. apply=false only estimates.
export const IMPORT_PREMIUM = 1.5, WORKSHOP_MARGIN = 0.45;
export function workshopDay(sim, s, w, apply = false, type = w.type) {
  const def = WORKSHOP_INDEX[type]; if (!def) return { profit: 0, ok: false, short: [] };
  const lv = w.level || 1, short = [];
  let cost = 0, value = 0;
  for (const inp of def.inputs) {
    const need = inp.n * lv, have = Math.min(need, Math.floor(s.market[inp.good] || 0)), miss = need - have;
    const pr = sim.price(s, inp.good);
    cost += pr * have + pr * IMPORT_PREMIUM * miss;
    if (miss > 0) short.push(inp.good);
    if (apply) s.market[inp.good] = (s.market[inp.good] || 0) - have;
  }
  for (const out of def.outputs) { value += sim.price(s, out.good) * out.n * lv; if (apply) s.market[out.good] = (s.market[out.good] || 0) + out.n * lv; }
  const wsMul = w.owner === 'player' ? (1 + Math.max(0, perkEffects(sim.g).workshopProfit || 0)) : 1;
  const profit = Math.round((value - cost) * WORKSHOP_MARGIN * wsMul);
  if (apply && s.prosperity) s.prosperity += 0.5 * lv; // workshops feed the town
  return { profit, ok: !short.length, short };
}
// A guild master tired of losing money re-tools for whatever this town pays best for.
export function aiRetoolWorkshop(sim, s, w) {
  let best = null, bp = -Infinity;
  for (const d of WORKSHOPS) {
    if (s.workshops.some(x => x !== w && x.type === d.id)) continue;
    const e = workshopDay(sim, s, { level: 1 }, false, d.id).profit;
    if (e > bp) { bp = e; best = d; }
  }
  if (best && best.id !== w.type && bp > 0) { w.type = best.id; w.level = 1; w.history = []; }
}
export function workshopEstimate(sim, s, w, type = w.type) { return workshopDay(sim, s, w, false, type); }

export function playerWorkshops(g) {
  const out = [];
  for (const s of Object.values(g.settlements)) if (s.kind === 'town') for (const w of s.workshops || []) if (w.owner === 'player') out.push({ s, w });
  return out;
}
export function maxWorkshops(g) { const c = g.clans[g.player.clan]; return 1 + (c?.tier || 0); }
export function maxCaravans(g) { const c = g.clans[g.player.clan]; return 1 + Math.floor((c?.tier || 0) / 2) + (c?.tier >= 1 ? 1 : 0); }

export function workshopPrice(g, s, w) {
  const def = WORKSHOP_INDEX[w.type];
  return Math.round(def.cost * (0.85 + 0.35 * (w.level || 1)) * clamp((s.prosperity || 3000) / 4000, 0.7, 1.6));
}
export function upgradeCost(g, s, w) { return Math.round(WORKSHOP_INDEX[w.type].cost * 0.45 * (w.level || 1)); }
export function convertCost(g, s, w, to) { return Math.round(WORKSHOP_INDEX[to].cost * 0.35); }

export function buyWorkshop(g, s, w) {
  if (!w || w.owner === 'player') return { ok: false, why: 'Bu atölye zaten senin.' };
  const price = workshopPrice(g, s, w);
  if (g.player.gold < price) return { ok: false, why: Tt('{p1} altın gerek.', { p1: price }) };
  if (playerWorkshops(g).length >= maxWorkshops(g)) return { ok: false, why: Tt('Hanedan katmanın en çok {p1} atölyeye yetiyor.', { p1: maxWorkshops(g) }) };
  const seller = (s.notables || []).find(n => n.id === w.owner);
  g.player.gold -= price;
  if (seller) { seller.gold = (seller.gold || 0) + price; seller.relation = (seller.relation || 0) + 2; }
  w.prevOwner = w.owner; w.owner = 'player'; w.boughtDay = g.day; w.history = [];
  return { ok: true, price };
}
export function sellWorkshop(g, s, w) {
  if (!w || w.owner !== 'player') return { ok: false, why: 'Bu atölye senin değil.' };
  const price = Math.round(workshopPrice(g, s, w) * 0.7);
  const buyer = (s.notables || []).filter(n => n.type === 'merchant' || n.type === 'artisan').sort((a, b) => (b.power || 0) - (a.power || 0))[0];
  g.player.gold += price;
  w.owner = buyer ? buyer.id : null; w.history = [];
  return { ok: true, price };
}
export function upgradeWorkshop(g, s, w) {
  if (!w || w.owner !== 'player') return { ok: false, why: 'Bu atölye senin değil.' };
  if ((w.level || 1) >= MAX_WS_LEVEL) return { ok: false, why: 'En üst seviyede.' };
  const c = upgradeCost(g, s, w);
  if (g.player.gold < c) return { ok: false, why: Tt('{p1} altın gerek.', { p1: c }) };
  g.player.gold -= c; w.level = (w.level || 1) + 1;
  return { ok: true, price: c };
}
export function convertWorkshop(g, s, w, to) {
  if (!w || w.owner !== 'player') return { ok: false, why: 'Bu atölye senin değil.' };
  if (to === w.type) return { ok: false, why: 'Zaten bu atölye.' };
  if ((s.workshops || []).some(x => x !== w && x.type === to)) return { ok: false, why: 'Şehirde bu türden bir atölye zaten var.' };
  const c = convertCost(g, s, w, to);
  if (g.player.gold < c) return { ok: false, why: Tt('{p1} altın gerek.', { p1: c }) };
  g.player.gold -= c; w.type = to; w.level = 1; w.history = [];
  return { ok: true, price: c };
}

// ------------------------------------------------------------------ caravans
export const CARAVAN_KINDS = [
  { id: 'small', name: 'Küçük Kervan', cost: 4000, guards: 8, veterans: 0, cargo: 900, desc: 'Birkaç katır, kervanbaşı ve sekiz muhafız. Haydutlar için tatlı bir lokma.' },
  { id: 'large', name: 'Büyük Kervan', cost: 9000, guards: 16, veterans: 4, cargo: 2200, desc: 'Deve dizisi, kıdemli muhafızlar, daha uzun yollar ve daha büyük kâr.' },
];
export function playerCaravans(g) { return Object.values(g.parties).filter(p => p.kind === 'caravan' && p.owner === 'player'); }

export function launchCaravan(g, sim, s, kindId, leaderId = null) {
  const kind = CARAVAN_KINDS.find(k => k.id === kindId) || CARAVAN_KINDS[0];
  if (playerCaravans(g).length >= maxCaravans(g)) return { ok: false, why: Tt('Hanedan katmanın en çok {p1} kervana yetiyor.', { p1: maxCaravans(g) }) };
  if (g.player.gold < kind.cost) return { ok: false, why: Tt('{p1} altın gerek.', { p1: kind.cost }) };
  g.player.gold -= kind.cost;
  const leader = leaderId ? g.heroes[leaderId] : null;
  const name = leader ? Tt('{p1} Kervanı', { p1: leader.name.split(' ')[0] }) : Tt('{p1} Kervanı (senin)', { p1: s.name });
  const spot = g.findDrySpot(s.x, s.y, 1.5, 8);
  const p = g.makeParty('caravan', spot.x, spot.y, { home: s.id, name });
  p.owner = 'player'; p.clan = g.player.clan; p.caravanKind = kind.id; p.launched = g.day; p.earned = 0;
  if (leader) {
    p.leader = null; p.captain = leader.id; leader.caravan = p.id;
    g.player.companions = g.player.companions.filter(id => id !== leader.id);
    if (leader.party === g.player.partyId) leader.party = null;
  } else addTroops(p, CARAVAN.master, 1);
  addTroops(p, CARAVAN.guard, kind.guards);
  if (kind.veterans) addTroops(p, CARAVAN.veteran, kind.veterans);
  // initial cargo: cheapest goods here
  let budget = kind.cargo;
  const cheap = GOOD_IDS.map(gid => [gid, sim.price(s, gid) / GOODS[gid].basePrice]).sort((a, b) => a[1] - b[1]).slice(0, 4);
  for (const [gid] of cheap) {
    const pr = Math.max(1, sim.price(s, gid));
    const n = Math.min(Math.floor((s.market[gid] || 0) * 0.4), Math.floor(budget / 4 / pr) + 1, 30);
    if (n > 0) { s.market[gid] -= n; p.cargo[gid] = (p.cargo[gid] || 0) + n; budget -= n * pr; }
  }
  sim.thinkCaravan(p);
  return { ok: true, party: p };
}

export function disbandCaravan(g, p) {
  const back = Math.round((CARAVAN_KINDS.find(k => k.id === p.caravanKind)?.cost || 4000) * 0.3);
  g.player.gold += back;
  const cap = p.captain && g.heroes[p.captain];
  if (cap && cap.alive) { cap.caravan = null; if (!g.player.companions.includes(cap.id)) g.player.companions.push(cap.id); cap.party = g.player.partyId; }
  p.disbanding = true; g.removeParty(p);
  return back;
}

// Captain's trade skill sharpens every deal.
export function caravanProfitMul(g, p) {
  const cap = p.captain && g.heroes[p.captain];
  const trade = cap?.skills?.trade || 0;
  const cvPerk = p.owner === 'player' ? (1 + Math.max(0, perkEffects(g).caravanProfit || 0)) : 1;
  return (p.caravanKind === 'large' ? 1.35 : 1) * (1 + trade / 250) * cvPerk;
}

export function recentIncome(log, days = 7, today = 0) {
  if (!log?.length) return 0;
  let s = 0; for (const e of log) if (e.day > today - days) s += e.n; return Math.round(s / days);
}
export function logIncome(g, key, n) {
  const L = (g.player[key] ||= []);
  const last = L[L.length - 1];
  if (last && last.day === g.day) last.n += n; else L.push({ day: g.day, n });
  while (L.length > 30) L.shift();
}
export { troopCount };
