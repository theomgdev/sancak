// A family's homestead outside an existing village. It confers no rule,
// tax, garrison or title. The household, like the clan, outlives its founder.
import { hash, hashStr, RNG } from '../core/rng.js';
import { CULTURES, makeName } from '../data/cultures.js';
import { TROOPS } from '../data/troops.js';
import { locale } from '../i18n/index.js';
import { removeTroops } from './game.js';
import { veteranTitle } from './veterans.js';
import { freeParty, recordDeed } from './annals.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
export const HOME_COST = 950;
export const TRADES = {
  potter: { input: 'clay', output: 'pottery', cost: 310 },
  weaver: { input: 'wool', output: 'cloth', cost: 390 },
  dresser: { input: 'hides', output: 'leather', cost: 460 },
};
export const yurtSize = y => y.veterans.length + y.families.length + y.artisans.length;
export const yurtCapacity = y => 3 * y.level;
export const yurtSite = g => g.settlements[g.player.yurt?.site];
const party = g => g.parties[g.player.partyId];
const free = g => freeParty(g) && !party(g).besieging;
const near = (g, s) => party(g)?.inSettlement === s.id || Math.hypot(party(g)?.x - s.x, party(g)?.y - s.y) <= 8;

export function yurtBlock(g, s, local = true) {
  if (!s || s.kind !== 'village' || g.settlements[s.id] !== s) return say('Bir köyün kıyısına gel.', 'Come to the outskirts of a village.');
  if (s.raidedUntil > g.day || s.siege) return say('Köy toparlanana dek işler durdu.', 'Work stops until the village recovers.');
  const k = g.kingdomOfSettlement(s)?.id;
  if (k && (g.atWar(g.playerKingdomId(), k) || g.player.hostileKingdoms?.includes(k) || g.player.rebelFrom === k))
    return say('Savaş yüzünden yurtla bağın kesildi.', 'War has cut the homestead off.');
  if (local && s.owner !== g.player.clan && g.player.crimes?.[k || s.realmOrigin] > 50)
    return say('Köylüler seni yurda sokmuyor.', 'The villagers refuse you entry.');
  if (local && (!free(g) || !near(g, s))) return say('İşleri görmek için yurda dön.', 'Return home to manage the household.');
  return '';
}

export function foundYurt(g, s) {
  if (g.player.yurt || yurtBlock(g, s) || s.yurt || g.player.gold < HOME_COST) return false;
  g.player.gold -= HOME_COST;
  s.yurt = true;
  g.player.yurt = { site: s.id, day: g.day, founded: g.day, age: 0, level: 1,
    veterans: [], families: [], artisans: [], stock: {}, harvest: 0 };
  recordDeed(g, s.name + ' kırında ilk ocak tüttü.', 'The first hearth was lit outside ' + s.name + '.');
  return true;
}

export function yurtName(g, s, key) {
  const rng = new RNG(hash(g.seed, hashStr(s.id), hashStr(key)));
  return makeName(rng, CULTURES[s.culture] ? s.culture : 'steppe', rng.chance(.5));
}

// Hosting kin never moves a lord or strips a spouse of a post. A household
// has its own named representative, even for wanderers with no recorded kin.
export function familyCandidates(g) {
  const y = g.player.yurt;
  if (!y) return [];
  return [...new Set(g.player.companions || [])].map(id => g.heroes[id]).filter(h =>
    h?.alive && (h.wanderer || h.rise) && h.companionOf === g.player.clan && h.id !== g.player.heroId &&
    !h.prisonerOf && !h.caravan && !h.governorOf && (!h.party || h.party === g.player.partyId) &&
    !y.families.some(f => f.hero === h.id || f.hero === h.spouse));
}

export function canRetire(g, v) {
  const y = g.player.yurt;
  if (!y || !v || !TROOPS[v.troop] || !g.player.veterans?.includes(v) || y.veterans.some(old => old.id === v.id)) return false;
  const t = party(g)?.troops.find(t => t.id === v.troop);
  return !!t && t.count > (t.wounded || 0) && t.count >= g.player.veterans.filter(w => w.troop === v.troop).length;
}

