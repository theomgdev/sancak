// Sancak — trade goods, village production, workshops, town consumption & pricing.
import { clamp } from '../core/rng.js';

// category: food | raw | processed | luxury | animal. weight in kg per unit.
export const GOODS = {};
function g(id, name, basePrice, weight, category, foodValue, desc) { GOODS[id] = { id, name, basePrice, weight, category, foodValue, desc }; }

// food
g('grain', 'Tahıl', 10, 10, 'food', 1, 'Çuval çuval buğday ve arpa; her ordunun ilk ihtiyacı.');
g('fish', 'Balık', 14, 6, 'food', 1, 'Tuzlanmış, kurutulmuş ya da dün akşam tutulmuş.');
g('meat', 'Et', 28, 8, 'food', 1, 'Tütsülenmiş but ve pastırma.');
g('cheese', 'Peynir', 30, 6, 'food', 1, 'Tulumda olgunlaşmış, keskin kokulu teker.');
g('butter', 'Tereyağı', 40, 6, 'food', 1, 'Yayla otlarının kokusunu taşıyan sarı yağ.');
g('olives', 'Zeytin', 22, 6, 'food', 1, 'Küplerde salamura edilmiş kara zeytin.');
g('dates', 'Hurma', 26, 5, 'food', 1, 'Bal kadar tatlı, çölde altın kadar değerli.');
g('grapes', 'Üzüm', 18, 6, 'food', 1, 'Asmadan yeni kesilmiş salkımlar.');
g('honey', 'Bal', 48, 4, 'food', 1, 'Petekli kovan balı; hekimler de ister.');
// raw
g('salt', 'Tuz', 32, 6, 'raw', 0, 'Tuzladan kazınmış; eti ve balığı yıllarca saklar.');
g('flax', 'Keten', 22, 8, 'raw', 0, 'Islatılıp dövülmeyi bekleyen keten demetleri.');
g('cotton', 'Pamuk', 30, 6, 'raw', 0, 'Vaha tarlalarından toplanmış bembeyaz kozalar.');
g('wool', 'Yün', 28, 6, 'raw', 0, 'Kırkılmış, yıkanmış, taranmayı bekleyen yün.');
g('hides', 'Ham Deri', 34, 8, 'raw', 0, 'Tuzlanmış sığır ve koyun derileri.');
g('hardwood', 'Sert Ağaç', 24, 12, 'raw', 0, 'Meşe ve dişbudak kütükleri.');
g('clay', 'Kil', 12, 12, 'raw', 0, 'Dere yatağından çıkarılmış yağlı kil.');
g('iron_ore', 'Demir Cevheri', 36, 12, 'raw', 0, 'Kızıl damarlı taş; demircinin ekmeği.');
g('silver_ore', 'Gümüş Cevheri', 110, 10, 'raw', 0, 'Kurşunlu, parlak damarlı ağır taş.');
// processed
g('linen', 'Keten Bez', 72, 5, 'processed', 0, 'Serin, sağlam, yazın vazgeçilmezi.');
g('cloth', 'Yün Kumaş', 80, 5, 'processed', 0, 'Kalın dokunmuş, boyanmış topçalar.');
g('leather', 'Tabaklanmış Deri', 90, 6, 'processed', 0, 'Koşum, çizme, kemer; her şey ondan.');
g('pottery', 'Çömlek', 60, 10, 'processed', 0, 'Küp, testi, kâse; sırlı ve sırsız.');
g('tools', 'Alet Edevat', 120, 10, 'processed', 0, 'Saban demiri, keser, orak ve çekiç.');
g('woodwork', 'Ahşap Eşya', 85, 12, 'processed', 0, 'Sandık, sandalye, oyma kapaklar.');
g('beer', 'Arpa Birası', 55, 10, 'processed', 0, 'Köpüklü ve bulanık; hanların candamarı.');
g('oil', 'Zeytinyağı', 95, 8, 'processed', 0, 'Kandilde ışık, sofrada lezzet, yarada merhem.');
// luxury
g('wine', 'Şarap', 130, 8, 'luxury', 0, 'Mühürlü küplerde dinlendirilmiş kızıl şarap.');
g('velvet', 'Kadife', 260, 4, 'luxury', 0, 'Mor ve lacivert; soyluların düğün giysisi.');
g('jewelry', 'Mücevher', 480, 1, 'luxury', 0, 'Gümüş bilezik, akik yüzük, inci küpe.');
g('spice', 'Baharat', 320, 2, 'luxury', 0, 'Karabiber, safran, tarçın; ağırlığınca altın.');
g('fur', 'Kürk', 240, 4, 'luxury', 0, 'Samur, sansar ve tilki postları.');
// smithing materials (also sold in markets; the forge draws on the same saddlebags)
g('charcoal', 'Mangal Kömürü', 16, 5, 'raw', 0, 'Toprak altında yakılmış meşe; ocağın ekmeği.');
g('crude_iron', 'Ham Demir', 30, 6, 'raw', 0, 'Cüruflu, kırılgan demir külçesi; dövülmeyi bekler.');
g('wrought_iron', 'Dövme Demir', 78, 4, 'processed', 0, 'Çekiçle temizlenmiş çubuk demir; eğilir ama kırılmaz.');
g('steel', 'Çelik', 175, 3, 'processed', 0, 'Kömürle evlenmiş demir; sert ve esnek.');
g('fine_steel', 'İnce Çelik', 380, 2, 'luxury', 0, 'Defalarca katlanmış, ağzı kıl yarar.');
g('hare_steel', 'Hareli Çelik', 850, 2, 'luxury', 0, 'Yüzünde su hareleri dolaşan efsanevi çelik.');
// more produce and crafts
g('fruit', 'Meyve', 16, 6, 'food', 1, 'Elma, armut, ayva; kurusu kışın sofrada.');
g('herbs', 'Şifalı Ot', 38, 2, 'raw', 0, 'Kurutulmuş adaçayı, kekik ve sarı kantaron. Heybende varken cerrahın yaralılara lapa yapar, yaralar daha çabuk kapanır.');
g('wax', 'Balmumu', 44, 3, 'raw', 0, 'Kovandan süzülmüş sarı mum; mühür, mum, merhem.');
g('dye', 'Kök Boya', 70, 2, 'raw', 0, 'Kökboya, cehri ve çivit; kumaşa renk, tüccara kâr.');
g('parchment', 'Parşömen', 110, 2, 'processed', 0, 'Kireçte bekletilip gerilmiş deri; ferman da yazılır, mektup da.');
g('glass', 'Cam', 140, 5, 'processed', 0, 'Üflenmiş testi, kandil ve renkli pencere camı; samanla sarılı taşınır.');
g('incense', 'Tütsü', 280, 1, 'luxury', 0, 'Çöl ağaçlarının kurumuş reçinesi; tapınaklar ve saraylar ister.');
// animals
g('horses', 'At', 220, 0, 'animal', 0, 'Yük ve binek için alışık hayvanlar.');
g('cattle', 'Sığır', 160, 0, 'animal', 0, 'Kesilirse ordunun birkaç günlük eti eder.');
g('sheep', 'Koyun', 60, 0, 'animal', 0, 'Yünü, sütü, eti; hepsi işe yarar.');
export const GOOD_IDS = Object.keys(GOODS);
export const FOOD_IDS = GOOD_IDS.filter(id => GOODS[id].foodValue > 0);

