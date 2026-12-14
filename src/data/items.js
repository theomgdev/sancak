// Sancak — item catalogue, smith stock and weapon crafting.
// Pure data + pure functions. Deterministic; no DOM.
import { t as Tt } from '../i18n/index.js';
import { RNG, hashStr, hash01, clamp } from '../core/rng.js';
import { GOODS } from './goods.js';

export const ITEM_TYPES = ['1h', '2h', 'polearm', 'bow', 'xbow', 'throw', 'ammo', 'shield', 'head', 'body', 'hands', 'legs', 'cape', 'horse', 'harness'];
export const WEAPON_TYPES = ['1h', '2h', 'polearm', 'bow', 'xbow', 'throw', 'ammo', 'shield'];
export const ARMOR_TYPES = ['head', 'body', 'hands', 'legs', 'cape'];
export const MOUNT_TYPES = ['horse', 'harness'];

const BASE_PRICE = { '1h': 60, '2h': 95, polearm: 55, bow: 75, xbow: 115, throw: 40, ammo: 22, shield: 42, head: 48, body: 95, hands: 26, legs: 36, cape: 32, horse: 240, harness: 120 };
const TIER_PRICE = [0.35, 2.2, 4.4, 8.5, 16, 30, 52];

// Item weight (kg) from type/kind/stats.
function weightOf(type, kind, s) {
  switch (type) {
    case '1h': return kind === 'mace' ? 1.9 : kind === 'axe' ? 1.6 : kind === 'dagger' ? 0.5 : 1.3;
    case '2h': return kind === 'mace' ? 3.4 : kind === 'axe' ? 2.8 : 2.4;
    case 'polearm': return kind === 'lance' ? 3.2 : kind === 'halberd' ? 3.5 : kind === 'pike' ? 3.6 : kind === 'fork' ? 2.2 : 2.0;
    case 'bow': return kind === 'longbow' ? 1.1 : 0.8;
    case 'xbow': return 3.0 + (s.dmg || 60) / 40;
    case 'throw': return kind === 'stone' ? 2.5 : kind === 'axe' ? 2.4 : 2.0;
    case 'ammo': return kind === 'bolts' ? 0.6 : 0.4;
    case 'shield': return 2 + (s.hp || 300) / 160;
    case 'head': return 0.4 + (s.armor || 0) * 0.07;
    case 'body': return 1.5 + (s.armor || 0) * 0.42;
    case 'hands': return 0.2 + (s.armor || 0) * 0.08;
    case 'legs': return 0.4 + (s.armor || 0) * 0.12;
    case 'cape': return 0.6 + (s.armor || 0) * 0.15;
    case 'horse': return 0;
    case 'harness': return 4 + (s.armor || 0) * 0.5;
  }
  return 1;
}

export const ITEMS = {};
function add(type, rows) {
  for (const r of rows) {
    const [id, name, culture, tier, kind, stats, desc, priceOverride] = r;
    if (ITEMS[id]) throw new Error('duplicate item ' + id);
    const s = { ...stats };
    if ((type === '1h' || type === '2h' || type === 'polearm') && s.dmg == null) s.dmg = Math.max(s.swing || 0, s.thrust || 0);
    const jitter = 0.9 + 0.2 * hash01(hashStr(id));
    const price = priceOverride || Math.max(1, Math.round(BASE_PRICE[type] * TIER_PRICE[tier] * jitter));
    ITEMS[id] = { id, name, type, kind, culture: culture || null, tier, price, weight: +weightOf(type, kind, s).toFixed(1), stats: s, desc };
  }
}

// ---------------------------------------------------------------- 1H
// [id, name, culture, tier, kind, {swing, thrust, speed, reach}, desc]
add('1h', [
  ['club', 'Budaklı Sopa', null, 0, 'mace', { swing: 14, speed: 92, reach: 70 }, 'Meşe dalından yontulmuş; kemik kırar, ruh kırmaz.'],
  ['knife', 'Kasap Bıçağı', null, 0, 'dagger', { swing: 12, thrust: 15, speed: 104, reach: 42 }, 'Sofrada et, yolda can keser.'],
  ['hatchet', 'El Baltası', null, 1, 'axe', { swing: 22, speed: 90, reach: 62 }, 'Odun yarmak için dövülmüş, savaşa sonradan alışmış.'],
  ['short_sword', 'Kısa Kılıç', null, 1, 'sword', { swing: 22, thrust: 20, speed: 96, reach: 78 }, 'Ucuz demirden, dürüst bir silah.'],
  ['iron_mace', 'Demir Topuz', null, 2, 'mace', { swing: 26, speed: 86, reach: 68 }, 'Zırhı delmez ama altındakini sarsar.'],
  ['arming_sword', 'Yol Kılıcı', null, 3, 'sword', { swing: 29, thrust: 24, speed: 95, reach: 88 }, 'Dengesi iyi, kını sade; yolcunun güvencesi.'],
  ['steppe_saber', 'Bozkır Kılıcı', 'steppe', 2, 'saber', { swing: 27, thrust: 12, speed: 98, reach: 86 }, 'Hafif eğri ağzı at üstünden savruluşa göre çekilmiş.'],
  ['curved_saber', 'Kurt Dişi Kılıç', 'steppe', 3, 'saber', { swing: 31, thrust: 14, speed: 99, reach: 90 }, 'Ağzındaki oluk kurt dişi gibi kıvrılır.'],
  ['steppe_gurz', 'Bozkır Gürzü', 'steppe', 3, 'mace', { swing: 30, speed: 88, reach: 72 }, 'Yıldız başlı, kayış kabzalı; atlıdan atlıya sallanır.'],
  ['khan_saber', 'Han Kılıcı', 'steppe', 5, 'saber', { swing: 39, thrust: 17, speed: 101, reach: 94 }, 'Kabzasında gümüş tel, ağzında yedi su verilmiş çelik.'],
  ['north_hand_axe', 'Kuzey El Baltası', 'north', 1, 'axe', { swing: 24, speed: 91, reach: 64 }, 'Fiyort köylerinde her erkeğin kuşağında bir tane bulunur.'],
  ['bearded_axe', 'Sakallı Balta', 'north', 2, 'axe', { swing: 30, speed: 89, reach: 70 }, 'Uzun alt ağzı kalkanın kenarını yakalayıp çeker.'],
  ['jarl_sword', 'Yarl Kılıcı', 'north', 4, 'sword', { swing: 35, thrust: 22, speed: 93, reach: 90 }, 'Geniş oluklu ağız, ceviz biçimli topuz.'],
  ['seawolf_sword', 'Deniz Kurdu Kılıcı', 'north', 5, 'sword', { swing: 39, thrust: 25, speed: 94, reach: 92 }, 'Ağzındaki desen dalgaları andırır; sahibini denizde de korur derler.'],
  ['squire_sword', 'Silahtar Kılıcı', 'west', 2, 'sword', { swing: 27, thrust: 25, speed: 95, reach: 86 }, 'Haç balçaklı, düz ağızlı; batının ilk dersi.'],
  ['flanged_mace', 'Dilimli Topuz', 'west', 3, 'mace', { swing: 32, speed: 86, reach: 70 }, 'Yedi dilimi zırh levhalarını ezer.'],
  ['knight_sword', 'Şövalye Kılıcı', 'west', 4, 'sword', { swing: 35, thrust: 30, speed: 95, reach: 94 }, 'Sivri ucu zincir halkaları arasına girer.'],
  ['count_sword', 'Kont Kılıcı', 'west', 5, 'sword', { swing: 38, thrust: 33, speed: 96, reach: 98 }, 'Topuzuna hanedanın arması kazınmış.'],
  ['desert_pala', 'Çöl Palası', 'desert', 2, 'saber', { swing: 28, thrust: 10, speed: 95, reach: 82 }, 'Geniş uçlu, ağır ağızlı; tek vuruşta biter.'],
  ['crescent_sword', 'Hilal Kılıç', 'desert', 3, 'saber', { swing: 32, thrust: 13, speed: 98, reach: 88 }, 'Yay gibi eğrilmiş ağzı ay ışığında parlar.'],
  ['desert_mace', 'Kum Topuzu', 'desert', 3, 'mace', { swing: 29, speed: 90, reach: 70 }, 'Bakır kakmalı, armut başlı.'],
  ['emir_sword', 'Emir Kılıcı', 'desert', 5, 'saber', { swing: 38, thrust: 18, speed: 100, reach: 93 }, 'Kınında akik taşları, ağzında hareli desen.'],
  ['legion_sword', 'Lejyon Kılıcı', 'empire', 2, 'sword', { swing: 23, thrust: 30, speed: 100, reach: 74 }, 'Kısa ve sivri; kalkan duvarının ardından saplanmak için.'],
  ['cavalry_spatha', 'Süvari Kılıcı', 'empire', 3, 'sword', { swing: 31, thrust: 24, speed: 94, reach: 96 }, 'Uzun ağzı atlıya yerdeki düşmana erişim verir.'],
  ['ceremony_mace', 'Kanatlı Topuz', 'empire', 4, 'mace', { swing: 34, speed: 87, reach: 72 }, 'Altı kanatlı başı subaylık nişanı sayılır.'],
  ['archon_sword', 'Arkhon Kılıcı', 'empire', 5, 'sword', { swing: 37, thrust: 33, speed: 96, reach: 95 }, 'Kabzası fildişi, balçağı mor mineli.'],
  ['forest_axe', 'Orman Baltası', 'forest', 1, 'axe', { swing: 25, speed: 88, reach: 66 }, 'Kayın sapı ele oturur, ağzı hiç körelmez.'],
  ['wolfhead_mace', 'Kurt Başlı Topuz', 'forest', 3, 'mace', { swing: 31, speed: 87, reach: 70 }, 'Başı uluyan bir kurt biçiminde dökülmüş.'],
  ['knez_sword', 'Knez Kılıcı', 'forest', 4, 'sword', { swing: 34, thrust: 24, speed: 94, reach: 90 }, 'Kabzası örme gümüş, balçağı kısa ve kalın.'],
  ['clan_dirk', 'Klan Kaması', 'highland', 1, 'dagger', { swing: 18, thrust: 24, speed: 105, reach: 50 }, 'Yayla erkeği bunu yemekte de, kavgada da kullanır.'],
  ['clan_sword', 'Klan Kılıcı', 'highland', 3, 'sword', { swing: 31, thrust: 22, speed: 94, reach: 88 }, 'Sepet balçaklı, ağzı kayalarda bilenmiş.'],
  ['chief_sword', 'Reis Kılıcı', 'highland', 5, 'sword', { swing: 37, thrust: 26, speed: 95, reach: 93 }, 'Atalarının adı ağzına harf harf işlenmiş.'],
]);

// ---------------------------------------------------------------- 2H
add('2h', [
  ['wood_axe', 'Oduncu Baltası', null, 0, 'axe', { swing: 30, speed: 78, reach: 92 }, 'Ağacı da, kapıyı da devirir.'],
  ['flail', 'Harman Döveni', null, 0, 'mace', { swing: 26, speed: 80, reach: 96 }, 'Tahıl döven zincirli sap; öfkeli köylünün silahı.'],
  ['great_axe', 'Uzun Saplı Balta', 'north', 3, 'axe', { swing: 42, speed: 82, reach: 110 }, 'İki elle savrulur, kalkanı ikiye böler.'],
  ['hassa_axe', 'Hassa Baltası', 'north', 5, 'axe', { swing: 52, speed: 84, reach: 116 }, 'Yalnızca yemin etmiş hassalar taşıyabilir.'],
  ['longsword', 'Uzun Kılıç', 'west', 3, 'sword', { swing: 38, thrust: 31, speed: 88, reach: 112 }, 'Bir buçuk el kabzalı, dengeli ve ölümcül.'],
  ['war_hammer', 'Savaş Çekici', 'west', 4, 'mace', { swing: 44, thrust: 18, speed: 80, reach: 100 }, 'Tepesi gaga, arkası çekiç; plakayı çökertir.'],
  ['great_sword', 'Büyük Kılıç', 'west', 5, 'sword', { swing: 50, thrust: 34, speed: 84, reach: 124 }, 'Mızrak ormanını biçmek için dövülmüş.'],
  ['falx', 'Oraklı Kılıç', 'highland', 3, 'sickle', { swing: 41, thrust: 8, speed: 85, reach: 104 }, 'İçe kıvrık ağzı kalkanın ardındaki eli bulur.'],
  ['heavy_falx', 'Kaya Yaran', 'highland', 5, 'sickle', { swing: 53, thrust: 10, speed: 84, reach: 110 }, 'Dağ demircilerinin gururu; miğferi kabuk gibi soyar.'],
  ['empire_maul', 'Lejyon Gürzü', 'empire', 4, 'mace', { swing: 45, speed: 79, reach: 98 }, 'Kuşatma kapılarında nöbet tutanların ağır gürzü.'],
  ['forest_war_axe', 'Savaş Baltası', 'forest', 3, 'axe', { swing: 41, speed: 83, reach: 106 }, 'Yay biçimli ağız, kurt kılı sarılı sap.'],
  ['twin_pala', 'Çift El Palası', 'desert', 4, 'saber', { swing: 46, thrust: 14, speed: 87, reach: 108 }, 'Kum fırtınası gibi savrulan geniş pala.'],
  ['steppe_poleaxe', 'Ay Baltası', 'steppe', 4, 'axe', { swing: 44, speed: 85, reach: 108 }, 'Hilal ağızlı uzun balta; obanın sancak bekçileri taşır.'],
]);

