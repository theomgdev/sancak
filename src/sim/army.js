// Player-led armies: summon vassal lords of your realm with influence, keep the host together
// (cohesion), march as one, fight as one. Followers already know how to trail a leader (sim.js);
// this module owns who may be called, what it costs, and how the host frays.
import { t as Tt } from '../i18n/index.js';
import { clamp, dist } from '../core/rng.js';
import { healthyCount, partyPower, troopCount } from './game.js';

export const ARMY_RANGE = 320;          // map units; lords further away won't answer a summons
export const BOOST_COST = 15;           // influence for +BOOST_GAIN cohesion
export const BOOST_GAIN = 15;
export const ARMY_SPEED_CAP = 5.5;      // same cap followers have

const P = g => g.parties[g.player.partyId];
export function playerClanOf(g) { return g.clans[g.player.clan]; }

export function armyState(g) {
  return (g.player.armyState ||= { cohesion: 100, formed: null, log: [] });
}

/** Parties currently marching under the player's banner. Cleans stale ids as a side effect. */
export function armyMembers(g) {
  const pid = g.player.partyId;
  const ids = (g.player.army || []).filter(id => { const q = g.parties[id]; return q && q.army === pid && q.leader && g.heroes[q.leader]?.alive; });
  g.player.army = ids;
  return ids.map(id => g.parties[id]);
}
export function hasArmy(g) { return armyMembers(g).length > 0; }

// Keep the full muster on the army roster, but count only banners able to
// take part here. At a siege they have to reach the camp before the assault.
export function fieldArmy(g, opponent) {
  const p = P(g);
  return armyMembers(g).filter(q => q !== opponent && !q.inSettlement && !q.prisonerHold &&
    !q.hidden && !g.heroes[q.leader].prisonerOf && healthyCount(q) > 0 &&
    (p.besieging ? q.besieging === p.besieging && dist(p.x,p.y,q.x,q.y) <= 4
      : !q.besieging && dist(p.x,p.y,q.x,q.y) <= 40));
}

export function armyTotals(g, ms = armyMembers(g)) {
  const p = P(g);
  let men = healthyCount(p), wounded = troopCount(p) - healthyCount(p), power = partyPower(p, g);
  for (const q of ms) { men += healthyCount(q); wounded += troopCount(q) - healthyCount(q); power += partyPower(q, g); }
  return { men, wounded, power, parties: ms.length + 1 };
}

/** Why a lord can or can't be called, and what it would cost. */
export function summonInfo(g, q) {
  const p = P(g); const h = q.leader ? g.heroes[q.leader] : null;
  const out = { ok: false, cost: 0, reason: '', rows: [] };
  const kid = g.playerKingdomId();
  if (!kid) { out.reason = 'Ordu toplamak için bir krallığa bağlı olmalısın.'; return out; }
  if (!h || !h.alive || q.kind !== 'lord') { out.reason = 'Bu birlik bir soyluya bağlı değil.'; return out; }
  if (g.partyKingdomId(q) !== kid) { out.reason = 'Senin krallığından değil.'; return out; }
  if (q.army === p.id) { out.reason = 'Zaten ordunda.'; return out; }
  if (q.army && g.parties[q.army]) { out.reason = 'Başka bir orduya katılmış.'; return out; }
  if (q.besieging) { out.reason = 'Bir kuşatmada.'; return out; }
  if (h.prisonerOf) { out.reason = 'Esir düşmüş.'; return out; }
  const d = dist(p.x, p.y, q.x, q.y);
  if (d > ARMY_RANGE) { out.reason = 'Çağrının ulaşamayacağı kadar uzakta.'; return out; }
  const n = healthyCount(q);
  if (n < 12) { out.reason = 'Birliği savaşa çıkamayacak kadar zayıf.'; return out; }
  if ((h.relation || 0) < -25) { out.reason = 'Senin sancağının altında yürümeyi reddeder.'; return out; }
  const base = 10, men = n / 9, far = d / 40;
  const rel = clamp(1 - (h.relation || 0) / 220, 0.6, 1.3);
  const own = q.clan === g.player.clan ? 0.5 : 1;
  const k = g.kingdoms[kid]; const ruler = k && k.ruler === g.player.clan ? 0.8 : 1;
  out.rows = [['Temel çağrı', base], ['Askerleri', +men.toFixed(1)], ['Uzaklık', +far.toFixed(1)]];
  if (rel !== 1) out.rows.push([rel < 1 ? Tt('İlişki ({p1})', { p1: h.relation }) : Tt('Soğukluk ({p1})', { p1: h.relation }), +((base + men + far) * (rel - 1)).toFixed(1)]);
  if (own !== 1) out.rows.push(['Kendi hanedanın', +(-(base + men + far) * rel * 0.5).toFixed(1)]);
  if (ruler !== 1) out.rows.push(['Hükümdar buyruğu', +(-(base + men + far) * rel * own * 0.2).toFixed(1)]);
  out.cost = Math.max(4, Math.round((base + men + far) * rel * own * ruler));
  out.dist = d; out.men = n;
  out.ok = true;
  return out;
}

