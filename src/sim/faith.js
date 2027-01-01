import { SEASON_START, calendarDay } from './calendar.js';
// Faith, the temple and the calendar. Each of the seven peoples keeps its own old belief, its own house of prayer
// and its own feast days; the towns keep a market day each week. All of it is worked out from the seed, the day and
// the culture: nothing new is stored but what the player did (prayed, gave, read, joined a feast), so old saves load.
// The temple: prayer and offerings (a short blessing on the company's morale), priests who tend the wounded for a fee,
// alms (honour, the town's goodwill), penance (a lighter crime tally in that realm) and a library of a few books.
import { t as Tt } from '../i18n/index.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { makeName } from '../data/cultures.js';
import { troopCount, DAYS_PER_YEAR } from './game.js';
import { addCheer } from './tavern.js';
import { giveSkillXp, addTrait, addRenown, changeRelation } from './player.js';

const heroOf = g => g.heroes[g.player.heroId];
const partyOf = g => g.parties[g.player.partyId];
const book = g => (g.player.temple ||= {});
const at = (g, s) => (book(g)[s.id] ||= {});
export const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_NAME = { spring: 'İlkbahar', summer: 'Yaz', autumn: 'Sonbahar', winter: 'Kış' };

// ---- the seven beliefs ---------------------------------------------------------------------------
// act: what joining the feast does. skill/xp, cheer, honour, renown, gold (a prize, won on a roll), hurt (hp lost on a bad roll)
export const FAITHS = {
  steppe: {
    name: 'Gök Yolu', temple: 'Gök Ocağı', priest: 'Kam', blessing: 'Gök Ata’nın gözü üstünde',
    creed: 'Gök bir çadırdır, yer onun keçesi. Ölüler yıldız olur; atını iyi süren yolunu bulur.',
    hall: 'Keçe duvarlar, ortada hiç sönmeyen bir ocak; tavanın tepesindeki halkadan gökyüzü görünür.',
    festivals: [
      { id: 'kimiz', name: 'Kımız Toyu', season: 'spring', day: 8, len: 3, line: 'İlk kımız tulumdan dökülür, obalar arası at koşusu yapılır.', act: { label: 'At koşusuna katıl', skill: 'riding', xp: 70, prize: 220, odds: 'riding', cheer: 5 } },
      { id: 'atalar', name: 'Ataların Gecesi', season: 'autumn', day: 15, len: 2, line: 'Ölülerin adı tek tek anılır, ocağa yağ dökülür, kimse o gece yalan söylemez.', act: { label: 'Düşen yoldaşlarını an', honor: 3, cheer: 7 } },
    ],
  },
  north: {
    name: 'Dokuz Ateş', temple: 'Ateş Evi', priest: 'Ateş Bekçisi', blessing: 'Dokuz ateşin sıcaklığı',
    creed: 'Dünya buzdan doğdu, dokuz ateşle ısındı; biri sönerse kış geri gelir. Bekçiler hiçbirini söndürmez.',
    hall: 'Uzun bir kütük salon; dokuz kandil, oyma direkler, duvarda eski bir geminin baş figürü.',
    festivals: [
      { id: 'uzungece', name: 'Uzun Gece', season: 'winter', day: 10, len: 3, line: 'Yılın en uzun gecesinde ateşler sabaha dek beklenir; uyuyan nöbeti kaçırır.', act: { label: 'Ateş nöbetini tut', skill: 'leadership', xp: 50, cheer: 9 } },
      { id: 'buzcozum', name: 'Buz Çözümü', season: 'spring', day: 3, len: 2, line: 'Göl buzu kırılınca gençler soğuk suya atlar; çıkan bir yıl hastalık görmez denir.', act: { label: 'Buzlu suya atla', skill: 'athletics', xp: 70, hurt: 8, odds: 'athletics', cheer: 5 } },
    ],
  },
  west: {
    name: 'Kutsal Işık', temple: 'Işık Evi', priest: 'Rahip', blessing: 'Işığın koruması',
    creed: 'Işık her şeyi görür ve hiçbir şeyi unutmaz. Yalan karanlığa, söz ışığa aittir.',
    hall: 'Taş tonozlar, renkli camdan düşen ışık, uzun sıralar ve dipte mumlarla dolu bir sunak.',
    festivals: [
      { id: 'hasatmumu', name: 'Hasat Mumu', season: 'autumn', day: 6, len: 3, line: 'Her ev bir mum yakar, alay tarlaların çevresinde döner; ambarlar kutsanır.', act: { label: 'Alayda mum taşı', honor: 2, notables: 2, cheer: 5 } },
      { id: 'gulpanayiri', name: 'Gül Panayırı', season: 'summer', day: 12, len: 4, line: 'Uzak kervanlar gelir, meydanda okçuluk yarışı yapılır; sokaklar gül suyu kokar.', act: { label: 'Okçuluk yarışına gir', skill: 'bow', xp: 70, prize: 200, odds: 'bow', cheer: 4 } },
    ],
  },
  desert: {
    name: 'Yedi Kuyu', temple: 'Kuyu Mabedi', priest: 'Kuyu Bilgesi', blessing: 'Yedi kuyunun serinliği',
    creed: 'İlk insanlar susuzluktan öldüğünde yere yedi kuyu açıldı. Suyu paylaşmayan kuyuya küser.',
    hall: 'Avlunun ortasında örme bir kuyu, çini kemerler, gölgede oturan yaşlılar ve su testileri.',
    festivals: [
      { id: 'sugecesi', name: 'Su Gecesi', season: 'summer', day: 4, len: 2, line: 'Kuyuların başında herkese bedava su dağıtılır; su veren bir yıl susamaz.', act: { label: 'Kendi kesenden su dağıt', cost: 80, generosity: 4, notables: 2, cheer: 5 } },
      { id: 'hurma', name: 'Hurma Bayramı', season: 'autumn', day: 12, len: 3, line: 'Hasat sofraları sokaklara kurulur, deve yarışları kumda toz kaldırır.', act: { label: 'Deve yarışına katıl', skill: 'riding', xp: 60, prize: 240, odds: 'riding', cheer: 5 } },
    ],
  },
  empire: {
    name: 'Altı Taht', temple: 'Mabet', priest: 'Başrahip', blessing: 'Altı tahtın lütfu',
    creed: 'Göğün altı tahtı vardır ve her biri bir şeyi yönetir: savaş, deniz, ekin, yasa, ölüm, söz. Akıllı adam altısına da selam verir.',
    hall: 'Mermer sütunlar, altın yaldızlı tavan, altı nişte altı yüz ve tütsünün mavi dumanı.',
    festivals: [
      { id: 'altinalay', name: 'Altın Alay', season: 'spring', day: 14, len: 3, line: 'Şehir surlarının çevresinde altın sancaklarla alay yürür; askerler halka gösterilir.', act: { label: 'Adamlarınla alaya katıl', minTroops: 20, renown: 3, cheer: 6 } },
      { id: 'maskeler', name: 'Maskeler Ayı', season: 'winter', day: 1, len: 5, line: 'Herkes maske takar; köle efendi, efendi köle olur. Ne söylenirse söylensin ertesi gün unutulur.', act: { label: 'Maskeyi tak, kalabalığa karış', skill: 'roguery', xp: 60, cheer: 5 } },
    ],
  },
  forest: {
    name: 'Ağaç Atalar', temple: 'Kutsal Koru', priest: 'Koru Bilgesi', blessing: 'Ataların gölgesi',
    creed: 'Her köyün bir yaşlı ağacı vardır, ölüler onun köklerinde oturur. Baltayı vurmadan önce izin istenir.',
    hall: 'Çitlerle çevrili bir koru, ortada dev bir meşe; dallarında çaputlar, dibinde bal ve ekmek.',
    festivals: [
      { id: 'atesatlama', name: 'Ateş Atlama Gecesi', season: 'summer', day: 18, len: 2, line: 'Yaz ortasında ateşler yakılır, çiftler el ele üstünden atlar; çiçekten çelenkler suya bırakılır.', act: { label: 'Ateşin üstünden atla', skill: 'athletics', xp: 60, hurt: 6, odds: 'athletics', cheer: 6 } },
      { id: 'karana', name: 'Kar Ana Şöleni', season: 'winter', day: 16, len: 3, line: 'Ballı ekmekler pişer, kapılar yolcuya açılır; kapıyı çalanı geri çeviren evi kar basar.', act: { label: 'Yolculara sofra kur', cost: 120, generosity: 3, cheer: 8 } },
    ],
  },
  highland: {
    name: 'Taş Çember', temple: 'Taş Halka', priest: 'Taş Okuyucu', blessing: 'Taşların sabrı',
    creed: 'Dağların altındaki eski taşlar her şeyi hatırlar. Çembere giren yalan söyleyemez, söylerse taş ağırlaşır.',
    hall: 'Göğe açık bir taş çember; ortada alçak bir sunak taşı, yosunlu kabartmalar ve rüzgâr.',
    festivals: [
      { id: 'tepeatesi', name: 'Tepe Ateşi', season: 'spring', day: 1, len: 3, line: 'Baharın ilk günü tepelerde ateşler yanar, sürüler iki ateşin arasından geçirilir.', act: { label: 'Tepeye odun taşı', skill: 'athletics', xp: 40, cheer: 7 } },
      { id: 'sisgecesi', name: 'Sis Gecesi', season: 'autumn', day: 19, len: 2, line: 'Sis indiğinde ocak başında eski hikâyeler anlatılır; en iyi anlatana bir boynuz kadeh verilir.', act: { label: 'Bir hikâye anlat', skill: 'charm', xp: 60, prize: 120, odds: 'charm', cheer: 5 } },
    ],
  },
};
export const faithOf = culture => FAITHS[culture] || FAITHS.west;