// ---------------------------------------------------------------- POLEARMS
add('polearm', [
  ['pitchfork', 'Yaba', null, 0, 'fork', { thrust: 16, swing: 8, speed: 84, reach: 150 }, 'Saman kaldırır, atlıyı da kaldırır.'],
  ['spear', 'Mızrak', null, 1, 'spear', { thrust: 24, swing: 12, speed: 88, reach: 170 }, 'Her ordunun omurgası bir sap ve bir uçtur.'],
  ['pike', 'Uzun Mızrak', null, 3, 'pike', { thrust: 30, speed: 75, reach: 250 }, 'Dört adam boyu; süvarinin kâbusu.'],
  ['steppe_kargi', 'Kargı', 'steppe', 2, 'lance', { thrust: 27, swing: 10, speed: 86, reach: 190 }, 'Hafif bambu saplı, at koşarken kolayca savrulur.'],
  ['steppe_lance', 'Tuğlu Kargı', 'steppe', 4, 'lance', { thrust: 35, swing: 12, speed: 84, reach: 215 }, 'Ucunda at kılından bir tuğ dalgalanır.'],
  ['north_spear', 'Yarık Uçlu Mızrak', 'north', 2, 'spear', { thrust: 27, swing: 14, speed: 89, reach: 175 }, 'Ağzı geniş, sapı dişbudak.'],
  ['west_spear', 'Kanatlı Mızrak', 'west', 2, 'spear', { thrust: 28, swing: 10, speed: 88, reach: 180 }, 'Kanatları ucun fazla derine gitmesine izin vermez.'],
  ['halberd', 'Teber', 'west', 4, 'halberd', { thrust: 31, swing: 40, speed: 80, reach: 200 }, 'Balta, kanca ve sivri uç tek sapta.'],
  ['knight_lance', 'Şövalye Mızrağı', 'west', 4, 'lance', { thrust: 40, speed: 78, reach: 260 }, 'Koltuk altına sıkıştırılır, atın hızıyla vurur.'],
  ['heavy_lance', 'Ağır Cenk Mızrağı', 'west', 6, 'lance', { thrust: 48, speed: 76, reach: 275 }, 'Turnuvalarda kırılır, savaşta kırar.'],
  ['bedouin_spear', 'Bedevi Mızrağı', 'desert', 2, 'lance', { thrust: 27, swing: 10, speed: 90, reach: 200 }, 'Uzun ince sap, devenin sırtından eğilip vurmak için.'],
  ['emir_lance', 'Emir Kargısı', 'desert', 5, 'lance', { thrust: 41, swing: 12, speed: 86, reach: 225 }, 'Sapı kırmızı ipekle sarılmış.'],
  ['legion_spear', 'Lejyon Mızrağı', 'empire', 2, 'spear', { thrust: 28, speed: 88, reach: 180 }, 'Saf hâlinde, omuz omuza tutulur.'],
  ['phalanx_spear', 'Falanks Mızrağı', 'empire', 4, 'pike', { thrust: 34, speed: 80, reach: 235 }, 'Eski imparatorluğun duvarı bu mızraklardan örülürdü.'],
  ['cataphract_lance', 'Katafrakt Kargısı', 'empire', 5, 'lance', { thrust: 46, speed: 80, reach: 265 }, 'İki elle tutulan ağır kargı; atı ve adamı birlikte deler.'],
  ['boar_spear', 'Av Mızrağı', 'forest', 2, 'spear', { thrust: 29, swing: 12, speed: 90, reach: 165 }, 'Çapraz demiri yaban domuzunu durdurur.'],
  ['druzhina_lance', 'Bölük Kargısı', 'forest', 4, 'lance', { thrust: 37, swing: 12, speed: 84, reach: 220 }, 'Kayın saplı, kanatlı uçlu; knez atlılarının hücum kargısı.'],
  ['bear_spear', 'Ayı Mızrağı', 'forest', 4, 'spear', { thrust: 36, swing: 15, speed: 87, reach: 175 }, 'Kalın sap, geniş yaprak; ayının bile yolunu keser.'],
  ['highland_spear', 'Yayla Mızrağı', 'highland', 2, 'spear', { thrust: 26, swing: 12, speed: 91, reach: 160 }, 'Kısa ve çevik; yamaçta savaşmaya uygun.'],
  ['glaive', 'Kesici Mızrak', 'empire', 3, 'halberd', { thrust: 28, swing: 36, speed: 84, reach: 190 }, 'Kılıç ağzı bir sapın ucuna oturtulmuş.'],
]);

// ---------------------------------------------------------------- BOWS
// {dmg, speed (draw), reach (effective range)}
add('bow', [
  ['hunting_bow', 'Av Yayı', null, 1, 'bow', { dmg: 22, speed: 92, reach: 80 }, 'Tavşan ve keklik için; insan için de yeter.'],
  ['steppe_bow', 'Bozkır Yayı', 'steppe', 2, 'composite', { dmg: 30, speed: 95, reach: 95 }, 'Boynuz, sinir ve ağaç; at üstünden çekilir.'],
  ['horn_bow', 'Boynuz Yay', 'steppe', 3, 'composite', { dmg: 35, speed: 94, reach: 105 }, 'Yaban keçisi boynuzundan, kirişi ipek.'],
  ['khan_bow', 'Han Yayı', 'steppe', 5, 'composite', { dmg: 44, speed: 96, reach: 120 }, 'Kabzasında altın yaldız; bir menzil taşı kadar uzağa atar.'],
  ['north_bow', 'Dişbudak Yay', 'north', 2, 'bow', { dmg: 27, speed: 88, reach: 88 }, 'Basit, sağlam, nemden korkmaz.'],
  ['longbow', 'Uzun Yay', 'highland', 3, 'longbow', { dmg: 38, speed: 82, reach: 115 }, 'Adam boyunda porsuk ağacı; çekmek için omuz ister.'],
  ['war_longbow', 'Dağ Uzun Yayı', 'highland', 5, 'longbow', { dmg: 48, speed: 83, reach: 130 }, 'Ok yağmurunu bulut gibi indirir.'],
  ['forest_bow', 'Orman Yayı', 'forest', 2, 'bow', { dmg: 28, speed: 91, reach: 90 }, 'Karaağaçtan; sık dallar arasında sessizce çekilir.'],
  ['hunter_bow', 'Usta Avcı Yayı', 'forest', 4, 'bow', { dmg: 37, speed: 93, reach: 108 }, 'Avcı loncasının mührünü taşır.'],
  ['desert_bow', 'Çöl Yayı', 'desert', 3, 'composite', { dmg: 33, speed: 93, reach: 100 }, 'Kum ve sıcağa dayanıklı tutkalla birleştirilmiş.'],
  ['empire_bow', 'Bileşik Lejyon Yayı', 'empire', 4, 'composite', { dmg: 39, speed: 92, reach: 112 }, 'İmparatorluk atölyelerinde kalıpla yapılır.'],
]);

// ---------------------------------------------------------------- CROSSBOWS
add('xbow', [
  ['light_xbow', 'Hafif Arbalet', 'west', 2, 'xbow', { dmg: 50, speed: 62, reach: 95 }, 'Kemer kancasıyla kurulur.'],
  ['crossbow', 'Arbalet', 'west', 3, 'xbow', { dmg: 60, speed: 55, reach: 110 }, 'Ayaklığa basılıp kirişi gerilir.'],
  ['heavy_xbow', 'Ağır Arbalet', 'west', 4, 'xbow', { dmg: 72, speed: 46, reach: 125 }, 'Krikoyla kurulur; kalkanı geçer.'],
  ['siege_xbow', 'Sur Arbaleti', 'west', 5, 'xbow', { dmg: 84, speed: 40, reach: 140 }, 'Mazgal ardından atmak için dövülmüş çelik yay.'],
  ['empire_xbow', 'Tetik Yayı', 'empire', 3, 'xbow', { dmg: 58, speed: 58, reach: 105 }, 'Eski imparatorluk ustalarının tetikli yayı.'],
]);

// ---------------------------------------------------------------- THROWING
// {dmg, speed, reach (range), count}
add('throw', [
  ['stones', 'Taş Torbası', null, 0, 'stone', { dmg: 12, speed: 98, reach: 25, count: 10 }, 'Dere yatağından toplanmış yumruk büyüklüğünde taşlar.'],
  ['javelins', 'Cirit', 'desert', 2, 'javelin', { dmg: 32, speed: 92, reach: 32, count: 4 }, 'Oyun meydanında öğrenilir, savaşta kullanılır.'],
  ['heavy_javelins', 'Ağır Cirit', 'desert', 3, 'javelin', { dmg: 40, speed: 88, reach: 28, count: 3 }, 'Demir boğumlu uç kalkana saplanıp kalır.'],
  ['throwing_axes', 'Atma Baltası', 'north', 3, 'axe', { dmg: 38, speed: 90, reach: 20, count: 3 }, 'Dönerek uçar, döndüğü yerde kalır.'],
  ['throwing_knives', 'Atma Bıçakları', null, 2, 'knife', { dmg: 20, speed: 104, reach: 22, count: 6 }, 'Kayışa dizilmiş altı ince bıçak.'],
  ['pila', 'Lejyon Ciriti', 'empire', 2, 'javelin', { dmg: 35, speed: 89, reach: 26, count: 2 }, 'İnce uzun demiri bükülür, düşman geri atamaz.'],
  ['highland_darts', 'Yayla Ciriti', 'highland', 2, 'javelin', { dmg: 30, speed: 95, reach: 30, count: 4 }, 'Kayalıklardan aşağı yağdırılır.'],
  ['forest_darts', 'Avcı Ciriti', 'forest', 3, 'javelin', { dmg: 34, speed: 93, reach: 30, count: 4 }, 'Geyik avının sessiz silahı.'],
]);

// ---------------------------------------------------------------- AMMO
// {dmg (bonus), count}
add('ammo', [
  ['arrows', 'Ok Demeti', null, 1, 'arrows', { dmg: 1, count: 30 }, 'Kaz tüyü yelekli sade oklar.'],
  ['hunting_arrows', 'Avcı Okları', null, 2, 'arrows', { dmg: 2, count: 28 }, 'Geniş uçlu, kanatırken bırakmaz.'],
  ['barbed_arrows', 'Çengel Uçlu Oklar', null, 3, 'arrows', { dmg: 3, count: 26 }, 'Saplandığı yerden çıkmak bilmez.'],
  ['steppe_arrows', 'Bozkır Okları', 'steppe', 3, 'arrows', { dmg: 3, count: 34 }, 'Islıklı oklarla karışık bir sadak.'],
  ['bodkin_arrows', 'Zırh Delen Oklar', null, 4, 'arrows', { dmg: 5, count: 24 }, 'İğne uçlu; zincir halkaları arasından geçer.'],
  ['bolts', 'Arbalet Okları', null, 2, 'bolts', { dmg: 2, count: 22 }, 'Kısa, kalın, dört köşe uçlu.'],
  ['heavy_bolts', 'Ağır Arbalet Okları', null, 4, 'bolts', { dmg: 5, count: 18 }, 'Çelik uç, meşe gövde.'],
]);

