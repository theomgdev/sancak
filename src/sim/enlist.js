// Serving under another's banner: you and your few men march in a lord's company, draw a soldier's pay,
// fight his battles and climb the ranks. You can ask for leave once you have served a while, or run.
import { t as Tt } from '../i18n/index.js';
import { clamp, RNG, hash } from '../core/rng.js';
import { troopCount } from './game.js';
import { battlePractice } from './player.js';

export const RANKS = [
  { name: 'Acemi er', wage: 3, xp: 0 },
  { name: 'Er', wage: 5, xp: 120 },
  { name: 'Kıdemli er', wage: 8, xp: 350 },
  { name: 'Onbaşı', wage: 12, xp: 750 },
  { name: 'Sancaktar', wage: 18, xp: 1400 },
];
export const LEAVE_AFTER = 14;
export const MAX_OWN_MEN = 20;
const party = g => g.parties[g.player.partyId];

export function rankOf(g) { return RANKS[g.player.enlisted?.rank] || RANKS[0]; }
// Older service records can predate the promotion and battle counters.
// Normalize on use so loading alone does not rewrite a campaign.
function serviceRecord(g) {
  const e = g.player.enlisted;
  if (!e) return null;
  e.rank ??= 0; e.xp ??= 0; e.battles ??= 0; e.paid ??= 0;
  return e;
}
// can this lord take you on?
export function enlistCheck(g, h) {
  const lp = h && g.parties[h.party];
  if (!h?.alive || h.prisonerOf || !lp || lp.kind !== 'lord' || lp.leader !== h.id) return { ok: false, why: 'Bölüğün başında değil.' };
  if (g.player.enlisted) return { ok: false, why: 'Zaten bir sancağın altındasın.' };
  if (g.player.mercenaryOf || g.playerKingdomId?.()) return { ok: false, why: 'Bir krallığa bağlıyken başka bir beyin eri olamazsın.' };
  if ((g.player.army || []).length) return { ok: false, why: 'Önce kendi ordunu dağıt.' };
  if ((h.relation || 0) < -10) return { ok: false, why: '“Sana güvenmem.”' };
  if (troopCount(party(g)) > MAX_OWN_MEN) return { ok: false, why: Tt('“Bu kadar adamla gelen er olmaz, bey olur.” (En çok {p1} adamla yazılabilirsin.)', { p1: MAX_OWN_MEN }) };
  const k = g.kingdomOfClan?.(h.clan); const crime = k ? (g.player.crimes || {})[k.id] || 0 : 0;
  if (crime > 30) return { ok: false, why: '“Adın bu topraklarda kötüye çıkmış.”' };
  return { ok: true };
}
export function enlist(g, h) {
  const c = enlistCheck(g, h); if (!c.ok) return c;
  // Military service advances the clock without pitching a second camp.
  g.player.waiting=false; g.player.campSince=0; g.player.waitUntil=0; g.player.campPitched=false;
  g.player.enlisted = { lord: h.id, since: g.day, rank: 0, xp: 0, battles: 0, paid: 0 };
  const p = party(g); p.path = null; p.target = null; p.hidden = true; p.starving = false;
  return { ok: true };
}
// march with the lord: called every sim step
export function enlistedStep(g) {
  const e = g.player.enlisted; if (!e) return null;
  const h = g.heroes[e.lord], lp = h && g.parties[h.party];
  if (!h?.alive || !lp || lp.kind !== 'lord' || lp.leader !== h.id || h.prisonerOf) return discharge(g, 'lost');
  const p = party(g);
  p.x = lp.x; p.y = lp.y; p.path = null; p.target = null; p.moving = lp.moving; p.hidden = true;
  g.player.safeUntil = g.day * 24 + g.hour + 2; // the army's pickets keep road trash away from you
  return null;
}
export function enlistedDaily(g) {
  const e = serviceRecord(g); if (!e) return null;
  if (e.lastPaidDay === g.day) return null;
  e.lastPaidDay = g.day;
  const r = rankOf(g); g.player.gold += r.wage; e.paid += r.wage;
  e.xp += 6; // drill and the long march
  const h = g.heroes[e.lord]; if (h && g.day > e.since && (g.day - e.since) % 5 === 0) h.relation = clamp((h.relation || 0) + 1, -100, 100);
  return promote(g);
}
function promote(g) {
  const e = g.player.enlisted; const next = RANKS[e.rank + 1];
  if (next && e.xp >= next.xp) { e.rank++; return { promoted: next.name }; }
  return null;
}
// the lord fought; you were in the line
export function enlistedBattle(g, won, foeMen) {
  const e = serviceRecord(g); if (!e) return null;
  const rng = new RNG(hash(g.day, g.hour | 0, e.battles + 7));
  e.battles++; e.xp += 40 + (won ? 50 : 10) + Math.min(60, Math.round(foeMen / 3));
  // Service rank is separate from weapon practice. Only fighters already
  // fit at the start of this engagement learn from it.
  battlePractice(g, Math.min(120, foeMen * (won ? 1.5 : 0.8)), true);
  const me = g.heroes[g.player.heroId], hp = me.hp ?? 100;
  const hurt = Math.min(Math.max(0,hp - 10), rng.int(0, won ? 18 : 35));
  me.hp = hp - hurt;
  const share = won ? Math.round((10 + foeMen * 0.8) * (1 + e.rank * 0.5)) : 0; g.player.gold += share;
  const p = party(g); // your own men stand in the second line and take a few knocks
  if (!won) for (const t of p.troops) t.wounded = Math.min(t.count, t.wounded + Math.ceil(t.count * 0.2));
  return { won, hurt, share, ...(promote(g) || {}) };
}
export function canTakeLeave(g) { const e = g.player.enlisted; return !!e && g.day - e.since >= LEAVE_AFTER; }
export function discharge(g, how) {
  const e = serviceRecord(g); if (!e) return null;
  if (how === 'leave' && !canTakeLeave(g)) return null;
  const h = g.heroes[e.lord]; const p = party(g);
  g.player.enlisted = null; p.hidden = false; p.moving = false;
  g.player.waiting=false; g.player.waitUntil=0; g.player.campSince=0;
  g.player.safeUntil = g.day * 24 + g.hour + 4;
  const out = { how, rank: RANKS[e.rank].name, days: g.day - e.since, paid: e.paid, battles: e.battles, lord: h?.name };
  if (how === 'leave' && h) { h.relation = clamp((h.relation || 0) + 5 + e.rank * 2, -100, 100); out.renown = 2 + e.rank * 2; }
  if (how === 'desert') {
    if (h) h.relation = clamp((h.relation || 0) - 20, -100, 100);
    const k = h && g.kingdomOfClan?.(h.clan); if (k) { const c = (g.player.crimes ||= {}); c[k.id] = clamp((c[k.id] || 0) + 30, 0, 100); }
  }
  return out;
}
