import { present } from './presence.js';
import { t as Tt } from '../i18n/index.js';
import { t as T, locale } from '../i18n/index.js';
// Everything the player can do: creation, money, trade, recruiting, troops, skills, clan progress.
import { catchSickness, healMul, SICK_DAYS } from './plague.js';
import { holdings, holdingsIncome, holdingsDaily, HOLDINGS } from './homestead.js';
import { guildRate } from './guild.js';
import { hasPact } from './pacts.js';
import { veteranMorale } from './veterans.js';
import { relicMorale, succession } from './annals.js';
import { attirePriceMul } from './attire.js';
import { marketDayMul } from './faith.js';
import { isPitched, CAMP_HEAL, CAMP_MORALE } from './camp.js';
import { hasDog, DOG_MORALE } from './hunt.js';
import { disband as disperseArmy } from './army.js';
import { taxIncome } from './fief.js';
import { RNG, hash, clamp, dist } from '../core/rng.js';
import { TROOPS, troopTree, recruitsFor } from '../data/troops.js';
import { ITEMS, shopStock, horseStock } from '../data/items.js';
import { GOODS, GOOD_IDS, FOOD_IDS } from '../data/goods.js';
import { SKILL_INDEX, SKILL_IDS, SKILL_TO_CHAR_XP, MAX_SKILL, attributePointsAt, xpForLevel, levelForXp, learningLimit, learningRate, characterLevelXp, characterLevelFromXp, sumPerkEffects } from '../data/skills.js';
import { WANDERERS, fill } from '../data/flavor.js';
import { makeGenes } from '../gfx/portrait.js';
import { makeName } from '../data/cultures.js';
import { addTroops, removeTroops, troopCount, healthyCount, partyPower, clanName } from './game.js';
import { recruitCost } from './sim.js';
import { foodFactor } from './realism.js';
import { difficultyOf } from './difficulty.js';
import { cheerRows } from './tavern.js';
import { crimeDaily } from './livelihood.js';
import { enlistedDaily, rankOf } from './enlist.js';
import { liesDaily, missionsDaily, SECRETS, DOUBT_DAYS, LIES } from './intrigue.js';
import { honorSlot, honorWageFactor, femaleNotableSlot, femaleCompanionMorale, honorOf } from './standing.js';

export const TIER_RENOWN = [0, 60, 180, 450, 1100, 2600, 6000];
export const SLOTS = ['w0', 'w1', 'w2', 'w3', 'head', 'body', 'hands', 'legs', 'cape', 'horse', 'harness'];
export const SLOT_NAMES = { w0: 'Silah I', w1: 'Silah II', w2: 'Silah III', w3: 'Silah IV', head: 'Baş', body: 'Gövde', hands: 'Eller', legs: 'Bacaklar', cape: 'Omuz', horse: 'At', harness: 'Koşum' };
const WEAPON_TYPES = ['1h', '2h', 'polearm', 'bow', 'xbow', 'throw', 'ammo', 'shield'];
export function slotAccepts(slot, item) {
  if (!item) return false;
  if (slot.startsWith('w')) return WEAPON_TYPES.includes(item.type);
  return item.type === slot;
}

export function createPlayer(g, o) {
  const rng = new RNG(hash(g.seed, 77));
  const clanId = g.uid('c');
  const clan = { id: clanId, name: o.clanName || clanName(rng, o.culture), culture: o.culture, kingdom: null, banner: o.banner, color: o.bannerColor || '#7a1f1f',
    tier: 0, renown: 0, influence: 0, gold: 0, members: [], leader: null, fiefs: [], isPlayer: true };
  g.clans[clanId] = clan;
  const h = g.makeHero(rng, { culture: o.culture, female: o.female, age: o.age || 22, clan: clanId, isLord: true });
  h.name = o.name; h.genes = o.genes; h.isPlayer = true; h.traits = { honor: 0, mercy: 0, valor: 0, generosity: 0, calculating: 0 };
  h.skills = Object.fromEntries(SKILL_IDS.map(s => [s, 5]));
  h.skillXp = Object.fromEntries(SKILL_IDS.map(s => [s, xpForLevel(5)]));
  h.focus = Object.fromEntries(SKILL_IDS.map(s => [s, 0]));
  h.attrs = { might: 2, aim: 2, grit: 2, cunning: 2, heart: 2, mind: 2 };
  h.xp = 0; h.level = 1; h.unspentAttr = 0; h.unspentFocus = 0; h.perks = []; h.power = 50; h.hp = 100;
  for (const b of o.background || []) {
    for (const [a, v] of Object.entries(b.attrs || {})) h.attrs[a] = (h.attrs[a] || 0) + v;
    for (const [s, v] of Object.entries(b.skills || {})) { h.skills[s] = (h.skills[s] || 0) + v; h.focus[s] = Math.min(5, (h.focus[s] || 0) + 1); }
  }
  for (const s of SKILL_IDS) h.skillXp[s] = xpForLevel(h.skills[s]);
  h.equip = {};
  clan.leader = h.id; clan.members.push(h.id);
  makePlayerFamily(g, h, clan, rng.fork('family'), (o.background || []).map(b => b.id));
  const p = g.makeParty('player', o.x, o.y, { leader: h.id, clan: clanId });
  p.morale = 65; h.party = p.id;
  g.player = {
    heroId: h.id, partyId: p.id, clan: clanId, gold: o.gold ?? 1000, inventory: { goods: { ...(o.startGoods || { grain: 8, meat: 3, horses: 1 }) }, items: [] },
    companions: [], prisonerHeroes: [], hostileTo: [], quests: [], doneQuests: 0, safeUntil: 0, waiting: false,
    priceMemory: {}, known: {}, roles: { quartermaster: null, scout: null, surgeon: null, engineer: null },
    mercenaryOf: null, stats: { battles: 0, won: 0, killed: 0, days: 0, traded: 0 }, foodSave: 0,
    shops: {}, wanderers: {}, ledger: [], startDay: g.day, workshops: [], caravans: [],
  };
  // starting kit
  const kit = o.kit || [];
  for (const id of kit) if (ITEMS[id]) { const slot = SLOTS.find(s => !h.equip[s] && slotAccepts(s, ITEMS[id])); if (slot) h.equip[slot] = id; }
  const tree = troopTree(o.culture);
  addTroops(p, tree.root, o.startTroops ?? 6);
  return h;
}

export const HERB_HEAL = 1.25;
export const playerHero = g => g.heroes[g.player.heroId];
export const playerParty = g => g.parties[g.player.partyId];
export const playerClan = g => g.clans[g.player.clan];

