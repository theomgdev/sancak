// A household corps draws from the current party. Its stacks take part in
// normal combat, casualties, payroll, promotion and prisoner exchange.
import { CORPS_TREES, TROOPS } from '../data/troops.js';
import { addTroops, removeTroops } from './game.js';
import { playerParty, playerClan } from './player.js';
import { recordDeed, freeParty } from './annals.js';

export const CORPS = { price: 1500, outfit: 20, drill: 3, xp: 20, tier: 1 };
export const INSIGNIA = {
  school: Object.keys(CORPS_TREES),
  charge: ['wolf', 'horse', 'eagle2', 'sun', 'crescent', 'tamga1'],
  field: ['azure', 'gules', 'vert', 'sable', 'purpure'],
  trim: ['or', 'argent'],
  dress: [1, 2, 3, 4],
};
export const corpsBanner = c => ({
  culture: 'steppe', field: c.field, field2: c.trim, division: 'plain',
  charge: c.charge, chargeT: c.trim, arrange: 'single', swallow: true,
});
export const canCommand = freeParty;
export const corpsLimit = g => 8 + 4 * playerClan(g).tier;

export function foundCorps(g, spec) {
  const p = g.player;
  if (!canCommand(g) || p.corps || p.gold < CORPS.price || playerClan(g).tier < CORPS.tier) return false;
  const name = typeof spec?.name === 'string' ? spec.name.normalize('NFC').trim().replace(/\s+/gu, ' ') : '';
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'-]{1,23}$/u.test(name)) return false;
  if (name.match(/[\p{L}\p{N}]/gu).length < 2) return false;
  const c = { name, founded: g.day };
  for (const [key, options] of Object.entries(INSIGNIA)) {
    const value = spec[key] ?? options[0];
    if (!options.includes(value)) return false;
    c[key] = value;
  }
  p.gold -= CORPS.price;
  p.corps = c;
  recordDeed(g, name + ' ocağı ilk sancağını açtı.', 'The corps of ' + name + ' unfurled its first banner.');
  return true;
}

export function muster(g) {
  const c = g.player.corps, recruits = [], drills = [];
  let count = 0, available = 0, trainees = 0, xp = 0;
  for (const st of playerParty(g)?.troops || []) {
    const tr = TROOPS[st.id], fit = st.count - st.wounded;
    if (!tr) continue;
    if (tr.tier === 1 && tr.faction === 'culture' && !tr.noble && fit > 0) {
      recruits.push(st);
      available += fit;
    }
    if (!c || tr.corps !== c.school) continue;
    count += st.count;
    if (fit <= 0 || !tr.xpToUpgrade) continue;
    // Don't charge for soldiers already ready for promotion or overfill their pool.
    const missing = fit * tr.xpToUpgrade - st.xp;
    if (missing <= 0) continue;
    const n = Math.ceil(missing / tr.xpToUpgrade), gain = Math.min(missing, n * CORPS.xp);
    drills.push({ st, gain });
    trainees += n;
    xp += gain;
  }
  const slots = Math.max(0, corpsLimit(g) - count);
  return { count, recruits, available, slots, drills, trainees, xp, cost: CORPS.drill * trainees };
}

// Transfer a proportional share of pooled XP. No new heads or free healing.
export function recruitCorps(g, n = 1) {
  const c = g.player.corps;
  if (!c || !canCommand(g) || !Number.isInteger(n) || n < 1 || g.player.gold < n * CORPS.outfit) return false;
  const p = playerParty(g), { recruits, available, slots } = muster(g);
  if (n > Math.min(available, slots)) return false;
  g.player.gold -= n * CORPS.outfit;
  for (const st of recruits) {
    const k = Math.min(n, st.count - st.wounded);
    const xp = k === st.count ? st.xp : Math.floor(st.xp * k / st.count);
    st.xp -= xp;
    removeTroops(p, st.id, k);
    addTroops(p, CORPS_TREES[c.school][0], k, 0, xp);
    n -= k;
    if (!n) break;
  }
  return true;
}

export function trainCorps(g) {
  const c = g.player.corps;
  if (!c || !canCommand(g) || c.trained === g.day) return false;
  const { cost, drills } = muster(g);
  if (!drills.length || g.player.gold < cost) return false;
  g.player.gold -= cost;
  for (const { st, gain } of drills) st.xp += gain;
  c.trained = g.day;
  return true;
}
