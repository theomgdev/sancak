// Player sovereignty: founding a kingdom, ruling it (war, peace, tribute) and winning
// other clans over to the player's banner.
import { t as Tt, locale } from '../i18n/index.js';
import { CULTURES } from '../data/cultures.js';
import { playerClan, playerHero, playerParty, changeRelation, addRenown } from './player.js';
import { troopCount } from './game.js';
import { dist, clamp } from '../core/rng.js';
import { truceDays } from './council.js';

export const FOUND_TIER = 3;
export const FOUND_TROOPS = 60;
export const WAR_INFLUENCE = 100;
export const PEACE_INFLUENCE = 30;

export function playerRulesKingdom(g) {
  const c = playerClan(g); if (!c) return null;
  const k = c.kingdom && g.kingdoms[c.kingdom];
  return k && k.alive && k.ruler === c.id ? k : null;
}

export function foundRequirements(g) {
  const c = playerClan(g), p = playerParty(g);
  const fiefs = (c.fiefs || []).map(id => g.settlements[id]).filter(s => s && (s.kind === 'town' || s.kind === 'castle'));
  return [
    { ok: !c.kingdom, text: Tt('Hiçbir taca bağlı olmamak'), have: Tt(c.kingdom ? 'Bir krallığa bağlısın' : 'Bağımsızsın') },
    { ok: (c.tier || 0) >= FOUND_TIER, text: Tt('Hanedanın en az {p1}. katmanda olması', { p1: FOUND_TIER }), have: Tt('{p1}. katman', { p1: c.tier || 0 }) },
    { ok: fiefs.length >= 1, text: Tt('En az bir kale ya da şehre sahip olmak'), have: Tt('{p1} tımar', { p1: fiefs.length }) },
    { ok: troopCount(p) >= FOUND_TROOPS, text: Tt('Bölükte en az {p1} asker', { p1: FOUND_TROOPS }), have: Tt('{p1} asker', { p1: troopCount(p) }) },
  ];
}
export function canFound(g) { return foundRequirements(g).every(r => r.ok); }

export function suggestKingdomName(g) {
  const h = playerHero(g), c = playerClan(g);
  const cult = CULTURES[h.culture] || CULTURES.west;
  const fief = g.settlements[(c.fiefs || [])[0]];
  const base = fief ? fief.name : (c.name.split(' ')[0] || h.name);
  return { name: `${base} ${cult.realmWord}`, short: base };
}

export function foundKingdom(g, sim, name, short) {
  const c = playerClan(g), h = playerHero(g);
  const cult = CULTURES[h.culture] || CULTURES.west;
  const fiefs = (c.fiefs || []).map(id => g.settlements[id]).filter(Boolean);
  const cx = fiefs.length ? fiefs.reduce((a, s) => a + s.x, 0) / fiefs.length : playerParty(g).x;
  const cy = fiefs.length ? fiefs.reduce((a, s) => a + s.y, 0) / fiefs.length : playerParty(g).y;
  const sug = suggestKingdomName(g);
  const clean = String(name || '').replace(/[<>]/g, '').trim().slice(0, 40) || sug.name;
  const cleanShort = String(short || '').replace(/[<>]/g, '').trim().slice(0, 20) || clean.split(' ')[0];
  const id = 'pk' + g.day + '_' + (Object.keys(g.kingdoms).length);
  const k = {
    id, name: clean, short: cleanShort, culture: h.culture, x: cx, y: cy, banner: c.banner, color: c.color,
    ruler: c.id, clans: [c.id], wars: [], truces: {}, exhaustion: {}, alive: true, founded: g.day, policies: [], marshal: h.id, playerFounded: true,
  };
  g.kingdoms[id] = k;
  c.kingdom = id; c.mercenary = false; g.player.mercenaryOf = null;
  const pp = playerParty(g); pp.kingdom = id;
  for (const q of Object.values(g.parties)) if (q.clan === c.id) q.kingdom = id;
  // those whose land you hold do not forget it
  const grudges = new Set();
  for (const s of fiefs) { const o = g.kingdoms[s.realmOrigin]; if (o && o.alive && o.id !== id) grudges.add(o); }
  for (const hid of g.player.hostileTo || []) { const q = g.parties[hid]; const o = q && g.kingdoms[q.kingdom]; if (o && o.alive) grudges.add(o); }
  g.player.hostileTo = [];
  for (const o of grudges) sim.declareWar(o, k);
  c.influence = (c.influence || 0) + 50;
  addRenown(g, 100);
  g.chronicle(Tt('{p1}, {p2} adıyla yeni bir taç ilan etti. {p3} {p4} çok yaşa!', { p1: h.name, p2: k.name, p3: cult.rulerTitle, p4: h.name }));
  g.notify(Tt('{p1} kuruldu. Artık {p2} sensin.', { p1: k.name, p2: cult.rulerTitle }), 'good', { type: 'kingdom', id }, true);
  g.emit('realm', k);
  g.emit('owner', {});
  return k;
}

export function neighbours(g, k, r = 2600) {
  return Object.values(g.kingdoms).filter(o => o.alive && o.id !== k.id && dist(o.x, o.y, k.x, k.y) < r)
    .sort((a, b) => dist(a.x, a.y, k.x, k.y) - dist(b.x, b.y, k.x, k.y));
}