export function roleHolder(g, role) {
  const pl = g?.player;
  const h = pl?.heroId ? g.heroes?.[pl.heroId] : null;
  const cid = pl?.roles?.[role];
  if (cid && (pl.companions || []).includes(cid)) {
    const c = g.heroes?.[cid];
    if (present(g,c) && (c.hp ?? 100) >= 20) return c;
  }
  return h;
}
export function roleSkill(g, role, skill) {
  return roleHolder(g, role)?.skills?.[skill] || 0;
}

// ---------------- skills -----------------
export function heroExperience(h) {
  const base = h.companionOf && !h.isPlayer && !h.practiceBase ? characterLevelXp(h.level || 1) : 0;
  return base + (h.xp || 0);
}
export function giveSkillXp(g, skill, amount, heroId = g.player.heroId) {
  const h = g.heroes[heroId]; if (!h?.skills || h.alive === false || !(amount > 0) || !Number.isFinite(amount)) return;
  const sk = SKILL_INDEX[skill]; if (!sk) return;
  const companion = !h.isPlayer && h.companionOf && g.player.companions.includes(h.id);
  // A spouse can join from the world roster without the training fields
  // carried by a tavern recruit. Preserve their existing skills on first use.
  if (companion || h.isPlayer) {
    h.skillXp ||= Object.fromEntries(SKILL_IDS.map(id => [id,xpForLevel(h.skills[id] || 0)]));
    h.focus ||= {};
  }
  if (!h.skillXp) return;
  const old = h.skills[skill] || 0;
  const attr = h.attrs?.[sk.attr] || 1, focus = h.focus?.[skill] || 0;
  const rate = learningRate(attr, focus, old);
  if (companion && !h.practiceBase) {
    // Older recruits began at level eight with zero character XP. Retain any
    // XP earned since recruitment and migrate only once, not on each level.
    h.xp = heroExperience(h);
    h.practiceBase = true;
  }
  h.skillXp[skill] = Math.min(xpForLevel(MAX_SKILL), Math.max(h.skillXp[skill] || 0, xpForLevel(old)) + amount * rate);
  const nl = levelForXp(h.skillXp[skill]);
  if (nl <= old) return;
  h.skills[skill] = nl;
  h.xp = (h.xp || 0) + (nl - old) * SKILL_TO_CHAR_XP;
  if (companion || h.isPlayer) {
    if (h.isPlayer && Math.floor(nl / 25) > Math.floor(old / 25)) g.notify(Tt('{p1} becerin {p2} oldu. Yeni bir yetenek seçebilirsin.', { p1: sk.name, p2: nl }), 'good', { type: 'character' });
    const lv = characterLevelFromXp(h.xp), prev = h.level || 1;
    if (lv > prev) {
      h.unspentFocus = (h.unspentFocus || 0) + lv - prev;
      h.unspentAttr = (h.unspentAttr || 0) + attributePointsAt(lv) - attributePointsAt(prev);
      h.level = lv;
      if (companion) g.notify(Tt('{p1} seviye atladı. Yeni seviyesi {p2}.', {p1:h.name, p2:lv}), 'good', {type:'hero',id:h.id});
      else g.notify(Tt('Seviye atladın: {p1}. Odak puanı kazandın.', { p1: lv }), 'good', { type: 'character' }, true);
    }
    recomputePower(g,h);
  }
}
export function perkEffects(g, heroId = g?.player?.heroId) {
  const h = heroId ? g?.heroes?.[heroId] : null;
  return h?.perks?.length ? sumPerkEffects(h.perks) : {};
}

// Count only participating companions. Capture the roster before wounds
// are applied. A huge allied army cannot multiply this indefinitely.
export function battlePractice(g, effort, includePlayer = false) {
  if (!(effort > 0)) return;
  const line = new Set(g.player.companions);
  if (includePlayer) line.add(g.player.heroId);
  for (const id of line) {
    const h = g.heroes[id];
    if (!present(g,h) || h.hp <= 20 || !h.skills) continue;
    const skills = ['oneHanded','twoHanded','polearm','bow','crossbow','throwing'];
    const practiced = skills.reduce((a,b)=>(h.skills[b]||0)>(h.skills[a]||0)?b:a);
    const amount = Math.min(120,effort * .55);
    giveSkillXp(g, practiced, amount, id);
    giveSkillXp(g, h.equip?.horse?'riding':'athletics', amount*.45, id);
    giveSkillXp(g, 'tactics', amount*.25, id);
  }
}

