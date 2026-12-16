// Tavern life: rounds of drink, feasts, the bard's songs about you, the house behind the tavern,
// and the odd folk who turn up only when a town is in the right mood.
// Everything here is plain numbers and text; the screens are in ui/tavern.js.
import { hash, hashStr, RNG, clamp } from '../core/rng.js';
import { troopCount } from './game.js';

const party = g => g.parties[g.player.partyId];
const hero = g => g.heroes[g.player.heroId];
const nowH = g => g.day * 24 + g.hour;

// ---- cheer: short-lived morale that fades on its own -------------------------------------------
export function addCheer(g, label, value, days) {
  const list = (g.player.cheer ||= []).filter(c => c.until > g.day && c.label !== label);
  list.push({ label, v: value, until: g.day + days });
  g.player.cheer = list;
  const p = party(g); if (p) p.morale = clamp(p.morale + Math.round(value / 2), 0, 100);
}
export function cheerRows(g) {
  const list = (g.player.cheer || []).filter(c => c.until > g.day);
  g.player.cheer = list;
  // a fresh memory counts full, an old one fades
  return list.map(c => [c.label, Math.round(c.v * clamp((c.until - g.day) / 3, 0.35, 1))]);
}

// ---- rounds and feasts ----------------------------------------------------------------------------
export function roundCost(g) { return 10 + troopCount(party(g)) * 2; }
export function feastCost(g) { return 150 + troopCount(party(g)) * 6; }
export function canRound(g, s) {
  const last = g.player.lastRound?.[s.id] ?? -99;
  return { ok: g.day - last >= 1 && g.player.gold >= roundCost(g), soon: g.day - last < 1 };
}
export function buyRound(g, s) {
  const cost = roundCost(g); if (g.player.gold < cost) return null;
  g.player.gold -= cost; (g.player.lastRound ||= {})[s.id] = g.day;
  addCheer(g, 'Meyhanede ısmarlanan içkiler', 6, 3);
  return { cost };
}
export function canFeast(g, s) {
  const last = g.player.lastFeast ?? -99;
  return { ok: s.kind === 'town' && g.day - last >= 7 && g.player.gold >= feastCost(g), wait: Math.max(0, 7 - (g.day - last)) };
}
export function holdFeast(g, s, withBard = false) {
  const cost = feastCost(g) + (withBard ? 60 : 0); if (g.player.gold < cost) return null;
  g.player.gold -= cost; g.player.lastFeast = g.day;
  addCheer(g, withBard ? 'Ozanlı şölen' : 'Verdiğin şölen', withBard ? 16 : 13, 7);
  const touched = [];
  for (const n of s.notables || []) { n.relation = clamp((n.relation || 0) + (withBard ? 4 : 3), -100, 100); touched.push(n.name); }
  return { cost, touched, renown: withBard ? 4 : 2 };
}

// ---- the bard: a song about you ----------------------------------------------------------------
// A song is made once from a real deed and then travels: bards in other towns may know it later.
export function songworthyDeed(g, unsung = false) {
  const deeds = (g.player.deeds || []).filter(d => g.day - d.day < 90 &&
    (!unsung || !(g.player.songs || []).some(x => x.day === d.day && x.foe === d.foe)));
  if (!deeds.length) return null;
  return deeds.slice().sort((a, b) => (b.strong ? 2 : 0) + b.count / 40 - ((a.strong ? 2 : 0) + a.count / 40))[0];
}
export function songOffer(g) {
  const deed = songworthyDeed(g, true);
  return deed ? { deed, cost: 80 + Math.min(200, deed.count * 2) } : null;
}
export function commissionSong(g, s) {
  const offer = songOffer(g);
  if (!offer) return songworthyDeed(g) ? { already: true } : null;
  const { deed, cost } = offer;
  if (g.player.gold < cost) return { cost, poor: true };
  g.player.gold -= cost;
  const song = { ...deed, made: g.day, town: s.id, townName: s.name };
  (g.player.songs ||= []).push(song); if (g.player.songs.length > 12) g.player.songs.shift();
  return { cost, song };
}
// does the bard here already sing one of your songs? songs walk about 30 leagues a day
export function knownSong(g, s) {
  for (const song of (g.player.songs || []).slice().reverse()) {
    const from = g.settlements[song.town]; if (!from) continue;
    const d = Math.hypot(from.x - s.x, from.y - s.y);
    if (song.town === s.id || d <= (g.day - song.made) * 30) return song;
  }
  return null;
}

// ---- the house behind the tavern ---------------------------------------------------------------
// Not in desert or steppe towns. The game says what it costs and what it brings, nothing more.
export function hasPleasureHouse(s) { return s.kind === 'town' && !['desert', 'steppe'].includes(s.culture); }
export function pleasureCost(g) { return 20 + troopCount(party(g)) * 4; }
export function sendMenToHouse(g, s, discount = 0) {
  const cost = Math.round(pleasureCost(g) * (1 - discount)); if (g.player.gold < cost) return null;
  g.player.gold -= cost;
  const rng = new RNG(hash(g.day, hashStr(s.id), 313));
  addCheer(g, 'Gecenin hatırası', 10, 4);
  const out = { cost, fight: false, sick: 0, robbed: 0 };
  const p = party(g);
  if (rng.next() < 0.18) { // a brawl with the town watch
    out.fight = true;
    for (const n of s.notables || []) if (n.type !== 'gang') n.relation = clamp((n.relation || 0) - 2, -100, 100);
  }
  if (rng.next() < 0.25 && p) { // some come back unwell and sit out a few days
    const n = Math.max(1, Math.round(troopCount(p) * 0.06));
    let left = n; for (const t of p.troops) { const k = Math.min(left, t.count - t.wounded); t.wounded += k; left -= k; if (!left) break; }
    out.sick = n - left;
  }
  if (rng.next() < 0.15) { out.robbed = Math.min(g.player.gold, rng.int(20, 80)); g.player.gold -= out.robbed; }
  return out;
}

