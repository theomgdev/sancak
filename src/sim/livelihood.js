import { HOURS } from './time.js';
import { calendarDay, daylightAt } from './calendar.js';
import { present } from './presence.js';
// Ways to get by: field work, begging, theft from villages, night work in towns, the thugs who wait
// for a fat purse in a dark lane. Plain numbers and outcomes; screens live in ui/livelihood.js.
// Every risky act rolls once: a skill check that a sharp companion helps, a fair chance of failing,
// and a cost that lands where it would in life (the village's trust, the realm's patience, your skin).
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { troopCount } from './game.js';

const party = g => g.parties[g.player.partyId];
const hero = g => g.heroes[g.player.heroId];
const sun = g => g.daylight ?? daylightAt(calendarDay(g));
export const isNight = g => g.isNight ?? (g.hour >= sun(g).set || g.hour < sun(g).rise);
export const isDay = g => !isNight(g);
// Night shifts date from dusk, including the hours after midnight.
export const nightOf = g => g.day - (g.hour < sun(g).rise ? 1 : 0);

// the companions riding with you, the sharpest first
export function companionsWithYou(g) {
  return (g.player.companions || []).map(id => g.heroes[id]).filter(h => present(g,h) && (h.hp ?? 100) > 25);
}
// best skill in the band for a job: your own, or a companion's at nine tenths (they do it, you answer for it)
export function bandSkill(g, skill) {
  let best = hero(g).skills[skill] || 0, who = null;
  for (const c of companionsWithYou(g)) { const v = (c.skills?.[skill] || 0) * 0.9; if (v > best) { best = v; who = c; } }
  return { value: Math.round(best), who };
}
const rollFor = (g, s, tag) => new RNG(hash(g.day, g.hour, hashStr(s.id), hashStr(tag)));

// a mark against you in the realm that holds the place; towns shut their gates past 40
export function addCrime(g, s, n) {
  const kid = g.kingdomOfSettlement?.(s)?.id || s.realmOrigin; if (!kid) return 0;
  const c = (g.player.crimes ||= {}); c[kid] = clamp((c[kid] || 0) + n, 0, 100); return c[kid];
}
export function crimeIn(g, s) { const kid = g.kingdomOfSettlement?.(s)?.id || s.realmOrigin; return (g.player.crimes || {})[kid] || 0; }
// crime is forgotten slowly: a point every three days
export function crimeDaily(g) {
  if (g.day % 3) return;
  for (const k of Object.keys(g.player.crimes || {})) { g.player.crimes[k] = Math.max(0, g.player.crimes[k] - 1); if (!g.player.crimes[k]) delete g.player.crimes[k]; }
}
const notablesShift = (s, d) => { for (const n of s.notables || []) n.relation = clamp((n.relation || 0) + d, -100, 100); };

// ---- honest work ----------------------------------------------------------------------------------
// The steward hires for whole half-hours and needs at least two hours of
// daylight. Short shifts use up the same daily opportunity and pay pro rata.
export function fieldHours(g) {
  if (!isDay(g)) return 0;
  const left = Math.floor((sun(g).set - g.hour) * 2 + 1e-9) / 2;
  return left >= 2 ? Math.min(HOURS.field, left) : 0;
}

export function fieldWork(g, s) {
  const hours = fieldHours(g);
  if (s.kind !== 'village' || !hours) return null;
  const used = (g.player.fieldWork ||= {}); if (used[s.id] === g.day) return { tired: true };
  used[s.id] = g.day;
  const p = party(g), rng = rollFor(g, s, 'field');
  const hands = Math.min(troopCount(p), Math.round(s.hearth / 12));
  const harvest = g.season === 'autumn' ? 1.6 : g.season === 'winter' ? 0.5 : 1;
  const share = hours / HOURS.field;
  const gold = Math.max(1, Math.round((rng.int(4, 9) + hands * 0.6) * harvest * share));
  if (share >= .5) notablesShift(s, 1);
  return { gold, hands, hours, xp: Math.round(20 * share), lowly: (g.clans[g.player.clan]?.renown || 0) > 150 };
}
// begging: only when the purse is really empty; a little bread money and a little shame
export function canBeg(g) { return g.player.gold < 30; }
export function beg(g, s) {
  if (!canBeg(g)) return null;
  const rng = rollFor(g, s, 'beg');
  const gold = s.kind === 'town' ? rng.int(3, 12) : rng.int(1, 5);
  return { gold, shame: (g.clans[g.player.clan]?.renown || 0) > 40 };
}
// the young of your family, sent to hold out a bowl: a small coin, a lasting cost to them and to you
export function youngKin(g) {
  const me = hero(g), age = h => (g.age ? g.age(h) : 20);
  const set = new Set([...(me.children || [])]);
  for (const pid of [me.father, me.mother]) for (const c of (g.heroes[pid]?.children || [])) if (c !== me.id) set.add(c);
  return [...set].map(id => g.heroes[id]).filter(h => h && h.alive && age(h) >= 6 && age(h) < 16);
}
export function sendKinToBeg(g, s, kid) {
  const rng = rollFor(g, s, 'kin' + kid.id);
  const gold = rng.int(4, 14);
  kid.relation = clamp((kid.relation || 0) - 6, -100, 100);
  kid.neglect = (kid.neglect || 0) + 1; // skipped lessons: shows later as a weaker start in life
  return { gold, name: kid.name };
}