// ---------------- economy -----------------
export function marketPrice(g, sim, s, gid, buying) {
  // A sale is priced on the shelf as it stands once your unit is on it. Otherwise emptying a thin
  // market and selling straight back to it would pay.
  const price = buy => {
    const base = sim.price(buy ? s : { ...s, market: { ...s.market, [gid]: (s.market?.[gid] || 0) + 1 } }, gid);
    const trade = playerHero(g)?.skills.trade || 0;
    const tp = clamp(perkEffects(g).tradePrice || 0, 0, 0.35);
    const discount = g.player?.pacts?.length && hasPact(g,g.kingdomOfSettlement(s)?.id,'trade');
    const spread = 0.1 * (1 - Math.min(0.6, trade / 450)) * (discount ? 0.5 : 1) * guildRate(g,s);
    const mul = buy ? (1 + spread) * (1 - tp) : (1 - spread) * (1 + tp);
    return Math.max(1, Math.round(base * mul * attirePriceMul(g, playerHero(g), buy) * marketDayMul(g, s, buy)));
  };
  if (buying) return price(true);
  // Skill and perks narrow the merchant's margin but never turn it over: he always buys back below
  // what he sells for here, or buying and selling at one stall would print money.
  return Math.max(1, Math.min(price(false), Math.floor(price(true) * HOUSE_MARGIN)));
}
const HOUSE_MARGIN = 0.92;
export function buyGood(g, sim, s, gid, n) {
  const had = g.player.inventory.goods[gid] || 0;
  let spent = 0, got = 0;
  for (let i = 0; i < n; i++) {
    if ((s.market[gid] || 0) < 1) break;
    const pr = marketPrice(g, sim, s, gid, true); if (g.player.gold < pr) break;
    g.player.gold -= pr; spent += pr; s.market[gid] -= 1; got++;
    g.player.inventory.goods[gid] = (g.player.inventory.goods[gid] || 0) + 1;
  }
  if (got) {
    const prev = g.player.buyLog?.[gid];
    const oldPrice = prev && had > 0 ? prev.price : (spent / got);
    const avgPrice = (oldPrice * had + spent) / (had + got);
    (g.player.buyLog ||= {})[gid] = { price: avgPrice, town: s.id, day: g.day };
    giveSkillXp(g, 'trade', spent * 0.02);
  }
  return { got, spent };
}
export function sellGood(g, sim, s, gid, n) {
  let earned = 0, sold = 0;
  for (let i = 0; i < n; i++) {
    if ((g.player.inventory.goods[gid] || 0) < 1) break;
    const pr = marketPrice(g, sim, s, gid, false);
    g.player.gold += pr; earned += pr; s.market[gid] = (s.market[gid] || 0) + 1; sold++;
    if (!--g.player.inventory.goods[gid]) delete g.player.inventory.goods[gid];
  }
  if (sold) {
    const bl = g.player.buyLog?.[gid];
    const profit = bl ? earned - bl.price * sold : earned * 0.3;
    if (profit > 0) giveSkillXp(g, 'trade', profit * 0.5);
    if (!g.player.inventory.goods[gid] && g.player.buyLog) delete g.player.buyLog[gid];
    g.player.stats.traded += earned;
  }
  return { sold, earned };
}
export function rememberPrices(g, sim, s) {
  if (!s.market) return;
  const pr = {}; for (const gid of GOOD_IDS) pr[gid] = sim.price(s, gid);
  g.player.priceMemory[s.id] = { day: g.day, prices: pr, name: s.name };
}
export { cargoWeight, carryCapacity } from './load.js';
export function shopFor(g, s) {
  const week = Math.floor(g.day / 7);
  const cached = g.player.shops[s.id];
  if (cached && cached.week === week) return cached;
  const stock = shopStock(hash(s.seed, week), s.culture, s.prosperity || 3000, {}).map(id => ({ id, count: 1 + (hash(s.seed, week, id.length) % 3) }));
  const horses = horseStock ? horseStock(hash(s.seed, week, 9), s.culture, s.prosperity || 3000) : [];
  for (const id of horses || []) if (ITEMS[id]) stock.push({ id, count: 1 });
  return (g.player.shops[s.id] = { week, stock });
}
export function itemPrice(g, s, id, buying) {
  const it = ITEMS[id]; if (!it) return 0;
  const trade = playerHero(g)?.skills.trade || 0;
  const tp = clamp(perkEffects(g).tradePrice || 0, 0, 0.35);
  const pros = clamp((s.prosperity || 3000) / 5000, 0.6, 1.5);
  const kb = (1.1 + 0.1 * pros) * (1 - Math.min(0.15, trade / 1500)) * (1 - tp);
  const buy = Math.max(1, Math.round(it.price * kb));
  if (buying) return buy;
  const sell = Math.max(1, Math.round(it.price * (0.55 + Math.min(0.15, trade / 1500)) * (1 + tp)));
  return Math.max(1, Math.min(sell, Math.floor(buy * HOUSE_MARGIN))); // same rule as the market stalls
}
export function addItem(g, id, n = 1) { const inv = g.player.inventory.items; const e = inv.find(x => x.id === id); if (e) e.count += n; else inv.push({ id, count: n }); }
export function removeItem(g, id, n = 1) { const inv = g.player.inventory.items; const e = inv.find(x => x.id === id); if (!e || !Number.isSafeInteger(n) || n < 1 || e.count < n) return false; e.count -= n; if (e.count <= 0) inv.splice(inv.indexOf(e), 1); return true; }
export function buyItem(g, s, id) {
  const shop = shopFor(g, s); const e = shop.stock.find(x => x.id === id); if (!e || e.count < 1) return false;
  const pr = itemPrice(g, s, id, true); if (g.player.gold < pr) return false;
  g.player.gold -= pr; e.count--; addItem(g, id); giveSkillXp(g, 'trade', pr * 0.01); return true;
}
export function sellItem(g, s, id) {
  if (!removeItem(g, id)) return false;
  const pr = itemPrice(g, s, id, false); g.player.gold += pr;
  const shop = shopFor(g, s); const e = shop.stock.find(x => x.id === id); if (e) e.count++; else shop.stock.push({ id, count: 1 });
  return true;
}
export function equipItem(g, heroId, slot, id) {
  const h = g.heroes[heroId]; const it = ITEMS[id]; if (!h || !slotAccepts(slot, it)) return false;
  if (!removeItem(g, id)) return false;
  if (h.equip[slot]) addItem(g, h.equip[slot]);
  h.equip[slot] = id; recomputePower(g, h); return true;
}
export function unequip(g, heroId, slot) {
  const h = g.heroes[heroId]; if (!h?.equip?.[slot]) return false;
  addItem(g, h.equip[slot]); delete h.equip[slot]; recomputePower(g, h); return true;
}
export function heroArmor(h) {
  let a = 0; for (const s of ['head', 'body', 'hands', 'legs', 'cape']) a += ITEMS[h.equip?.[s]]?.stats?.armor || 0;
  if (h.equip?.horse && h.equip?.harness) a += ITEMS[h.equip.harness]?.stats?.armor || 0;
  return a;
}
export function recomputePower(g, h) {
  let atk = 0; for (const s of ['w0', 'w1', 'w2', 'w3']) { const it = ITEMS[h.equip?.[s]]; if (it?.stats) atk = Math.max(atk, it.stats.dmg || it.stats.swing || it.stats.thrust || 0); }
  const sk = Math.max(h.skills.oneHanded || 0, h.skills.twoHanded || 0, h.skills.polearm || 0, h.skills.bow || 0, h.skills.crossbow || 0, h.skills.throwing || 0) || 0;
  h.power = Math.round(30 + sk * 0.45 + atk * 1.2 + heroArmor(h) * 0.6 + (h.equip?.horse ? 25 : 0) + h.level * 2);
}