// Where a faith keeps its learning. Most keep books; the highlanders read their old stones aloud, the forest
// folk count the notches on an ancestor post and tell what each one stands for.
const LORE_KEEPING = {
  highland: { spot: 'Yazıtlı taş', intro: 'Taş Okuyucu eski işaretleri parmağıyla izleyip yüksek sesle okuyor. Dinlemek yarım gün sürer, ama anlatılanı bir daha unutmazsın.', leave: 'Taşın başından kalk', done: '“{p1}” anlatısını dinledin. {p2} becerin gelişti.', heard: 'Bu anlatıyı dinledin.' },
  forest: { spot: 'Ata direği', intro: 'Koru Bilgesi direğin çentiklerini sayarak ataların anlattıklarını aktarıyor. Dinlemek yarım gün sürer, ama anlatılanı bir daha unutmazsın.', leave: 'Direğin başından kalk', done: '“{p1}” anlatısını dinledin. {p2} becerin gelişti.', heard: 'Bu anlatıyı dinledin.' },
};
const BOOK_KEEPING = { spot: 'Kitaplık', intro: 'Rahiplerin özenle sakladığı birkaç cilt. Okumak yarım gün sürer, ama içindekini bir daha unutmazsın.', leave: 'Kitaplıktan çık', done: '“{p1}” kitabını bitirdin. {p2} becerin gelişti.', heard: 'Bu kitabı okudun.' };
export const loreKeeping = culture => LORE_KEEPING[culture] || BOOK_KEEPING;