// Biome ids follow src/world/worldgen.js BIOMES.
// cultures: optional preference weights for village type selection.
export const VILLAGE_TYPES = [
  { id: 'wheat', name: 'Buğday Tarlaları', produces: [{ good: 'grain', rate: 7 }], biomes: ['plains', 'steppe', 'hills', 'river'], hearthBonus: 1.15, cultures: { west: 1.5, empire: 1.3, forest: 1.2 } },
  { id: 'fishing', name: 'Balıkçı Köyü', produces: [{ good: 'fish', rate: 6 }, { good: 'salt', rate: 0.5 }], biomes: ['beach', 'river', 'marsh'], hearthBonus: 1.0, cultures: { north: 1.8, empire: 1.2 } },
  { id: 'cattle', name: 'Sığır Çiftliği', produces: [{ good: 'cattle', rate: 0.5 }, { good: 'meat', rate: 2 }, { good: 'hides', rate: 1.5 }], biomes: ['plains', 'hills', 'forest'], hearthBonus: 1.05, cultures: { west: 1.3, highland: 1.6 } },
  { id: 'sheep', name: 'Koyun Ağılı', produces: [{ good: 'sheep', rate: 0.8 }, { good: 'wool', rate: 3 }, { good: 'cheese', rate: 1 }], biomes: ['steppe', 'hills', 'mountain', 'plains'], hearthBonus: 0.95, cultures: { steppe: 1.6, highland: 1.5 } },
  { id: 'horse', name: 'Yılkı Obası', produces: [{ good: 'horses', rate: 0.5 }, { good: 'hides', rate: 1 }, { good: 'butter', rate: 0.6 }], biomes: ['steppe', 'plains'], hearthBonus: 0.9, cultures: { steppe: 2.4, desert: 1.2 } },
  { id: 'dairy', name: 'Mandıra Köyü', produces: [{ good: 'cheese', rate: 2 }, { good: 'butter', rate: 1.6 }, { good: 'fruit', rate: 0.8 }], biomes: ['hills', 'plains', 'mountain'], hearthBonus: 1.0, cultures: { highland: 1.4, forest: 1.3 } },
  { id: 'olive', name: 'Zeytinlik', produces: [{ good: 'olives', rate: 5 }, { good: 'fruit', rate: 1.2 }], biomes: ['hills', 'beach', 'plains'], hearthBonus: 1.05, cultures: { empire: 2.0, desert: 1.1 } },
  { id: 'dates', name: 'Hurmalık', produces: [{ good: 'dates', rate: 5 }], biomes: ['oasis', 'desert'], hearthBonus: 1.1, cultures: { desert: 2.2 } },
  { id: 'vineyard', name: 'Bağ Köyü', produces: [{ good: 'grapes', rate: 5 }, { good: 'fruit', rate: 1.5 }], biomes: ['hills', 'plains', 'beach'], hearthBonus: 1.05, cultures: { empire: 1.8, west: 1.4 } },
  { id: 'apiary', name: 'Arıcı Köyü', produces: [{ good: 'honey', rate: 2 }, { good: 'grain', rate: 2 }, { good: 'wax', rate: 0.8 }], biomes: ['forest', 'hills', 'plains'], hearthBonus: 1.0, cultures: { forest: 1.8, highland: 1.1 } },
  { id: 'salt', name: 'Tuzla', produces: [{ good: 'salt', rate: 3.5 }], biomes: ['desert', 'beach', 'marsh', 'steppe'], hearthBonus: 0.85, cultures: { desert: 1.3, steppe: 1.2 } },
  { id: 'flax', name: 'Keten Tarlaları', produces: [{ good: 'flax', rate: 4 }, { good: 'grain', rate: 1.5 }, { good: 'herbs', rate: 0.4 }], biomes: ['plains', 'marsh', 'river', 'forest'], hearthBonus: 1.0, cultures: { forest: 1.4, west: 1.3, north: 1.2 } },
  { id: 'cotton', name: 'Pamukluk', produces: [{ good: 'cotton', rate: 4 }, { good: 'dye', rate: 0.5 }], biomes: ['oasis', 'plains', 'desert', 'river'], hearthBonus: 1.0, cultures: { desert: 1.8, empire: 1.2 } },
  { id: 'lumber', name: 'Kereste Köyü', produces: [{ good: 'hardwood', rate: 4 }, { good: 'charcoal', rate: 1.2 }], biomes: ['forest', 'taiga'], hearthBonus: 0.95, cultures: { forest: 1.8, north: 1.4 } },
  { id: 'trapper', name: 'Tuzakçı Köyü', produces: [{ good: 'fur', rate: 0.8 }, { good: 'hides', rate: 2 }, { good: 'meat', rate: 1.2 }, { good: 'herbs', rate: 0.6 }], biomes: ['taiga', 'snow', 'forest'], hearthBonus: 0.8, cultures: { north: 1.8, forest: 1.6 } },
  { id: 'clay', name: 'Kil Ocağı', produces: [{ good: 'clay', rate: 5 }], biomes: ['river', 'marsh', 'plains', 'hills'], hearthBonus: 0.95, cultures: { empire: 1.3, desert: 1.2 } },
  { id: 'iron', name: 'Demir Madeni', produces: [{ good: 'iron_ore', rate: 3 }, { good: 'crude_iron', rate: 0.5 }], biomes: ['mountain', 'hills'], hearthBonus: 0.85, cultures: { highland: 1.6, north: 1.3, west: 1.2 } },
  { id: 'silver', name: 'Gümüş Madeni', produces: [{ good: 'silver_ore', rate: 1.4 }], biomes: ['mountain'], hearthBonus: 0.8, cultures: { highland: 1.4, empire: 1.2 } },
  { id: 'spice', name: 'Baharat Bahçeleri', produces: [{ good: 'spice', rate: 0.6 }, { good: 'dates', rate: 1.5 }, { good: 'incense', rate: 0.35 }], biomes: ['oasis'], hearthBonus: 0.9, cultures: { desert: 2.0 } },
  { id: 'herders', name: 'Yaylak Obası', produces: [{ good: 'sheep', rate: 0.5 }, { good: 'horses', rate: 0.25 }, { good: 'cheese', rate: 1.2 }, { good: 'wool', rate: 1.5 }], biomes: ['steppe', 'mountain', 'snow'], hearthBonus: 0.85, cultures: { steppe: 2.0, highland: 1.2 } },
];
export const VILLAGE_TYPE_INDEX = Object.fromEntries(VILLAGE_TYPES.map(v => [v.id, v]));