// ---------------- recruiting -----------------
export function openSlots(g, notable) {
  const rel = notable.relation || 0;
  const s = g.settlements[notable.settlement];
  const sameRealm = g.playerKingdomId() && s && g.kingdomOfSettlement(s)?.id === g.playerKingdomId() ? 1 : 0;
  const lead = Math.floor((playerHero(g)?.skills.leadership || 0) / 75);
  return clamp(1 + Math.floor(rel / 20) + sameRealm + lead + (notable.power > 200 ? 1 : 0) + (g.player.mercenaryOf ? 1 : 0) + honorSlot(g) + femaleNotableSlot(g, notable), 0, 6);
}
export function playerRecruitCost(g, id) {
  const lv = playerHero(g)?.skills.leadership || 0;
  const ef = perkEffects(g);
  const perkMul = Math.max(0.5, 1 + (ef.recruitCost || 0));
  return Math.max(5, Math.round(recruitCost(id) * (1 - Math.min(0.25, lv / 800)) * perkMul));
}
export function partyLimit(g, sim) {
  const p = playerParty(g), h = playerHero(g), c = playerClan(g);
  const qm = roleHolder(g, 'quartermaster') || h;
  const qmStew = qm?.skills?.steward || 0;
  const ef = perkEffects(g);
  const rows = [['Taban', 20], [Tt('Hanedan katmanı {p1}', { p1: c.tier }), 15 * c.tier], ['Liderlik', Math.floor((h.skills.leadership || 0) * 0.25)], [qm && qm !== h ? Tt('Kâhya ({p1})', { p1: qm.name }) : 'Kâhyalık', Math.floor(qmStew * 0.1 * 2.5)]];
  if (ef.partySize) rows.push(['Yetenekler', Math.round(ef.partySize)]);
  if (c.kingdom && g.kingdoms[c.kingdom]?.ruler === c.id) rows.push(['Hükümdar', 60]);
  if (c.kingdom && !g.player.mercenaryOf) rows.push(['Vasallık', 10]);
  return { total: rows.reduce((a, r) => a + r[1], 0), rows };
}
export function recruit(g, notable, i) {
  const id = notable.slots[i]; if (!id) return false;
  if (i >= openSlots(g, notable)) return false;
  const cost = playerRecruitCost(g, id); if (g.player.gold < cost) return false;
  g.player.gold -= cost; addTroops(playerParty(g), id, 1); notable.slots[i] = null;
  giveSkillXp(g, 'leadership', 6);
  return true;
}
export function upgradeTroops(g, fromId, toId, n) {
  const p = playerParty(g); const st = p.troops.find(t => t.id === fromId); const tr = TROOPS[fromId];
  if (!st || !tr || !tr.upgrades.includes(toId)) return 0;
  const ready = Math.min(n, st.count - st.wounded, Math.floor(st.xp / tr.xpToUpgrade));
  const ef = perkEffects(g);
  const cost = Math.max(1, Math.round((tr.upgradeCost || 10) * Math.max(0.5, 1 + (ef.upgradeCost || 0))));
  let k = 0;
  for (; k < ready; k++) { if (g.player.gold < cost) break; g.player.gold -= cost; }
  if (!k) return 0;
  removeTroops(p, fromId, k); st.xp = Math.max(0, st.xp - k * tr.xpToUpgrade);
  const keep = p.troops.find(t => t.id === fromId); if (keep) keep.xp = st.xp;
  addTroops(p, toId, k); giveSkillXp(g, 'leadership', k * 4);
  return k;
}
export function upgradeable(p, st) {
  const tr = TROOPS[st.id]; if (!tr?.upgrades?.length) return 0;
  return Math.min(st.count - st.wounded, Math.floor(st.xp / tr.xpToUpgrade));
}
export function dismiss(g, id, n, prisoner = false) {
  const p = playerParty(g);
  if (!Number.isSafeInteger(n) || n < 1) return;
  if (prisoner) { const st = p.prisoners.find(t => t.id === id); if (!st) return; st.count -= n; if (st.count <= 0) p.prisoners.splice(p.prisoners.indexOf(st), 1); }
  else removeTroops(p, id, n);
}
export function ransomValue(id) { const t = TROOPS[id]; return t ? Math.round(12 * Math.pow(t.tier, 1.7)) : 10; }
export function sellPrisoners(g) {
  const p = playerParty(g); let total = 0, n = 0;
  const ef = perkEffects(g);
  const mul = 1 + Math.max(0, ef.ransom || 0);
  for (const st of p.prisoners) { total += ransomValue(st.id) * st.count; n += st.count; }
  total = Math.round(total * mul);
  p.prisoners = []; g.player.gold += total; giveSkillXp(g, 'roguery', total * 0.05);
  return { total, n };
}

// ---------------- wanderers (companions in taverns) -----------------
export function wanderersIn(g, s) {
  if (s.kind !== 'town') return [];
  const period = Math.floor(g.day / 21);
  const key = s.id + ':' + period;
  if (g.player.wanderers[key]) return g.player.wanderers[key].map(id => g.heroes[id]).filter(h => h && !h.companionOf && h.alive);
  const rng = new RNG(hash(s.seed, period, 31));
  const out = [];
  if (rng.chance(0.55)) {
    const pool = WANDERERS.filter(w => !w.cultures || w.cultures.includes(s.culture) || rng.chance(0.25));
    const w = rng.pick(pool.length ? pool : WANDERERS);
    const female = w.female ?? rng.chance(0.35);
    const culture = w.cultures?.includes(s.culture) ? s.culture : (w.cultures?.[0] || s.culture);
    const h = g.makeHero(rng.fork('w'), { culture, female, age: rng.int(22, 44), clan: null, isLord: false });
    h.wanderer = w.id; h.title = w.title;
    for (const [k, v] of Object.entries(w.skills || {})) h.skills[k] = v + rng.int(-10, 15);
    h.skillXp = Object.fromEntries(SKILL_IDS.map(k => [k, xpForLevel(h.skills[k])]));
    h.focus = Object.fromEntries(SKILL_IDS.map(k => [k, (w.skills || {})[k] ? 3 : 0]));
    h.attrs = { might: 3, aim: 3, grit: 3, cunning: 3, heart: 3, mind: 3 };
    h.equip = {}; h.level = 8; h.xp = characterLevelXp(8); h.practiceBase = true; h.perks = [];
    h.story = fill(w.text, { name: h.name, hometown: makeName(rng, culture, false) + (culture === 'steppe' ? 'kent' : 'burg') });
    h.hireLine = w.hire; h.hireCost = 300 + Object.values(w.skills || {}).reduce((a, b) => a + b, 0) * 4;
    h.location = s.id;
    recomputePower(g, h);
    out.push(h);
  }
  g.player.wanderers[key] = out.map(h => h.id);
  return out;
}
export function hireCompanion(g, h) {
  if (!h?.alive || !h.wanderer || h.companionOf || h.isPlayer || h.prisonerOf || h.mission ||
      h.governorOf || h.caravan || g.player.companions.includes(h.id) ||
      !Number.isFinite(h.hireCost) || g.player.gold < h.hireCost) return false;
  h.location = null;
  g.player.gold -= h.hireCost; h.companionOf = g.player.clan; h.clan = g.player.clan; h.isLord = true;
  g.player.companions.push(h.id); if (!playerClan(g).members.includes(h.id)) playerClan(g).members.push(h.id); h.relation = 10; h.party = g.player.partyId;
  return true;
}

