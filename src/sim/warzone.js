// War is felt far from the battlefield: bread costs more, roads fill with deserters and robbers, towns stop
// growing. Peace slowly pays it back. One number per place, warPressure 0..1, drives all of it.
import { t as Tt } from '../i18n/index.js';
import { clamp } from '../core/rng.js';
import { GOODS } from '../data/goods.js';

const WAR_GOODS = new Set(['horses', 'iron_ore', 'tools', 'leather', 'hides', 'hardwood', 'salt']);

export function warPressure(g, s) {
  const k = g.kingdomOfSettlement(s);
  if (!k || !(k.wars || []).length) return 0;
  const c = s._wz, siege = !!s.siege, raided = g.day < (s.raidedUntil || 0);
  if (c && c.day === g.day && c.realm === k && c.wars === k.wars.length &&
      c.siege === siege && c.raided === raided) return c.v;
  let v = 0.35 + 0.15 * (k.wars.length - 1);
  // enemy banners nearby push it up; a town under siege is the front itself
  let foes = 0;
  for (const p of g._marketLords || Object.values(g.parties)) {
    if (p.kind !== 'lord' || Math.abs(p.x - s.x) > 420 || Math.abs(p.y - s.y) > 420) continue;
    const pk = g.partyKingdomId(p); if (pk && k.wars.includes(pk) && ++foes === 5) break;
  }
  v += Math.min(0.4, foes * 0.08);
  if (s.siege) v += 0.3;
  if (g.day < (s.raidedUntil || 0)) v += 0.15;
  v = clamp(v, 0, 1);
  Object.defineProperty(s, '_wz', { value: { day: g.day, v, realm:k, wars:k.wars.length, siege, raided }, writable: true, enumerable: false, configurable: true });
  return v;
}
// what war does to a price here
export function warPriceMul(g, s, gid) {
  const w = warPressure(g, s); if (!w) return 1;
  const cat = GOODS[gid]?.category;
  if (cat === 'food') return 1 + 0.4 * w;
  if (WAR_GOODS.has(gid)) return 1 + 0.6 * w;
  if (cat === 'luxury') return 1 - 0.2 * w; // nobody buys velvet with the enemy at the gates
  return 1 + 0.1 * w;
}
// daily nudge to a town's wealth: peace grows it, war bleeds it
export function prosperityDrift(g, s) {
  const w = warPressure(g, s);
  return w ? -1.4 * w : 1.6;
}
// how much more often robbers gather on the roads
export const banditMul = (g, s) => 1 + 1.2 * warPressure(g, s);
// deserters drift away from armies when a war drags on
export function deserterChance(g, s) {
  const w = warPressure(g, s); if (w < 0.5) return 0;
  return 0.006 * w;
}
export function warNote(g, s) {
  const w = warPressure(g, s);
  if (!w) return null;
  return Tt(w > 0.7 ? 'Cephe hattı: ekmek ve at pahalı, yollar tehlikeli.' : w > 0.45 ? 'Savaş yakın: fiyatlar yüksek, kaçaklar dolaşıyor.' : 'Diyar savaşta: fiyatlar biraz yükseldi.');
}