// ---------------------------------------------------------------- SHIELDS
// {hp, block (cover 0..100), armor, speed}
add('shield', [
  ['wood_shield', 'Tahta Kalkan', null, 1, 'round', { hp: 260, block: 50, armor: 4, speed: 88 }, 'Çam tahtası, deri kenar. Birkaç darbe kaldırır.'],
  ['north_round', 'Yuvarlak Kalkan', 'north', 2, 'round', { hp: 380, block: 62, armor: 7, speed: 85 }, 'Ortasında demir göbek, yüzünde boyalı kuzgun.'],
  ['north_banded', 'Demir Kenarlı Kalkan', 'north', 4, 'round', { hp: 520, block: 64, armor: 12, speed: 83 }, 'Kenar çemberi baltayı geri çevirir.'],
  ['kite_shield', 'Damla Kalkan', 'west', 3, 'kite', { hp: 430, block: 72, armor: 9, speed: 82 }, 'Atlının bacağını da korur.'],
  ['knight_shield', 'Armalı Kalkan', 'west', 4, 'heater', { hp: 480, block: 60, armor: 13, speed: 86 }, 'Hanedanın renkleriyle boyanmış ütü biçimli kalkan.'],
  ['pavise', 'Siper Kalkanı', 'west', 3, 'pavise', { hp: 650, block: 95, armor: 10, speed: 70 }, 'Yere dikilir; arbaletçinin taşınabilir suru.'],
  ['steppe_shield', 'Söğüt Kalkan', 'steppe', 2, 'round', { hp: 300, block: 45, armor: 6, speed: 92 }, 'Söğüt dalı örülüp deriyle kaplanmış; hafif ve çevik.'],
  ['steppe_cav_shield', 'Atlı Kalkanı', 'steppe', 3, 'round', { hp: 360, block: 48, armor: 10, speed: 91 }, 'Ortası çelik, yüzü lake.'],
  ['desert_adarga', 'Kalp Kalkan', 'desert', 3, 'heart', { hp: 340, block: 55, armor: 9, speed: 92 }, 'İki kalkan birleşmiş gibi, kalın deriden.'],
  ['desert_round', 'Hasır Kalkan', 'desert', 1, 'round', { hp: 220, block: 50, armor: 3, speed: 93 }, 'Hurma lifinden örülmüş, ip gibi sağlam.'],
  ['legion_scutum', 'Lejyon Kalkanı', 'empire', 3, 'tower', { hp: 520, block: 85, armor: 10, speed: 78 }, 'Bükük oval; yan yana konunca duvar olur.'],
  ['empire_cav_shield', 'Süvari Kalkanı', 'empire', 4, 'round', { hp: 400, block: 52, armor: 12, speed: 90 }, 'Yuvarlak, tunç göbekli; at üstünde sol kolu saklar.'],
  ['heavy_scutum', 'Kartal Kalkanı', 'empire', 5, 'tower', { hp: 680, block: 88, armor: 16, speed: 77 }, 'Ortasında tunç kartal kabartması.'],
  ['forest_shield', 'Orman Kalkanı', 'forest', 2, 'round', { hp: 360, block: 60, armor: 7, speed: 86 }, 'Ihlamur tahtası, kırmızı boyalı.'],
  ['forest_kite', 'Kurt Kalkanı', 'forest', 4, 'kite', { hp: 500, block: 70, armor: 12, speed: 83 }, 'Yüzünde dişlerini gösteren bir kurt.'],
  ['highland_targe', 'Yayla Kalkanı', 'highland', 2, 'round', { hp: 320, block: 42, armor: 9, speed: 95 }, 'Küçük, çivili, yumruk gibi kullanılır.'],
]);

// ---------------------------------------------------------------- HEAD
add('head', [
  ['hood', 'Yün Başlık', null, 0, 'hood', { armor: 3 }, 'Yağmuru tutar, kılıcı tutmaz.'],
  ['leather_cap', 'Deri Takke', null, 1, 'cap', { armor: 8 }, 'Kaynatılıp sertleştirilmiş deri.'],
  ['nasal_helm', 'Burunluklu Miğfer', null, 3, 'helm', { armor: 22 }, 'Basit demir külah, yüzü ortadan böler.'],
  ['steppe_cap', 'Kürklü Börk', 'steppe', 1, 'cap', { armor: 9 }, 'Tilki kürkü kenarlı keçe börk.'],
  ['steppe_helm', 'Sivri Tolga', 'steppe', 3, 'helm', { armor: 25 }, 'Tepesinde tüy yuvası olan sivri miğfer.'],
  ['khan_helm', 'Han Tolgası', 'steppe', 5, 'helm', { armor: 40 }, 'Zincir yüz örtülü, altın kakmalı tolga.'],
  ['north_cap', 'Demir Külah', 'north', 2, 'helm', { armor: 18 }, 'Tek parça dövülmüş, sade.'],
  ['north_helm', 'Gözlüklü Miğfer', 'north', 4, 'helm', { armor: 33 }, 'Gözlerin etrafını saran demir maske.'],
  ['hassa_helm', 'Hassa Miğferi', 'north', 6, 'helm', { armor: 48 }, 'Kral hassalarının kuzgun kanatlı miğferi.'],
  ['west_coif', 'Zincir Başlık', 'west', 2, 'coif', { armor: 19 }, 'Başı ve boynu saran halka örgü.'],
  ['great_helm', 'Kova Miğfer', 'west', 4, 'helm', { armor: 38 }, 'Yüzü tamamen kapatır; nefes delikleri haç biçimli.'],
  ['crest_helm', 'Sorguçlu Şövalye Miğferi', 'west', 6, 'helm', { armor: 52 }, 'Tepesinde hanedan sorgucu; uzaktan tanınır.'],
  ['desert_turban', 'Sarık', 'desert', 1, 'cap', { armor: 7 }, 'Güneşi keser, kum fırtınasında yüzü örter.'],
  ['desert_helm', 'Sarıklı Miğfer', 'desert', 3, 'helm', { armor: 26 }, 'Sivri miğferin etrafına ince sarık sarılmış.'],
  ['emir_helm', 'Emir Miğferi', 'desert', 5, 'helm', { armor: 42 }, 'Gümüş yazılı, zincir perdeli.'],
  ['legion_helm', 'Lejyon Miğferi', 'empire', 2, 'helm', { armor: 21 }, 'Yanakları korumalı, ense siperli.'],
  ['centurion_helm', 'Sorguçlu Lejyon Miğferi', 'empire', 4, 'helm', { armor: 34 }, 'Enine kırmızı sorguç rütbeyi gösterir.'],
  ['cataphract_helm', 'Yüz Maskeli Miğfer', 'empire', 6, 'helm', { armor: 50 }, 'Tunç maskesi ölü bir imparatorun yüzünü taşır.'],
  ['gok_tug_helm', 'Gök Tuğ Tolgası', 'steppe', 6, 'helm', { armor: 50 }, 'Tepesinde mavi at kılından tuğ; altın yüz siperi.'],
  ['sultan_helm', 'Sultan Muhafız Miğferi', 'desert', 6, 'helm', { armor: 49 }, 'Hilal tepelikli, gümüş harfli, zincir perdeli.'],
  ['forest_cap', 'Kürk Kalpak', 'forest', 1, 'cap', { armor: 10 }, 'Sansar kürkünden, kışın can kurtarır.'],
  ['forest_helm', 'Soğan Kubbeli Miğfer', 'forest', 3, 'helm', { armor: 27 }, 'Tepesi ince bir sivriye uzanır.'],
  ['knez_helm', 'Knez Miğferi', 'forest', 5, 'helm', { armor: 43 }, 'Kaşları gümüş kaplı, zincir boyunluklu.'],
  ['grand_knez_helm', 'Ulu Knez Miğferi', 'forest', 6, 'helm', { armor: 49 }, 'Kaşlarında yaldızlı kartallar, yüzünde demir maske.'],
  ['highland_bonnet', 'Yün Bere', 'highland', 1, 'cap', { armor: 6 }, 'Klan renklerinde örülmüş yassı bere.'],
  ['highland_helm', 'Kaya Miğferi', 'highland', 3, 'helm', { armor: 24 }, 'Kenarı geniş, yağmuru ve taşı savuşturur.'],
  ['chief_helm', 'Boynuzlu Reis Miğferi', 'highland', 5, 'helm', { armor: 41 }, 'Koçboynuzu süslemeli; korku salar.'],
  ['high_chief_helm', 'Yüce Reis Miğferi', 'highland', 6, 'helm', { armor: 48 }, 'Dağ kartalı kanatlı; bütün klanların arması işli.'],
]);

// ---------------------------------------------------------------- BODY
add('body', [
  ['rags', 'Yamalı Giysi', null, 0, 'cloth', { armor: 2 }, 'Yamaların yamaları var.'],
  ['tunic', 'Keten Gömlek', null, 0, 'cloth', { armor: 4 }, 'Temiz, sade, işe yaramaz.'],
  ['gambeson', 'Kapitone Yelek', null, 1, 'padded', { armor: 12 }, 'Kat kat bez; okları şaşırtır.'],
  ['leather_jerkin', 'Deri Yelek', null, 2, 'leather', { armor: 17 }, 'Kalın sığır derisi, perçinli omuzlar.'],
  ['mail_shirt', 'Zincir Gömlek', null, 3, 'mail', { armor: 28 }, 'Bin halka, bin gece emeği.'],
  ['steppe_robe', 'Kapitone Kaftan', 'steppe', 2, 'padded', { armor: 16 }, 'Bozkır rüzgârına karşı yün dolgulu kaftan.'],
  ['steppe_lamellar', 'Pullu Zırh', 'steppe', 4, 'lamellar', { armor: 36 }, 'Deri kayışlarla bağlanmış yüzlerce küçük levha.'],
  ['khan_armor', 'Han Cebesi', 'steppe', 6, 'lamellar', { armor: 52 }, 'Altın varaklı levhalar, ipek astar.'],
  ['north_furcoat', 'Kürklü Ceket', 'north', 2, 'leather', { armor: 18 }, 'İçi kuzu postu, dışı fok derisi.'],
  ['north_mail', 'Kuzey Zinciri', 'north', 4, 'mail', { armor: 37 }, 'Diz boyu zincir, üstüne yağlı deri.'],
  ['hassa_mail', 'Hassa Zırhı', 'north', 6, 'mail', { armor: 53 }, 'Çift örgü zincir, göğüste levha.'],
  ['west_padded', 'Armalı Kapitone', 'west', 2, 'padded', { armor: 17 }, 'Üstüne efendisinin arması dikilmiş.'],
  ['west_hauberk', 'Uzun Zincir Zırh', 'west', 4, 'mail', { armor: 40 }, 'Bilekten dize kadar örülü.'],
  ['plate_harness', 'Levha Zırh', 'west', 6, 'plate', { armor: 58 }, 'Ustaların ömrünü alan, giyenin ömrünü uzatan zırh.'],
  ['desert_robe', 'Çöl Cübbesi', 'desert', 2, 'cloth', { armor: 13 }, 'Güneşi geri çevirir, içi serin kalır.'],
  ['desert_mail', 'Cübbeli Zincir', 'desert', 4, 'mail', { armor: 35 }, 'Zincirin üstüne ince keten cübbe.'],
  ['emir_armor', 'Emir Zırhı', 'desert', 6, 'lamellar', { armor: 51 }, 'Gümüş levhalar, sırmalı kenarlar.'],
  ['legion_vest', 'Lejyon Yeleği', 'empire', 2, 'leather', { armor: 19 }, 'Deri üstüne tunç pullar.'],
  ['legion_segmented', 'Şeritli Lejyon Zırhı', 'empire', 4, 'plate', { armor: 39 }, 'Bükük şeritler omuzdan bele iner.'],
  ['cataphract_armor', 'Katafrakt Zırhı', 'empire', 6, 'lamellar', { armor: 56 }, 'Pul, zincir ve keçe; at üstünde bir kale.'],
  ['forest_coat', 'Kalın Yün Kaftan', 'forest', 2, 'padded', { armor: 16 }, 'Kenarları kırmızı işlemeli.'],
  ['forest_scale', 'Pullu Gömlek', 'forest', 4, 'scale', { armor: 36 }, 'Balık pulu gibi dizilmiş demir.'],
  ['knez_armor', 'Knez Zırhı', 'forest', 6, 'scale', { armor: 51 }, 'Yaldızlı pullar, samur yaka.'],
  ['highland_plaid', 'Kareli Kuşanma', 'highland', 1, 'cloth', { armor: 9 }, 'Bele dolanan uzun yün kumaş; gece battaniye olur.'],
  ['highland_leather', 'Yayla Deri Zırhı', 'highland', 3, 'leather', { armor: 26 }, 'Sertleştirilmiş deri, demir halkalı omuzlar.'],
  ['highland_mail', 'Klan Zinciri', 'highland', 5, 'mail', { armor: 44 }, 'Reislerin dizlerine kadar inen ağır zincir.'],
  ['high_chief_armor', 'Yüce Reis Zırhı', 'highland', 6, 'mail', { armor: 53 }, 'Çift örgü zincirin üstüne çivili deri; gayda sesi kadar ağır.'],
]);