// ---------------- clan progression -----------------
export function addRenown(g, n, why) {
  const c = playerClan(g);
  const ef = perkEffects(g);
  const gain = n > 0 && ef.renown ? Math.max(1, Math.round(n * (1 + ef.renown))) : n;
  c.renown += gain;
  while (c.tier < 6 && c.renown >= TIER_RENOWN[c.tier + 1]) {
    c.tier++;
    g.notify(Tt('Hanedanın {p1}. katmana yükseldi! Bölük sınırın arttı, yeni kapılar açılıyor.', { p1: c.tier }), 'good', { type: 'clan' }, true);
    g.chronicle(Tt('{p1} hanedanı ün kazanarak {p2}. katmana yükseldi.', { p1: c.name, p2: c.tier }));
  }
}
export function changeRelation(g, heroOrNotable, d) {
  const ef = perkEffects(g);
  const delta = d > 0 && ef.relationGain ? Math.max(1, Math.round(d * (1 + ef.relationGain))) : d;
  heroOrNotable.relation = clamp((heroOrNotable.relation || 0) + delta, -100, 100);
}
export function addTrait(g, trait, d, why) {
  const h = playerHero(g);
  h.traitXp ||= {};
  h.traitXp[trait] = (h.traitXp[trait] || 0) + d;
  const lvl = clamp(Math.trunc(h.traitXp[trait] / 40), -2, 2);
  if (lvl !== h.traits[trait]) {
    h.traits[trait] = lvl;
    const N = { honor: ['Hilekâr', 'Sözüne Sadık'], mercy: ['Acımasız', 'Merhametli'], valor: ['Temkinli', 'Yiğit'], generosity: ['Cimri', 'Cömert'], calculating: ['Fevri', 'Hesapçı'] }[trait];
    g.notify(lvl === 0 ? Tt('Halk artık seni {p1} ya da {p2} biri olarak anmıyor.', { p1: N[1].toLowerCase(), p2: N[0].toLowerCase() }) : Tt('Adın yayılıyor: {p1}.', { p1: lvl > 0 ? N[1] : N[0] }), 'info', { type: 'character' });
  }
}