// ---- the calendar ---------------------------------------------------------------------------------
const yearDay = (season, day) => SEASON_START[SEASON_ORDER.indexOf(season)] + (day - 1);
// the feast going on in this culture today, if any
export function festivalToday(g, culture, day = g.day) {
  day = calendarDay(g,day);
  const yd = ((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;
  for (const f of faithOf(culture).festivals) {
    const start = yearDay(f.season, f.day);
    const into = (yd - start + DAYS_PER_YEAR) % DAYS_PER_YEAR;
    if (into < f.len) return { ...f, culture, into, left: f.len - into, year: Math.floor((day - into) / DAYS_PER_YEAR) };
  }
  return null;
}
export const festivalAt = (g, s) => (s && (s.kind === 'town' || s.kind === 'village' || s.kind === 'castle') ? festivalToday(g, s.culture) : null);
// the next feasts of these cultures, soonest first: [{ festival, culture, inDays }]
export function upcomingFestivals(g, cultures, n = 6) {
  const out = [];
  for (const c of new Set(cultures)) for (const f of faithOf(c).festivals) {
    const yd = calendarDay(g) % DAYS_PER_YEAR, start = yearDay(f.season, f.day);
    const now = festivalToday(g, c);
    const inDays = now && now.id === f.id ? 0 : (start - yd + DAYS_PER_YEAR) % DAYS_PER_YEAR;
    out.push({ festival: f, culture: c, inDays, seasonName: SEASON_NAME[f.season] });
  }
  return out.sort((a, b) => a.inDays - b.inDays).slice(0, n);
}
// each town keeps one market day in seven
export const WEEKDAYS = ['Ay günü', 'Ateş günü', 'Su günü', 'Ağaç günü', 'Altın günü', 'Toprak günü', 'Güneş günü'];
export const weekday = g => WEEKDAYS[((g.day % 7) + 7) % 7];
export const marketDayOf = s => hash(hashStr(s.id), 7171) % 7;
export const isMarketDay = (g, s) => !!s && s.kind === 'town' && ((g.day % 7) + 7) % 7 === marketDayOf(s);
export const daysToMarket = (g, s) => (marketDayOf(s) - (((g.day % 7) + 7) % 7) + 7) % 7;
// on market day the square is full: more sellers bring prices down, more buyers take your goods dearer
export const MARKET_DAY_BUY = 0.96, MARKET_DAY_SELL = 1.03; // kept inside the trade spread, so buying and selling back the same day never pays
export const marketDayMul = (g, s, buying) => (isMarketDay(g, s) ? (buying ? MARKET_DAY_BUY : MARKET_DAY_SELL) : 1);

// joining a feast: once per feast per town
export function feastKey(g, s, f) { return `${s.id}:${f.id}:${f.year}`; }
export function joinedFeast(g, s, f) { return (g.player.feasts || {})[feastKey(g, s, f)] != null; }
export function joinFeastCheck(g, s, f) {
  const a = f.act;
  if (joinedFeast(g, s, f)) return { ok: false, why: 'Bu bayrama zaten katıldın.' };
  if (a.cost && g.player.gold < a.cost) return { ok: false, why: Tt('{p1} altın gerek.', { p1: a.cost }) };
  if (a.minTroops && troopCount(partyOf(g)) < a.minTroops) return { ok: false, why: Tt('Alayda yürüyecek en az {p1} adamın olmalı.', { p1: a.minTroops }) };
  return { ok: true };
}
export function joinFeast(g, s, f, rng = new RNG(hash(g.day, hashStr(s.id), 4401))) {
  const a = f.act, chk = joinFeastCheck(g, s, f);
  if (!chk.ok) return { ok: false, why: chk.why };
  (g.player.feasts ||= {})[feastKey(g, s, f)] = g.day;
  const out = { ok: true, won: false, hurt: 0, gold: 0 };
  if (a.cost) { g.player.gold -= a.cost; out.cost = a.cost; }
  if (a.skill) giveSkillXp(g, a.skill, a.xp || 40);
  if (a.honor) addTrait(g, 'honor', a.honor);
  if (a.generosity) addTrait(g, 'generosity', a.generosity);
  if (a.renown) addRenown(g, a.renown);
  if (a.notables) for (const n of s.notables || []) changeRelation(g, n, a.notables);
  if (a.odds) {
    const sk = heroOf(g)?.skills?.[a.odds] || 0;
    const p = clamp(0.18 + sk / 260, 0.18, 0.8);
    out.odds = Math.round(p * 100);
    if (rng.next() < p) { out.won = true; if (a.prize) { g.player.gold += a.prize; out.gold = a.prize; } addRenown(g, 1); }
    else if (a.hurt) { const h = heroOf(g); out.hurt = a.hurt; if (h) h.hp = Math.max(1, (h.hp ?? 100) - a.hurt); }
  }
  addCheer(g, f.name, (a.cheer || 4) + (out.won ? 3 : 0), Math.max(2, f.left + 1));
  return out;
}

// ---- the priest -----------------------------------------------------------------------------------
const PRIEST_TEMPERS = {
  bilge: ['Otur, yolcu. Acele eden yolu kısaltamaz.', 'Gözlerin yorgun. Yük taşıyorsun; anlatırsan hafifler.'],
  sert: ['Ayakkabılarındaki çamuru kapıda bırak. Burası pazar yeri değil.', 'Kılıçlı adamlar buraya ya bağış için gelir ya bağışlanmak için. Hangisi?'],
  neşeli: ['Hoş geldin! Mum mu yakacaksın, dert mi dökeceksin? İkisinin de fiyatı uygun.', 'Tanrılar bugün keyifli; ben de öyle. Ne istersin?'],
  yorgun: ['Yaralılar, borçlular, dullar... Sırada sen varsın. Söyle.', 'Kırk yıldır bu kapıdayım. Ne istersen iste, yeter ki kısa olsun.'],
};
export function priestOf(g, s) {
  const r = new RNG(hash(hashStr(s.id), 8801));
  const fem = s.culture === 'forest' || s.culture === 'highland' ? r.chance(0.5) : r.chance(0.15);
  const temper = Object.keys(PRIEST_TEMPERS)[r.int(0, 3)];
  return { id: 'priest:' + s.id, name: makeName(r, s.culture, fem), female: fem, temper, age: r.int(48, 76), title: faithOf(s.culture).priest };
}
export function priestGreeting(g, s) {
  const pr = priestOf(g, s), r = new RNG(hash(g.day, hashStr(s.id), 8803));
  return r.pick(PRIEST_TEMPERS[pr.temper]);
}

// ---- prayer and offerings ----------------------------------------------------------------------------
export const canPray = (g, s) => at(g, s).prayed !== g.day;
export function pray(g, s) {
  if (!canPray(g, s)) return { ok: false };
  at(g, s).prayed = g.day;
  addCheer(g, 'Dua', 3, 2);
  return { ok: true };
}
export const offeringCost = g => 60 + troopCount(partyOf(g)) * 3;
export const canOffer = (g, s) => g.day - (at(g, s).offered ?? -99) >= 7;
export function makeOffering(g, s) {
  const cost = offeringCost(g);
  if (!canOffer(g, s) || g.player.gold < cost) return { ok: false };
  g.player.gold -= cost; at(g, s).offered = g.day;
  const f = faithOf(s.culture);
  addCheer(g, f.blessing, 8, 7);
  // giving at a foreign altar is noticed: the people of that faith think better of you
  const own = heroOf(g)?.culture === s.culture;
  if (!own) for (const n of s.notables || []) changeRelation(g, n, 1);
  return { ok: true, cost, own };
}

// ---- the infirmary --------------------------------------------------------------------------------
export const woundedCount = g => (partyOf(g)?.troops || []).reduce((a, t) => a + t.wounded, 0);
export const HEAL_PER = 7;
export const healCost = g => woundedCount(g) * HEAL_PER;
export function healWounded(g) {
  const p = partyOf(g), n = woundedCount(g), cost = n * HEAL_PER;
  if (!n || g.player.gold < cost) return { ok: false, n };
  g.player.gold -= cost;
  // the priests' care is good, not miraculous: three in four are back on their feet
  let healed = 0;
  for (const t of p.troops) { const k = Math.ceil(t.wounded * 0.75); t.wounded -= k; healed += k; }
  const h = heroOf(g); if (h && h.hp != null) h.hp = Math.min(100, h.hp + 20);
  giveSkillXp(g, 'medicine', 10 + healed);
  return { ok: true, healed, cost };
}

// ---- alms and penance ------------------------------------------------------------------------------
export const ALMS = [20, 60, 150];
export const canAlms = (g, s) => g.day - (at(g, s).alms ?? -99) >= 7;
export function giveAlms(g, s, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false };
  if (!canAlms(g, s) || g.player.gold < amount) return { ok: false };
  g.player.gold -= amount; at(g, s).alms = g.day;
  const step = ALMS.indexOf(amount) + 1 || 1;
  addTrait(g, 'generosity', step * 2);
  for (const n of s.notables || []) changeRelation(g, n, step);
  if (s.loyalty != null && step >= 2) s.loyalty = clamp(s.loyalty + step - 1, 0, 100);
  return { ok: true, step };
}
const kingdomOf = (g, s) => g.kingdomOfSettlement?.(s);
export function penanceInfo(g, s) {
  const k = kingdomOf(g, s); const crime = k ? (g.player.crimes || {})[k.id] || 0 : 0;
  const cut = Math.min(crime, 12);
  return { k, crime, cut, cost: cut * 25, ready: g.day - (at(g, s).penance ?? -99) >= 7 };
}
export function doPenance(g, s) {
  const pi = penanceInfo(g, s);
  if (!pi.k || !pi.cut || !pi.ready || g.player.gold < pi.cost) return { ok: false };
  g.player.gold -= pi.cost; at(g, s).penance = g.day;
  g.player.crimes[pi.k.id] = Math.max(0, pi.crime - pi.cut);
  if (!g.player.crimes[pi.k.id]) delete g.player.crimes[pi.k.id];
  addTrait(g, 'honor', 1);
  return { ok: true, cut: pi.cut, cost: pi.cost, left: g.player.crimes[pi.k.id] || 0 };
}

// ---- the library ------------------------------------------------------------------------------------
// a few books in every temple; a book read once counts once, wherever it was read
export const BOOKS = {
  steppe: [['Atın Dili', 'riding'], ['Kırk Obanın Göçü', 'scouting'], ['Ok Sayıcının Defteri', 'bow'], ['Kurultay Sözleri', 'leadership'], ['Kımız ve Yara', 'medicine'], ['Kervanbaşının Öğütleri', 'trade']],
  north: [['Kalkan Duvarı Üzerine', 'oneHanded'], ['Fırtınada Kürek', 'athletics'], ['Balta Destanı', 'twoHanded'], ['Kış Erzakı Hesabı', 'steward'], ['Kayalık Kıyılar', 'scouting'], ['Ateş Bekçisinin Merhemleri', 'medicine']],
  west: [['Kale Kapıları ve Mancınıklar', 'engineering'], ['Mızrak Hücumunun Düzeni', 'polearm'], ['Hanların Hesap Defteri', 'trade'], ['Sarayda Söz Söylemek', 'charm'], ['Arbalet Yayının Gerilişi', 'crossbow'], ['Malikâne Kâhyası', 'steward']],
  desert: [['Yıldızlarla Yol Bulmak', 'scouting'], ['Hekimlerin Kitabı', 'medicine'], ['Kum Fırtınasında Savaş', 'tactics'], ['Cirit ve Mızrak', 'throwing'], ['Çarşı Terazisi', 'trade'], ['Eğri Kılıcın İncelikleri', 'oneHanded']],
  empire: [['Lejyon Talimnamesi', 'tactics'], ['Su Kemerleri ve Kuşatma', 'engineering'], ['Hitabet Sanatı', 'charm'], ['İmparatorluk Vergi Defterleri', 'steward'], ['Eski Hekimlerin Aforizmaları', 'medicine'], ['Mızraklı Saflar', 'polearm']],
  forest: [['Avcının Sessizliği', 'bow'], ['Bataklıkta Pusu', 'roguery'], ['Otların Gücü', 'medicine'], ['Kütük Kale Yapımı', 'engineering'], ['Kurtla Yürümek', 'scouting'], ['Çift Elli Balta', 'twoHanded']],
  highland: [['Dağ Geçitleri', 'scouting'], ['Klan Toplantıları', 'leadership'], ['Taş Ustasının Sırları', 'engineering'], ['Kılıç ve Kalkan Dansı', 'oneHanded'], ['Sürü ve Pazar', 'trade'], ['Dik Yamaçta Koşmak', 'athletics']],
};
export const BOOK_XP = 80;
export function libraryOf(g, s) {
  const list = BOOKS[s.culture] || BOOKS.west, r = new RNG(hash(hashStr(s.id), 8807));
  const idx = r.shuffle(list.map((_, i) => i)).slice(0, 3);
  return idx.map(i => ({ key: `${s.culture}:${i}`, title: list[i][0], skill: list[i][1], read: (g.player.booksRead || {})[`${s.culture}:${i}`] != null }));
}
export function readBook(g, s, key) {
  const b = libraryOf(g, s).find(x => x.key === key);
  if (!b || b.read) return { ok: false };
  (g.player.booksRead ||= {})[key] = g.day;
  giveSkillXp(g, b.skill, BOOK_XP);
  return { ok: true, book: b };
}
export const booksReadCount = g => Object.keys(g.player.booksRead || {}).length;
