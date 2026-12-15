// Guards at a lord's gate: a bribe can buy a pair of eyes inside for a while, and a sweet tongue can talk
// one into deserting. Both are long shots on purpose, so they spice the game without bending it.
import { t as Tt } from '../i18n/index.js';
import { TROOPS } from '../data/troops.js';
import { healthyCount, addTroops } from './game.js';
import { perkEffects } from './player.js';

const hero = g => g.heroes[g.player.heroId];
const ownerHero = (g, s) => g.heroes[g.clans[s.owner]?.leader];
const playerKingdom = g => g.playerKingdomId ? g.playerKingdomId() : null;
const ownerKingdom = (g, s) => g.kingdomOfClan(s.owner)?.id || null;

export function bribeCost(g, s) {
  const base = 120 + Math.min(400, (s.prosperity || 2000) / 25);
  return Math.max(30, Math.round(base * Math.max(0.4, 1 + (perkEffects(g).bribe || 0))));
}
// chance that a guard takes the money and actually keeps his word
export function bribeOdds(g, s) {
  const h = hero(g), sk = h?.skills || {};
  const own = ownerHero(g, s);
  let c = 0.25 + (sk.roguery || 0) / 500 + (sk.charm || 0) / 900;
  c += (60 - (s.loyalty ?? 60)) / 250;          // an unhappy town sells its secrets
  if (own && own.clan === g.player.clan) c = 0;  // your own men need no bribe
  return Math.max(0, Math.min(0.7, c));
}
// the best man in the garrison who could plausibly be swayed (never the elite)
export function guardTroop(s) {
  let best = null;
  for (const st of s.garrison || []) {
    const t = TROOPS[st.id]; if (!t || st.count - (st.wounded || 0) < 2 || t.tier > 4) continue;
    if (!best || t.tier > TROOPS[best.id].tier) best = st;
  }
  return best;
}
export function desertOdds(g, s) {
  const h = hero(g), sk = h?.skills || {};
  const own = ownerHero(g, s);
  if (own && own.clan === g.player.clan) return 0;
  let c = 0.06 + (sk.charm || 0) / 600 + (sk.leadership || 0) / 900 + (g.clans[g.player.clan]?.renown || 0) / 8000;
  c += Math.max(0, 50 - (s.loyalty ?? 60)) / 200;
  if (own && (own.relation || 0) < -10) c += 0.05;
  const pk = playerKingdom(g), ok = ownerKingdom(g, s);
  if (pk && ok && pk !== ok && g.atWar(pk, ok)) c += 0.08; // he might fancy the winning side
  return Math.max(0, Math.min(0.45, c));
}
export function canTryGuard(g, s) { return (s.guardTried ?? -1) < g.day; }

// one roll for a bribe; returns { ok, caught }
export function tryBribe(g, s, roll = Math.random()) {
  s.guardTried = g.day;
  const odds = bribeOdds(g, s);
  if (roll < odds) {
    g.player.informants = g.player.informants || {};
    g.player.informants[s.id] = g.day + 20;
    return { ok: true, caught: false };
  }
  return { ok: false, caught: roll > 1 - (1 - odds) * 0.35 };
}
// one roll to talk a guard into deserting; on success he joins the player's party
export function tryDesert(g, p, s, roll = Math.random()) {
  s.guardTried = g.day;
  const st = guardTroop(s); if (!st) return { ok: false, caught: false, none: true };
  const odds = desertOdds(g, s);
  if (roll < odds) {
    st.count -= 1;
    addTroops(p, st.id, 1);
    return { ok: true, caught: false, troop: st.id };
  }
  return { ok: false, caught: roll > 1 - (1 - odds) * 0.45 };
}

// a daily word from each guard the player has bought
export function informantReports(g) {
  const inf = g.player?.informants; if (!inf) return;
  for (const [sid, until] of Object.entries(inf)) {
    const s = g.settlements[sid];
    if (!s || g.day > until || s.owner === g.player.clan) {
      delete inf[sid];
      if (s && s.owner !== g.player.clan) g.notify(Tt('{p1} içindeki muhafızdan artık haber gelmiyor.', { p1: s.name }), 'info', { type: 'settlement', id: s.id });
      continue;
    }
    const gar = (s.garrison || []).reduce((a, t) => a + t.count, 0);
    const lines = [];
    if (s.siege) lines.push('surların önünde kuşatma var');
    let army = null, men = 0;
    for (const q of Object.values(g.parties)) {
      if (q.kind !== 'lord' || !q.leader || Math.hypot(q.x - s.x, q.y - s.y) > 90) continue;
      const n = healthyCount(q); if (n > men) { men = n; army = q; }
    }
    if (army && men >= 40) lines.push(Tt('{p1} {p2} kişiyle yakınlarda', { p1: g.heroes[army.leader]?.name || 'bir bey', p2: men }));
    const last = s.lastGarrisonSeen;
    if (last != null && Math.abs(gar - last) >= Math.max(15, last * 0.25)) lines.push(Tt('garnizon {p1} kişiden {p2} kişiye {p3}', { p1: last, p2: gar, p3: gar > last ? 'çıktı' : 'düştü' }));
    s.lastGarrisonSeen = gar;
    if (lines.length) g.notify(Tt('{p1} muhafızından haber: {p2}.', { p1: s.name, p2: lines.join(', ') }), 'info', { type: 'settlement', id: s.id });
  }
}