// ---------------- daily -----------------
export function wageBreakdown(g) {
  const p = playerParty(g);
  const ef = perkEffects(g);
  const rows = [];
  let troops = 0; for (const t of p.troops) troops += t.count * (TROOPS[t.id]?.wage || 1);
  const steward = roleSkill(g, 'quartermaster', 'steward');
  const disc = Math.round(troops * Math.min(0.25, steward / 1000));
  rows.push(['Askerler', -troops]);
  if (disc) rows.push(['Kâhya indirimi', disc]);
  if (ef.wage) { const pDisc = -Math.round(troops * clamp(ef.wage, -0.5, 0.5)); if (pDisc) rows.push(['Yetenekler', pDisc]); }
  const dw = difficultyOf(g).wages; if (dw !== 1) rows.push([dw < 1 ? 'Destan yolu: hafif ücret' : 'Demir yolu: pahalı asker', -Math.round(troops * (dw - 1))]);
  let comp = 0; for (const id of g.player.companions) { const h = g.heroes[id]; if (h?.alive) comp += 5 + Math.round((h.level || 1) * 1.5); }
  const hf = honorWageFactor(g); if (hf !== 1) rows.push([hf > 1 ? 'Adın: sözünde durmaz' : 'Adın: sözünün eri', -Math.round(troops * (hf - 1))]);
  if (comp) rows.push(['Yoldaşlar', -comp]);
  let gar = 0; for (const sid of playerClan(g).fiefs) { const s = g.settlements[sid]; if (s?.garrison) for (const t of s.garrison) gar += t.count * (TROOPS[t.id]?.wage || 1) * 0.5; }
  if (gar) rows.push(['Garnizonlar', -Math.round(gar * Math.max(0.5, 1 + (ef.garrisonWage || 0)))]);
  return rows;
}
export function incomeBreakdown(g, sim, settledHoldings) {
  const rows = [];
  let tax = 0; for (const sid of playerClan(g).fiefs) { const s = g.settlements[sid]; if (!s) continue; if (s.kind === 'town' || s.kind === 'castle') tax += taxIncome(g, s).total; else tax += s.hearth * 0.05; }
  if (tax) rows.push(['Vergiler', Math.round(tax)]);
  let ws = 0, wn = 0; for (const s of Object.values(g.settlements)) if (s.kind === 'town') for (const w of s.workshops || []) if (w.owner === 'player') { ws += w.lastProfit || 0; wn++; }
  if (wn) rows.push([Tt('Atölyeler ({p1})', { p1: wn }), Math.round(ws), true]);
  const cv = Object.values(g.parties).filter(p => p.kind === 'caravan' && p.owner === 'player').length;
  if (cv || g.player.cvLog?.length) { let s7 = 0; for (const e of g.player.cvLog || []) if (e.day > g.day - 7) s7 += e.n; rows.push([Tt('Kervanlar ({p1}, haftalık ort.)', { p1: cv }), Math.round(s7 / 7), true]); }
  if (holdings(g).length) rows.push([Tt('Çiftlik, kovan, değirmen ({p1})', { p1: holdings(g).length }), settledHoldings ?? holdingsIncome(g)]);
  if (g.player.mercenaryOf && (!g.player.mercUntil || g.day <= g.player.mercUntil)) rows.push(['Paralı askerlik', g.player.mercWage || Math.round(playerClan(g).renown * 0.06 + troopCount(playerParty(g)) * 0.8)]);
  // Paid by enlistedDaily at the rank held before that day's promotion.
  if (g.player.enlisted) rows.push([locale().startsWith('en') ? 'Service pay' : 'Er ücreti', rankOf(g).wage, true]);
  return rows;
}
export function moraleBreakdown(g, sim) {
  const p = playerParty(g), inv = g.player.inventory.goods;
  const ef = perkEffects(g);
  const rows = [['Taban', 50]];
  const kinds = FOOD_IDS.filter(f => (inv[f] || 0) > 0).length;
  if (!g.player.enlisted) {
    rows.push(['Yiyecek çeşidi', kinds ? kinds * 2 - 2 : -10]);
    if (p.starving) rows.push(['Açlık', -30]);
  }
  if (g.player.unpaid) rows.push(['Ödenmeyen ücret', -20]);
  const lim = partyLimit(g, sim).total, n = troopCount(p);
  if (n > lim) rows.push(['Kalabalık', -Math.ceil((n - lim) / 2)]);
  const lead = playerHero(g).skills.leadership || 0; rows.push(['Liderlik', Math.floor(lead / 12)]);
  if (ef.morale) rows.push(['Yetenekler', Math.round(ef.morale)]);
  if (g.player.recentWins) rows.push(['Son zaferler', Math.min(20, g.player.recentWins * 4)]);
  if (g.player.recentLosses) rows.push(['Son yenilgiler', -Math.min(25, g.player.recentLosses * 8)]);
  const val = playerHero(g).traits.valor || 0; if (val) rows.push(['Ünün', val * 3]);
  rows.push(...cheerRows(g));
  if (relicMorale(g)) rows.push([locale().startsWith('en') ? 'Heirloom' : 'Hanedan yadigârı', relicMorale(g)]);
  const fm = femaleCompanionMorale(g); if (fm) rows.push(['Aranızdaki kadınlar', fm]);
  if (isPitched(g)) rows.push(['Ordugâh', CAMP_MORALE]);
  if (hasDog(g)) rows.push([Tt('Köpeğin {p1}', { p1: g.player.dog.name }), DOG_MORALE]);
  const vm = veteranMorale(g); if (vm) rows.push([vm < 0 ? 'Düşen kıdemlinin yası' : 'Adlı kıdemliler', vm]);
  for (const r of rows) r[1] = Math.round(r[1]);
  return { rows, total: clamp(rows.reduce((a, r) => a + r[1], 0), 0, 100) };
}
export function playerDaily(g, sim) {
  crimeDaily(g);
  // Village growth affects the next estimate, never today's settled yield.
  const estate = holdingsDaily(g, new RNG(hash(g.day, 9091)));
  for (const { h, v } of estate.burnt) g.notify(Tt('{p1} yağmalandı; oradaki {p2} yandı. Köye uğrayıp onartabilirsin.', { p1: v.name, p2: HOLDINGS[h.kind].name.toLowerCase() }), 'war', { type: 'settlement', id: v.id });
  for (const e of liesDaily(g)) {
    if (e.type === 'doubt') g.notify(Tt('{p1} anlattıklarını sorgulamaya başladı. {p2} gün içinde yüzüne çıkıp bir cevap vermezsen yalanın ortaya çıkacak.', { p1: e.lord.name, p2: DOUBT_DAYS }), 'war', { type: 'hero', id: e.lord.id });
    else { g.notify(Tt('{p1} yalanını ortaya çıkardı. Adın lekelendi (ün {p2}).', { p1: e.lord.name, p2: e.renown }), 'war', { type: 'hero', id: e.lord.id }, true); addTrait(g, 'honor', -4); g.chronicle(Tt('{p1} hakkındaki bir yalan, {p2} sarayında ortaya çıktı.', { p1: playerHero(g).name, p2: e.lord.name })); }
  }
  for (const m of missionsDaily(g)) {
    if (m.none) g.notify(Tt('{p1} geri döndü: gönderdiğin bey artık hayatta değil.', { p1: m.c.name }), 'info');
    else if (m.caught) g.notify(Tt('{p1} {p2} sarayında yakayı ele verdi; yaralı ve eli boş döndü. Bey bunu sana yazdı.', { p1: m.c.name, p2: m.lord.name }), 'war', { type: 'hero', id: m.lord.id });
    else g.notify(Tt('{p1} döndü ve bir sır getirdi: {p2}\'in {p3}. Bunu beyle konuşurken kullanabilir ya da hükümdarına anlatabilirsin.', { p1: m.c.name, p2: m.lord.name, p3: SECRETS[m.kind].name }), 'good', { type: 'hero', id: m.lord.id });
  }
  const pl = g.player, p = playerParty(g), h = playerHero(g);
  if (!p || !h) return;
  const ef = perkEffects(g);
  // The last day of a mercenary contract is still a day's work. Settle
  // before ending the contract, just like the last day at a service rank.
  const goldBefore = pl.gold;
  const promotion = enlistedDaily(g);
  const servicePay = pl.gold - goldBefore;
  if (promotion?.promoted) g.notify(Tt('Rütben yükseldi: {p1}. Ücretin arttı.', { p1: promotion.promoted }), 'good', null, true);
  const income = incomeBreakdown(g, sim, estate.income).filter(r => !r[2]).reduce((a, r) => a + r[1], 0); // flagged rows are paid separately
  if (pl.mercenaryOf && pl.mercUntil && g.day >= pl.mercUntil) {
    const c = playerClan(g), mk = g.kingdoms[pl.mercenaryOf];
    if (mk) mk.clans = mk.clans.filter(x => x !== c.id);
    c.kingdom = null; c.mercenary = false; p.kingdom = null;
    pl.mercenaryOf = null; pl.mercUntil = null; pl.mercWage = null;
    g.notify(Tt('{p1} ile paralı askerlik sözleşmen sona erdi. Sancağın yeniden serbest.', { p1: mk?.name || 'Diyar' }), 'info', { type: 'clan' }, true);
    g.emit('owner', {});
  }
  pl.stats.days++;
  const wages = -wageBreakdown(g).reduce((a, r) => a + r[1], 0);
  pl.gold += income;
  const goldAfterIncome = pl.gold;
  if (pl.gold >= wages) { pl.gold -= wages; pl.unpaid = false; }
  else { pl.unpaid = true; pl.gold = 0; g.notify('Askerlerine ücret ödeyemedin. Huzursuzlanıyorlar.', 'war'); }
  // Everything else that moved the purse since yesterday (trade, loot, workshops, caravans, quests,
  // purchases) goes into the ledger too, so the bars always add up to the change in the gold line.
  const prev = pl.ledger.length ? pl.ledger[pl.ledger.length - 1].gold : goldBefore;
  const other = Math.round(goldBefore - prev), paid = Math.round(goldAfterIncome - pl.gold);
  const fixedIn = Math.round(income + servicePay);
  pl.ledger.push({ day: g.day, income: fixedIn + Math.max(0, other), wages: paid + Math.max(0, -other), gold: pl.gold, fixedIn, other, wagesDue: wages }); if (pl.ledger.length > 60) pl.ledger.shift();
  // morale toward target
  const mt = moraleBreakdown(g, sim).total;
  p.morale += Math.sign(mt - p.morale) * Math.min(Math.abs(mt - p.morale), 6);
  pl.recentWins = Math.max(0, (pl.recentWins || 0) - 0.15); pl.recentLosses = Math.max(0, (pl.recentLosses || 0) - 0.15);
  if (p.morale < 20 && troopCount(p) > 5) {
    const n = Math.ceil(troopCount(p) * 0.04); for (let i = 0; i < n; i++) { const t = p.troops[g.simRng.int(0, p.troops.length - 1)]; if (t) removeTroops(p, t.id, 1); }
    g.notify(Tt('Moral çöktü: {p1} asker gece karanlığında firar etti.', { p1: n }), 'war');
  }
  // healing (surgeon = player or role)
  const surgeon = roleHolder(g, 'surgeon') || h;
  const med = surgeon.skills.medicine || 0;
  const healPerk = 1 + Math.max(0, ef.healRate || 0);
  let healed = 0;
  const sick = catchSickness(g, p, med, new RNG(hash(g.day, 4711)));
  if (sick) g.notify(Tt('{p1} yakınında salgın bölüğüne bulaştı: {p2} adam yatağa düştü. {p3} gün boyunca yaralar yavaş iyileşir.{p4}', { p1: sick.town.name, p2: sick.hit, p3: SICK_DAYS, p4: med < 60 ? ' İyi bir cerrah riski yarıya indirir.' : '' }), 'war', { type: 'settlement', id: sick.town.id });
  // Healing herbs in the saddlebags: the surgeon brews poultices, a bundle a day while men lie wounded.
  const anyWounded = p.troops.some(t => t.wounded > 0), herbs = anyWounded && (pl.inventory.goods.herbs || 0) >= 0.25 ? HERB_HEAL : 1;
  if (herbs > 1) { pl.inventory.goods.herbs -= 0.25; if (pl.inventory.goods.herbs < 0.01) delete pl.inventory.goods.herbs; }
  for (const t of p.troops) { const k = Math.min(t.wounded, Math.ceil(t.wounded * (0.12 + med / 800) * healPerk * (isPitched(g) ? CAMP_HEAL : 1) * healMul(g) * herbs + (p.inSettlement ? 1 : 0))); t.wounded -= k; healed += k; }
  if (healed) giveSkillXp(g, 'medicine', healed * 3, surgeon.id);
  h.hp = Math.min(100, h.hp + (6 + med / 25 + (p.inSettlement ? 6 : 0)) * healPerk);
  for (const cid of pl.companions) { const c = g.heroes[cid]; if (present(g,c)) c.hp = Math.min(100, (c.hp ?? 100) + 7 * healPerk); }
  // training xp for troops (leadership & perks)
  const lead = h.skills.leadership || 0;
  const xpMul = 1 + Math.max(0, ef.xpGain || 0);
  for (const t of p.troops) t.xp += Math.round((1 + lead / 60) * xpMul);
  const qm = roleHolder(g, 'quartermaster') || h;
  giveSkillXp(g, 'steward', troopCount(p) * 0.4, qm.id);
  giveSkillXp(g, 'leadership', troopCount(p) * 0.25);
  // daily influence from perks for realm members
  const c = playerClan(g);
  if (c && c.kingdom && !pl.mercenaryOf && ef.influence) c.influence = (c.influence || 0) + Math.max(0.1, ef.influence * 4);
  // food warnings
  const food = FOOD_IDS.reduce((a, f) => a + (pl.inventory.goods[f] || 0), 0);
  const daysRemaining = foodDays(g);
  if (!pl.enlisted && daysRemaining < 2 && food > 0) g.notify(Tt('Erzak azalıyor: yaklaşık {p1} günlük yiyecek kaldı.', { p1: Math.floor(daysRemaining) }), 'war');
  if (!pl.enlisted && food <= 0) g.notify('Bölüğün açlık çekiyor! Bir pazardan yiyecek al.', 'war');
  // quests expiring
  for (const q of pl.quests) if (q.status === 'active' && g.day > q.deadline) { q.status = 'failed'; if (pl.escort === q.id) pl.escort = null; g.notify(Tt('Görev başarısız: {p1}', { p1: q.title }), 'war'); const n = findNotable(g, q.giver); if (n) changeRelation(g, n, -8); }
}
export function findNotable(g, nid) {
  for (const s of Object.values(g.settlements)) for (const n of s.notables) if (n.id === nid) return n;
  return null;
}
export function biomeHere(g, p = playerParty(g)) {
  if (!p || !g.world) return 'plains';
  const h = g.world.height(p.x, p.y); return h < 0 ? 'river' : g.world.biome(p.x, p.y, h);
}
// one way to write it everywhere: tenths while it matters, whole days when there is plenty
export function foodDaysText(fd) {
  const n = fd >= 99 ? '99+' : fd < 10 ? (Math.floor(fd * 10) / 10).toLocaleString(locale(), { maximumFractionDigits: 1 }) : String(Math.floor(fd));
  return T('{n} gün', { n });
}
// The clock, HUD and shortage warnings must use the same ration calculation.
export function dailyRations(g, p = playerParty(g)) {
  const prisoners = p.prisoners.reduce((a, t) => a + t.count, 0);
  const mouths = troopCount(p) + 1 + (prisoners + (g.player.settlers?.n || 0)) * 0.5;
  const ef = perkEffects(g);
  const qmSave = Math.min(0.25, roleSkill(g, 'quartermaster', 'steward') / 1000);
  const foodMul = Math.max(0.4, (1 - (g.player.foodSave || 0)) * (1 - qmSave) * Math.max(0.5, 1 + (ef.foodUse || 0)));
  return mouths * 0.05 * foodMul * foodFactor(g, p, biomeHere(g, p));
}
export function foodDays(g) {
  const p = playerParty(g);
  const food = FOOD_IDS.reduce((a, f) => a + (g.player.inventory.goods[f] || 0) * GOODS[f].foodValue, 0);
  return Math.max(0, food - (p.foodAcc || 0)) / dailyRations(g, p);
}