// ---------------------------------------------------------------- HANDS
add('hands', [
  ['leather_gloves', 'Deri Eldiven', null, 1, 'gloves', { armor: 4 }, 'Kabza kaymaz, el nasır tutmaz.'],
  ['mail_mittens', 'Zincir Eldiven', null, 3, 'gauntlet', { armor: 9 }, 'Parmak yerine halka örgü torba.'],
  ['steppe_bracers', 'Okçu Kolçağı', 'steppe', 2, 'bracer', { armor: 6 }, 'Kirişin kolu yakmasını önler.'],
  ['north_mitts', 'Kürklü Eldiven', 'north', 2, 'gloves', { armor: 6 }, 'Fiyort ayazına karşı.'],
  ['desert_bracers', 'İşlemeli Kolçak', 'desert', 3, 'bracer', { armor: 9 }, 'Bakır üzerine ayet gibi süslemeler.'],
  ['empire_bracers', 'Pullu Kolçak', 'empire', 4, 'bracer', { armor: 12 }, 'Tunç pullar dirseğe kadar uzanır.'],
  ['plate_gauntlets', 'Levha Eldiven', 'west', 5, 'gauntlet', { armor: 16 }, 'Her boğum ayrı dövülmüş.'],
  ['highland_wraps', 'Sargılı Bilek', 'highland', 1, 'wraps', { armor: 3 }, 'Deri şeritler bileğe dolanır.'],
]);

// ---------------------------------------------------------------- LEGS
add('legs', [
  ['sandals', 'Çarık', null, 0, 'shoes', { armor: 2 }, 'Ham deri, iple bağlanır.'],
  ['leather_boots', 'Deri Çizme', null, 1, 'boots', { armor: 6 }, 'Yolun çamurunu da, atın terini de çeker.'],
  ['mail_chausses', 'Zincir Tozluk', null, 3, 'mail', { armor: 14 }, 'Bacağa geçirilen halka çorap.'],
  ['plate_greaves', 'Levha Dizlik', 'west', 5, 'plate', { armor: 22 }, 'Diz kapağını kabuk gibi sarar.'],
  ['steppe_boots', 'Bozkır Çizmesi', 'steppe', 2, 'boots', { armor: 8 }, 'Topuksuz, yumuşak; üzengiye oturur.'],
  ['desert_sandals', 'Çöl Sandaleti', 'desert', 1, 'shoes', { armor: 4 }, 'Kalın tabanlı; sıcak kuma dayanır.'],
  ['legion_boots', 'Lejyon Çizmesi', 'empire', 2, 'boots', { armor: 9 }, 'Çivili taban, uzun yürüyüş için.'],
  ['north_wraps', 'Kürk Sargılı Çizme', 'north', 2, 'boots', { armor: 8 }, 'Kar suyu sızmaz.'],
  ['forest_wraps', 'Yün Dolama', 'forest', 1, 'wraps', { armor: 5 }, 'Baldıra çapraz sarılan yün şerit.'],
  ['highland_boots', 'Yayla Çizmesi', 'highland', 2, 'boots', { armor: 8 }, 'Kaya tutan kaba taban.'],
]);

// ---------------------------------------------------------------- CAPES
add('cape', [
  ['travel_cloak', 'Yolcu Pelerini', null, 1, 'cloak', { armor: 2 }, 'Toz rengi, kukuletalı.'],
  ['noble_cloak', 'Soylu Pelerini', null, 5, 'cloak', { armor: 4 }, 'Kenarı samurlu, gümüş tokalı.'],
  ['steppe_felt', 'Keçe Yapıncak', 'steppe', 2, 'cloak', { armor: 5 }, 'Yağmurda da, okta da işe yarar.'],
  ['bear_pelt', 'Ayı Postu', 'north', 3, 'pelt', { armor: 6 }, 'Sahibi ayıyı kendi eliyle yenmiş olmalı.'],
  ['west_tabard', 'Armalı Cüppe', 'west', 3, 'tabard', { armor: 3 }, 'Zırhın üstünde efendisinin renkleri.'],
  ['desert_aba', 'Aba', 'desert', 2, 'cloak', { armor: 3 }, 'Deve yününden, güneşe karşı.'],
  ['purple_cloak', 'Mor Pelerin', 'empire', 5, 'cloak', { armor: 4 }, 'Eski imparatorluğun mor boyası; ancak soylular giyer.'],
  ['wolf_pelt', 'Kurt Postu', 'forest', 3, 'pelt', { armor: 6 }, 'Başı omuzda, pençeleri göğüste düğüm.'],
  ['highland_shawl', 'Kareli Yün Pelerin', 'highland', 2, 'cloak', { armor: 4 }, 'Klanın renkleri dört köşe dokunmuş.'],
]);

// ---------------------------------------------------------------- HORSES
// {hp, horseSpeed, charge, speed (maneuver), armor}
add('horse', [
  ['sumpter', 'Yük Atı', null, 0, 'horse', { hp: 110, horseSpeed: 34, charge: 6, speed: 34, armor: 0 }, 'Yük taşır, söz dinlemez.'],
  ['village_horse', 'Köy Atı', null, 1, 'horse', { hp: 120, horseSpeed: 38, charge: 8, speed: 38, armor: 0 }, 'Saban da çeker, sefere de gider.'],
  ['hunter_horse', 'Av Atı', null, 2, 'horse', { hp: 130, horseSpeed: 43, charge: 10, speed: 44, armor: 0 }, 'Çevik ve meraklı.'],
  ['war_horse', 'Savaş Atı', null, 4, 'horse', { hp: 170, horseSpeed: 44, charge: 22, speed: 42, armor: 6 }, 'Ok sesine, kılıç şakırtısına alışkın.'],
  ['steppe_horse', 'Bozkır Atı', 'steppe', 2, 'horse', { hp: 140, horseSpeed: 46, charge: 9, speed: 48, armor: 0 }, 'Kısa boylu, dayanıklı; karla kaplı otu bile bulur.'],
  ['steppe_racer', 'Bozkır Yarış Atı', 'steppe', 3, 'horse', { hp: 140, horseSpeed: 51, charge: 10, speed: 52, armor: 0 }, 'Rüzgârla yarışır, rüzgâr yorulur.'],
  ['tulpar', 'Tulpar Soyu', 'steppe', 5, 'horse', { hp: 175, horseSpeed: 55, charge: 16, speed: 56, armor: 4 }, 'Kanatlı atların soyundan geldiğine inanılır.'],
  ['north_pony', 'Fiyort Midillisi', 'north', 1, 'horse', { hp: 130, horseSpeed: 36, charge: 9, speed: 40, armor: 0 }, 'Kısa bacaklı, kalın yeleli, yılmaz.'],
  ['destrier', 'Zırh Atı', 'west', 5, 'horse', { hp: 210, horseSpeed: 42, charge: 32, speed: 38, armor: 10 }, 'Omuzları duvar gibi; şövalyenin yarısı odur.'],
  ['great_destrier', 'Ağır Cenk Atı', 'west', 6, 'horse', { hp: 230, horseSpeed: 43, charge: 36, speed: 38, armor: 14 }, 'Soyu yüz yıldır kayıt altında tutulur.'],
  ['camel', 'Deve', 'desert', 2, 'camel', { hp: 160, horseSpeed: 37, charge: 14, speed: 34, armor: 2 }, 'Kokusu atları ürkütür, sabrı insanı.'],
  ['war_camel', 'Hecin Devesi', 'desert', 4, 'camel', { hp: 190, horseSpeed: 41, charge: 18, speed: 36, armor: 4 }, 'Tek hörgüçlü, savaş için yetiştirilmiş.'],
  ['desert_horse', 'Çöl Atı', 'desert', 3, 'horse', { hp: 135, horseSpeed: 50, charge: 11, speed: 54, armor: 0 }, 'İnce bilekli, ateşli; kumda süzülür.'],
  ['noble_desert_horse', 'Asil Kum Atı', 'desert', 5, 'horse', { hp: 160, horseSpeed: 54, charge: 15, speed: 57, armor: 2 }, 'Soyu bir emirin hazinesinden daha değerli.'],
  ['cataphract_horse', 'Katafrakt Atı', 'empire', 5, 'horse', { hp: 220, horseSpeed: 40, charge: 30, speed: 37, armor: 12 }, 'İri, sakin, ağır zırha göğüs gerer.'],
  ['forest_horse', 'Orman Atı', 'forest', 2, 'horse', { hp: 145, horseSpeed: 41, charge: 12, speed: 43, armor: 0 }, 'Kök ve çamurda tökezlemez.'],
  ['highland_pony', 'Yayla Midillisi', 'highland', 1, 'horse', { hp: 125, horseSpeed: 37, charge: 8, speed: 45, armor: 0 }, 'Keçi gibi tırmanır.'],
]);

// ---------------------------------------------------------------- HARNESS
add('harness', [
  ['saddle', 'Eğer Takımı', null, 1, 'saddle', { armor: 4 }, 'Sağlam bir eğer, binicinin yarı ustalığıdır.'],
  ['leather_barding', 'Deri Çul', null, 2, 'barding', { armor: 12 }, 'Atın göğsünü ve sağrısını örter.'],
  ['mail_barding', 'Zincir Çul', null, 4, 'barding', { armor: 26 }, 'Ağırdır; atı da binicisini de yavaşlatır.'],
  ['steppe_felt_barding', 'Keçe Çul', 'steppe', 2, 'barding', { armor: 10 }, 'Hafif, renkli, okları tutar.'],
  ['camel_harness', 'İşlemeli Deve Takımı', 'desert', 3, 'camel_saddle', { armor: 14 }, 'Püsküllü, boncuklu, gösterişli.'],
  ['forest_barding', 'Savaş Çulu', 'forest', 3, 'barding', { armor: 18 }, 'Kalın yün üzerine dikilmiş deri levhalar.'],
  ['scale_barding', 'Pullu At Zırhı', 'empire', 5, 'barding', { armor: 36 }, 'Atı baştan kuyruğa pullarla sarar.'],
  ['plate_barding', 'Levha At Zırhı', 'west', 6, 'barding', { armor: 44 }, 'Alın levhasında tek bir sivri boynuz.'],
]);