export function warCheck(g, k, o) {
  const c = playerClan(g);
  if (k.wars.includes(o.id)) return { ok: false, why: Tt('Zaten savaştasınız.') };
  if (g.player.pacts?.some(p => p.target === o.id && p.until > g.day)) return {
    ok: false, why: locale().startsWith('en') ? 'First break the pact in the ledger under Embassies.' : 'Önce Sancak defterindeki Elçiler sayfasından ahdi bozmalısın.',
  };
  const days = truceDays(g,k,o);
  if (days) return { ok: false, why: Tt('Ateşkes {p1} gün daha sürüyor.', { p1: days }) };
  if ((c.influence || 0) < WAR_INFLUENCE) return { ok: false, why: Tt('{p1} nüfuz gerekir.', { p1: WAR_INFLUENCE }) };
  return { ok: true };
}
export function playerDeclareWar(g, sim, k, o) {
  if (playerRulesKingdom(g) !== k || !o?.alive || k === o || !warCheck(g,k,o).ok) return false;
  const c = playerClan(g);
  c.influence -= WAR_INFLUENCE;
  sim.declareWar(k, o);
  const ruler = g.heroes[g.clans[o.ruler]?.leader]; if (ruler) changeRelation(g, ruler, -15);
  return true;
}

// What the other crown wants for peace: nothing if it is weary or weaker, tribute otherwise.
export function peaceTerms(g, sim, k, o) {
  const pm = sim.kingdomPower(k), po = sim.kingdomPower(o);
  const theirWeariness = o.exhaustion[k.id] || 0;
  const ratio = po / Math.max(1, pm);
  if (theirWeariness > 22 || ratio < 0.85) {
    // Only a worn-down opponent pays. Peace on its own is always an option.
    const reserve = Math.max(0, (g.clans[o.ruler]?.gold || 0) - 1000);
    const demand = ratio < 0.85 && theirWeariness >= 8
      ? 50 * Math.floor(Math.min(reserve * .25, 4000, (1 - ratio) * 2400 + theirWeariness * 25) / 50) : 0;
    return { accept: true, tribute: 0, demand, ratio, weariness: theirWeariness };
  }
  const tribute = Math.round(clamp((ratio - 0.7) * 2500 + (k.exhaustion[o.id] || 0) * 20, 300, 30000) / 50) * 50;
  return { accept: ratio < 3.5, tribute, ratio, weariness: theirWeariness };
}
export function playerMakePeace(g, sim, k, o, tribute) {
  const c = playerClan(g);
  if (playerRulesKingdom(g) !== k || !o?.alive || !k.wars.includes(o.id)) return false;
  const t = peaceTerms(g, sim, k, o), pay = tribute ?? 0, enemy = g.clans[o.ruler];
  if (!enemy || !t.accept || (pay !== t.tribute && !(t.demand && pay === -t.demand)) ||
      (c.influence || 0) < PEACE_INFLUENCE || g.player.gold < pay) return false;
  c.influence -= PEACE_INFLUENCE;
  g.player.gold -= pay;
  enemy.gold += pay;
  if (pay) g.chronicle(Tt('{a}, {b} hazinesine {gold} altın haraç ödedi.', {
    a: pay > 0 ? k.name : o.name, b: pay > 0 ? o.name : k.name, gold: Math.abs(pay),
  }));
  sim.makePeace(k, o);
  return true;
}

// Winning a clan over: landless clans come for gold and friendship; landed clans bring their
// fiefs and therefore a war with their former crown.
export function defectionOffer(g, sim, h) {
  const pk = playerRulesKingdom(g); if (!pk) return null;
  const c = g.clans[h.clan]; if (!c || c.isPlayer || c.leader !== h.id) return null;
  if (c.kingdom === pk.id) return null;
  const old = g.kingdoms[c.kingdom];
  if (old && old.ruler === c.id) return null;
  const landed = (c.fiefs || []).length > 0;
  const rel = h.relation || 0;
  const need = landed ? 45 : 20;
  const price = Math.round(((c.tier || 1) + 1) * (landed ? 3500 + c.fiefs.length * 2500 : 1500) / 50) * 50;
  const atWarWithUs = old && old.wars.includes(pk.id);
  return { clan: c, old, landed, rel, need, price, ok: rel >= need && !atWarWithUs, atWarWithUs };
}
export function acceptDefection(g, sim, h) {
  const pk = playerRulesKingdom(g); const off = defectionOffer(g, sim, h); if (!pk || !off || !off.ok) return false;
  if (g.player.gold < off.price) return false;
  g.player.gold -= off.price;
  const c = off.clan, old = off.old;
  if (old) { old.clans = old.clans.filter(x => x !== c.id); if (old.marshal && g.heroes[old.marshal]?.clan === c.id) old.marshal = null; }
  c.kingdom = pk.id; pk.clans.push(c.id);
  for (const q of Object.values(g.parties)) if (q.clan === c.id) { q.kingdom = pk.id; q.army = null; }
  changeRelation(g, h, 10);
  g.chronicle(Tt('{p1}, {p2}{p3} sancağı altına girdi.', { p1: c.name, p2: old ? Tt('{p1} tacını bırakıp ', { p1: old.name }) : '', p3: pk.name }));
  g.notify(Tt('{p1} krallığına katıldı.', { p1: c.name }), 'good', { type: 'clan', id: c.id }, true);
  if (old && off.landed && !old.wars.includes(pk.id)) sim.declareWar(old, pk);
  if (old) sim.checkKingdomDeath(old);
  g.emit('owner', {});
  return true;
}
