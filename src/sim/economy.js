// Sancak — ownership economy: town workshops and player caravans.
// Pure functions over the game state; UI lives in src/ui/commerce.js.
import { t as Tt, locale } from '../i18n/index.js';
import { WORKSHOPS, WORKSHOP_INDEX, GOODS, GOOD_IDS, TOWN_CONSUMPTION } from '../data/goods.js';
import { CARAVAN } from '../data/troops.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { addTroops, troopCount } from './game.js';
import { perkEffects } from './player.js';
import { isMarketDay } from './faith.js';
import { plagued } from './plague.js';
import { warPressure } from './warzone.js';

export const marketOpen = s => s?.kind === 'town' && !!s.market && !s.siege && !(plagued(s) && s.plague.quarantine);

// Peddlers from beyond the active map join the weekly bazaar. A few days'
// provisions can bridge a late harvest, but cannot feed a town all week.
// Off-map buyers take part of the glut so years of unsold stock don't pile up.
const staples = new Set(['grain','salt','hardwood','charcoal','iron_ore','tools']);
export function weeklyMarket(g, s) {
  if (!isMarketDay(g, s) || s.lastMarketDay === g.day || !marketOpen(s)) return;
  s.lastMarketDay = g.day;
  const seed = hash(g.seed, hashStr(s.id), g.day);
  const access = (1 - .6 * warPressure(g, s)) * (g.season === 'winter' ? .78 : 1);
  const wealth = s.prosperity / 1000;
  for (let i=0; i<GOOD_IDS.length; i++) {
    const id = GOOD_IDS[i], category = GOODS[id].category;
    const food = category === 'food', demand = wealth * TOWN_CONSUMPTION[id];
    const stock = s.market[id] || 0, surplus = stock - Math.max(24, demand * (food ? 56 : 28));
    if (surplus > 0) {
      s.market[id] -= Math.floor(surplus * .35 * access);
      continue;
    }
    // The finest damask steel stays with the smiths. Traders bring ordinary
    // stock every week, other crafts and delicacies only on some market days.
    const roll = hash(seed, i);
    if (id === 'hare_steel' || (!staples.has(id) && roll % 100 >= (food ? 68 : category === 'luxury' ? 12 : 38))) continue;
    const lot = Math.max(food ? 2 : 1, Math.round(demand * (3 + (roll >>> 8) % 4) * access));
    if (stock < lot) s.market[id] = stock + Math.ceil(lot - stock);
  }
}

export const MAX_WS_LEVEL = 3;

export function workshopSlots(s) { return clamp(2 + Math.floor((s.prosperity || 2000) / 2600), 2, 5); }