// Village types allowed in a biome (falls back to wheat).
export function villageTypesForBiome(biome) {
  const l = VILLAGE_TYPES.filter(v => v.biomes.includes(biome));
  return l.length ? l : [VILLAGE_TYPE_INDEX.wheat];
}
// Pick a village type with a seeded RNG (src/core/rng.js RNG), biome and culture.
export function pickVillageType(rng, biome, culture) {
  const l = villageTypesForBiome(biome);
  return rng.weighted(l, v => (v.cultures && v.cultures[culture]) || 1);
}

export const WORKSHOPS = [
  { id: 'brewery', name: 'Bira İmalathanesi', inputs: [{ good: 'grain', n: 2 }], outputs: [{ good: 'beer', n: 1 }], cost: 9000, desc: 'Arpa kaynar, maya köpürür, han sahipleri kapıda bekler.' },
  { id: 'winery', name: 'Şarap Mahzeni', inputs: [{ good: 'grapes', n: 2 }], outputs: [{ good: 'wine', n: 1 }], cost: 14000, desc: 'Ayakla ezilen üzüm, toprak küplerde sabırla bekler.' },
  { id: 'tannery', name: 'Tabakhane', inputs: [{ good: 'hides', n: 1 }], outputs: [{ good: 'leather', n: 1 }], cost: 10000, desc: 'Kokusu üç sokak öteden duyulur, kazancı da öyle.' },
  { id: 'wool_weaver', name: 'Yün Dokuma Atölyesi', inputs: [{ good: 'wool', n: 1 }], outputs: [{ good: 'cloth', n: 1 }], cost: 10000, desc: 'Tezgâhların takırtısı sabahtan akşama durmaz.' },
  { id: 'velvet_weaver', name: 'Kadife Tezgâhı', inputs: [{ good: 'cotton', n: 2 }], outputs: [{ good: 'velvet', n: 1 }], cost: 16000, desc: 'İnce iplikler soyluların omuzlarına dokunur.' },
  { id: 'linen_weaver', name: 'Keten Dokuma Evi', inputs: [{ good: 'flax', n: 1 }], outputs: [{ good: 'linen', n: 1 }], cost: 9000, desc: 'Göllerde ıslatılmış keten burada beze döner.' },
  { id: 'pottery', name: 'Çömlekçi Ocağı', inputs: [{ good: 'clay', n: 2 }], outputs: [{ good: 'pottery', n: 1 }], cost: 7000, desc: 'Çark döner, fırın tüter; kil kap olur.' },
  { id: 'smithy', name: 'Demirci Dükkânı', inputs: [{ good: 'iron_ore', n: 1 }, { good: 'hardwood', n: 1 }], outputs: [{ good: 'tools', n: 1 }], cost: 13000, desc: 'Örsün sesi şehrin kalbi gibi atar.' },
  { id: 'wood_workshop', name: 'Doğramacı Atölyesi', inputs: [{ good: 'hardwood', n: 2 }], outputs: [{ good: 'woodwork', n: 1 }], cost: 8000, desc: 'Talaş kokusu ve oyma desenler.' },
  { id: 'olive_press', name: 'Zeytinyağı Mengenesi', inputs: [{ good: 'olives', n: 2 }], outputs: [{ good: 'oil', n: 1 }], cost: 11000, desc: 'Taş değirmen döner, yeşil altın süzülür.' },
  { id: 'silversmith', name: 'Kuyumcu Atölyesi', inputs: [{ good: 'silver_ore', n: 1 }], outputs: [{ good: 'jewelry', n: 1 }], cost: 18000, desc: 'Gümüş tel tel çekilir, taş taş oturtulur.' },
  { id: 'charcoal_kiln', name: 'Kömür Ocağı', inputs: [{ good: 'hardwood', n: 2 }], outputs: [{ good: 'charcoal', n: 4 }], cost: 6000, desc: 'Toprakla örtülmüş odun yığınları günlerce için için yanar.' },
  { id: 'bloomery', name: 'Demir Ocağı', inputs: [{ good: 'iron_ore', n: 1 }, { good: 'charcoal', n: 1 }], outputs: [{ good: 'wrought_iron', n: 1 }], cost: 12000, desc: 'Körükler soluk soluğa; cüruf akar, çubuk demir kalır.' },
  { id: 'glassworks', name: 'Camcı Fırını', inputs: [{ good: 'clay', n: 2 }, { good: 'charcoal', n: 2 }], outputs: [{ good: 'glass', n: 1 }], cost: 15000, desc: 'Ustanın nefesi erimiş kumu testiye çevirir.' },
  { id: 'parchment_maker', name: 'Parşömenci', inputs: [{ good: 'hides', n: 1 }], outputs: [{ good: 'parchment', n: 1 }], cost: 11000, desc: 'Gergiye çekilmiş deriler rüzgârda kurur, kâtipler kapıda bekler.' },
  { id: 'chandler', name: 'Mumhane', inputs: [{ good: 'wax', n: 2 }, { good: 'herbs', n: 1 }], outputs: [{ good: 'incense', n: 1 }], cost: 10000, desc: 'Balmumu, reçine ve kurutulmuş ot; tapınaklara kokulu mum.' },
  { id: 'meadery', name: 'Bal Şarabı Evi', inputs: [{ good: 'honey', n: 2 }], outputs: [{ good: 'wine', n: 1 }], cost: 12000, desc: 'Bal suyla buluşur, meşe fıçıda kış boyu uyur.' },
];
export const WORKSHOP_INDEX = Object.fromEntries(WORKSHOPS.map(w => [w.id, w]));