// ---------------------------------------------------------------- MORE (night 3)
// A second wave across every slot and culture: cheap commons at the bottom, signature pieces at the top.
add('1h', [
  ["cleaver", "Satır", null, 0, "axe", { swing: 17, speed: 94, reach: 52 }, "Mutfaktan kaçmış; kemiği de ayırır, kavgayı da."],
  ["pilgrim_staff_knife", "Hacı Hançeri", null, 1, "dagger", { swing: 14, thrust: 19, speed: 106, reach: 46 }, "Asasının içine saklanır; yol uzun, yolcu yalnız."],
  ["falchion", "Pala Bıçak", null, 2, "saber", { swing: 28, thrust: 8, speed: 92, reach: 80 }, "Tek ağızlı, ağır uçlu; yeniçerinin de köylünün de dostu."],
  ["morning_star", "Çivili Gürz", null, 2, "mace", { swing: 27, speed: 85, reach: 70 }, "Demir çiviler çakılmış meşe baş; zarif değil, etkili."],
  ["steppe_kistin", "Kistin", "steppe", 2, "mace", { swing: 25, speed: 97, reach: 74 }, "Kısa sapa kayışla bağlı demir yumru; at üstünde fırıl fırıl."],
  ["north_seax", "Kuzey Seksi", "north", 2, "dagger", { swing: 22, thrust: 24, speed: 101, reach: 58 }, "Bıçaktan uzun, kılıçtan kısa; her ocakta bir tane asılı."],
  ["west_estoc_short", "Delici Kılıç", "west", 3, "sword", { swing: 24, thrust: 32, speed: 96, reach: 90 }, "Dört köşe ağız; zincirin halkasını arar, bulur."],
  ["desert_khanjar", "Çöl Hançeri", "desert", 2, "dagger", { swing: 19, thrust: 26, speed: 106, reach: 50 }, "Kemerin önünde taşınır; çekilmesi bir sözdür."],
  ["empire_parazonium", "Subay Hançeri", "empire", 3, "dagger", { swing: 20, thrust: 29, speed: 104, reach: 54 }, "Geniş yapraklı ağız; rütbenin nişanı, son çarenin silahı."],
  ["forest_bearded_hatchet", "Kayın Baltası", "forest", 2, "axe", { swing: 28, speed: 90, reach: 66 }, "Sapı ateşte sertleştirilmiş, ağzı derede bilenmiş."],
  ["forest_boyar_saber", "Boyar Kılıcı", "forest", 5, "saber", { swing: 38, thrust: 16, speed: 99, reach: 92 }, "Kınında kehribar, sırtında oyma; atlı soyluların övüncü."],
  ["highland_broad_axe", "Dağ Baltası", "highland", 2, "axe", { swing: 29, speed: 88, reach: 68 }, "Hem odun hem düşman yarar; yaylada ikisi de bol."],
  ["highland_basket_sword", "Sepet Kabzalı Kılıç", "highland", 4, "sword", { swing: 34, thrust: 24, speed: 94, reach: 90 }, "Demir sepet eli sarar; yumruk bile silah olur."],
  ["steppe_bey_saber", "Bey Kılıcı", "steppe", 4, "saber", { swing: 35, thrust: 15, speed: 100, reach: 91 }, "Obanın beyleri kuşanır; kabzası kurt kemiğinden."],
]);
add('2h', [
  ["scythe_blade", "Savaş Tırpanı", null, 1, "sickle", { swing: 33, thrust: 6, speed: 78, reach: 118 }, "Tırpanın ağzı dikine çakılmış; isyan böyle başlar."],
  ["bastard_axe", "Çift Ağızlı Balta", null, 2, "axe", { swing: 36, speed: 80, reach: 98 }, "İki ağzı var: biri odun için, biri unutulmuş bir hesap için."],
  ["steppe_great_saber", "Kara Pala", "steppe", 5, "saber", { swing: 50, thrust: 16, speed: 88, reach: 112 }, "Ağzı tütsüyle karartılmış; parlamaz, keser."],
  ["north_dane_axe", "Fiyort Baltası", "north", 4, "axe", { swing: 47, speed: 83, reach: 114 }, "Uzun dişbudak sap, ince geniş ağız; kalkanı sopaya çevirir."],
  ["west_zweihander", "Bayrak Kılıcı", "west", 6, "sword", { swing: 55, thrust: 36, speed: 83, reach: 130 }, "Sancak muhafızının kılıcı; omuzda taşınır, safta konuşur."],
  ["desert_great_mace", "Ulu Topuz", "desert", 5, "mace", { swing: 50, speed: 80, reach: 100 }, "Tunç başına dua yazılmış; okuyacak vakit bırakmaz."],
  ["empire_rhomphaia", "Uzun Kesen", "empire", 5, "sickle", { swing: 49, thrust: 22, speed: 85, reach: 118 }, "Düz sapın ucunda hafif eğri, kılıç boyu ağız."],
  ["forest_berdysh", "Ay Kesen", "forest", 5, "axe", { swing: 51, thrust: 20, speed: 82, reach: 120 }, "Hilal ağız sapa iki yerden bağlı; nişancı onu çatal yapar."],
  ["highland_claymore", "Yayla Büyük Kılıcı", "highland", 4, "sword", { swing: 45, thrust: 28, speed: 86, reach: 120 }, "Balçağı aşağı eğik, uçları yonca; yamaçtan inerken savrulur."],
  ["steppe_axe_tabar", "Tabar", "steppe", 3, "axe", { swing: 40, speed: 86, reach: 102 }, "Eyerin kaşına asılır; hafif, uzun, acımasız."],
  ["north_raven_hammer", "Kuzgun Çekici", "north", 5, "mace", { swing: 50, thrust: 20, speed: 81, reach: 104 }, "Gagası kuzgun, sırtı örs; tanrılara adanmış derler."],
]);
add('polearm', [
  ["bill", "Kancalı Orak", null, 1, "halberd", { thrust: 18, swing: 26, speed: 84, reach: 170 }, "Çit budar, atlıyı eyerden çeker."],
  ["partisan", "Kanatlı Uç", null, 3, "spear", { thrust: 31, swing: 16, speed: 87, reach: 185 }, "Geniş üçgen ağız, iki kısa kanat; muhafız nöbetinde parlar."],
  ["steppe_ayber", "Ay Uçlu Mızrak", "steppe", 3, "spear", { thrust: 29, swing: 18, speed: 90, reach: 180 }, "Ucun altında küçük bir hilal; geri çekerken de yaralar."],
  ["north_hewing_spear", "Doğrama Mızrağı", "north", 4, "spear", { thrust: 34, swing: 22, speed: 87, reach: 185 }, "Kılıç kadar uzun ağzı hem deler hem keser."],
  ["desert_naginata", "Hilal Teber", "desert", 4, "halberd", { thrust: 28, swing: 39, speed: 84, reach: 195 }, "İnce sap, ay ağız; kum fırtınasında yaprak gibi döner."],
  ["highland_lochaber", "Dağ Teberi", "highland", 4, "halberd", { thrust: 29, swing: 41, speed: 81, reach: 195 }, "Kancası kaya tutamaklarında da işe yarar."],
  ["forest_rogatina", "Ulu Ayı Mızrağı", "forest", 5, "spear", { thrust: 41, swing: 16, speed: 86, reach: 180 }, "Saplı demir kuşaklarla sarılı; kırılmaz denir."],
  ["empire_contus", "Uzun Süvari Kargısı", "empire", 6, "lance", { thrust: 50, speed: 78, reach: 280 }, "İki elle tutulur; arkasında atın bütün ağırlığı vardır."],
]);
add('bow', [
  ["self_bow", "Tek Parça Yay", null, 0, "bow", { dmg: 17, speed: 90, reach: 70 }, "Tek bir dal; çocuklar onunla başlar, avcılar onunla yaşlanır."],
  ["north_elm_bow", "Karaağaç Yayı", "north", 3, "bow", { dmg: 34, speed: 88, reach: 100 }, "Kışın kuruyan karaağaç; nemde bile sözünü tutar."],
  ["desert_tower_bow", "Burç Yayı", "desert", 4, "composite", { dmg: 40, speed: 92, reach: 114 }, "Sur okçularının yayı; menzili hendeği aşar."],
  ["empire_cataphract_bow", "Zırhlı Atlı Yayı", "empire", 5, "composite", { dmg: 43, speed: 93, reach: 118 }, "Kısa ve güçlü; zırhlı atlının sırtında beklemez."],
  ["forest_yew_bow", "Porsuk Yayı", "forest", 5, "longbow", { dmg: 46, speed: 85, reach: 126 }, "Yüz yıllık porsuktan; kirişi ormanın nefesini dinler."],
]);
add('xbow', [
  ["hunting_xbow", "Av Arbaleti", null, 1, "xbow", { dmg: 40, speed: 66, reach: 85 }, "Avcının tembel günleri için; kurulur, beklenir, vurulur."],
  ["north_ice_xbow", "Buz Arbaleti", "north", 3, "xbow", { dmg: 56, speed: 58, reach: 102 }, "Balina kemiği yayı soğukta kırılmaz."],
  ["desert_repeating_xbow", "Çarklı Arbalet", "desert", 4, "xbow", { dmg: 66, speed: 52, reach: 118 }, "Pirinç çarkla kurulur; ustası adını sapına kazımış."],
]);
add('throw', [
  ["sling_stones", "Sapan Taşları", null, 1, "stone", { dmg: 16, speed: 96, reach: 30, count: 12 }, "Çoban sapanı ve dere taşları; kurtlara da, insanlara da."],
  ["steppe_javelins", "Bozkır Ciritleri", "steppe", 2, "javelin", { dmg: 31, speed: 94, reach: 34, count: 4 }, "Cirit oyunundan savaşa geçmiş; atlı atar, atlı tutar."],
  ["west_francisca", "Atma Baltası", "west", 3, "axe", { dmg: 37, speed: 90, reach: 20, count: 3 }, "Kalkan duvarı yaklaşınca havaya karışır."],
  ["empire_plumbatae", "Kurşun Oklar", "empire", 3, "knife", { dmg: 30, speed: 100, reach: 28, count: 5 }, "Kurşun ağırlıklı kısa oklar; kalkanın ardından savrulur."],
  ["north_war_darts", "Kuzgun Ciritleri", "north", 4, "javelin", { dmg: 42, speed: 90, reach: 30, count: 3 }, "Ucunda kara tüy; düştüğü yerde kuzgun bekler."],
]);
add('ammo', [
  ["fire_arrows", "Katranlı Oklar", null, 3, "arrows", { dmg: 3, count: 20 }, "Ucu katranlı bez sarılı; çatı samanını sever."],
  ["highland_broadheads", "Geniş Uçlu Oklar", "highland", 3, "arrows", { dmg: 4, count: 24 }, "Geyik avından kalma uçlar; zırhsızı affetmez."],
  ["desert_reed_arrows", "Kamış Oklar", "desert", 2, "arrows", { dmg: 2, count: 36 }, "Hafif kamış gövde; sadağa çok sığar."],
  ["square_bolts", "Dört Köşe Cıvatalar", null, 5, "bolts", { dmg: 7, count: 16 }, "Kare kesitli ağır uç; levhayı bile çatlatır."],
]);
add('shield', [
  ["wicker_shield", "Hasır Kalkan", null, 0, "round", { hp: 180, block: 45, armor: 2, speed: 92 }, "Söğüt dalından örülmüş; okları tutar, kılıçtan korkar."],
  ["north_jarl_shield", "Yarl Kalkanı", "north", 5, "round", { hp: 600, block: 66, armor: 15, speed: 83 }, "Kenarı demirle çevrili, ortasında ejder göbeği."],
  ["steppe_khan_shield", "Han Kalkanı", "steppe", 5, "round", { hp: 460, block: 52, armor: 14, speed: 90 }, "Sırlı deri üstüne altın tuğ resmi; atlıyı hafif bırakır."],
  ["desert_emir_shield", "Emir Kalkanı", "desert", 5, "heart", { hp: 480, block: 60, armor: 14, speed: 90 }, "Kalp biçimli, gümüş kabaralı; güneşte göz alır."],
  ["highland_chief_targe", "Reis Kalkanı", "highland", 4, "round", { hp: 440, block: 46, armor: 13, speed: 94 }, "Ortasından kısa bir şiş çıkar; savunurken de saldırır."],
  ["forest_knez_shield", "Knez Kalkanı", "forest", 5, "kite", { hp: 600, block: 72, armor: 15, speed: 82 }, "Damla biçimli, kırmızı-beyaz boyalı; bölüğün duvarı."],
  ["west_tower_pavise", "Ulu Paves", "west", 5, "pavise", { hp: 820, block: 98, armor: 14, speed: 66 }, "Ardında iki arbaletçi saklanır; yere çakılır, kale olur."],
]);
add('head', [
  ["straw_hat", "Hasır Şapka", null, 0, "hood", { armor: 1 }, "Güneşi keser, kılıcı kesmez."],
  ["padded_coif", "Kapitone Başlık", null, 1, "coif", { armor: 9 }, "Miğferin altına da giyilir, tek başına da."],
  ["kettle_hat", "Kazan Şapka", null, 2, "helm", { armor: 17 }, "Geniş kenarı yukarıdan inen her şeye şemsiye."],
  ["mail_hood", "Zincir Kukuleta", null, 3, "coif", { armor: 21 }, "Boyunu, çeneyi, kulağı örter; sesi biraz boğar."],
  ["steppe_fur_helm", "Kürklü Tolga", "steppe", 4, "helm", { armor: 33 }, "Kenarı tilki kürklü, tepesi sivri; ayaz ve ok geçmez."],
  ["north_spectacle_helm", "Gözlüklü Miğfer", "north", 5, "helm", { armor: 42 }, "Göz çevresi demir gözlük; bakış korkunç, görüş dar."],
  ["west_bascinet", "Sivri Burun Miğfer", "west", 5, "helm", { armor: 45 }, "Siperliği domuz burnu gibi uzar; darbe kayar gider."],
  ["empire_ridge_helm", "Sırtlı Miğfer", "empire", 5, "helm", { armor: 43 }, "İki yarım kabuk ortada sırtla birleşir; yanakları gümüş."],
  ["desert_war_turban", "Savaş Sarığı", "desert", 2, "cap", { armor: 14 }, "Sarığın altında demir takke; dışarıdan bilinmez."],
  ["highland_crested_cap", "Tüylü Bere", "highland", 2, "cap", { armor: 12 }, "Klanın rengi ve bir kartal tüyü; rütbe şapkadan okunur."],
]);
add('body', [
  ["work_smock", "İş Önlüğü", null, 0, "cloth", { armor: 5 }, "Kalın keten; demirci kıvılcımına da, yağmura da dayanır."],
  ["brigandine", "Perçinli Yelek", null, 3, "plate", { armor: 30 }, "Kumaşın altında perçinli levhalar; sade görünür, sağlam durur."],
  ["coat_of_plates", "Levhalı Ceket", null, 5, "plate", { armor: 46 }, "Deri ceketin içine dikilmiş çelik levhalar."],
  ["steppe_kaftan_mail", "Kaftanlı Zincir", "steppe", 3, "mail", { armor: 29 }, "Zincirin üstünde kırmızı kaftan; toz da kan da gizlenir."],
  ["north_lamellar", "Kuzey Pul Zırhı", "north", 5, "lamellar", { armor: 45 }, "Doğudan gelen tüccarların öğrettiği zırh, kuzeyin soğuğuna uydurulmuş."],
  ["west_surcoat_mail", "Armalı Zincir", "west", 5, "mail", { armor: 46 }, "Zincirin üstüne hanedan renkleri; savaşta kim kimdir belli."],
  ["desert_mirror_armor", "Ayna Zırh", "desert", 5, "plate", { armor: 47 }, "Göğsünde dört cilalı levha; güneşi düşmanın gözüne çevirir."],
  ["empire_lorica_scale", "Lejyon Pul Zırhı", "empire", 5, "scale", { armor: 47 }, "Tunç pullar dizilmiş; yürürken hafif bir hışırtı çıkarır."],
  ["forest_druzhina_mail", "Bölük Zinciri", "forest", 5, "mail", { armor: 45 }, "Diz boyu zincir, bele işlemeli kuşak; knezin adamları giyer."],
  ["highland_cuir", "Kaynatılmış Deri", "highland", 4, "leather", { armor: 34 }, "Mumlu suda kaynatılıp kalıba basılmış deri; taş gibi sert."],
]);
add('hands', [
  ["work_mitts", "İş Eldiveni", null, 0, "gloves", { armor: 2 }, "Yamalı, yağlı, sıcak."],
  ["west_gauntlets_mail", "Zincir Eldiven", "west", 3, "gauntlet", { armor: 10 }, "Parmakları ayrı örülmüş; kılıç tutuşu bozulmaz."],
  ["forest_gloves", "Kürk Eldiven", "forest", 2, "gloves", { armor: 6 }, "İçi tavşan, dışı geyik; ayazda parmak bırakmaz."],
  ["steppe_khan_bracers", "Altın Kolçak", "steppe", 5, "bracer", { armor: 15 }, "Kirişten korur, sahibinin kim olduğunu da söyler."],
  ["north_mail_mitts", "Kuzey Zincir Eldiveni", "north", 4, "gauntlet", { armor: 13 }, "Deri astarlı zincir; balta sapı terlemez."],
  ["desert_gauntlets", "Gümüş Kakmalı Eldiven", "desert", 5, "gauntlet", { armor: 15 }, "Bilekte kıvrım kıvrım gümüş; ince işçilik."],
  ["empire_plate_gauntlets", "Lejyon Eldiveni", "empire", 5, "gauntlet", { armor: 16 }, "Parmak parmak eklemli tunç; subaylar takar."],
]);
add('legs', [
  ["felt_boots", "Keçe Çizme", null, 1, "boots", { armor: 5 }, "Sessiz adım, sıcak ayak."],
  ["riding_boots", "Binici Çizmesi", null, 2, "boots", { armor: 8 }, "Diz boyu, sert konçlu; üzengi ayağı bırakmaz."],
  ["steppe_khan_boots", "Han Çizmesi", "steppe", 4, "boots", { armor: 13 }, "Sarı saftiyan, gümüş mahmuz."],
  ["north_mail_leggings", "Kuzey Zincir Tozluğu", "north", 4, "mail", { armor: 16 }, "Yünün üstüne zincir; savaşta ayak da hedef."],
  ["desert_greaves", "Pirinç Dizlik", "desert", 4, "plate", { armor: 15 }, "Pirinç dizlik, ipek şalvar; çöl savaşçısının süsü."],
  ["empire_greaves", "Tunç Baldırlık", "empire", 4, "plate", { armor: 17 }, "Baldırın biçimine dövülmüş; eski heykellerdeki gibi."],
  ["highland_hose", "Ekose Dolak", "highland", 1, "wraps", { armor: 4 }, "Dizden aşağı ekose, ayakta deri çarık."],
]);
add('cape', [
  ["oilskin_cloak", "Muşamba Pelerin", null, 2, "cloak", { armor: 3 }, "Yağlı bez; yağmur sırtta durmaz."],
  ["north_wolf_cape", "Kurt Postu", "north", 4, "pelt", { armor: 7 }, "Kurdun başı omuzda; kuzeyde bu bir unvandır."],
  ["steppe_kepenek", "Kepenek", "steppe", 3, "cloak", { armor: 6 }, "Tek parça keçe; yağmur, kar, ok... hepsini yutar."],
  ["west_heraldic_tabard", "Hanedan Cüppesi", "west", 5, "tabard", { armor: 4 }, "Önde arma, arkada arma; uzaktan selam verilir."],
  ["desert_burnous", "Bürnus", "desert", 3, "cloak", { armor: 4 }, "Beyaz yün, geniş kukuleta; gündüz serin, gece sıcak."],
  ["forest_bear_cape", "Ayı Pelerini", "forest", 5, "pelt", { armor: 8 }, "Kahverengi ayı postu, gümüş tokalı."],
  ["highland_great_plaid", "Büyük Ekose", "highland", 4, "cloak", { armor: 5 }, "Gündüz pelerin, gece yorgan; omuzdan iğneyle tutturulur."],
]);
add('horse', [
  ["mule", "Katır", null, 1, "horse", { hp: 135, horseSpeed: 33, charge: 7, speed: 36, armor: 0 }, "Atın aklı, eşeğin inadı; dağda ikisi de lazım."],
  ["north_war_pony", "Savaş Midillisi", "north", 3, "horse", { hp: 160, horseSpeed: 40, charge: 14, speed: 44, armor: 2 }, "Kalın kemikli, kar görmüş; baltacıyı safın önüne taşır."],
  ["forest_courser", "Orman Küheylanı", "forest", 4, "horse", { hp: 160, horseSpeed: 48, charge: 16, speed: 50, armor: 2 }, "Ağaçların arasından süzülür; dal bile kırmaz."],
  ["highland_garron", "Dağ Beygiri", "highland", 3, "horse", { hp: 155, horseSpeed: 41, charge: 12, speed: 48, armor: 0 }, "Kısa, tıknaz, yılmaz; yamaç onun evi."],
  ["empire_courser", "Lejyon Atı", "empire", 3, "horse", { hp: 150, horseSpeed: 46, charge: 14, speed: 46, armor: 2 }, "Devlet ahırlarında yetişmiş; sırası, düzeni bilir."],
  ["west_palfrey", "Rahvan At", "west", 3, "horse", { hp: 140, horseSpeed: 47, charge: 10, speed: 50, armor: 0 }, "Yürüyüşü süt taşır; soylu hanımlar ve elçiler sever."],
]);
add('harness', [
  ["north_fur_barding", "Kürk Çul", "north", 3, "barding", { armor: 16 }, "Atın göğsü ayazdan, yan tarafları oktan korunur."],
  ["highland_saddle", "Yayla Eyeri", "highland", 2, "saddle", { armor: 6 }, "Yüksek kaşlı, sağlam kolanlı; yamaçta kaydırmaz."],
  ["desert_mail_barding", "Zincir Çul", "desert", 5, "barding", { armor: 34 }, "İnce zincir üstüne renkli ipek; at da süvari kadar süslü."],
  ["steppe_lamellar_barding", "Pullu At Zırhı", "steppe", 5, "barding", { armor: 36 }, "Deri kayışlarla bağlanmış pullar; atın boynuna kadar."],
]);