/** Lords that could hear the call, nearest first, with their summon info. */
export function candidates(g) {
  const p = P(g); if (!p) return [];
  const out = [];
  for (const q of Object.values(g.parties)) {
    if (q.kind !== 'lord' || q === p) continue;
    if (g.partyKingdomId(q) !== g.playerKingdomId()) continue;
    const d = dist(p.x, p.y, q.x, q.y); if (d > ARMY_RANGE * 1.6) continue;
    out.push({ q, d, info: summonInfo(g, q) });
  }
  return out.sort((a, b) => (b.info.ok - a.info.ok) || a.d - b.d);
}

export function summon(g, q) {
  const info = summonInfo(g, q); const c = playerClanOf(g);
  if (!info.ok) return { ok: false, reason: info.reason };
  if ((c.influence || 0) < info.cost) return { ok: false, reason: Tt('{p1} nüfuz gerekir.', { p1: info.cost }) };
  c.influence -= info.cost;
  const st = armyState(g);
  if (!hasArmy(g)) { st.cohesion = 100; st.formed = g.day; st.log = []; g.chronicle(Tt('{p1} sancağının altında bir ordu toplamaya başladı.', { p1: g.heroes[g.player.heroId]?.name })); }
  q.army = g.player.partyId; q.follow = g.player.partyId; q.mode = 'army'; q.besieging = null;
  (g.player.army ||= []).push(q.id);
  const h = g.heroes[q.leader]; if (h) h.relation = (h.relation || 0) + 1;
  st.log.unshift({ day: g.day, text: Tt('{p1} çağrıya uydu (−{p2} nüfuz).', { p1: h?.name || 'Bir soylu', p2: info.cost }) });
  return { ok: true, cost: info.cost };
}

export function release(g, q, why = 'serbest bırakıldı') {
  if (!q) return;
  q.army = null; q.follow = null; q.mode = 'idle'; q.path = null; q.target = null;
  g.player.army = (g.player.army || []).filter(id => id !== q.id);
  const st = armyState(g); const h = g.heroes[q.leader];
  st.log.unshift({ day: g.day, text: Tt('{p1} ordudan ayrıldı: {p2}.', { p1: h?.name || 'Bir soylu', p2: why }) });
}

export function disband(g, why = 'Ordu dağıtıldı.') {
  for (const q of armyMembers(g)) release(g, q, 'ordu dağıldı');
  g.player.army = [];
  const st = armyState(g); st.formed = null; st.cohesion = 100;
  g.notify(why, 'war');
}

export function boost(g) {
  const c = playerClanOf(g); const st = armyState(g);
  if ((c.influence || 0) < BOOST_COST) return false;
  c.influence -= BOOST_COST; st.cohesion = Math.min(100, st.cohesion + BOOST_GAIN);
  st.log.unshift({ day: g.day, text: Tt('Beylere ziyafet ve hil\'at: birlik +{p1} (−{p2} nüfuz).', { p1: BOOST_GAIN, p2: BOOST_COST }) });
  return true;
}

/** Daily fraying of the host, itemised so the UI can explain it. */
export function cohesionRows(g) {
  const ms = armyMembers(g); const rows = [];
  if (!ms.length) return rows;
  rows.push(['Her günün yorgunluğu', -2]);
  if (ms.length > 3) rows.push([Tt('Kalabalık ordu ({p1} bey)', { p1: ms.length }), -0.5 * (ms.length - 3)]);
  const starving = ms.filter(q => q.starving || (q.food != null && q.food <= 0)).length;
  if (starving) rows.push([Tt('Aç kalan birlikler ({p1})', { p1: starving }), -1.5 * starving]);
  const p = P(g); if (p.starving) rows.push(['Senin bölüğün aç', -2]);
  const kid = g.playerKingdomId(); const k = g.kingdoms[kid];
  const atWar = k && Object.values(g.kingdoms).some(o => o !== k && g.atWar(kid, o.id));
  if (!atWar) rows.push(['Barış zamanı: beyler evlerini özlüyor', -1.5]);
  const lead = g.heroes[g.player.heroId]?.skills?.leadership || 0;
  if (lead > 40) rows.push([Tt('Önderlik ({p1})', { p1: lead }), +Math.min(1.5, (lead - 40) / 80).toFixed(2)]);
  if (k && k.ruler === g.player.clan) rows.push(['Hükümdarın ordusu', +0.5]);
  return rows;
}

export function armyDay(g) {
  const ms = armyMembers(g); const st = armyState(g);
  if (!ms.length) { if (st.formed != null) { st.formed = null; st.cohesion = 100; } return; }
  // a lord whose men are spent goes home to recover
  for (const q of ms) if (healthyCount(q) < 8) { release(g, q, 'adamları tükendi'); g.notify(Tt('{p1} adamları tükendiği için ordudan ayrıldı.', { p1: g.heroes[q.leader]?.name || 'Bir bey' }), 'war'); }
  // if the realm changed under us, everyone leaves
  if (!g.playerKingdomId()) return disband(g, 'Krallıktan ayrıldığın için ordun dağıldı.');
  const d = cohesionRows(g).reduce((a, r) => a + r[1], 0);
  st.cohesion = clamp(st.cohesion + d, 0, 100);
  if (st.cohesion <= 0) return disband(g, 'Ordunun birliği çözüldü: beyler kendi yollarına gitti.');
  if (st.cohesion < 25 && !st.warned) { st.warned = true; g.notify('Ordunun birliği zayıflıyor. Nüfuz harcayarak beyleri bir arada tutabilirsin.', 'war', { type: 'army' }); }
  if (st.cohesion >= 25) st.warned = false;
}