// ---- theft in the countryside -----------------------------------------------------------------------
// Night only. A herd in the pasture or sheaves on the threshing floor. Roguery decides it, a crowd hurts.
export function rustleOdds(g, s) {
  const rog = bandSkill(g, 'roguery').value, men = troopCount(party(g));
  const watch = clamp((s.militia || s.hearth / 40) / 40, 0, 1);
  return clamp(0.35 + rog / 400 - watch * 0.2 - Math.max(0, men - 15) / 120, 0.08, 0.85);
}
export function herdsOf(s) {
  const out = [];
  for (const id of ['cattle', 'sheep', 'horses']) if ((s.store?.[id] || 0) >= 1 || (s.produces || []).includes(id)) out.push(id);
  return out.length ? out : ['sheep'];
}
export function rustle(g, s, what) {
  if (!isNight(g) || s.kind !== 'village') return null;
  const done = (g.player.rustled ||= {});
  if (done[s.id] === nightOf(g)) return { tired: true };
  done[s.id] = nightOf(g);
  const rng = rollFor(g, s, 'rustle' + what);
  const ok = rng.next() < rustleOdds(g, s);
  if (ok) {
    let n = what === 'grain' ? rng.int(3, 7) : what === 'cattle' ? rng.int(1, 3) : what === 'horses' ? rng.int(1, 2) : rng.int(2, 6);
    if (s.store && s.store[what] != null) {
      const avail = Math.floor(s.store[what]);
      n = avail > 0 ? Math.min(n, avail) : 1;
      s.store[what] = Math.max(0, s.store[what] - n);
    }
    g.player.inventory.goods[what] = (g.player.inventory.goods[what] || 0) + n;
    // the village finds out in the morning, even if no one saw your face
    notablesShift(s, -2);
    return { ok, n, what };
  }
  const crime = addCrime(g, s, what === 'grain' ? 8 : 12);
  notablesShift(s, -6);
  const chase = rng.next() < 0.5;
  return { ok, crime, chase, hurt: chase ? 0 : rng.int(5, 15) };
}
// raiding a village the realm is not at war with is a crime, and a loud one
export function peaceRaidCost(g, s) { return { crime: 40, relation: -15 }; }

// ---- night work in towns -------------------------------------------------------------------------
// Waylay a merchant in an alley, or climb into a rich house. Companions with sharp hands help.
export const NIGHT_JOBS = {
  waylay: { label: 'Karanlık bir sokakta zengin bir yolcuyu soy', base: 0.45, gold: [40, 220], crime: 15, hurt: [5, 20] },
  burgle: { label: 'Bir konağa gir', base: 0.32, gold: [120, 600], crime: 25, hurt: [10, 30] },
};
export function nightOdds(g, s, job) {
  const j = NIGHT_JOBS[job], rog = bandSkill(g, 'roguery').value, sec = (s.security ?? 50) / 100;
  const helpers = companionsWithYou(g).filter(c => (c.skills?.roguery || 0) > 40).length;
  return clamp(j.base + rog / 450 + helpers * 0.05 - sec * 0.25, 0.08, 0.85);
}
export function nightJob(g, s, job) {
  const j = NIGHT_JOBS[job]; if (!j || !isNight(g) || s.kind !== 'town') return null;
  const done = (g.player.nightJobs ||= {}); if (done[s.id] === nightOf(g)) return { tired: true };
  done[s.id] = nightOf(g);
  const rng = rollFor(g, s, 'night' + job);
  const rich = clamp((s.prosperity || 3000) / 5000, 0.5, 1.6);
  if (rng.next() < nightOdds(g, s, job)) {
    const gold = Math.round(rng.int(j.gold[0], j.gold[1]) * rich);
    g.player.gold += gold;
    s.security = clamp((s.security ?? 50) - 3, 0, 100);
    return { ok: true, gold };
  }
  const crime = addCrime(g, s, j.crime);
  const hurt = rng.int(j.hurt[0], j.hurt[1]);
  const h = hero(g); h.hp = Math.max(10, (h.hp ?? 100) - hurt);
  const fine = Math.min(g.player.gold, Math.round(j.crime * 4));
  g.player.gold -= fine;
  return { ok: false, crime, hurt, fine };
}