export const ITEM_IDS = Object.keys(ITEMS);

export function itemsOfType(type, culture) {
  return ITEM_IDS.map(id => ITEMS[id]).filter(it => it.type === type && (culture === undefined || it.culture === culture));
}

// ---------------------------------------------------------------- POWER
const ARMOR_SLOT_MUL = { head: 0.85, body: 1, hands: 0.45, legs: 0.6, cape: 0.35 };
// A single number (roughly 0..100) of how much the item adds to a fighter's strength.
export function itemPower(item) {
  if (typeof item === 'string') item = ITEMS[item];
  if (!item) return 0;
  const s = item.stats || {};
  switch (item.type) {
    case '1h': case '2h': case 'polearm': {
      const dmg = Math.max(s.swing || 0, s.thrust || 0, s.dmg || 0);
      const p = dmg * ((s.speed || 90) / 90) * (1 + ((s.reach || 80) - 80) / 500);
      return +(p * (item.type === '2h' ? 1.05 : 1)).toFixed(1);
    }
    case 'bow': case 'xbow': {
      const p = (s.dmg || 0) * ((s.speed || 80) / 85) * (1 + (s.reach || 80) / 500);
      return +p.toFixed(1);
    }
    case 'throw': return +((s.dmg || 0) * ((s.speed || 90) / 95) * (0.6 + Math.min(s.count || 1, 6) * 0.1)).toFixed(1);
    case 'ammo': return +((s.dmg || 0) * 3 + (s.count || 0) / 6).toFixed(1);
    case 'shield': return +((s.hp || 0) / 22 + (s.block || 0) * 0.25 + (s.armor || 0)).toFixed(1);
    case 'head': case 'body': case 'hands': case 'legs': case 'cape':
      return +((s.armor || 0) * ARMOR_SLOT_MUL[item.type]).toFixed(1);
    case 'horse': return +((s.hp || 0) / 8 + (s.horseSpeed || 0) * 0.6 + (s.charge || 0) * 0.8 + (s.speed || 0) * 0.2 + (s.armor || 0) * 0.5).toFixed(1);
    case 'harness': return +((s.armor || 0) * 0.8).toFixed(1);
  }
  return 0;
}

// ---------------------------------------------------------------- SHOPS
const SMITH_TYPES = ['1h', '2h', 'polearm', 'bow', 'xbow', 'throw', 'ammo', 'shield', 'head', 'body', 'hands', 'legs', 'cape'];
const STABLE_TYPES = ['horse', 'harness'];

function asRng(rng) { return rng instanceof RNG ? rng : new RNG(typeof rng === 'number' ? rng : hashStr(String(rng))); }

// Town smith stock. prosperity ~ 0..10000 (towns are typically 1500..8000).
// opts: {types?: string[], count?: number, maxTier?: number}
export function shopStock(rng, culture, prosperity = 3000, opts = {}) {
  rng = asRng(rng);
  const types = opts.types || SMITH_TYPES;
  const p = clamp(prosperity || 0, 0, 12000);
  const maxTier = opts.maxTier ?? clamp(1 + Math.floor(p / 1600), 2, 6);
  const count = opts.count ?? clamp(Math.round(14 + p / 320), 14, 46);
  const pool = ITEM_IDS.map(id => ITEMS[id]).filter(it => types.includes(it.type) && it.tier <= maxTier);
  const w = it => {
    const cw = it.culture === culture ? 3.2 : it.culture === null ? 1.8 : 0.35;
    const tierW = it.tier === maxTier ? 0.6 : 1 + (maxTier - it.tier) * 0.15;
    return cw * tierW;
  };
  const chosen = new Set();
  // guarantee basics: some ammo, a shield, a body armor
  for (const t of ['ammo', 'shield', 'body']) {
    if (!types.includes(t)) continue;
    const cand = pool.filter(it => it.type === t);
    if (cand.length) chosen.add(rng.weighted(cand, w).id);
  }
  let guard = 0;
  while (chosen.size < Math.min(count, pool.length) && guard++ < count * 20) chosen.add(rng.weighted(pool, w).id);
  return [...chosen].sort((a, b) => ITEM_TYPES.indexOf(ITEMS[a].type) - ITEM_TYPES.indexOf(ITEMS[b].type) || ITEMS[a].tier - ITEMS[b].tier || (a < b ? -1 : 1));
}

// Horse market stock.
export function horseStock(rng, culture, prosperity = 3000) {
  return shopStock(rng, culture, prosperity, { types: STABLE_TYPES, count: clamp(Math.round(4 + prosperity / 1200), 4, 12) });
}