// Towns open their workshops lazily (old saves and new towns alike). The mix leans on what the
// town's own villages grow, so a wool valley ends up with weavers and an olive coast with presses.
export function ensureWorkshops(g, s) {
  if (s.kind !== 'town' || (s.wsInit && Array.isArray(s.workshops))) return s.workshops || [];
  s.wsInit = true;
  s.workshops = s.workshops || [];
  const r = new RNG(hash(s.seed >>> 0, 991));
  const local = new Set();
  for (const vid of s.villages || []) for (const p of g.settlements[vid]?.produces || []) local.add(typeof p === 'string' ? p : p.good);
  const weightOf = w => 1 + w.inputs.filter(i => local.has(i.good)).length * 4;
  const owners = (s.notables || []).filter(n => n.type === 'merchant' || n.type === 'artisan');
  const n = workshopSlots(s) - (r.chance(0.35) ? 1 : 0) - s.workshops.length;
  const pool = WORKSHOPS.filter(def => !s.workshops.some(w => w.type === def.id));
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
  // Sim.price seeds missing goods in old saves. Quotes use a private book,
  // including for the player's affordability check and AI retooling.
  const town = apply ? s : { ...s, market: { ...s.market } };
  let cost = 0, value = 0;
  for (const inp of def.inputs) {
    for (let i=0; i<inp.n*lv; i++) {
      const pr = sim.price(town, inp.good);
      if (!(town.market[inp.good] >= 1)) {
        short.push(inp.good);
        cost += pr * IMPORT_PREMIUM * (inp.n*lv-i);
        break;
      }
      cost += pr;
      town.market[inp.good]--;
    }
  }
  // Like a player sale, each additional unit is valued on the fuller shelf.
  for (const out of def.outputs) {
    if (town.market[out.good] == null) sim.price(town,out.good);
    for (let i=0; i<out.n*lv; i++) {
      town.market[out.good] = (town.market[out.good] || 0) + 1;
      value += sim.price(town,out.good);
    }
  }
  const wsMul = w.owner === 'player' ? (1 + Math.max(0, perkEffects(sim.g).workshopProfit || 0)) : 1;
  const profit = Math.round((value - cost) * WORKSHOP_MARGIN * (value>cost ? wsMul : 1));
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
  if (best && best.id !== w.type && bp > 0) { w.type = best.id; w.level = 1; resetBooks(w); }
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
export function convertCost(g, s, w, to) {
  // Replacing a cheap kiln with a silversmith must not create a resale
  // premium larger than the conversion investment.
  const delta = workshopPrice(g,s,{type:to,level:1}) - workshopPrice(g,s,w);
  return Math.max(Math.round(WORKSHOP_INDEX[to].cost * 0.35), Math.ceil(delta * .7));
}

function resetBooks(w) { w.history=[]; w.lastProfit=0; delete w.idle; }
function available(g,s,w) {
  return s?.kind==='town' && g.settlements[s.id]===s && s.workshops?.includes(w) &&
    !!w && Object.hasOwn(WORKSHOP_INDEX,w.type);
}

export function buyWorkshop(g, s, w) {
  if (!available(g,s,w) || w.owner === 'player') return { ok: false, why: 'Bu atölye zaten senin.' };
  const price = workshopPrice(g, s, w);
  if (g.player.gold < price) return { ok: false, why: Tt('{p1} altın gerek.', { p1: price }) };
  if (playerWorkshops(g).length >= maxWorkshops(g)) return { ok: false, why: Tt('Hanedan katmanın en çok {p1} atölyeye yetiyor.', { p1: maxWorkshops(g) }) };
  const seller = (s.notables || []).find(n => n.id === w.owner);
  g.player.gold -= price;
  if (seller) { seller.gold = (seller.gold || 0) + price; seller.relation = (seller.relation || 0) + 2; }
  w.prevOwner = w.owner; w.owner = 'player'; w.boughtDay = g.day; resetBooks(w);
  return { ok: true, price };
}
export function sellWorkshop(g, s, w) {
  if (!available(g,s,w) || w.owner !== 'player') return { ok: false, why: 'Bu atölye senin değil.' };
  const price = Math.round(workshopPrice(g, s, w) * 0.7);
  const buyer = (s.notables || []).filter(n => n.type === 'merchant' || n.type === 'artisan').sort((a, b) => (b.power || 0) - (a.power || 0))[0];
  g.player.gold += price;
  w.owner = buyer ? buyer.id : null; resetBooks(w);
  return { ok: true, price };
}
export function upgradeWorkshop(g, s, w) {
  if (!available(g,s,w) || w.owner !== 'player') return { ok: false, why: 'Bu atölye senin değil.' };
  if ((w.level || 1) >= MAX_WS_LEVEL) return { ok: false, why: 'En üst seviyede.' };
  const c = upgradeCost(g, s, w);
  if (g.player.gold < c) return { ok: false, why: Tt('{p1} altın gerek.', { p1: c }) };
  g.player.gold -= c; w.level = (w.level || 1) + 1;
  return { ok: true, price: c };
}
export function convertWorkshop(g, s, w, to) {
  if (!available(g,s,w) || w.owner !== 'player' || !Object.hasOwn(WORKSHOP_INDEX,to)) return { ok: false, why: 'Bu atölye senin değil.' };
  if (to === w.type) return { ok: false, why: 'Zaten bu atölye.' };
  if ((s.workshops || []).some(x => x !== w && x.type === to)) return { ok: false, why: 'Şehirde bu türden bir atölye zaten var.' };
  const c = convertCost(g, s, w, to);
  if (g.player.gold < c) return { ok: false, why: Tt('{p1} altın gerek.', { p1: c }) };
  g.player.gold -= c; w.type = to; w.level = 1; resetBooks(w);
  return { ok: true, price: c };
}

// ------------------------------------------------------------------ caravans
export const CARAVAN_KINDS = [
  { id: 'small', name: 'Küçük Kervan', cost: 4000, guards: 8, veterans: 0, cargo: 900, desc: 'Birkaç katır, kervanbaşı ve sekiz muhafız. Haydutlar için tatlı bir lokma.' },
  { id: 'large', name: 'Büyük Kervan', cost: 9000, guards: 16, veterans: 4, cargo: 2200, desc: 'Deve dizisi, kıdemli muhafızlar, daha uzun yollar ve daha büyük kâr.' },
];
export function playerCaravans(g) { return Object.values(g.parties).filter(p => p.kind === 'caravan' && p.owner === 'player'); }

export function canCaptain(g, h) {
  return !!(h?.alive && !h.isPlayer && !h.prisonerOf && !h.governorOf && !h.caravan &&
    !h.mission && g.player.companions.includes(h.id));
}
export function caravanCaptain(g, p) {
  const h = p.captain && g.heroes[p.captain];
  return h?.alive && h.caravan === p.id && !h.isPlayer && !h.prisonerOf ? h : null;
}

export function launchCaravan(g, sim, s, kindId, leaderId = null) {
  const kind = CARAVAN_KINDS.find(k => k.id === kindId);
  const leader = leaderId ? g.heroes[leaderId] : null;
  if (!kind || s?.kind!=='town' || g.settlements[s.id]!==s || s.siege || s.plague?.quarantine)
    return {ok:false,why:locale().startsWith('en')?'The caravan cannot depart.':'Kervan yola çıkamıyor.'};
  if (leaderId && !canCaptain(g, leader))
    return {ok:false,why:locale().startsWith('en')?'Choose an available captain.':'Boşta bir kervanbaşı seç.'};
  if (playerCaravans(g).length >= maxCaravans(g)) return { ok: false, why: Tt('Hanedan katmanın en çok {p1} kervana yetiyor.', { p1: maxCaravans(g) }) };
  if (g.player.gold < kind.cost) return { ok: false, why: Tt('{p1} altın gerek.', { p1: kind.cost }) };
  g.player.gold -= kind.cost;
  const name = leader ? Tt('{p1} Kervanı', { p1: leader.name.split(' ')[0] }) : Tt('{p1} Kervanı (senin)', { p1: s.name });
  const spot = g.findDrySpot(s.x, s.y, 1.5, 8);
  const p = g.makeParty('caravan', spot.x, spot.y, { home: s.id, name });
  p.owner = 'player'; p.clan = g.player.clan; p.caravanKind = kind.id; p.launched = g.day; p.earned = 0;
  if (leader) {
    p.leader = null; p.captain = leader.id; leader.caravan = p.id;
    g.player.companions = g.player.companions.filter(id => id !== leader.id);
    for (const role of Object.keys(g.player.roles || {})) if(g.player.roles[role]===leader.id) g.player.roles[role]=null;
    if (leader.party === g.player.partyId) leader.party = null;
  } else addTroops(p, CARAVAN.master, 1);
  addTroops(p, CARAVAN.guard, kind.guards);
  if (kind.veterans) addTroops(p, CARAVAN.veteran, kind.veterans);
  // initial cargo: cheapest goods here
  let budget = kind.cargo;
  const cheap = GOOD_IDS.map(gid => [gid, sim.price(s, gid) / GOODS[gid].basePrice]).sort((a, b) => a[1] - b[1]).slice(0, 4);
  for (const [i,[gid]] of cheap.entries()) {
    const pr = Math.max(1, sim.price(s, gid));
    const n = Math.min(Math.floor((s.market[gid] || 0) * 0.4), Math.floor(budget/pr),
      Math.max(1, Math.floor(budget / (cheap.length-i) / pr)), 30);
    for (let j=0; j<n; j++) {
      const price = j ? Math.max(1, sim.price(s, gid)) : pr;
      if (price > budget) break;
      s.market[gid]--;
      p.cargo[gid] = (p.cargo[gid] || 0) + 1;
      budget -= price;
    }
  }
  sim.thinkCaravan(p);
  return { ok: true, party: p };
}

export function disbandCaravan(g, p) {
  if (!p || p.kind!=='caravan' || p.owner!=='player' || g.parties[p.id]!==p || p.route?.loaded) return 0;
  const back = Math.round((CARAVAN_KINDS.find(k => k.id === p.caravanKind)?.cost || 4000) * 0.3);
  g.player.gold += back;
  const cap = p.captain && g.heroes[p.captain];
  if (cap?.caravan===p.id) {
    cap.caravan = null;
    if (cap.alive && !cap.isPlayer && !cap.prisonerOf && !cap.governorOf && !cap.mission) {
      if (!g.player.companions.includes(cap.id)) g.player.companions.push(cap.id);
      cap.party = g.player.partyId;
    }
  }
  p.disbanding = true; g.removeParty(p);
  return back;
}

// Unload commission stock at the current bid for each unit. Automatic routes
// and the hand-over to a paid order must use the same gross valuation.
export function depositCargo(sim, s, cargo) {
  let value = 0;
  for (const [gid, n] of Object.entries(cargo)) {
    if (s.market[gid] == null) sim.price(s, gid);
    for (let i=0; i<n; i++) {
      s.market[gid] = (s.market[gid] || 0) + 1;
      value += sim.price(s, gid);
    }
  }
  return value;
}

// Captain's trade skill sharpens every deal.
export function caravanProfitMul(g, p) {
  const trade = caravanCaptain(g, p)?.skills?.trade || 0;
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