// ---- odd folk: who turns up depends on the town -------------------------------------------------
// Each town rolls its visitors once a week. Small chances, so a find feels like a find.
export const SORCERER_KIND = ['fraud', 'novice', 'renowned'];
export function visitorsAt(g, s) {
  if (s.kind !== 'town') return [];
  const week = Math.floor(g.day / 7);
  const rng = new RNG(hash(hashStr(s.id), week, 4021));
  const out = [];
  const atWar = !!(g.kingdomOfSettlement?.(s)?.wars?.length);
  const rich = (s.prosperity || 3000) > 4500, poor = (s.prosperity || 3000) < 2200;
  if (s.culture === 'desert' && rng.next() < 0.28) {
    const roll = rng.next();
    const kind = roll < 0.5 ? 'fraud' : roll < 0.85 ? 'novice' : 'renowned';
    out.push({ id: 'sorcerer', kind, seed: rng.int(0, 1e6) });
  }
  if ((atWar || poor) && rng.next() < 0.3) out.push({ id: 'swindler', seed: rng.int(0, 1e6) });
  if (atWar && rng.next() < 0.35) out.push({ id: 'deserter', seed: rng.int(0, 1e6) });
  if (rich && rng.next() < 0.3) out.push({ id: 'physician', seed: rng.int(0, 1e6) });
  return out;
}

// the sorcerer: what each kind lets slip. Never a label, only a hint, and not every time.
const TELLS = {
  fraud: ['Yüzüklerindeki taşlar mum ışığında fazla parlıyor; cam gibi.', 'Fiyatı söylerken sesi büyüyü anlatırken olduğundan daha emin çıkıyor.', 'Hancı arkasından göz deviriyor.', 'Muskaları aynı kalıptan dökülmüş gibi birbirinin eşi.'],
  novice: ['Parmak uçları mürekkep lekeli, önünde açık bir defter var.', 'Gözlerini kaçırıyor, sorduğun her şeye önce defterine bakıyor.', 'Cübbesi yeni, ama kenarları özenle yamanmış.', 'Sesindeki titreme yalan değil, korku gibi.'],
  renowned: ['Masasına kimse oturmuyor, ama herkes ona selam veriyor.', 'Çok az konuşuyor; fiyatı sen sorana dek söylemiyor.', 'Yaşlı bir kervancı yanından geçerken başını eğiyor.', 'Gözleri seni tartıyor, sanki yükünü sayıyor.'],
};
export function sorcererTell(v, wits) {
  const rng = new RNG(v.seed);
  const own = rng.pick(TELLS[v.kind]);
  // a sharp eye sees the true sign; a dull one may be shown a misleading one
  const other = rng.pick(TELLS[rng.pick(SORCERER_KIND.filter(k => k !== v.kind))]);
  return rng.next() < 0.45 + clamp(wits, 0, 300) / 400 ? own : other;
}
export const SORCERY = {
  amulet: { label: 'Uğur muskası', cost: 120, desc: 'Boynuna asılan bir kese tuz, kemik ve dua.' },
  fortune: { label: 'Fal baktır', cost: 60, desc: 'Kum tepsisine çizilen çizgiler yolun ilerisini gösterir mi?' },
  healing: { label: 'Yaralılara nefes', cost: 150, desc: 'Tütsü, yağ ve fısıltı. Yaralılar ayağa kalkar mı?' },
};
// what the service really does, decided by who sells it
export function sorceryOutcome(g, v, service, rng) {
  const p = party(g);
  if (v.kind === 'fraud') {
    if (service === 'amulet') addCheer(g, 'Muskaya inanç', 3, 5); // belief alone helps a little
    return { real: false };
  }
  const strength = v.kind === 'renowned' ? 1 : 0.4;
  if (service === 'amulet') { addCheer(g, 'Büyülü muska', Math.round(8 * strength), 10); return { real: true }; }
  if (service === 'healing') {
    let healed = 0;
    for (const t of p.troops) { const k = Math.floor(t.wounded * 0.5 * strength); t.wounded -= k; healed += k; }
    if (v.kind === 'novice' && rng.next() < 0.3) { addCheer(g, 'Tütsünün ağır kokusu', -4, 3); return { real: true, healed, backfire: true }; }
    return { real: true, healed };
  }
  return { real: true, strength };
}

// the swindler sells a treasure map; it is almost always worthless
export function swindleOutcome(g, v) {
  const rng = new RNG(v.seed + g.day);
  return rng.next() < 0.12 ? { real: true, gold: rng.int(150, 500) } : { real: false };
}