// ---------------------------------------------------------------- MATERIALS & SMITHING
export const MATERIALS = {
  iron_ore: { id: 'iron_ore', name: 'Demir Cevheri', tier: 0, price: 18, weight: 2, desc: 'Paslı kızıl taş; ocakta can bulur.' },
  crude_iron: { id: 'crude_iron', name: 'Ham Demir', tier: 1, price: 25, weight: 1, desc: 'Cüruflu, kırılgan; dövülmeyi bekler.' },
  wrought_iron: { id: 'wrought_iron', name: 'Dövme Demir', tier: 2, price: 45, weight: 1, desc: 'Çekiçle temizlenmiş, eğilir ama kırılmaz.' },
  steel: { id: 'steel', name: 'Çelik', tier: 3, price: 90, weight: 1, desc: 'Kömürle evlenmiş demir; sert ve esnek.' },
  fine_steel: { id: 'fine_steel', name: 'İnce Çelik', tier: 4, price: 180, weight: 1, desc: 'Defalarca katlanmış, ağzı kıl yarar.' },
  hare_steel: { id: 'hare_steel', name: 'Hareli Çelik', tier: 6, price: 420, weight: 1, desc: 'Yüzünde su hareleri dolaşan efsanevi çelik.' },
  charcoal: { id: 'charcoal', name: 'Mangal Kömürü', tier: 0, price: 12, weight: 0.5, desc: 'Ocağın ekmeği.' },
  hardwood: { id: 'hardwood', name: 'Sert Ağaç', tier: 0, price: 14, weight: 2, desc: 'Meşe, dişbudak, kızılcık; sap ve kabza için.' },
};
// Smelting / refining. stamina = smith stamina cost; skill = min smithing to attempt.
export const MATERIAL_RECIPES = [
  { id: 'make_charcoal', kind: 'charcoal', name: 'Kömür Yak', inputs: [{ mat: 'hardwood', n: 2 }], outputs: [{ mat: 'charcoal', n: 3 }], stamina: 5, skill: 0 },
  { id: 'smelt_ore', kind: 'smelt', name: 'Cevher Erit', inputs: [{ mat: 'iron_ore', n: 1 }, { mat: 'charcoal', n: 1 }], outputs: [{ mat: 'crude_iron', n: 2 }], stamina: 8, skill: 0 },
  { id: 'refine_wrought', kind: 'refine', name: 'Demir Döv', inputs: [{ mat: 'crude_iron', n: 2 }, { mat: 'charcoal', n: 1 }], outputs: [{ mat: 'wrought_iron', n: 1 }], stamina: 10, skill: 0 },
  { id: 'refine_steel', kind: 'refine', name: 'Çelik Su Ver', inputs: [{ mat: 'wrought_iron', n: 2 }, { mat: 'charcoal', n: 1 }], outputs: [{ mat: 'steel', n: 1 }, { mat: 'crude_iron', n: 1 }], stamina: 12, skill: 25 },
  { id: 'refine_fine', kind: 'refine', name: 'Çeliği Katla', inputs: [{ mat: 'steel', n: 2 }, { mat: 'charcoal', n: 1 }], outputs: [{ mat: 'fine_steel', n: 1 }, { mat: 'crude_iron', n: 1 }], stamina: 15, skill: 75 },
  { id: 'refine_hare', kind: 'refine', name: 'Hareli Çelik Dök', inputs: [{ mat: 'fine_steel', n: 2 }, { mat: 'charcoal', n: 2 }], outputs: [{ mat: 'hare_steel', n: 1 }, { mat: 'crude_iron', n: 1 }], stamina: 20, skill: 175 },
];
for (const r of MATERIAL_RECIPES) for (const o of r.outputs) (MATERIALS[o.mat].from ||= []).push(r.id);

// Materials back from melting down an item.
export function smeltYield(item) {
  if (typeof item === 'string') item = ITEMS[item];
  if (!item || !['1h', '2h', 'polearm', 'throw'].includes(item.type)) return [];
  if (item.crafted && item.cost) return Object.entries(item.cost).map(([mat, n]) => ({ mat, n: Math.max(1, Math.floor(n / 2)) })).filter(x => x.mat !== 'hardwood');
  const metal = item.tier >= 5 ? 'fine_steel' : item.tier >= 3 ? 'steel' : item.tier >= 1 ? 'wrought_iron' : 'crude_iron';
  const out = [{ mat: metal, n: item.weight > 2.5 ? 2 : 1 }, { mat: 'charcoal', n: 1 }];
  if (item.type === 'polearm' || item.type === '2h') out.push({ mat: 'hardwood', n: 1 });
  return out;
}

// Metal grades for craft parts
const METALS = [
  { mat: 'wrought_iron', adj: 'Demir', tier: 2, mul: 1.0, spd: 0, wmul: 1.08 },
  { mat: 'steel', adj: 'Çelik', tier: 3, mul: 1.12, spd: 1, wmul: 1.0 },
  { mat: 'fine_steel', adj: 'İnce Çelik', tier: 4, mul: 1.25, spd: 2, wmul: 0.95 },
  { mat: 'hare_steel', adj: 'Hareli Çelik', tier: 6, mul: 1.42, spd: 3, wmul: 0.9 },
];
// Base shapes. weight in kg, swing/thrust base dmg, reach cm, n = metal units.
const BLADE_SHAPES = [
  { key: 'straight', name: 'Düz Kılıç Ağzı', kind: 'sword', swing: 26, thrust: 22, reach: 78, weight: 0.9, n: 2 },
  { key: 'curved', name: 'Eğri Kılıç Ağzı', kind: 'saber', swing: 30, thrust: 11, reach: 80, weight: 0.85, n: 2 },
  { key: 'broad', name: 'Geniş Kılıç Ağzı', kind: 'sword', swing: 32, thrust: 15, reach: 76, weight: 1.15, n: 3 },
  { key: 'long', name: 'Uzun Kılıç Ağzı', kind: 'sword', swing: 34, thrust: 27, reach: 100, weight: 1.3, n: 3 },
  { key: 'short', name: 'Kısa Kama Ağzı', kind: 'dagger', swing: 16, thrust: 25, reach: 40, weight: 0.4, n: 1 },
  { key: 'sickle', name: 'Oraklı Ağız', kind: 'sickle', swing: 37, thrust: 6, reach: 88, weight: 1.4, n: 3 },
  { key: 'cleaver', name: 'Satır Ağzı', kind: 'sword', swing: 34, thrust: 9, reach: 72, weight: 1.1, n: 2 },
  { key: 'needle', name: 'İğne Uçlu Ağız', kind: 'sword', swing: 15, thrust: 32, reach: 92, weight: 0.75, n: 2 },
  { key: 'hooked', name: 'Kıvrık Uçlu Ağız', kind: 'saber', swing: 29, thrust: 19, reach: 76, weight: 0.85, n: 2 },
];
const HEAD_SHAPES = [
  { key: 'bearded', name: 'Sakallı Balta Başı', kind: 'axe', swing: 31, thrust: 0, reach: 12, weight: 0.9, n: 2 },
  { key: 'broad_axe', name: 'Geniş Balta Başı', kind: 'axe', swing: 36, thrust: 0, reach: 14, weight: 1.3, n: 3 },
  { key: 'flanged', name: 'Dilimli Topuz Başı', kind: 'mace', swing: 30, thrust: 0, reach: 8, weight: 1.1, n: 2 },
  { key: 'star', name: 'Yıldız Gürz Başı', kind: 'mace', swing: 33, thrust: 0, reach: 8, weight: 1.3, n: 3 },
  { key: 'leaf', name: 'Yaprak Mızrak Ucu', kind: 'spear', swing: 10, thrust: 28, reach: 26, weight: 0.4, n: 1 },
  { key: 'bodkin', name: 'Zırh Delen Uç', kind: 'spear', swing: 4, thrust: 33, reach: 30, weight: 0.45, n: 1 },
  { key: 'glaive', name: 'Kesici Mızrak Başı', kind: 'halberd', swing: 30, thrust: 20, reach: 40, weight: 1.0, n: 2 },
  { key: 'hammer', name: 'Savaş Çekici Başı', kind: 'mace', swing: 29, thrust: 0, reach: 10, weight: 1.05, n: 2 },
  { key: 'raven', name: 'Kuzgun Gagası', kind: 'axe', swing: 28, thrust: 6, reach: 18, weight: 0.85, n: 2 },
  { key: 'winged', name: 'Kanatlı Mızrak Ucu', kind: 'spear', swing: 12, thrust: 30, reach: 30, weight: 0.55, n: 2 },
  { key: 'moon', name: 'Ay Balta Başı', kind: 'axe', swing: 38, thrust: 0, reach: 18, weight: 1.45, n: 3 },
];
const GUARD_SHAPES = [
  { key: 'bar', name: 'Düz Balçak', speed: 0, weight: 0.15, n: 1, block: 2 },
  { key: 'curl', name: 'Kıvrık Balçak', speed: 1, weight: 0.12, n: 1, block: 3 },
  { key: 'disc', name: 'Disk Balçak', speed: -1, weight: 0.2, n: 1, block: 4 },
  { key: 'basket', name: 'Sepet Balçak', speed: -2, weight: 0.3, n: 2, block: 6 },
  { key: 'shell', name: 'Midye Balçak', speed: 0, weight: 0.18, n: 1, block: 5 },
  { key: 'sbend', name: 'S Kıvrımlı Balçak', speed: 1, weight: 0.14, n: 1, block: 3 },
];
const POMMEL_SHAPES = [
  { key: 'round', name: 'Yuvarlak Topuz', speed: 1, weight: 0.15, n: 1 },
  { key: 'wheel', name: 'Çark Topuz', speed: 2, weight: 0.22, n: 1 },
  { key: 'faceted', name: 'Elmas Kesim Topuz', speed: 0, weight: 0.12, n: 1 },
  { key: 'pear', name: 'Armut Topuz', speed: 1, weight: 0.18, n: 1 },
  { key: 'disk', name: 'Disk Topuz', speed: 0, weight: 0.2, n: 1 },
];

export const CRAFT_PARTS = { blade: [], head: [], guard: [], grip: [], pommel: [] };
for (const m of METALS) {
  for (const b of BLADE_SHAPES) CRAFT_PARTS.blade.push({ id: `blade_${b.key}_${m.mat}`, slot: 'blade', name: `${m.adj} ${b.name}`, kind: b.kind, material: m.mat, tier: m.tier, stats: { swing: Math.round(b.swing * m.mul), thrust: Math.round(b.thrust * m.mul), reach: b.reach, speed: m.spd, weight: +(b.weight * m.wmul).toFixed(2) }, cost: { [m.mat]: b.n } });
  for (const h of HEAD_SHAPES) CRAFT_PARTS.head.push({ id: `head_${h.key}_${m.mat}`, slot: 'head', name: `${m.adj} ${h.name}`, kind: h.kind, material: m.mat, tier: m.tier, stats: { swing: Math.round(h.swing * m.mul), thrust: Math.round(h.thrust * m.mul), reach: h.reach, speed: m.spd, weight: +(h.weight * m.wmul).toFixed(2) }, cost: { [m.mat]: h.n } });
  if (m.mat !== 'hare_steel') {
    for (const g of GUARD_SHAPES) CRAFT_PARTS.guard.push({ id: `guard_${g.key}_${m.mat}`, slot: 'guard', name: `${m.adj} ${g.name}`, material: m.mat, tier: m.tier, stats: { speed: g.speed + Math.floor(m.spd / 2), weight: g.weight, block: g.block }, cost: { [m.mat]: g.n } });
    for (const p of POMMEL_SHAPES) CRAFT_PARTS.pommel.push({ id: `pommel_${p.key}_${m.mat}`, slot: 'pommel', name: `${m.adj} ${p.name}`, material: m.mat, tier: m.tier, stats: { speed: p.speed, weight: p.weight }, cost: { [m.mat]: p.n } });
  }
}
CRAFT_PARTS.grip.push(
  { id: 'grip_short', slot: 'grip', name: 'Deri Sargılı Kabza', hands: 1, haft: false, material: 'hardwood', tier: 1, stats: { reach: 12, speed: 3, weight: 0.15 }, cost: { hardwood: 1 } },
  { id: 'grip_hand_half', slot: 'grip', name: 'Bir Buçuk El Kabzası', hands: 2, haft: false, material: 'hardwood', tier: 2, stats: { reach: 20, speed: -1, weight: 0.25 }, cost: { hardwood: 1 } },
  { id: 'grip_long', slot: 'grip', name: 'İki El Kabzası', hands: 2, haft: false, material: 'hardwood', tier: 2, stats: { reach: 26, speed: -3, weight: 0.35 }, cost: { hardwood: 1 } },
  { id: 'haft_short', slot: 'grip', name: 'Kısa Sap', hands: 1, haft: true, material: 'hardwood', tier: 1, stats: { reach: 52, speed: 1, weight: 0.5 }, cost: { hardwood: 1 } },
  { id: 'haft_long', slot: 'grip', name: 'Uzun Sap', hands: 2, haft: true, material: 'hardwood', tier: 2, stats: { reach: 90, speed: -4, weight: 1.0 }, cost: { hardwood: 2 } },
  { id: 'pole', slot: 'grip', name: 'Mızrak Sapı', hands: 2, haft: true, pole: true, material: 'hardwood', tier: 2, stats: { reach: 150, speed: -2, weight: 1.6 }, cost: { hardwood: 2 } },
  { id: 'grip_wrapped', slot: 'grip', name: 'Örgü Sargılı Kabza', hands: 1, haft: false, material: 'hardwood', tier: 2, stats: { reach: 14, speed: 4, weight: 0.17 }, cost: { hardwood: 1 } },
  { id: 'haft_mid', slot: 'grip', name: 'Orta Sap', hands: 2, haft: true, material: 'hardwood', tier: 2, stats: { reach: 68, speed: -2, weight: 0.8 }, cost: { hardwood: 2 } },
  { id: 'pole_long', slot: 'grip', name: 'Uzun Mızrak Sapı', hands: 2, haft: true, pole: true, material: 'hardwood', tier: 3, stats: { reach: 210, speed: -8, weight: 2.4 }, cost: { hardwood: 3 } },
);
export const CRAFT_PART_INDEX = {};
for (const slot in CRAFT_PARTS) for (const p of CRAFT_PARTS[slot]) CRAFT_PART_INDEX[p.id] = p;