// Units consumed per day per 1000 town prosperity.
export const TOWN_CONSUMPTION = {
  grain: 2.4, fish: 0.9, meat: 0.7, cheese: 0.5, butter: 0.35, olives: 0.4, dates: 0.35, grapes: 0.3, honey: 0.2,
  salt: 0.45, flax: 0.1, cotton: 0.1, wool: 0.15, hides: 0.15, hardwood: 0.6, clay: 0.3, iron_ore: 0.2, silver_ore: 0.05,
  linen: 0.4, cloth: 0.5, leather: 0.4, pottery: 0.45, tools: 0.3, woodwork: 0.3, beer: 0.8, oil: 0.4,
  wine: 0.35, velvet: 0.12, jewelry: 0.06, spice: 0.08, fur: 0.1,
  horses: 0.05, cattle: 0.08, sheep: 0.12,
  charcoal: 0.4, crude_iron: 0.12, wrought_iron: 0.15, steel: 0.06, fine_steel: 0.02, hare_steel: 0.005,
  fruit: 0.5, herbs: 0.15, wax: 0.12, dye: 0.1, parchment: 0.08, glass: 0.1, incense: 0.05,
};

// Seasonal price swings: [spring, summer, autumn, winter]. Harvests flood the market, winter empties it.
export const SEASON_PRICE = {
  grain: [1.15, 1.05, 0.82, 1.05], fish: [1.0, 0.9, 1.0, 1.15], meat: [1.0, 1.05, 0.88, 1.1], cheese: [0.95, 0.88, 1.0, 1.15],
  butter: [0.92, 0.9, 1.02, 1.15], olives: [1.1, 1.08, 0.82, 1.0], dates: [1.05, 1.0, 0.85, 1.1], grapes: [1.4, 1.15, 0.68, 1.5],
  honey: [1.1, 0.85, 0.95, 1.15], fruit: [1.35, 0.9, 0.7, 1.3], wool: [0.82, 1.0, 1.05, 1.12], salt: [1.0, 0.95, 1.18, 1.0],
  fur: [1.0, 0.82, 1.05, 1.3], hardwood: [1.0, 0.92, 1.0, 1.15], charcoal: [1.0, 0.9, 1.05, 1.2], wine: [1.0, 1.0, 1.08, 1.12],
  beer: [1.0, 1.15, 1.0, 0.95], horses: [1.15, 1.05, 0.95, 0.9], herbs: [1.0, 0.88, 0.95, 1.2], incense: [1.0, 1.0, 1.0, 1.12],
};
const SEASON_IX = { spring: 0, summer: 1, autumn: 2, winter: 3 };
export function seasonPriceMul(goodId, season) { const t = SEASON_PRICE[goodId]; return t ? t[SEASON_IX[season] ?? 0] : 1; }
// Goods whose price swings this season, for the market's word of mouth.
export function seasonalNotes(season) {
  const i = SEASON_IX[season] ?? 0;
  return Object.entries(SEASON_PRICE).map(([id, t]) => ({ id, mul: t[i] })).filter(x => Math.abs(x.mul - 1) >= 0.15).sort((a, b) => a.mul - b.mul);
}

