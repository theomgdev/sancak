// Plague: rare, born in hungry and poor towns or behind long sieges, and carried along the roads.
// A town with plague loses prosperity and men; a party that lingers near it may fall ill, and wounds
// heal slowly while it does. A good surgeon halves the risk. A lord may close the gates: trade stops,
// but the sickness does not travel, and it burns out sooner.
import { RNG, hash, hashStr, clamp } from '../core/rng.js';

export const MAX_PLAGUES = 3;
export const SPREAD_R = 260;
export const NEAR_R = 22;            // how close counts as "breathing the same air"
export const SICK_DAYS = 8;
export const SICK_HEAL = 0.5;        // wounds heal half as fast while the company is sick

export const plagued = s => !!s?.plague && s.plague.immuneUntil == null;
export function plagues(g) { return Object.values(g.settlements).filter(s => s.kind === 'town' && plagued(s)); }

// the daily odds a healthy town catches it on its own
export function outbreakChance(g, s) {
  let c = 0.0006;
  if ((s.foodShortFrac || 0) > 0.3) c += 0.004;
  if ((s.prosperity || 1000) < 1500) c += 0.0015;
  if (s.siege && g.day * 24 + g.hour - s.siege.start > 10 * 24) c += 0.012;
  return c;
}
export function startPlague(g, s, rng, from = null) {
  s.plague = { since: g.day, until: g.day + rng.int(20, 40), quarantine: false, from };
  return s.plague;
}
// a lord with a cool head closes the gates; the player is asked
export function aiQuarantine(g, s, rng) {
  const lord = g.heroes[g.clans[s.owner]?.leader];
  const calc = lord?.traits?.calculating || 0, mercy = lord?.traits?.mercy || 0;
  return rng.next() < clamp(0.45 + calc * 0.15 + mercy * 0.05, 0.1, 0.9);
}
export function setQuarantine(g, s, on) {
  if (!plagued(s) || s.plague.quarantine === on) return;
  s.plague.quarantine = on;
  if (on) s.plague.until = g.day + Math.max(5, Math.round((s.plague.until - g.day) * 0.7));
}
// one day of plague in the world; returns { started: [town], ended: [town], spread: [[from,to]] }
export function plagueDay(g, rng, isPlayerTown) {
  const out = { started: [], ended: [], spread: [] };
  const sick = plagues(g);
  for (const s of sick) {
    if (g.day >= s.plague.until) { s.plague = { until: 0, immuneUntil: g.day + 120 }; out.ended.push(s); continue; }
    s.prosperity = Math.max(500, (s.prosperity || 1000) - (s.plague.quarantine ? 9 : 6));
    if (g.day % 3 === 0) for (const t of s.garrison || []) {
      if (t.count <= 0) continue;
      const raw = t.count * 0.025;
      const k = Math.min(t.count, Math.floor(raw) + (rng.next() < (raw - Math.floor(raw)) ? 1 : 0));
      t.count -= k; t.wounded = Math.min(t.wounded || 0, t.count);
    }
  }
  let count = plagues(g).length;
  for (const s of plagues(g)) {
    if (s.plague.quarantine) continue;
    for (const o of Object.values(g.settlements)) {
      if (count >= MAX_PLAGUES) break;
      if (o.kind !== 'town' || plagued(o) || o === s || (o.plague?.immuneUntil || 0) > g.day) continue;
      if (Math.hypot(o.x - s.x, o.y - s.y) > SPREAD_R) continue;
      if (rng.next() < 0.015) { startPlague(g, o, rng, s.id); out.spread.push([s, o]); count++; }
    }
  }
  for (const s of Object.values(g.settlements)) {
    if (count >= MAX_PLAGUES) break;
    if (s.kind !== 'town' || plagued(s) || (s.plague?.immuneUntil || 0) > g.day) continue;
    if (rng.next() < outbreakChance(g, s)) { startPlague(g, s, rng); out.started.push(s); count++; }
  }
  for (const s of [...out.started, ...out.spread.map(x => x[1])]) {
    if (isPlayerTown && isPlayerTown(s)) s.plague.ask = true;
    else if (aiQuarantine(g, s, rng)) setQuarantine(g, s, true);
  }
  return out;
}
// the player's company near a sick town: risk of falling ill, lowered by the surgeon's skill
export function sickRisk(med) { return clamp(0.22 * (1 - med / 300), 0.03, 0.22); }
export function nearPlague(g, p) {
  return plagues(g).find(s => Math.hypot(s.x - p.x, s.y - p.y) <= NEAR_R || p.inSettlement === s.id) || null;
}
export function catchSickness(g, p, med, rng) {
  if ((g.player.sickUntil || 0) > g.day) return null;
  const s = nearPlague(g, p); if (!s) return null;
  if (rng.next() >= sickRisk(med)) return null;
  g.player.sickUntil = g.day + SICK_DAYS;
  let hit = 0;
  for (const t of p.troops) { const k = Math.floor((t.count - t.wounded) * 0.06); t.wounded += k; hit += k; }
  return { town: s, hit };
}
export const healMul = g => ((g.player.sickUntil || 0) > g.day ? SICK_HEAL : 1);