const KIND_NAME = { sword: 'Kılıç', saber: 'Eğri Kılıç', dagger: 'Kama', sickle: 'Oraklı Kılıç', axe: 'Balta', mace: 'Topuz', spear: 'Mızrak', halberd: 'Teber' };
const QUALITY = { crude: { mul: 0.9, name: 'Kaba' }, normal: { mul: 1, name: '' }, fine: { mul: 1.06, name: 'Özenli' }, masterwork: { mul: 1.12, name: 'Usta İşi' }, legendary: { mul: 1.2, name: 'Destansı' } };

function resolveParts(parts) {
  const list = Array.isArray(parts) ? parts : Object.values(parts || {});
  const out = {};
  for (const p of list) {
    const part = typeof p === 'string' ? CRAFT_PART_INDEX[p] : p;
    if (!part) return { error: 'Bilinmeyen parça: ' + p };
    if (out[part.slot]) return { error: 'Aynı yuvaya iki parça: ' + part.slot };
    out[part.slot] = part;
  }
  return out;
}

// Returns null if valid, else a Turkish error string.
export function validateCraft(parts) {
  const P = resolveParts(parts);
  if (P.error) return P.error;
  const main = P.blade || P.head;
  if (!main) return 'Bir ağız ya da baş seçmelisin.';
  if (P.blade && P.head) return 'Bir silahın hem ağzı hem başı olamaz.';
  if (!P.grip) return 'Kabza ya da sap seçmelisin.';
  if (P.blade && P.grip.haft) return 'Kılıç ağzı bir sapa takılmaz.';
  if (P.head && !P.grip.haft) return 'Balta, topuz ve mızrak başları bir sap ister.';
  if (P.head && (P.head.kind === 'spear' || P.head.kind === 'halberd') && !P.grip.pole) return 'Mızrak ucu ancak mızrak sapına oturur.';
  if (P.head && (P.head.kind === 'axe' || P.head.kind === 'mace') && P.grip.pole) return 'Bu baş mızrak sapı için fazla ağır.';
  if (P.blade && !P.guard && P.blade.kind !== 'dagger') return 'Kılıçlar balçak ister.';
  return null;
}

export function craftCost(parts) {
  const P = resolveParts(parts);
  if (P.error) return null;
  const cost = {};
  let tierSum = 0, n = 0;
  for (const slot in P) {
    for (const [m, k] of Object.entries(P[slot].cost)) cost[m] = (cost[m] || 0) + k;
    tierSum += P[slot].tier * (slot === 'blade' || slot === 'head' ? 3 : 1); n += slot === 'blade' || slot === 'head' ? 3 : 1;
  }
  const difficulty = Math.round((tierSum / Math.max(1, n)) * 45);
  return { materials: cost, stamina: 10 + Object.values(cost).reduce((a, b) => a + b, 0) * 3, difficulty };
}

// Build a crafted weapon item. parts = {blade|head, guard?, grip, pommel?} of ids or objects (or an array).
// opts: {quality:'crude'|'normal'|'fine'|'masterwork'|'legendary', name?:string}
export function craftWeapon(parts, opts = {}) {
  if (validateCraft(parts)) return null;
  const P = resolveParts(parts);
  const main = P.blade || P.head;
  const q = QUALITY[opts.quality] || QUALITY.normal;
  let swing = main.stats.swing, thrust = main.stats.thrust, reach = main.stats.reach + (P.grip.stats.reach || 0);
  let weight = 0, speedMod = 0, block = 0;
  for (const slot in P) { weight += P[slot].stats.weight || 0; speedMod += P[slot].stats.speed || 0; block += P[slot].stats.block || 0; }
  const hands = P.grip.hands;
  let type = P.grip.pole ? 'polearm' : hands === 2 ? '2h' : '1h';
  if (hands === 2 && !P.grip.pole) { swing *= 1.25; thrust *= 1.12; }
  if (P.grip.pole) { thrust *= 1.1; swing *= main.kind === 'halberd' ? 1.15 : 0.6; }
  // Heavy heads hit harder on a long haft (leverage), but slow the weapon.
  const lever = P.head ? 1 + (P.grip.stats.reach || 0) / 400 : 1;
  swing *= lever;
  // Balance: pommel counterweight helps swords.
  const balance = P.blade && P.pommel ? 1 + Math.min(0.06, (P.pommel.stats.weight || 0) / 4) : 1;
  let speed = 100 - weight * 7 + speedMod * 1.5;
  speed = clamp(Math.round(speed * balance), 60, 110);
  swing = Math.round(swing * q.mul); thrust = Math.round(thrust * q.mul);
  const stats = { swing, thrust, dmg: Math.max(swing, thrust), speed, reach: Math.round(reach) };
  if (block) stats.block = block;
  const cc = craftCost(P);
  const tier = clamp(Math.round(main.tier + (opts.quality === 'masterwork' ? 0.5 : opts.quality === 'legendary' ? 1 : 0)), 1, 6);
  const metal = METALS.find(m => m.mat === main.material);
  const baseName = `${metal ? metal.adj + ' ' : ''}${hands === 2 && main.kind === 'sword' && !P.grip.pole ? 'Uzun Kılıç' : KIND_NAME[main.kind] || 'Silah'}`;
  const name = opts.name || (q.name ? q.name + ' ' : '') + baseName;
  const keyStr = Object.keys(P).sort().map(k => P[k].id).join('|') + '|' + (opts.quality || 'normal');
  const item = {
    id: 'cr_' + hashStr(keyStr).toString(36),
    name, type, kind: main.kind, culture: null, tier, crafted: true,
    parts: Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.id])),
    cost: cc.materials,
    weight: +weight.toFixed(2), stats,
    desc: Tt('{p1}. Ocakta senin ellerinle dövüldü.', { p1: Object.values(P).map(p => p.name).join(', ') }),
  };
  const matValue = Object.entries(cc.materials).reduce((a, [m, k]) => a + (MATERIALS[m] ? MATERIALS[m].price * k : 0), 0);
  item.price = Math.max(10, Math.round(matValue * 1.4 + itemPower(item) ** 1.5 * 0.9));
  return item;
}

// ---------------------------------------------------------------- ARMOUR BENCH
// piece × style × metal. Leather style needs no metal; metal styles take a metal grade.
// leather/cloth are trade goods carried in the saddlebags.
export const ARMOR_PIECES = [
  { id: 'head', name: 'Miğfer', metal: 2, leather: 1, cloth: 0 },
  { id: 'body', name: 'Gövde Zırhı', metal: 4, leather: 2, cloth: 1 },
  { id: 'hands', name: 'Eldiven', metal: 1, leather: 1, cloth: 0 },
  { id: 'legs', name: 'Tozluk', metal: 2, leather: 1, cloth: 0 },
];
export const ARMOR_STYLES = [
  { id: 'leather', name: 'Sertleştirilmiş Deri', kind: { head: 'cap', body: 'leather', hands: 'bracer', legs: 'boots' }, base: { head: 9, body: 16, hands: 4, legs: 7 }, metalMul: 0, leatherMul: 1.5, clothMul: 1, skill: 0, weight: 0.8, desc: 'Kaynatılıp balmumuyla sertleştirilmiş kat kat deri.' },
  { id: 'scale', name: 'Pul', kind: { head: 'helm', body: 'scale', hands: 'gloves', legs: 'boots' }, base: { head: 14, body: 29, hands: 7, legs: 11 }, metalMul: 0.75, leatherMul: 1, clothMul: 0, skill: 15, weight: 1.0, desc: 'Deri astara balık pulu gibi dikilmiş metal yapraklar.' },
  { id: 'mail', name: 'Zincir', kind: { head: 'coif', body: 'mail', hands: 'gauntlet', legs: 'boots' }, base: { head: 14, body: 31, hands: 8, legs: 13 }, metalMul: 1.1, leatherMul: 0, clothMul: 1, skill: 30, weight: 1.1, desc: 'Binlerce halka, her biri tek tek perçinli.' },
  { id: 'lamellar', name: 'Lamel', kind: { head: 'helm', body: 'lamellar', hands: 'bracer', legs: 'boots' }, base: { head: 16, body: 34, hands: 9, legs: 14 }, metalMul: 1.0, leatherMul: 1, clothMul: 0, skill: 50, weight: 1.15, desc: 'Deri bağcıklarla örülmüş sert levhacıklar; atlıların sevdiği.' },
  { id: 'plate', name: 'Levha', kind: { head: 'helm', body: 'plate', hands: 'gauntlet', legs: 'plate' }, base: { head: 19, body: 39, hands: 11, legs: 16 }, metalMul: 1.3, leatherMul: 1, clothMul: 1, skill: 90, weight: 1.3, desc: 'Dövülerek bedene göre biçilmiş levhalar; en ağır, en sağlam.' },
];
export const ARMOR_METALS = [
  { mat: 'wrought_iron', adj: 'Demir', tier: 2, mul: 1.0, wmul: 1.1, skill: 0 },
  { mat: 'steel', adj: 'Çelik', tier: 3, mul: 1.14, wmul: 1.0, skill: 25 },
  { mat: 'fine_steel', adj: 'İnce Çelik', tier: 4, mul: 1.26, wmul: 0.94, skill: 75 },
  { mat: 'hare_steel', adj: 'Hareli Çelik', tier: 6, mul: 1.4, wmul: 0.9, skill: 175 },
];
const ARMOR_REF_WEIGHT = { head: 0.4, body: 1.5, hands: 0.2, legs: 0.4 };
const ARMOR_W = { head: 0.07, body: 0.42, hands: 0.08, legs: 0.12 };

// What a piece costs: {materials: {goodId: n}, stamina, difficulty}.
export function armorCost(pieceId, styleId, metalId) {
  const P = ARMOR_PIECES.find(p => p.id === pieceId), S = ARMOR_STYLES.find(x => x.id === styleId);
  if (!P || !S) return null;
  const M = S.metalMul ? ARMOR_METALS.find(m => m.mat === metalId) : null;
  if (S.metalMul && !M) return null;
  const mats = {};
  if (M) mats[M.mat] = Math.max(1, Math.round(P.metal * S.metalMul));
  if (S.leatherMul) mats.leather = Math.max(1, Math.round(P.leather * S.leatherMul));
  if (S.clothMul && P.cloth) mats.cloth = Math.max(1, Math.round(P.cloth * S.clothMul));
  mats.charcoal = M ? Math.max(1, Math.round(P.metal / 2)) : 0;
  if (!mats.charcoal) delete mats.charcoal;
  const units = Object.values(mats).reduce((a, b) => a + b, 0);
  return { materials: mats, stamina: 12 + units * 4, difficulty: Math.round(S.skill + (M ? M.skill : 0) * 0.8) };
}
export function craftArmor(pieceId, styleId, metalId, opts = {}) {
  const cost = armorCost(pieceId, styleId, metalId); if (!cost) return null;
  const S = ARMOR_STYLES.find(x => x.id === styleId), P = ARMOR_PIECES.find(p => p.id === pieceId);
  const M = S.metalMul ? ARMOR_METALS.find(m => m.mat === metalId) : null;
  const q = QUALITY[opts.quality] || QUALITY.normal;
  const armor = Math.round(S.base[pieceId] * (M ? M.mul : 1) * q.mul);
  const tier = clamp(Math.round((M ? M.tier : 1) + (styleId === 'plate' ? 1 : 0) + (opts.quality === 'masterwork' ? 0.5 : opts.quality === 'legendary' ? 1 : 0)), 1, 6);
  const name = opts.name || [q.name, M ? M.adj : '', S.name, P.name].filter(Boolean).join(' ');
  const keyStr = [pieceId, styleId, metalId || '-', opts.quality || 'normal'].join('|');
  const weight = +((ARMOR_REF_WEIGHT[pieceId] + armor * ARMOR_W[pieceId]) * S.weight * (M ? M.wmul : 1)).toFixed(1);
  const item = { id: 'ca_' + hashStr(keyStr).toString(36), name, type: pieceId, kind: S.kind[pieceId], culture: null, tier, crafted: true,
    armorParts: { piece: pieceId, style: styleId, metal: metalId || null }, cost: cost.materials, weight, stats: { armor },
    desc: Tt('{p1}. Tezgâhında senin ellerinle biçildi.', { p1: S.desc }) };
  const matValue = Object.entries(cost.materials).reduce((a, [m, k]) => a + (GOODS[m]?.basePrice || 0) * k, 0);
  item.price = Math.max(20, Math.round(BASE_PRICE[pieceId] * TIER_PRICE[tier] * 0.9 * q.mul), Math.round(matValue * 1.3 * q.mul));
  return item;
}