// ---------------- succession -----------------
// When the player's hero dies the clan lives on: a grown child, the spouse, a sibling or any adult
// of the blood may take up the banner. Heirs are listed in the order custom would choose them.
export function heirsOf(g, dead = playerHero(g)) {
  const c = playerClan(g); if (!c || !dead) return [];
  const kin = x => x.father === dead.id || x.mother === dead.id ? 0 : x.id === dead.spouse ? 1
    : ((dead.father && x.father === dead.father) || (dead.mother && x.mother === dead.mother)) ? 2 : 3;
  const word = x => {
    const k = kin(x);
    if (k === 0) return x.female ? 'Kızın' : 'Oğlun';
    if (k === 1) return x.female ? 'Karın' : 'Kocan';
    if (k === 2) return x.female ? 'Kız kardeşin' : 'Erkek kardeşin';
    return 'Hanedanından';
  };
  return c.members.map(id => g.heroes[id])
    .filter(x => x && x.alive && x.id !== dead.id && !x.prisonerOf && g.age(x) >= 16 && (kin(x) < 3 || !x.companionOf || x.spouse))
    .map(x => ({ h: x, kin: kin(x), word: word(x), age: Math.floor(g.age(x)) }))
    .sort((a, b) => Number(b.h.id === g.player.successor) - Number(a.h.id === g.player.successor) || a.kin - b.kin || b.age - a.age);
}

