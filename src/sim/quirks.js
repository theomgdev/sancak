// A lord's pastime: falcons, chess, roses, old songs. Worked out from the lord's id, so every lord has one
// from the day they were born and old saves need nothing new. Talking about it now and then warms them a
// little (more if you know the subject); the gift they prize warms them a lot.
import { QUIRKS } from '../data/quirks.js';
import { hash, hashStr } from '../core/rng.js';

export const CHAT_EVERY = 5, GIFT_EVERY = 10;
export function quirkOf(h) {
  if (!h || h.isPlayer || !h.isLord) return null;
  return QUIRKS[hash(hashStr(h.id), 31) % QUIRKS.length];
}
export const canChat = (g, h) => !!quirkOf(h) && g.day - (h.quirkChat ?? -99) >= CHAT_EVERY;
export const canGift = (g, h) => { const q = quirkOf(h); return !!q && (g.player.inventory?.goods?.[q.good] || 0) > 0 && g.day - (h.quirkGift ?? -99) >= GIFT_EVERY; };
// The talk itself: a skill of yours that bears on it decides whether it lands. Returns { ok, rel }.
export function chatAbout(g, h, me, roll) {
  const q = quirkOf(h); h.quirkChat = g.day;
  const ok = (me.skills?.[q.skill] || 0) + roll * 60 >= 70;
  return { ok, rel: ok ? 3 : 1, line: ok ? q.ok : q.meh };
}
export function giveQuirkGift(g, h) {
  const q = quirkOf(h), inv = g.player.inventory.goods;
  inv[q.good]--; if (inv[q.good] <= 0) delete inv[q.good];
  h.quirkGift = g.day;
  return 6;
}