export function manageYurt(g, what, key) {
  const y = g.player.yurt, s = yurtSite(g);
  if (!y || !s?.yurt || yurtBlock(g, s)) return false;
  const pl = g.player, goods = pl.inventory.goods;
  if (what === 'expand') {
    const cost = 650 * y.level;
    if (y.level >= 3 || pl.gold < cost) return false;
    pl.gold -= cost;
    y.level++;
    return true;
  }
  if (what === 'collect') {
    if (!Object.values(y.stock).some(n => n > 0)) return false;
    for (const [id, n] of Object.entries(y.stock)) goods[id] = (goods[id] || 0) + n;
    y.stock = {};
    return true;
  }
  if (what === 'deliver') {
    const a = y.artisans.find(x => x.id === key);
    if (!a || a.material >= 8) return false;
    const id = TRADES[key].input;
    const n = Math.min(8 - a.material, Math.floor(goods[id] || 0));
    if (n <= 0) return false;
    a.material += n;
    goods[id] -= n;
    if (!goods[id]) delete goods[id];
    return true;
  }
  if (yurtSize(y) >= yurtCapacity(y)) return false;
  if (what === 'retire') {
    const v = pl.veterans?.find(v => v.id === key);
    if (!canRetire(g, v)) return false;
    const t = party(g).troops.find(t => t.id === v.troop);
    t.xp = (t.xp || 0) - Math.floor((t.xp || 0) / t.count);
    removeTroops(party(g), t.id, 1);
    pl.veterans.splice(pl.veterans.indexOf(v), 1);
    y.veterans.push({ ...v, retired: g.day });
    recordDeed(g, veteranTitle(v) + ' seferi bırakıp ' + s.name + ' kırına yerleşti.',
      veteranTitle(v) + ' retired to the fields of ' + s.name + '.');
    return true;
  }
  if (what === 'invite') {
    const h = familyCandidates(g).find(h => h.id === key);
    if (!h || pl.gold < 160) return false;
    pl.gold -= 160;
    y.families.push({ hero: h.id, name: h.name, elder: yurtName(g, s, h.id), days: 0 });
    recordDeed(g, h.name + ' ailesi yurtta ocak kurdu.', 'The family of ' + h.name + ' settled on the homestead.', h.id);
    return true;
  }
  if (what === 'hire') {
    if (!Object.hasOwn(TRADES, key) || y.artisans.some(a => a.id === key) || pl.gold < TRADES[key].cost) return false;
    pl.gold -= TRADES[key].cost;
    y.artisans.push({ id: key, name: yurtName(g, s, key), material: 1, days: 0, made: 0 });
    return true;
  }
  return false;
}

export function yurtDay(g, sim) {
  const y = g.player?.yurt;
  if (!y || y.day === g.day) return;
  y.day = g.day;
  const s = yurtSite(g);
  if (!s?.yurt || yurtBlock(g, s, false)) return;
  y.age++;
  // Locally collected goods only. No passive transfer to the player's party.
  if ((y.stock.grain || 0) < 12) {
    y.harvest += (g.season === 'winter' ? 1 : 2) + Math.min(4, y.veterans.length) + Math.min(2, y.families.length);
    if (y.harvest >= 12) {
      y.stock.grain = (y.stock.grain || 0) + 1;
      y.harvest -= 12;
    }
  }
  for (const f of y.families) {
    const h = g.heroes[f.hero];
    if (++f.days % 14 === 0 && h?.alive && h.companionOf === g.player.clan && (h.relation || 0) < 35)
      h.relation = (h.relation || 0) + 1;
  }
  for (const a of y.artisans) {
    const { output } = TRADES[a.id];
    if (!a.material || y.stock[output] >= 6 || ++a.days < 4) continue;
    a.days = 0;
    a.material--;
    a.made++;
    y.stock[output] = (y.stock[output] || 0) + 1;
  }
}