export function succeed(g, sim, heir) {
  const dead = playerHero(g), c = playerClan(g), p = playerParty(g);
  if (!heir || !c || !p || dead?.alive || !heirsOf(g, dead).some(x => x.h === heir)) return false;
  const inheritedXp = Math.max(characterLevelXp(heir.level || 1), heroExperience(heir));
  delete g.player.successor;
  delete heir.education;
  // the heir steps out of whatever role they held
  g.player.companions = g.player.companions.filter(id => id !== heir.id);
  for (const r of Object.keys(g.player.roles || {})) if (g.player.roles[r] === heir.id || g.player.roles[r] === dead?.id) g.player.roles[r] = null;
  if (heir.governorOf) { const s = g.settlements[heir.governorOf]; if (s && s.governor === heir.id) s.governor = null; heir.governorOf = null; }
  if (heir.party && heir.party !== p.id) { const hp = g.parties[heir.party]; if (hp && hp.leader === heir.id) sim?.disband?.(hp); }
  if (heir.caravan) {
    const caravan = g.parties[heir.caravan];
    if (caravan?.captain === heir.id) caravan.captain = null;
    heir.caravan = null;
  }
  if (heir.mission) {
    g.player.missions = (g.player.missions || []).filter(m => m.comp !== heir.id);
    heir.mission = false;
  }
  heir.location = null;
  heir.companionOf = null; heir.party = p.id;
  // make them a full player character: everything they know becomes trainable
  heir.isPlayer = true; if (dead) dead.isPlayer = false;
  heir.skills = Object.fromEntries(SKILL_IDS.map(s => [s, clamp(Math.round(heir.skills?.[s] || 5), 5, MAX_SKILL)]));
  heir.skillXp = Object.fromEntries(SKILL_IDS.map(s => [s, Math.max(heir.skillXp?.[s] || 0, xpForLevel(heir.skills[s]))]));
  heir.focus ||= Object.fromEntries(SKILL_IDS.map(s => [s, 0]));
  heir.attrs = Object.fromEntries(['might', 'aim', 'grit', 'cunning', 'heart', 'mind'].map(a => [a, clamp(Math.round(heir.attrs?.[a] || 2), 1, 10)]));
  heir.xp = inheritedXp; heir.level = characterLevelFromXp(inheritedXp);
  heir.unspentAttr = (heir.unspentAttr || 0) + 1; heir.unspentFocus = (heir.unspentFocus || 0) + 3;
  heir.perks ||= []; heir.equip ||= {}; heir.hp = Math.max(heir.hp || 0, 60);
  heir.traits = { honor: 0, mercy: 0, valor: 0, generosity: 0, calculating: 0, ...(heir.traits || {}) };
  // the dead leader's arms go to the heir's saddlebags
  if (dead?.equip) { for (const id of Object.values(dead.equip)) if (id) addItem(g, id, 1); dead.equip = {}; }
  g.player.heroId = heir.id; c.leader = heir.id; p.leader = heir.id;
  if (g.player.army?.length) disperseArmy(g); // the host was sworn to the dead
  g.player.heirs = (g.player.heirs || 0) + 1;
  succession(g, dead, heir);
  g.chronicle(Tt('{p1} öldü. {p2} sancağını {p3} devraldı.', { p1: dead?.name || 'Hanedan reisi', p2: c.name, p3: heir.name }));
  return true;
}

// The player's blood: parents (alive or lost, as the chosen calling says) and one or two siblings
// waiting at home. They fill the dynasty tree from the first day and are the first heirs.
export function makePlayerFamily(g, h, clan, rng, picks = []) {
  const age = g.age(h);
  const lost = picks.includes('revenge'), exiled = picks.includes('exile'), foundling = picks.includes('foundling');
  const fa = g.makeHero(rng.fork('fa'), { culture: h.culture, female: false, age: age + rng.int(24, 34), clan: clan.id, isLord: false });
  // The eldest sibling may be three years older than the player.
  const mo = g.makeHero(rng.fork('mo'), { culture: h.culture, female: true, age: Math.max(age + 22, g.age(fa) - rng.int(2, 8)), clan: clan.id, isLord: false });
  fa.spouse = mo.id; mo.spouse = fa.id;
  h.father = fa.id; h.mother = mo.id;
  const sibs = [];
  const nSib = rng.chance(0.35) ? 2 : 1;
  for (let i = 0; i < nSib; i++) {
    // A foundling's surviving kin must predate the disappearance. For older
    // starts, let younger siblings grow up too, rather than fixing them at 19.
    const sa = foundling ? age + (i === 0 ? 1 : rng.int(2, 3))
      : i === 0 ? Math.max(g.age(mo) - 41, clamp(age - rng.int(4, 7), 13, 19))
      : clamp(age + rng.int(-2, 3), 16, 40);
    const sb = g.makeHero(rng.fork('sib' + i), { culture: h.culture, female: rng.chance(0.5), age: sa, clan: clan.id, father: fa.id, mother: mo.id, isLord: false });
    sibs.push(sb);
  }
  const kids = [h, ...sibs].sort((a, b) => a.birthDay - b.birthDay).map(x => x.id);
  fa.children = kids.slice(); mo.children = kids.slice();
  const bury = (x, daysAgo, cause) => { x.alive = false; x.deathDay = g.day - daysAgo; x.deathCause = cause; };
  if (foundling) { const d = g.day - h.birthDay; bury(fa, d, 'Akıbeti bilinmiyor'); bury(mo, d, 'Akıbeti bilinmiyor'); }
  else if (lost) { const d = rng.int(40, 160); bury(fa, d, 'Eşkıya baskınında öldürüldü'); bury(mo, d, 'Eşkıya baskınında öldürüldü'); }
  else if (exiled) { if (rng.chance(0.5)) bury(fa, rng.int(200, 900), 'Hastalıktan öldü'); }
  else if (rng.chance(0.45)) bury(fa, rng.int(150, 1200), rng.pick(['Hastalıktan öldü', 'Bir seferden dönmedi', 'Kış ateşinden öldü']));
  for (const x of [fa, mo, ...sibs]) clan.members.push(x.id);
  return { father: fa, mother: mo, siblings: sibs };
}
