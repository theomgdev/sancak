// Bounty hunters. When a realm's tally against you passes a line, a price goes on your head and small, fast
// bands of riders come looking. You can pay the price in one of the realm's towns and walk clean, or meet
// the riders and send them home. They only ride while there is a price; they shadow you when you are too
// strong and strike when you look weak.
import { t as Tt } from '../i18n/index.js';
import { clamp } from '../core/rng.js';
import { troopCount, addTroops } from './game.js';

export const BOUNTY_AT = 30;            // crime tally where a price is set
export const MAX_HUNTERS = 2;           // bands abroad at once, in all realms
export const bountyOf = (g, kid) => { const c = (g.player.crimes || {})[kid] || 0; return c >= BOUNTY_AT ? Math.round(c * 12) : 0; };
export function bounties(g) {
  return Object.keys(g.player.crimes || {}).map(kid => ({ kid, gold: bountyOf(g, kid), k: g.kingdoms[kid] })).filter(b => b.gold > 0 && b.k);
}
export const huntersOut = g => Object.values(g.parties).filter(p => p.kind === 'hunter');

// a band of riders, sized to the company it hunts (but never an army)
export function hunterBand(playerMen, rng) {
  const n = clamp(Math.round(playerMen * rng.float(0.7, 1.1)), 6, 40);
  const riders = Math.ceil(n * 0.6), foot = n - riders;
  const out = [['merc_rider', riders]];
  if (foot) out.push([rng.chance(0.5) ? 'merc_xbow' : 'merc_spear', foot]);
  if (n >= 20) out.push(['merc_knight', Math.max(1, Math.round(n / 15))]);
  return out;
}
// one roll a day: a realm with a price on you, and you within its reach, may send riders
export function hunterDue(g, rng, near) {
  if (huntersOut(g).length >= MAX_HUNTERS) return null;
  for (const b of bounties(g)) {
    if (huntersOut(g).some(p => p.kingdom === b.kid)) continue;
    if (!near(b.kid)) continue;
    if (rng.chance(0.2 + b.gold / 4000)) return b;
  }
  return null;
}
export function makeHunters(g, b, x, y, rng) {
  const pp = g.parties[g.player.partyId];
  const p = g.makeParty('hunter', x, y, { home: null, name: Tt('{p1} ödül avcıları', { p1: b.k.short || b.k.name }) });
  p.kingdom = b.kid; p.morale = 70; p.gold = rng.int(60, 200);
  for (const [id, n] of hunterBand(troopCount(pp), rng)) addTroops(p, id, n);
  return p;
}
// pay in one of the realm's towns: the tally is wiped, the riders go home
export function payBounty(g, kid) {
  const gold = bountyOf(g, kid); if (!gold || g.player.gold < gold) return false;
  g.player.gold -= gold; delete g.player.crimes[kid];
  for (const p of huntersOut(g)) if (p.kingdom === kid) g.removeParty(p);
  return gold;
}
export const HUNTER_SPEED = 1.15;
