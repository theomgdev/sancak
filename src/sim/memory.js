// Lords' memory: beside the relation number, a lord remembers a few concrete things you did to him.
// The strongest memory colours the first line of every talk, fades with time (slower in a vengeful
// man), can turn into a duel challenge (a grudge) or a favour (gratitude), and shows in the encyclopedia.

import { t as Tt } from '../i18n/index.js';
import { familyGreeting, rememberHouse, redeemHouseFavour } from './houses.js';

export const MEMORY_KINDS = {
  raided: { w: -3, say: p => (p = villageName(p)) ? Tt('{p1} köyümü yaktın. Dumanını hâlâ görüyorum.', { p1: p }) : Tt('Köyümü yaktın. Dumanını hâlâ görüyorum.'), line: p => (p = villageName(p)) ? Tt('{p1} köyünü yaktın', { p1: p }) : Tt('Köyünü yaktın') },
  captured: { w: -2, say: () => 'Beni zincire vurduğun günü unutmadım.', line: () => 'Onu esir aldın' },
  defeated: { w: -1, say: () => 'Meydanda beni yendin. Bir daha olmayacak.', line: () => 'Onu savaşta yendin' },
  blackmail: { w: -3, say: () => 'Bana şantaj yapan adamla aynı sofraya oturuyorum. Ne günlere kaldık.', line: () => 'Ona şantaj yaptın' },
  lied: { w: -2, say: () => 'Bana yüzüme baka baka yalan söyledin.', line: () => 'Yalanın ortaya çıktı' },
  betrayed: { w: -3, say: () => 'Yeminini bozan adam. Senden ne beklenir ki?', line: () => 'Ona verdiğin yemini bozdun' },
  slandered: { w: -2, say: () => 'Hakkımda o sözleri senin yaydığını biliyorum.', line: () => 'Hakkında iftira yaydın' },
  freed: { w: 3, say: () => 'Beni fidyesiz bıraktın. Bu borcu unutmadım.', line: () => 'Onu fidyesiz bıraktın' },
  aided: { w: 2, say: () => 'O savaşta yanımda durdun. Kılıcın bana kalkan oldu.', line: () => 'Savaşta yanında durdun' },
  bested: { w: 1, say: () => 'Turnuvada beni yenen sendin. Hakkını veririm, iyi dövüştün.', line: () => 'Turnuvada onu yendin' },
  lured: { w: -2, say: () => 'Adamlarımı arkamdan parayla ayarttın. Bunu bir asker yapmaz.', line: () => 'Askerlerini ayarttın' },
  pledged: { w: 2, say: () => 'Sofranda verdiğim sözü unutmadım. Çağırırsan gelirim.', line: () => 'Ziyafetinde sana söz verdi' },
  oath: { w: 1, say: () => 'Önümde diz çöktüğün günü hatırlıyorum.', line: () => 'Ona yemin ettin' },
  bridge: { w: 2, say: p => Tt('{p1} köprüsünü kendi kesenden onarttın. Halkım adını hayırla anıyor.', { p1: p || 'Benim' }), line: p => Tt('{p1} köprüsünü onarttın', { p1: p || 'Onun' }) },
  honoured: { w: 2, say: p => Tt('{p1} yolunda bana gösterdiğin saygıyı unutmadım.', { p1: p || '' }), line: p => Tt('{p1} yolunda ona saygı gösterdin', { p1: p || '' }) },
  scorned: { w: -2, say: p => Tt('{p1} salonunda beni küçük düşürdün. Atalarımın önünde.', { p1: p || '' }), line: p => Tt('{p1} salonunda onu küçük düşürdün', { p1: p || '' }) },
  kept: { w: 2, say: () => 'Elinde beni yıkacak bir söz vardı ve sustun. Bunu kimse yapmazdı.', line: () => 'Sırrını bildin ve sakladın' },
};
export const MAX_MEMORIES = 3;

