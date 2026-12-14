// Tavern rumours that are true: each one is read off the world as it stands (a lord on the road, a castle
// short of men, a tournament next week, a lair in the woods). Some of them leave a mark: a lair goes on your
// map, a garrison count goes into your notes. The old free-floating gossip still turns up now and then, as
// tavern talk does, but most of what you pay for is worth hearing.
import { RUMOR_TEXT } from '../data/rumorText.js';
import { direction } from './chiefs.js';
import { bounties } from './bounty.js';
import { DAYS_PER_YEAR } from './game.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearestName = (g, x, y, kinds = ['town', 'castle', 'village']) => {
  let best = null, bd = 1e9;
  for (const s of g.settlementsNear(x, y, 260, kinds)) { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
  return best;
};
const armyCount = (g, p) => {
  let n = p.troops.reduce((a, t) => a + t.count, 0);
  for (const q of Object.values(g.parties)) if (q.army === p.id && q !== p) n += q.troops.reduce((a, t) => a + t.count, 0);
  return n;
};
const roundish = n => (n < 20 ? n : n < 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10);

// Every candidate: { key, kind, text, vars, weight, apply(g, ctx) }. key keeps the same news from being sold twice.
export function gatherRumors(g, s, rng) {
  const out = [], push = (kind, key, vars, weight = 1, apply = null) => { const pool = RUMOR_TEXT[kind]; if (pool?.length) out.push({ kind, key, text: rng.pick(pool), vars, weight, apply }); };
  const k = g.kingdomOfSettlement(s);
  const towns = g.settlementsNear(s.x, s.y, 700, ['town']).filter(t => t !== s);
  const player = g.player && g.heroes[g.player.heroId];

  // 1. A lair nobody has marked yet.
  const lair = g.settlementsNear(s.x, s.y, 520, ['hideout']).filter(h => !h.cleared && !g.player.known[h.id]).sort((a, b) => D(a, s) - D(b, s))[0];
  if (lair) {
    const near = nearestName(g, lair.x, lair.y);
    push('hideout', 'lair:' + lair.id, { dir: cap(direction(lair.x - s.x, lair.y - s.y)), place: lair.name, near: near?.name || s.name }, 3,
      (g, ctx) => { g.player.known[lair.id] = true; ctx.markSettlementsDirty?.(); return 'lair'; });
  }
  // 2. Lords on the road, and sieges.
  const lords = Object.values(g.parties).filter(p => p.kind === 'lord' && p.leader && g.heroes[p.leader]?.alive && D(p, s) < 650 && !p.inSettlement);
  for (const p of rng.shuffle(lords.slice()).slice(0, 2)) {
    const near = nearestName(g, p.x, p.y);
    if (near) push('lord', 'lord:' + p.leader + ':' + Math.floor(g.day / 3), { lord: g.heroes[p.leader].name, count: roundish(armyCount(g, p)), near: near.name }, 1.2);
  }
  const sieges = Object.values(g.parties).filter(p => p.besieging && g.settlements[p.besieging] && p.leader && D(p, s) < 900);
  for (const p of sieges.slice(0, 1)) push('siege', 'siege:' + p.besieging, { place: g.settlements[p.besieging].name, lord: g.heroes[p.leader]?.name || '?' }, 2.5);
  // 3. War and peace.
  if (k) {
    const enemy = (k.wars || []).map(id => g.kingdoms[id]).find(x => x?.alive !== false);
    if (enemy) push('war', 'war:' + k.id + ':' + enemy.id, { realm: k.name, enemy: enemy.name }, 1);
    else push('peace', 'peace:' + k.id + ':' + Math.floor(g.day / 20), { realm: k.name }, 0.5);
  }
  // 4. A castle short of men: you learn the count.
  const weak = g.settlementsNear(s.x, s.y, 520, ['castle']).map(c => ({ c, n: (c.garrison || []).reduce((a, t) => a + t.count, 0) })).filter(o => o.n < 70 && o.c.owner !== g.player.clan).sort((a, b) => a.n - b.n)[0];
  if (weak) push('weak', 'weak:' + weak.c.id + ':' + Math.floor(g.day / 7), { castle: weak.c.name, count: roundish(weak.n) }, 1.5,
    g => { weak.c.lastGarrisonSeen = weak.n; return 'garrison'; });
  // 5. Tournaments in the next week.
  for (const t of [s, ...towns].filter(x => x.kind === 'town')) {
    const phase = (g.day + (t.tournamentDay || 0)) % 21;
    if (phase < 4) { push('tourney_now', 'tn:' + t.id + ':' + Math.floor((g.day + (t.tournamentDay || 0)) / 21), { town: t.name }, 2); break; }
    if (phase >= 14) { push('tourney', 'tn:' + t.id + ':' + Math.floor((g.day + (t.tournamentDay || 0)) / 21 + 1), { town: t.name, days: 21 - phase }, 1.5); break; }
  }
  // 6. A raided village.
  const raided = g.settlementsNear(s.x, s.y, 500, ['village']).find(v => (v.raidedUntil || 0) > g.day);
  if (raided) push('raided', 'raid:' + raided.id + ':' + raided.raidedUntil, { village: raided.name }, 1.3);
  // 7. Lords in chains, and lords without a match (only of this realm, so the news is local).
  const realmLords = k ? Object.values(g.heroes).filter(h => h.alive && h.isLord && h.clan && g.clans[h.clan]?.kingdom === k.id && h.id !== g.player.heroId) : [];
  const captive = realmLords.find(h => h.prisonerOf && h.prisonerOf !== 'player');
  if (captive) {
    const holder = g.parties[captive.prisonerOf];
    const captor = holder?.leader ? g.heroes[holder.leader]?.name : holder?.name;
    if (captor) push('captive', 'cap:' + captive.id, { lord: captive.name, captor }, 1.2);
  }
  const ageOf = h => (g.day - h.birthDay) / DAYS_PER_YEAR;
  const unwed = realmLords.filter(h => !h.spouse && ageOf(h) >= 18 && ageOf(h) <= 36 && !h.prisonerOf);
  if (unwed.length) { const h = rng.pick(unwed); push('unwed', 'wed:' + h.id + ':' + Math.floor(g.day / 30), { lord: h.name, clan: g.clans[h.clan]?.name || '' }, 0.8); }
  // 8. A loaded caravan.
  const cv = Object.values(g.parties).find(p => p.kind === 'caravan' && p.owner !== 'player' && D(p, s) < 300 && p.target?.type === 'settlement' && g.settlements[p.target.id] && g.settlements[p.home]);
  if (cv) push('caravan', 'cv:' + cv.id, { town: g.settlements[cv.home].name, dest: g.settlements[cv.target.id].name }, 0.8);
  // 9. Who is doing well, who is not.
  if (towns.length >= 2) {
    const sorted = towns.slice().sort((a, b) => (b.prosperity || 0) - (a.prosperity || 0));
    if ((sorted[0].prosperity || 0) > 6000) push('rich', 'rich:' + sorted[0].id + ':' + Math.floor(g.day / 30), { town: sorted[0].name }, 0.6);
    const low = sorted[sorted.length - 1];
    if ((low.prosperity || 0) < 2600) push('poor', 'poor:' + low.id + ':' + Math.floor(g.day / 30), { town: low.name }, 0.6);
  }
  // 10. What they say about you.
  if (player) {
    const tier = g.clans[g.player.clan]?.tier || 0;
    push(tier >= 2 ? 'fame_hi' : 'fame_lo', 'fame:' + tier, { player: player.name }, 0.5);
    for (const b of bounties(g).slice(0, 1)) push('bounty', 'bty:' + b.kid + ':' + b.gold, { realm: b.k.name, gold: b.gold }, 2);
  }
  return out;
}

const cap = s => (s ? s[0].toLocaleUpperCase('tr') + s.slice(1) : s);

// One rumour for the price of a drink: something you have not heard yet, weighted towards what matters.
export function pickRumor(g, s, rng) {
  const heard = g.player.heardRumors || [];
  const all = gatherRumors(g, s, rng);
  const fresh = all.filter(r => !heard.includes(r.key));
  const pool = fresh.length ? fresh : [];
  if (!pool.length) return null;
  let total = pool.reduce((a, r) => a + r.weight, 0), roll = rng.next() * total;
  for (const r of pool) { roll -= r.weight; if (roll <= 0) return r; }
  return pool[pool.length - 1];
}
export function heardRumor(g, r) {
  const h = (g.player.heardRumors ||= []); h.push(r.key); if (h.length > 40) h.shift();
}