// Market price. supply = units in stock, demand = expected units wanted over ~a week
// (e.g. TOWN_CONSUMPTION * prosperity/1000 * 7). Scarcity raises the price; glut lowers it.
// Result is clamped to 0.3x .. 4x the good's basePrice.
export function priceFor(goodId, supply, demand, prosperity = 3000) {
  const good = GOODS[goodId];
  if (!good) return 0;
  const s = Math.max(0, supply || 0), d = Math.max(0.01, demand || 0);
  const ratio = (d + 1) / (s + 1);
  let mult = ratio >= 1 ? 1 + Math.log(ratio) * 0.75 : Math.pow(ratio, 0.55);
  // Rich towns pay more for luxuries and processed goods, poor towns haggle food.
  const p = clamp((prosperity || 0) / 5000, 0, 2.4);
  if (good.category === 'luxury') mult *= 0.85 + p * 0.15;
  else if (good.category === 'processed') mult *= 0.92 + p * 0.06;
  else if (good.category === 'food') mult *= 1.04 - p * 0.04;
  mult = clamp(mult, 0.3, 4);
  return Math.max(1, Math.round(good.basePrice * mult));
}

// Selling to a market yields a little less than buying from it.
export function sellPriceFor(goodId, supply, demand, prosperity, tradeSkillMul = 0) {
  return Math.max(1, Math.round(priceFor(goodId, supply + 1, demand, prosperity) * (0.88 + clamp(tradeSkillMul, 0, 0.1))));
}

// Daily food units a party eats: 1 per 20 men (rounded up later by sim).
export const FOOD_PER_MAN_PER_DAY = 0.05;