// ---- selling her company ---------------------------------------------------------------------------
// A woman with an empty purse has one more door, the oldest. The game shows the bargain and its price,
// never the night itself. Only for a grown woman, only in a town after dark, never with a known name.
export function canSellCompany(g, s) {
  const h = hero(g);
  return !!(h?.female && g.age(h) >= 18 && s.kind === 'town' && isNight(g) && !g.player.enlisted);
}
export function sellCompany(g, s) {
  if (!canSellCompany(g, s)) return null;
  const done = (g.player.nightJobs ||= {}); if (done[s.id] === nightOf(g)) return { tired: true };
  done[s.id] = nightOf(g);
  const rng = rollFor(g, s, 'company');
  const rich = clamp((s.prosperity || 3000) / 5000, 0.5, 1.6);
  const renown = g.clans[g.player.clan]?.renown || 0;
  const gold = Math.round(rng.int(25, 70) * rich);
  const seen = rng.next() < clamp(0.1 + renown / 800, 0.1, 0.7); // the better known, the likelier the tale spreads
  const robbed = rng.next() < 0.12;
  g.player.gold += robbed ? Math.round(gold * 0.3) : gold;
  return { gold: robbed ? Math.round(gold * 0.3) : gold, seen, robbed };
}

// ---- thugs in the lanes ---------------------------------------------------------------------------
// Walk into a poor, lawless town after dark with a fat purse and someone may try for it.
export function streetAmbushChance(g, s) {
  if (s.kind !== 'town' || !isNight(g) || g.player.gold < 150) return 0;
  const sec = (s.security ?? 50) / 100, men = companionsWithYou(g).length;
  return clamp(0.06 + (1 - sec) * 0.14 + Math.min(0.08, g.player.gold / 20000) - men * 0.02, 0, 0.3);
}
export function rollStreetAmbush(g, s) {
  const c = streetAmbushChance(g, s); if (!c) return null;
  const key = `${s.id}:${nightOf(g)}`; if (g.player.lastAmbush === key) return null;
  const rng = rollFor(g, s, 'thugs');
  if (rng.next() >= c) return null;
  g.player.lastAmbush = key;
  return { thugs: rng.int(3, 6), want: Math.round(clamp(g.player.gold * 0.25, 40, 400)) };
}
// you and your companions against a handful of knives: skill and numbers, not a full battle
export function fightThugs(g, s, a) {
  const h = hero(g), comps = companionsWithYou(g);
  const melee = x => Math.max(x.skills?.oneHanded || 0, x.skills?.twoHanded || 0, x.skills?.polearm || 0);
  let us = 30 + melee(h) * 0.5 + (h.hp ?? 100) * 0.2;
  for (const c of comps) us += 25 + melee(c) * 0.45;
  const them = a.thugs * 32;
  const rng = rollFor(g, s, 'thugfight');
  const win = rng.next() < clamp(us / (us + them), 0.1, 0.92);
  const hurt = win ? rng.int(0, 12) : rng.int(15, 35);
  h.hp = Math.max(8, (h.hp ?? 100) - hurt);
  if (!win) { const lost = Math.min(g.player.gold, Math.round(a.want * 1.5)); g.player.gold -= lost; return { win, hurt, lost, helpers: comps.length }; }
  const purse = rng.int(5, 30) * a.thugs; g.player.gold += purse;
  return { win, hurt, purse, helpers: comps.length };
}
