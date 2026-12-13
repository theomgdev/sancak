// How people treat you by what you wear. Rags get questioned at the gate and haggled down at the stall;
// fine cloth gets bows, and higher prices. A borrowed pilgrim's cloak can carry you through an enemy gate.
// Every effect is small: a few percent at the market, a line at the gate, a better or worse chance to slip in.
import { ITEMS } from '../data/items.js';

export const ATTIRE = {
  rags: { name: 'Pejmürde', seen: 'Seni bir dilenci ya da kaçak sanıyorlar. Muhafızlar sorguya çeker, tüccarlar malını ucuza ister.', buy: 1, sell: 0.94, sneak: 15 },
  plain: { name: 'Sade', seen: 'Kalabalığa karışan sıradan bir yolcu gibisin. Kimse dönüp bakmıyor.', buy: 1, sell: 1, sneak: 5 },
  fine: { name: 'Temiz giyimli', seen: 'Varlıklı bir yolcu sanılıyorsun. Hancılar güler yüzlü, fiyatlar biraz yukarıda.', buy: 1.03, sell: 1, sneak: -5 },
  noble: { name: 'Soylu kılıklı', seen: 'Bir bey gibi görünüyorsun. Kapılar açılır, başlar eğilir; tüccarlar fiyatı ona göre söyler. Gizlenmek zor.', buy: 1.06, sell: 1.02, sneak: -20 },
};

// What people notice first is the coat on your back, then what is on your head or shoulders.
export function attireScore(h) {
  const t = slot => ITEMS[h?.equip?.[slot]]?.tier ?? 0;
  return t('body') * 0.6 + Math.max(t('head'), t('cape')) * 0.4;
}
export function attireOf(g, h) {
  if (g.player?.disguisedUntil > g.day * 24 + g.hour) return 'rags';
  const body = ITEMS[h?.equip?.body];
  const sc = attireScore(h);
  if (!body || sc < 1.2) return 'rags';
  if (sc < 3) return 'plain';
  if (sc < 4.5) return 'fine';
  return 'noble';
}
export function attirePriceMul(g, h, buying) { const a = ATTIRE[attireOf(g, h)]; return buying ? a.buy : a.sell; }
export function attireSneak(g, h) { return ATTIRE[attireOf(g, h)].sneak; }

// The gate guard's greeting, now and then; never every visit.
export function gateLine(g, h, roll, mine = false) {
  const a = attireOf(g, h);
  if (roll > 0.35) return null;
  // in your own town the guards know their lord, whatever you wear
  if (mine) return a === 'rags' ? 'Muhafızlar üstündeki eskiyi görünce bir an duraksıyor, sonra yüzünü tanıyıp hazırola geçiyor.' : 'Muhafızlar seni tanıyıp hazırola geçiyor: “Hoş geldin beyim.”';
  if (a === 'rags') return 'Kapıdaki muhafız seni baştan aşağı süzüyor: “Nereden geldin, kimin adamısın?” Cevabını beğenmese de geçiriyor.';
  if (a === 'noble') return 'Muhafızlar mızraklarını kaldırıp sana yol açıyor; biri başını eğiyor.';
  return null;
}

// A pilgrim's or shepherd's cloak for a day: cheap, and it fools most gates.
export const DISGUISE_COST = 30;
export const DISGUISES = [
  { id: 'pilgrim', name: 'Hacı kılığı', line: 'Tozlu bir hacı cüppesi, boynunda tespih.' },
  { id: 'shepherd', name: 'Çoban kılığı', line: 'Keçe yamçı, elinde değnek, omzunda heybe.' },
];
export function wearDisguise(g) { g.player.gold -= DISGUISE_COST; g.player.disguisedUntil = g.day * 24 + g.hour + 24; }