// How long a memory takes to fade: a merciful man forgives within months, a vengeful one carries it for years.
export function fadeDays(h) {
  const t = h?.traits || {};
  return Math.round(180 * (1 - 0.25 * (t.mercy || 0)) * (1 + 0.15 * Math.max(0, -(t.honor || 0))));
}
export function weightOf(g, h, m) {
  const k = MEMORY_KINDS[m.kind]; if (!k) return 0;
  const left = Math.max(0, 1 - (g.day - m.day) / fadeDays(h));
  return k.w * (m.n || 1) * left;
}

// old saves kept the place as 'X köyümü'; the name alone is what we want now
const villageName = p => (p || '').replace(/ köyümü$/, '');
export function remember(g, h, kind, place) {
  if (!h || h.isPlayer || !MEMORY_KINDS[kind]) return;
  rememberHouse(g, h, kind, place);
  const actor = g.player?.heroId;
  // The heir's first encounter starts a fresh personal ledger. Older
  // witnesses' memories live on in the family account.
  const list = (h.memories || []).filter(m => !m.actor || m.actor === actor);
  h.memories = list;
  const same = list.find(m => m.kind === kind);
  if (same) { same.day = g.day; same.n = Math.min(3, (same.n || 1) + 1); if (place) same.place = place; }
  else list.push({ kind, day: g.day, place: place || null, n: 1, actor });
  if (same && actor) same.actor = actor;
  // keep the strongest few; old faint ones drop out
  list.sort((a, b) => Math.abs(weightOf(g, h, b)) - Math.abs(weightOf(g, h, a)));
  list.length = Math.min(list.length, MAX_MEMORIES);
}

export function memoriesOf(g, h) {
  return (h?.memories || []).filter(m => !m.actor || m.actor === g.player?.heroId)
    .map(m => ({ ...m, w: weightOf(g, h, m) })).filter(m => Math.abs(m.w) >= 0.25)
    .sort((a, b) => Math.abs(b.w) - Math.abs(a.w));
}
export function strongest(g, h) { return memoriesOf(g, h)[0] || null; }

// The line a lord opens with when a memory outweighs the usual greeting.
export function memoryGreeting(g, h) {
  const m = strongest(g, h); if (!m || Math.abs(m.w) < 0.8) return familyGreeting(g, h);
  return Tt(MEMORY_KINDS[m.kind].say(m.place));
}
export function memoryLine(m) {
  const k = MEMORY_KINDS[m.kind]; const ago = m.ago != null ? m.ago : null;
  return Tt(k.line(m.place)) + (m.n > 1 ? ' ' + Tt('({p1} kez)', { p1: m.n }) : '') + (ago != null ? (' ' + Tt('· {p1} gün önce', { p1: ago })) : '');
}

// A brave man with a deep grudge throws down the gauntlet, once a season.
export function wantsDuel(g, h) {
  const m = strongest(g, h);
  if (!m || m.w > -2.2 || (h.traits?.valor || 0) < 1) return null;
  if (h.duelAsked && g.day - h.duelAsked < 90) return null;
  return m;
}
// Your own fighting power against his: returns {won, chance}. Winning settles the grudge.
export function duelOdds(meP, hisP) { return Math.max(0.12, Math.min(0.88, 0.5 + (meP - hisP) / 220)); }
export function settleDuel(g, h, won) {
  h.duelAsked = g.day;
  // either way the grudge is answered with steel and laid to rest
  h.memories = (h.memories || []).filter(m => MEMORY_KINDS[m.kind].w > 0);
  h.relation = Math.min(100, (h.relation || 0) + (won ? 12 : 4));
  if (won) remember(g, h, 'bested');
}
export function refuseDuel(g, h) { h.duelAsked = g.day; h.relation = Math.max(-100, (h.relation || 0) - 6); }

// Gratitude can be called in once: he answers with men or silver, and the debt is paid.
export function canCallFavour(g, h) {
  const m = strongest(g, h);
  return !!(m && m.w >= 1.8 && !(h.favourUsed && g.day - h.favourUsed < 120));
}
export function callFavour(g, h, clanGold) {
  h.favourUsed = g.day;
  const m = strongest(g, h);
  redeemHouseFavour(g, h, m);
  h.memories = (h.memories || []).filter(x => x.kind !== m.kind);
  const gold = Math.max(200, Math.min(2000, Math.round((clanGold || 0) * 0.06)));
  return { gold, kind: m.kind };
}
