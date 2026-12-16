// Sancak — troop catalogue: seven culture trees with noble lines, plus bandits,
// mercenaries, militia, caravan guards and common folk.
// Stats are derived from each troop's (auto-chosen, culture-flavoured) gear so
// that equipment and battle numbers always agree.
import { ITEMS, itemPower } from './items.js';
import { hashStr } from '../core/rng.js';
import { CULTURE_IDS } from './cultures.js';

export const TROOP_CLASSES = ['inf', 'spear', 'shield', 'arc', 'xbow', 'cav', 'hcav', 'harc', 'skirm'];
export const CLASS_NAMES = { inf: 'Piyade', spear: 'Mızrakçı', shield: 'Kalkanlı Piyade', arc: 'Okçu', xbow: 'Arbaletçi', cav: 'Hafif Süvari', hcav: 'Ağır Süvari', harc: 'Atlı Okçu', skirm: 'Ciritçi' };
const MOUNTED_CLS = new Set(['cav', 'hcav', 'harc']);
const WAGE = [0, 1, 2, 3, 5, 8, 12];
const UPGRADE_COST = [0, 10, 30, 70, 140, 260, 0];
const UPGRADE_XP = [0, 60, 180, 420, 850, 1500, 0];

export const TROOPS = {};
const DEFS = [];

// def(id, name, tier, cls, upgrades, desc, opts)
// opts: {twoHand, noShield, prefer:{type:[kinds]}, extra:[itemIds], horseKind, gearCulture, poor, cape, mounted}
function block(meta, rows) {
  for (const r of rows) {
    const [id, name, tier, cls, upgrades, desc, opts = {}] = r;
    DEFS.push({ id, name, tier, cls, upgrades, desc, opts, ...meta });
  }
}

// ======================================================================= STEPPE
block({ culture: 'steppe', faction: 'culture', line: 'main' }, [
  ['steppe_recruit', 'Oba Yiğidi', 1, 'inf', ['steppe_archer2', 'steppe_spear2'], 'Koyun güdüp at sırtında büyümüş, henüz kana bulanmamış bir genç.'],
  ['steppe_archer2', 'Yay Çırağı', 2, 'harc', ['steppe_harc3', 'steppe_raider3'], 'Dörtnala giderken oku kirişe takmayı yeni öğrendi.'],
  ['steppe_harc3', 'Atlı Okçu', 3, 'harc', ['steppe_harc4'], 'Dizginleri dişlerinde, iki eli yayda; bozkırın asıl korkusu.'],
  ['steppe_harc4', 'Kıdemli Atlı Okçu', 4, 'harc', ['steppe_harc5'], 'Geri çekilir gibi yapıp dönerek vurmayı sanat hâline getirmiş.'],
  ['steppe_harc5', 'Tozkoparan', 5, 'harc', [], 'Geçtiği yerde toz bulutu, ardında ok yağmuru bırakır.'],
  ['steppe_raider3', 'Akıncı', 3, 'cav', ['steppe_lancer4'], 'Hafif kargı ve eğri kılıçla düşman ardına dalan atlı.', { prefer: { polearm: ['lance'] } }],
  ['steppe_lancer4', 'Kargılı Atlı', 4, 'cav', ['steppe_lancer5'], 'Tuğlu kargısını yamyassı tutup safları yarar.'],
  ['steppe_lancer5', 'Ağır Kargılı', 5, 'hcav', [], 'Pullu zırhı ve keçe çulu ile hanın demir yumruğu.'],
  ['steppe_spear2', 'Oba Mızrakçısı', 2, 'spear', ['steppe_guard3', 'steppe_footarc3'], 'Atı olmayan obanın çadır kapısını o bekler.'],
  ['steppe_guard3', 'Otağ Bekçisi', 3, 'spear', ['steppe_guard4'], 'Hanın otağının çevresinde nöbet tutan sabırlı mızrakçı.'],
  ['steppe_guard4', 'Otağ Muhafızı', 4, 'shield', [], 'Gürzü ve kalkanıyla otağ kapısına dikilmiş bir kaya.', { prefer: { '1h': ['mace'] } }],
  ['steppe_footarc3', 'Yaya Okçu', 3, 'arc', ['steppe_footarc4'], 'Atı düşmüş ama gözü düşmemiş okçu.'],
  ['steppe_footarc4', 'Bozkır Nişancısı', 4, 'arc', [], 'Rüzgârı koklayıp okun yolunu bilir.'],
]);
block({ culture: 'steppe', faction: 'culture', line: 'noble', noble: true }, [
  ['steppe_noble2', 'Bey Oğlu', 2, 'cav', ['steppe_noble3'], 'Beylerin oğulları at üstünde doğar, at üstünde ölür.'],
  ['steppe_noble3', 'Nöker', 3, 'harc', ['steppe_noble4'], 'Bir beye ant içmiş, gölgesi gibi peşinden giden yoldaş.'],
  ['steppe_noble4', 'Kıdemli Nöker', 4, 'harc', ['steppe_noble5'], 'Kırk savaşın tozunu yutmuş, kırk yeminin yükünü taşır.'],
  ['steppe_noble5', 'Han Yasavulu', 5, 'hcav', ['steppe_noble6'], 'Hanın buyruklarını ok gibi ulaştıran, kılıç gibi yerine getiren.'],
  ['steppe_noble6', 'Gök Tuğ Atlısı', 6, 'hcav', [], 'Mavi tuğlu sancağın altında yalnızca en seçkinler at sürer.', { cape: true }],
]);

// ======================================================================= NORTH
block({ culture: 'north', faction: 'culture', line: 'main' }, [
  ['north_recruit', 'Fiyort Delikanlısı', 1, 'inf', ['north_shield2', 'north_archer2'], 'Kürek çekmekten nasırlanmış elleriyle ilk baltasını tutuyor.'],
  ['north_shield2', 'Kalkancı', 2, 'shield', ['north_axe3', 'north_wall3'], 'Kalkanını komşusununkine yaslamayı öğrenmiş.', { prefer: { '1h': ['axe'] } }],
  ['north_axe3', 'Baltacı', 3, 'inf', ['north_axe4'], 'Uzun saplı baltasını savurduğunda kalkan duvarında gedik açılır.', { twoHand: true }],
  ['north_axe4', 'Kızıl Baltacı', 4, 'inf', ['north_axe5'], 'Baltasının ağzı hiç temizlenmez; adı oradan gelir.', { twoHand: true }],
  ['north_axe5', 'Kurt Postlu', 5, 'inf', [], 'Savaştan önce kurt gibi uluyan, acı duymayan öfke.', { twoHand: true, cape: true }],
  ['north_wall3', 'Kalkan Duvarı Eri', 3, 'shield', ['north_wall4'], 'Ayakları kuma gömülü, kalkanı göğsünde; geri adım bilmez.', { prefer: { '1h': ['axe'] } }],
  ['north_wall4', 'Duvar Ustası', 4, 'shield', ['north_wall5'], 'Saflarda boşluk kalırsa o doldurur.', { extra: ['north_spear'] }],
  ['north_wall5', 'Demir Duvar', 5, 'shield', [], 'Yüz kişilik hücumu on kişiyle durdurdukları anlatılır.', { extra: ['throwing_axes'] }],
  ['north_archer2', 'Kuzey Okçusu', 2, 'arc', ['north_archer3', 'north_skirm3'], 'Fok avında keskinleşmiş gözler.'],
  ['north_archer3', 'Fiyort Okçusu', 3, 'arc', ['north_archer4'], 'Kayalıklardan gemilerin güvertesine ok yağdırır.'],
  ['north_archer4', 'Kuzgun Gözlü', 4, 'arc', [], 'Okunun nereye düşeceğini kuzgunlardan önce bilir.'],
  ['north_skirm3', 'Balta Atıcı', 3, 'skirm', ['north_skirm4'], 'Atma baltası döne döne kalkanın ardına konar.', { prefer: { throw: ['axe'] } }],
  ['north_skirm4', 'Mızrak Savuran', 4, 'skirm', [], 'Önce baltalar uçar, sonra kendisi.', { prefer: { throw: ['axe'] } }],
]);
block({ culture: 'north', faction: 'culture', line: 'noble', noble: true }, [
  ['north_noble2', 'Hal Oğlu', 2, 'shield', ['north_noble3'], 'Yarlın sofrasında büyümüş, kılıcını babasından almış.'],
  ['north_noble3', 'Yemin Eri', 3, 'inf', ['north_noble4'], 'Yarlın elini öpüp hayatını ona adamış.'],
  ['north_noble4', 'Yarl Hassası', 4, 'inf', ['north_noble5'], 'Hassa baltasını ve kalkanını bir arada taşıyan seçkin muhafız.', { twoHand: true }],
  ['north_noble5', 'Kıdemli Hassa', 5, 'inf', ['north_noble6'], 'Saç sakalı ağarmış, kolları hâlâ demir.', { twoHand: true, cape: true }],
  ['north_noble6', 'Kral Hassası', 6, 'inf', [], 'Kralın tahtının sağında durur; ölmeden yerinden kalkmaz.', { twoHand: true, cape: true }],
]);

// ======================================================================= WEST
block({ culture: 'west', faction: 'culture', line: 'main' }, [
  ['west_recruit', 'Köylü Er', 1, 'inf', ['west_spear2', 'west_xbow2'], 'Toprak ağasının çağrısına uyup tarladan gelmiş.'],
  ['west_spear2', 'Mızraklı Er', 2, 'spear', ['west_maa3', 'west_pike3', 'west_sergeant3'], 'Mızrağını dik tutmayı, ölmemeyi öğreniyor.'],
  ['west_maa3', 'Silahşor', 3, 'shield', ['west_maa4'], 'Kılıcı ve damla kalkanıyla şatonun maaşlı askeri.'],
  ['west_maa4', 'Kale Silahşoru', 4, 'shield', ['west_maa5'], 'Surların ardında yaşlanmış, gediklerde gençleşir.', { prefer: { '1h': ['mace', 'sword'] } }],
  ['west_maa5', 'Ağır Silahşor', 5, 'inf', [], 'Levha zırh, büyük kılıç; yürüyen bir demirhane.', { twoHand: true }],
  ['west_pike3', 'Uzun Mızrakçı', 3, 'spear', ['west_pike4'], 'Dört adam boyu mızrağıyla atlıları kazığa diker.', { noShield: true, prefer: { polearm: ['pike'] } }],
  ['west_pike4', 'Teberdar', 4, 'spear', [], 'Teberiyle atlıyı eyerinden kancalayıp indirir.', { noShield: true, prefer: { polearm: ['halberd'] } }],
  ['west_sergeant3', 'Atlı Çavuş', 3, 'cav', ['west_sergeant4'], 'Soylu değil ama atlı; şövalyelerin ardından gelir.'],
  ['west_sergeant4', 'Zırhlı Çavuş', 4, 'hcav', [], 'Kazandığı ganimetle zırh almış, zırhıyla ganimet kazanır.'],
  ['west_xbow2', 'Arbaletçi Çırağı', 2, 'xbow', ['west_xbow3'], 'Kirişi germek için önce sırtını germeyi öğrendi.'],
  ['west_xbow3', 'Arbaletçi', 3, 'xbow', ['west_xbow4'], 'Bir şövalyeyi tek okla devirebilmek için ömrünü harcar.'],
  ['west_xbow4', 'Siperli Arbaletçi', 4, 'xbow', ['west_xbow5'], 'Siper kalkanını dikip ardından ölüm saçar.', { prefer: { shield: ['pavise'] } }],
  ['west_xbow5', 'Usta Arbaletçi', 5, 'xbow', [], 'Lonca mührü taşır; ücreti yüksek, oku şaşmaz.', { prefer: { shield: ['pavise'] } }],
]);
block({ culture: 'west', faction: 'culture', line: 'noble', noble: true }, [
  ['west_noble2', 'Silahtar Oğlan', 2, 'cav', ['west_noble3'], 'Bir şövalyenin atını tımar eder, kılıcını biler, hayalini kurar.'],
  ['west_noble3', 'Silahtar', 3, 'cav', ['west_noble4'], 'Mahmuzları henüz altın değil, ama yakında olacak.'],
  ['west_noble4', 'Genç Şövalye', 4, 'hcav', ['west_noble5'], 'Şövalyelik yeminini yeni etmiş, yemini kadar parlak zırhı var.'],
  ['west_noble5', 'Şövalye', 5, 'hcav', ['west_noble6'], 'Mızrağı indirip hücuma kalktığında yer sarsılır.', { cape: true }],
  ['west_noble6', 'Yemin Şövalyesi', 6, 'hcav', [], 'Bir tarikatın ve bir kralın yemini; ikisini de çiğnemez.', { cape: true }],
]);

// ======================================================================= DESERT
block({ culture: 'desert', faction: 'culture', line: 'main' }, [
  ['desert_recruit', 'Vaha Delikanlısı', 1, 'inf', ['desert_skirm2', 'desert_rider2'], 'Hurma toplamaktan çok yolculara bakmayı seven genç.'],
  ['desert_skirm2', 'Ciritçi', 2, 'skirm', ['desert_skirm3', 'desert_archer3'], 'Cirit meydanının yıldızı, savaş meydanının acemisi.'],
  ['desert_skirm3', 'Kum Ciritçisi', 3, 'skirm', ['desert_skirm4'], 'Kum tepelerinin ardından fırlar, ciritleri atar, kaybolur.'],
  ['desert_skirm4', 'Ağır Ciritçi', 4, 'skirm', [], 'Kalkanlara saplanan ağır ciritleriyle safları açar.', { prefer: { throw: ['javelin'] } }],
  ['desert_archer3', 'Çöl Okçusu', 3, 'arc', ['desert_archer4'], 'Serap titreşiminde bile hedefini şaşırmaz.'],
  ['desert_archer4', 'Kale Okçusu', 4, 'arc', [], 'Kerpiç burçlarda doğmuş, mazgal deliğinden dünyayı görür.'],
  ['desert_rider2', 'Genç Bedevi', 2, 'cav', ['desert_camel3', 'desert_harc3'], 'Çölü yıldızlardan okur, atını kardeşinden çok sever.'],
  ['desert_camel3', 'Deveci', 3, 'cav', ['desert_camel4'], 'Devesinin kokusu düşman atlarını ürkütür.', { horseKind: 'camel', prefer: { polearm: ['lance'] } }],
  ['desert_camel4', 'Hecin Süvarisi', 4, 'cav', ['desert_camel5'], 'Hecin devesiyle günlerce susuz gider, sonra yıldırım gibi iner.', { horseKind: 'camel' }],
  ['desert_camel5', 'Hecin Ağası', 5, 'hcav', [], 'Zırhlı devesinin üstünde bir kale gibi yükselir.', { horseKind: 'camel' }],
  ['desert_harc3', 'Kum Atlısı', 3, 'harc', ['desert_harc4'], 'Kum tepelerinin sırtında süzülen hafif okçu.'],
  ['desert_harc4', 'Serap Atlısı', 4, 'harc', ['desert_harc5'], 'Gördüğünü sandığın yerde değil, hiç bakmadığın yerdedir.'],
  ['desert_harc5', 'Çöl Şahini', 5, 'harc', [], 'Göğe yükselir gibi atılır, pençe gibi iner.'],
]);
block({ culture: 'desert', faction: 'culture', line: 'noble', noble: true }, [
  ['desert_noble2', 'Emir Oğlu', 2, 'cav', ['desert_noble3'], 'Sarayda büyümüş ama atını kendisi tımar eder.'],
  ['desert_noble3', 'Asil Süvari', 3, 'cav', ['desert_noble4'], 'Soyunu yedi göbek sayar, kılıcını yedi kez biler.'],
  ['desert_noble4', 'Saray Süvarisi', 4, 'hcav', ['desert_noble5'], 'Sultanın kapısında yetişmiş, savaşta sınanmış.'],
  ['desert_noble5', 'Altın Mızrak', 5, 'hcav', ['desert_noble6'], 'Kargısının yaldızı kadar kalbi de katı.', { cape: true }],
  ['desert_noble6', 'Sultan Hassa Süvarisi', 6, 'hcav', [], 'Sultan sefere çıktığında atının dizginini tutan eller.', { cape: true }],
]);

// ======================================================================= EMPIRE
block({ culture: 'empire', faction: 'culture', line: 'main' }, [
  ['empire_recruit', 'Taşra Acemisi', 1, 'inf', ['empire_legion2', 'empire_archer2'], 'Vergisini ödeyemediği için yazılmış, adını yeni öğrendi.'],
  ['empire_legion2', 'Lejyon Acemisi', 2, 'shield', ['empire_legion3', 'empire_spear3', 'empire_rider3'], 'Talim meydanında çivili çizmelerini aşındırıyor.'],
  ['empire_legion3', 'Lejyoner', 3, 'shield', ['empire_legion4'], 'Ciritlerini atar, kalkanını kapar, kılıcını sokar; sırası hiç değişmez.', { extra: ['pila'] }],
  ['empire_legion4', 'Kıdemli Lejyoner', 4, 'shield', ['empire_legion5'], 'Yirmi yıllık hizmetin sonunda toprak vaadi bekler.', { extra: ['pila'] }],
  ['empire_legion5', 'Kartal Lejyoneri', 5, 'shield', [], 'Lejyonun kartalını taşıyanlar; onu düşürmek ölümden beterdir.', { extra: ['pila'] }],
  ['empire_spear3', 'Falanks Mızrakçısı', 3, 'spear', ['empire_spear4'], 'Eski düzenin mızrak ormanında bir ağaç.'],
  ['empire_spear4', 'Ağır Falanks Eri', 4, 'spear', [], 'Uzun mızrağı ve kartal kalkanıyla süvarinin önünde duvar.', { prefer: { polearm: ['pike'] } }],
  ['empire_rider3', 'Hafif Süvari', 3, 'cav', ['empire_cata4'], 'Keşif ve takip için yetiştirilmiş çevik atlı.'],
  ['empire_cata4', 'Zırhlı Süvari', 4, 'hcav', ['empire_cata5'], 'Pul zırhın ağırlığına alışıyor, atı da öyle.'],
  ['empire_cata5', 'Katafrakt', 5, 'hcav', [], 'At ve adam demire gömülü; yürüyen bir tunç heykel.', { prefer: { polearm: ['lance'] } }],
  ['empire_archer2', 'Okçu Acemisi', 2, 'arc', ['empire_archer3', 'empire_xbow3'], 'Kalıpla yapılmış yayını henüz tam geremiyor.'],
  ['empire_archer3', 'Lejyon Okçusu', 3, 'arc', ['empire_archer4'], 'Lejyonun ardında, kalkanların üstünden atar.'],
  ['empire_archer4', 'Bileşik Yay Ustası', 4, 'arc', [], 'İmparatorluk atölyelerinin en iyi yayını en iyi o kullanır.'],
  ['empire_xbow3', 'Tetik Yaycısı', 3, 'xbow', [], 'Eski ustaların tetik yayını kuran sabırlı nişancı.'],
]);
block({ culture: 'empire', faction: 'culture', line: 'noble', noble: true }, [
  ['empire_noble2', 'Arkhon Oğlu', 2, 'cav', ['empire_noble3'], 'Mozaikli konaklarda büyümüş, at üstünde sınanmak istiyor.'],
  ['empire_noble3', 'Saray Atlısı', 3, 'cav', ['empire_noble4'], 'Despotun törenlerinde yürür, savaşlarında koşar.'],
  ['empire_noble4', 'Demir Atlı', 4, 'hcav', ['empire_noble5'], 'Pullarının sesi uzaktan duyulur.'],
  ['empire_noble5', 'Ağır Katafrakt', 5, 'hcav', ['empire_noble6'], 'Yüz maskesinin ardında bir soylunun gururu.', { cape: true }],
  ['empire_noble6', 'Porfir Muhafızı', 6, 'hcav', [], 'Mor doğanların muhafızı; yemini imparatorluktan eskidir.', { cape: true }],
]);

// ======================================================================= FOREST
block({ culture: 'forest', faction: 'culture', line: 'main' }, [
  ['forest_recruit', 'Köy Genci', 1, 'inf', ['forest_spear2', 'forest_hunter2'], 'Ormanda büyümüş, kurt ulumasından korkmaz.'],
  ['forest_spear2', 'Mızraklı Köylü', 2, 'spear', ['forest_spear3', 'forest_axe3'], 'Av mızrağıyla insan avına çıkmış.'],
  ['forest_spear3', 'Kanatlı Mızrakçı', 3, 'spear', ['forest_spear4'], 'Kalkanını göğsüne, mızrağını göğe dikmiş.'],
  ['forest_spear4', 'Ağır Mızrakçı', 4, 'spear', ['forest_spear5'], 'Pullu gömleğiyle saflarda kök salar.'],
  ['forest_spear5', 'Ayı Mızrakçısı', 5, 'spear', [], 'Bir ayıyı mızrağına geçirdiği gün adını almış.', { cape: true }],
  ['forest_axe3', 'Orman Baltacısı', 3, 'inf', ['forest_axe4'], 'Ağaç keser gibi adam keser; sesi bile değişmez.', { twoHand: true }],
  ['forest_axe4', 'Kalkanlı Baltacı', 4, 'shield', [], 'Kurt kalkanının ardından baltası pusuya yatar.', { prefer: { '1h': ['axe'] } }],
  ['forest_hunter2', 'Avcı', 2, 'arc', ['forest_hunter3', 'forest_skirm3'], 'Geyiğin izini çamurda, düşmanın izini yaprakta bulur.'],
  ['forest_hunter3', 'Usta Avcı', 3, 'arc', ['forest_hunter4'], 'Okunu atmadan önce rüzgâra fısıldar.'],
  ['forest_hunter4', 'Kurt Avcısı', 4, 'arc', ['forest_hunter5'], 'Kurtları sürüsüyle avlamış; insan sürüsü ona yabancı değil.'],
  ['forest_hunter5', 'Gölge Okçu', 5, 'arc', [], 'Ağaçların gölgesinden çıkmaz; okları çıkar.', { cape: true }],
  ['forest_skirm3', 'Sık Ağaç Ciritçisi', 3, 'skirm', ['forest_skirm4'], 'Dalların arasından fırlattığı cirit sessizce bulur.'],
  ['forest_skirm4', 'Kıdemli Ciritçi', 4, 'skirm', [], 'Bataklığın, korunun, sisin içinden ölüm atar.'],
]);
block({ culture: 'forest', faction: 'culture', line: 'noble', noble: true }, [
  ['forest_noble2', 'Knez Yaveri', 2, 'cav', ['forest_noble3'], 'Knezin sofrasında oturmaya hak kazanmış genç atlı.'],
  ['forest_noble3', 'Bölük Atlısı', 3, 'cav', ['forest_noble4'], 'Knezin bölüğünde at süren, ganimetten pay alan.'],
  ['forest_noble4', 'Knez Muhafızı', 4, 'hcav', ['forest_noble5'], 'Kurt kalkanı ve kargısıyla knezin yanından ayrılmaz.'],
  ['forest_noble5', 'Ağır Muhafız Atlı', 5, 'hcav', ['forest_noble6'], 'Kışın en karanlık gecelerinde bile zırhını çıkarmaz.', { cape: true }],
  ['forest_noble6', 'Ulu Knez Hassası', 6, 'hcav', [], 'Ulu Knezin sancağı onların omuzlarında taşınır.', { cape: true }],
]);

// ======================================================================= HIGHLAND
block({ culture: 'highland', faction: 'culture', line: 'main' }, [
  ['highland_recruit', 'Klan Delikanlısı', 1, 'inf', ['highland_warrior2', 'highland_bow2'], 'Sığır baskınlarında büyümüş, kavgayı oyun sanır.'],
  ['highland_warrior2', 'Klan Savaşçısı', 2, 'inf', ['highland_falx3', 'highland_skirm3'], 'Klanının naraları kulağında, kaması elinde.'],
  ['highland_falx3', 'Oraklı', 3, 'inf', ['highland_falx4'], 'Oraklı kılıcı kalkanın ardındaki eli arar.', { twoHand: true, prefer: { '2h': ['sickle'] } }],
  ['highland_falx4', 'Ağır Oraklı', 4, 'inf', ['highland_falx5'], 'Klan zinciriyle yamaçtan iner, sis gibi çöker.', { twoHand: true, prefer: { '2h': ['sickle'] } }],
  ['highland_falx5', 'Kaya Yaran', 5, 'inf', [], 'Bir vuruşta miğferi, ikincisinde yemini yarar.', { twoHand: true, prefer: { '2h': ['sickle'] }, cape: true }],
  ['highland_skirm3', 'Yamaç Ciritçisi', 3, 'skirm', ['highland_skirm4'], 'Kayalıklardan cirit yağdırıp keçi gibi kaybolur.'],
  ['highland_skirm4', 'Kayalık Avcısı', 4, 'skirm', [], 'Dağın her taşını adıyla bilir.'],
  ['highland_bow2', 'Yayla Okçusu', 2, 'arc', ['highland_long3', 'highland_scout3'], 'Porsuk ağacından ilk yayını kendi oymuş.'],
  ['highland_long3', 'Uzun Yaycı', 3, 'arc', ['highland_long4'], 'Omuzları yayıyla birlikte büyümüş.'],
  ['highland_long4', 'Kıdemli Uzun Yaycı', 4, 'arc', ['highland_long5'], 'Bir dakikada on ok, on okta on ölü.'],
  ['highland_long5', 'Sis Okçusu', 5, 'arc', [], 'Sisin içinden gelen ıslığı duyduğunda geç kalmışsındır.', { cape: true }],
  ['highland_scout3', 'Yayla Gözcüsü', 3, 'cav', ['highland_scout4'], 'Midillisiyle sarp patikalarda haber taşır.'],
  ['highland_scout4', 'Midilli Akıncısı', 4, 'cav', [], 'Ova atlılarının giremediği yere o girer.'],
]);
block({ culture: 'highland', faction: 'culture', line: 'noble', noble: true }, [
  ['highland_noble2', 'Reis Oğlu', 2, 'inf', ['highland_noble3'], 'Klan reisinin ocağında büyümüş, ilk sığır baskınını kazanmış.'],
  ['highland_noble3', 'Klan Şampiyonu', 3, 'inf', ['highland_noble4'], 'Klanlar arası düelloda klanını temsil eder.', { twoHand: true }],
  ['highland_noble4', 'Kılıç Yemincisi', 4, 'inf', ['highland_noble5'], 'Kılıcı üzerine ant içmiş; ant bozulursa kılıç da kırılır.', { twoHand: true }],
  ['highland_noble5', 'Dağ Yemincisi', 5, 'inf', ['highland_noble6'], 'Dağın ruhuna adanmış, ölümü bir dönüş sayar.', { twoHand: true, cape: true }],
  ['highland_noble6', 'Yüce Reis Muhafızı', 6, 'inf', [], 'Bütün klanların seçtiği, bütün klanların korktuğu.', { twoHand: true, cape: true }],
]);

// ======================================================================= COMMON FOLK
block({ culture: null, faction: 'peasant', line: 'common' }, [
  ['peasant', 'Köylü', 1, 'inf', [], 'Tarlasını bırakmak istemez, ama bırakırsa geri dönmez.', { prefer: { polearm: ['fork'] }, noShield: true, poor: true }],
  ['peasant_woman', 'Köylü Kadın', 1, 'inf', [], 'Ocağını ve çocuklarını savunurken kimseden geri kalmaz.', { noShield: true, poor: true }],
  ['villager', 'Köy Gönüllüsü', 1, 'spear', ['militia_spear'], 'Kara haberlerin geldiği gün yabasını omuzlamış.', { poor: true }],
]);
block({ culture: null, faction: 'militia', line: 'common' }, [
  ['militia_spear', 'Muhafız Mızrakçısı', 2, 'spear', ['militia_veteran'], 'Şehir kapısında nöbet tutar, rüşvet de kabul eder.'],
  ['militia_archer', 'Sur Okçusu', 2, 'arc', ['militia_vet_archer'], 'Mazgalların ardında yaşlanan kentli okçu.'],
  ['militia_veteran', 'Kıdemli Muhafız', 4, 'shield', [], 'Kuşatmalar görmüş, surların her taşını tanır.'],
  ['militia_vet_archer', 'Kıdemli Sur Okçusu', 4, 'arc', [], 'Merdiven dayayanları ilk o görür, ilk o vurur.'],
]);
block({ culture: null, faction: 'caravan', line: 'common' }, [
  ['caravan_master', 'Kervanbaşı', 3, 'cav', [], 'Yolları, hanları ve kimin ne kadar rüşvet aldığını bilir.'],
  ['caravan_guard', 'Kervan Muhafızı', 3, 'cav', ['caravan_veteran'], 'Ücretini mal sağ salim varınca alır.'],
  ['caravan_veteran', 'Kervan Kıdemlisi', 4, 'cav', [], 'Yüz yolculuk, yüz pusu; hepsinden sağ çıkmış.'],
]);
block({ culture: null, faction: 'mercenary', line: 'common' }, [
  ['merc_recruit', 'Serseri Paralı', 2, 'inf', ['merc_spear', 'merc_archer'], 'Kime değil, kaça savaşacağını sorar.', { gearCulture: 'north' }],
  ['merc_spear', 'Paralı Mızrakçı', 3, 'spear', ['merc_company'], 'Bölük bölük gezip savaş arayan mızraklı.', { gearCulture: 'west' }],
  ['merc_archer', 'Ücretli Okçu', 3, 'arc', ['merc_xbow'], 'Okunun bedelini peşin ister.', { gearCulture: 'highland' }],
  ['merc_xbow', 'Paralı Arbaletçi', 4, 'xbow', [], 'Lonca dışı, kural dışı, ama isabetli.', { gearCulture: 'west' }],
  ['merc_company', 'Kara Bölük Eri', 5, 'inf', [], 'Kara bayraklı bölük; ne yemin bilir ne merhamet.', { twoHand: true, gearCulture: 'west' }],
  ['merc_rider', 'Kiralık Süvari', 4, 'cav', ['merc_knight'], 'Atı kendinin, kılıcı kiralık.', { gearCulture: 'empire' }],
  ['merc_knight', 'Sürgün Şövalye', 5, 'hcav', [], 'Topraklarını kaybetmiş, onurunu satılığa çıkarmış.', { gearCulture: 'west' }],
]);

// ======================================================================= BANDITS
block({ culture: null, faction: 'bandit', line: 'common' }, [
  ['looter', 'Yağmacı', 1, 'inf', ['forest_bandit', 'mountain_bandit'], 'Ne bulursa kapar, ne görürse kaçar.', { poor: true, noShield: true }],
  ['looter_boss', 'Yağmacı Elebaşı', 3, 'inf', [], 'Yağmacıların arasında en çok yağmalayan.', { poor: true, boss: true }],
  ['forest_bandit', 'Orman Eşkıyası', 2, 'arc', ['forest_outlaw'], 'Kral ormanında kaçak avlanır, kervanları da.', { gearCulture: 'forest', poor: true }],
  ['forest_outlaw', 'Kaçak Avcı', 3, 'skirm', [], 'Adı kanun defterinde, yüzü hiçbir yerde.', { gearCulture: 'forest', poor: true }],
  ['forest_bandit_boss', 'Koru Reisi', 4, 'arc', [], 'Ormanın gizli hükümdarı; vergisini okla toplar.', { gearCulture: 'forest', boss: true }],
  ['mountain_bandit', 'Dağ Haydudu', 2, 'inf', ['mountain_raider'], 'Geçitleri tutar, geçenleri soyar.', { gearCulture: 'highland', poor: true }],
  ['mountain_raider', 'Dağ Akıncısı', 3, 'inf', [], 'Ovaya iner, köy yakar, sise karışır.', { gearCulture: 'highland', poor: true, twoHand: true }],
  ['mountain_bandit_boss', 'Dağ Kurdu', 4, 'inf', [], 'Kayalıkların efendisi; sürüsü ondan, o kimseden korkmaz.', { gearCulture: 'highland', boss: true }],
  ['steppe_bandit', 'Bozkır Çapulcusu', 2, 'harc', ['steppe_bandit2'], 'Obasından kovulmuş, atı ve yayından başka şeyi yok.', { gearCulture: 'steppe', poor: true }],
  ['steppe_bandit2', 'Atlı Çapulcu', 3, 'cav', [], 'Kervan izini bir gün öteden koklar.', { gearCulture: 'steppe', poor: true }],
  ['steppe_bandit_boss', 'Kızıl Kurt Beyi', 4, 'harc', [], 'Kendine bey diyen, sürüsüne han diyen eşkıya.', { gearCulture: 'steppe', boss: true }],
  ['sea_raider', 'Deniz Korsanı', 2, 'inf', ['sea_raider2'], 'Sisli sabahlarda kıyıya çıkar, akşam olmadan gider.', { gearCulture: 'north', poor: true }],
  ['sea_raider2', 'Kıyı Yağmacısı', 3, 'shield', [], 'Kalkanı kürek, küreği kalkan.', { gearCulture: 'north', poor: true }],
  ['sea_raider_boss', 'Korsan Reisi', 4, 'inf', [], 'Gemisinin pruvasında bir ejderha başı, kalbinde bir taş.', { gearCulture: 'north', boss: true, twoHand: true }],
  ['desert_bandit', 'Çöl Haramisi', 2, 'skirm', ['desert_bandit2'], 'Kuyuların yerini bilir, kervanların yolunu da.', { gearCulture: 'desert', poor: true }],
  ['desert_bandit2', 'Deveci Harami', 3, 'cav', [], 'Devesiyle kumulların ardından çıkar.', { gearCulture: 'desert', poor: true, horseKind: 'camel' }],
  ['desert_bandit_boss', 'Kum Şeyhi', 4, 'cav', [], 'Çölün kanunsuz efendisi; kendi kanununu kumla yazar.', { gearCulture: 'desert', boss: true }],
]);

// ----------------------------------------------------------------------- GEAR
const ITEM_LIST = Object.values(ITEMS);
function pickItem(type, culture, maxTier, kinds, seed, excludeKinds) {
  let c = ITEM_LIST.filter(i => i.type === type && i.tier <= maxTier && !i.crafted);
  if (excludeKinds) { const e = c.filter(i => !excludeKinds.includes(i.kind)); if (e.length) c = e; }
  if (kinds && kinds.length) { const k = c.filter(i => kinds.includes(i.kind)); if (k.length) c = k; }
  if (!c.length) return null;
  const local = c.filter(i => i.culture === culture || i.culture === null);
  if (local.length) c = local;
  let best = null, bs = -1e9;
  for (const i of c) {
    const ki = kinds ? kinds.indexOf(i.kind) : -1;
    const s = i.tier + (i.culture === culture && culture ? 1.4 : 0) + (ki >= 0 ? (kinds.length - ki) * 0.35 : 0) + ((hashStr(seed + i.id) % 100) / 1000);
    if (s > bs) { bs = s; best = i; }
  }
  return best && best.id;
}

function buildGear(d) {
  const o = d.opts, cls = d.cls, T = d.tier;
  const cul = o.gearCulture || d.culture;
  const wT = Math.max(0, T - (o.poor ? 1 : 0)); // weapon tier cap
  const aT = Math.max(0, T - (o.poor ? 1 : 0)); // armor tier cap
  const pref = o.prefer || {};
  const g = [];
  const put = (type, kinds, tier = wT, excl) => { const id = pickItem(type, cul, tier, pref[type] || kinds, d.id + type, excl); if (id && !g.includes(id)) g.push(id); return id; };
  const mounted = MOUNTED_CLS.has(cls);
  switch (cls) {
    case 'inf':
      if (o.twoHand) put('2h'); else put('1h');
      if (!o.twoHand && !o.noShield && T >= 2) put('shield');
      if (o.noShield && T === 1 && !o.twoHand) put('polearm', ['fork', 'spear']);
      break;
    case 'spear':
      put('polearm', ['spear', 'pike', 'halberd', 'fork'], wT, ['lance']);
      if (!o.noShield) put('shield', null, wT, ['pavise']);
      if (T >= 3) put('1h');
      break;
    case 'shield':
      put('1h'); put('shield', null, wT, ['pavise']);
      break;
    case 'arc':
      put('bow'); put('ammo', ['arrows'], wT); put('1h', ['dagger', 'sword', 'axe', 'saber']);
      break;
    case 'xbow':
      put('xbow'); put('ammo', ['bolts'], wT); put('1h');
      if (pref.shield) put('shield');
      break;
    case 'skirm':
      put('throw', ['javelin', 'axe', 'knife'], wT, ['stone']); put('1h'); if (!o.noShield) put('shield', null, wT, ['pavise', 'tower']);
      break;
    case 'cav':
      put('polearm', ['lance', 'spear']); put('1h', ['sword', 'saber', 'mace', 'axe']); put('shield', null, wT, ['pavise', 'tower']);
      break;
    case 'hcav':
      put('polearm', ['lance', 'spear']); put('1h', ['sword', 'saber', 'mace']); put('shield', null, wT, ['pavise', 'tower']);
      break;
    case 'harc':
      put('bow', ['composite', 'bow']); put('ammo', ['arrows'], wT); put('1h', ['saber', 'sword', 'mace']);
      if (T >= 4) put('shield', ['round'], wT);
      break;
  }
  for (const x of o.extra || []) if (ITEMS[x] && !g.includes(x)) g.push(x);
  put('body', null, aT); put('head', null, Math.max(0, aT));
  if (T >= 2) put('legs', null, aT);
  if (T >= 3) put('hands', null, aT);
  if (o.cape || (d.noble && T >= 4)) put('cape', null, aT);
  if (mounted) {
    put('horse', o.horseKind ? [o.horseKind] : ['horse'], T, o.horseKind ? null : ['camel']);
    if (cls === 'hcav') put('harness', o.horseKind === 'camel' ? ['camel_saddle', 'barding'] : ['barding'], T);
    else put('harness', o.horseKind === 'camel' ? ['camel_saddle', 'saddle'] : ['saddle'], T, ['camel_saddle']);
  }
  return g;
}

function deriveStats(d, gear) {
  const items = gear.map(id => ITEMS[id]);
  const melee = items.filter(i => ['1h', '2h', 'polearm'].includes(i.type)).sort((a, b) => itemPower(b) - itemPower(a))[0];
  const ranged = items.filter(i => ['bow', 'xbow', 'throw'].includes(i.type)).sort((a, b) => itemPower(b) - itemPower(a))[0];
  const ammo = items.find(i => i.type === 'ammo');
  const shield = items.find(i => i.type === 'shield');
  const horse = items.find(i => i.type === 'horse');
  const harness = items.find(i => i.type === 'harness');
  const armor = items.filter(i => ['head', 'body', 'hands', 'legs', 'cape'].includes(i.type)).reduce((a, i) => a + (i.stats.armor || 0), 0);
  const armorW = items.filter(i => ['head', 'body', 'hands', 'legs'].includes(i.type)).reduce((a, i) => a + i.weight, 0);
  const T = d.tier;
  const heavyFoot = ['inf', 'shield', 'spear'].includes(d.cls);
  const twoHandFoot = !!d.opts.twoHand && !MOUNTED_CLS.has(d.cls);
  const nobleFoot = !!d.noble && !MOUNTED_CLS.has(d.cls);
  const footElite = twoHandFoot || nobleFoot;
  const hp = 40 + T * 10 + (heavyFoot ? 6 : 0) + (footElite ? 6 : 0) + (d.noble ? 6 : 0) + (d.opts.boss ? 15 : 0);
  // Scale chosen to match src/sim/combat.js expectations: atk/def/rng ~ 4 + tier*4, spd foot ~4-5, mounted ~7-11.
  let atk = 2 + T * 3 + (melee ? itemPower(melee) * 0.18 : 2);
  if (d.cls === 'cav' || d.cls === 'hcav') atk += (horse ? horse.stats.charge : 0) * 0.1;
  if (footElite) atk += 1.5 + T * 0.6;
  if (['arc', 'xbow', 'harc'].includes(d.cls)) atk *= 0.8;
  const def = 1 + armor * 0.16 + (shield ? shield.stats.armor * 0.4 + shield.stats.block * 0.04 : 0) + (harness ? harness.stats.armor * 0.05 : 0)
    + (footElite ? 1 + T * 0.35 : 0);
  let rng = 0;
  if (ranged) rng = 2 + T * 2.5 + itemPower(ranged) * 0.22 + (ammo ? ammo.stats.dmg * 0.5 : 0);
  const spd = horse ? (horse.stats.horseSpeed - (harness ? harness.stats.armor / 12 : 0)) / 5 : Math.max(2.5, 3.6 + T * 0.15 - armorW * 0.03);
  return { hp: Math.round(hp), atk: Math.round(atk), def: Math.round(def), rng: Math.round(rng), spd: +spd.toFixed(1) };
}

// ----------------------------------------------------------------------- BUILD
for (const d of DEFS) {
  if (TROOPS[d.id]) throw new Error('duplicate troop ' + d.id);
  const mounted = d.opts.mounted ?? MOUNTED_CLS.has(d.cls);
  const gear = buildGear(d);
  const st = deriveStats(d, gear);
  const wageBase = WAGE[d.tier] * (mounted ? 1.4 : 1) * (d.faction === 'mercenary' ? 1.5 : 1);
  const hasUp = d.upgrades.length > 0;
  TROOPS[d.id] = {
    id: d.id, culture: d.culture, faction: d.faction, line: d.line, name: d.name, tier: d.tier, cls: d.cls, mounted,
    hp: st.hp, atk: st.atk, def: st.def, rng: st.rng, spd: st.spd,
    upgrades: d.upgrades.slice(), upgradeCost: hasUp ? UPGRADE_COST[d.tier] : 0,
    wage: Math.max(1, Math.round(wageBase)), xpToUpgrade: hasUp ? UPGRADE_XP[d.tier] : 0,
    noble: !!d.noble, boss: !!d.opts.boss, gear, horse: gear.find(id => ITEMS[id].type === 'horse') || null,
    requiresHorse: false, desc: d.desc,
  };
}
// Upgrading from a foot troop into a mounted one consumes a horse item.
export const UPGRADE_SOURCES = {};
for (const t of Object.values(TROOPS)) for (const u of t.upgrades) {
  if (!TROOPS[u]) throw new Error(`troop ${t.id} upgrades to missing ${u}`);
  (UPGRADE_SOURCES[u] ||= []).push(t.id);
  if (TROOPS[u].mounted && !t.mounted) TROOPS[u].requiresHorse = true;
  // Moving from light horse to a heavy mount (hcav) also needs a fresh war horse.
  if (TROOPS[u].cls === 'hcav' && t.cls !== 'hcav') TROOPS[u].requiresHorse = true;
}
export const TROOP_IDS = Object.keys(TROOPS);

// Private regiments keep stable stack IDs even when captured, garrisoned, or
// reloaded. Leave them out of the public catalogue and village recruit pools.
// Only the school defines combat stats. Colours and names live in each save.
export const CORPS_TREES = {};
for (const [school, models] of Object.entries({
  guard: ['steppe_recruit', 'steppe_spear2', 'steppe_guard3', 'steppe_guard4', 'west_pike3', 'west_pike4'],
  bow: ['steppe_recruit', 'empire_archer2', 'steppe_footarc3', 'steppe_footarc4', 'highland_long3', 'highland_long4'],
  rider: ['steppe_recruit', 'steppe_archer2', 'steppe_harc3', 'steppe_harc4', 'steppe_raider3', 'steppe_lancer4'],
})) {
  const ids = CORPS_TREES[school] = models.map(model => 'corps_' + school + '_' + model);
  const paths = [[1], [2, 4], [3], [], [5], []];
  for (const [i, id] of ids.entries()) {
    const base = TROOPS[models[i]], upgrades = paths[i].map(j => ids[j]);
    const mount = !base.mounted && paths[i].some(j => TROOPS[models[j]].mounted);
    TROOPS[id] = {
      ...base, id, corps: school, model: base.id, line: 'corps', faction: 'corps',
      gear: base.gear.slice(), upgrades,
      upgradeCost: upgrades.length ? UPGRADE_COST[base.tier] + (mount ? 100 : 0) : 0,
      xpToUpgrade: upgrades.length ? UPGRADE_XP[base.tier] : 0,
    };
    for (const u of upgrades) UPGRADE_SOURCES[u] = [id];
  }
}

// ----------------------------------------------------------------------- API
export function troopsOf(culture, line) {
  return TROOP_IDS.filter(id => TROOPS[id].faction === 'culture' && TROOPS[id].culture === culture && (!line || TROOPS[id].line === line));
}
// Tree description for UI: {culture, root, nobleRoot, ids, levels:[[ids by tier]], edges:[[from,to]]}
export function troopTree(culture) {
  const ids = troopsOf(culture);
  const root = ids.find(id => TROOPS[id].line === 'main' && !UPGRADE_SOURCES[id]) || null;
  const nobleRoot = ids.find(id => TROOPS[id].line === 'noble' && !UPGRADE_SOURCES[id]) || null;
  const levels = [];
  for (const id of ids) (levels[TROOPS[id].tier - 1] ||= []).push(id);
  for (let i = 0; i < levels.length; i++) levels[i] ||= [];
  const edges = [];
  for (const id of ids) for (const u of TROOPS[id].upgrades) edges.push([id, u]);
  return { culture, root, nobleRoot, ids, main: ids.filter(id => TROOPS[id].line === 'main'), noble: ids.filter(id => TROOPS[id].line === 'noble'), levels, edges };
}
// Base recruit ids offered by villages/towns of a culture. noble=true gives the noble line's entry troop.
const recruitRoots = new Map();
export function recruitsFor(culture, noble = false) {
  if (!CULTURE_IDS.includes(culture)) return ['peasant'];
  let roots = recruitRoots.get(culture);
  if (!roots) {
    const {root, nobleRoot} = troopTree(culture);
    roots = {root, nobleRoot};
    recruitRoots.set(culture, roots);
  }
  const id = noble ? roots.nobleRoot : roots.root;
  return id ? [id] : [];
}
export function upgradeSources(id) { return UPGRADE_SOURCES[id] || []; }

// Single-number strength for autoresolve. Roughly 20 (peasant) .. 110 (tier-6 elite).
export function troopPower(t) {
  if (typeof t === 'string') t = TROOPS[t];
  if (!t) return 0;
  const p = t.atk * 1.0 + t.def * 0.9 + t.rng * 0.8 + t.hp / 4;
  return Math.round(p * (t.mounted ? 1.2 : 1) * (1 + (t.tier - 1) * 0.04));
}

export const BANDIT_TYPES = [
  { id: 'looters', name: 'Yağmacılar', troops: ['looter'], boss: 'looter_boss', biomes: ['plains', 'hills', 'forest', 'steppe', 'beach', 'marsh'], culture: null, size: [4, 14], desc: 'Savaşın artığını toplayan aç ve korkak bir güruh.' },
  { id: 'forest_outlaws', name: 'Orman Eşkıyaları', troops: ['forest_bandit', 'forest_outlaw'], boss: 'forest_bandit_boss', biomes: ['forest', 'taiga', 'marsh'], culture: 'forest', size: [8, 22], desc: 'Ağaçların arasından okla selam veren kanun kaçakları.' },
  { id: 'mountain_raiders', name: 'Dağ Haydutları', troops: ['mountain_bandit', 'mountain_raider'], boss: 'mountain_bandit_boss', biomes: ['mountain', 'hills'], culture: 'highland', size: [8, 24], desc: 'Geçitleri tutan, yamaçlardan inen sert adamlar.' },
  { id: 'steppe_raiders', name: 'Bozkır Çapulcuları', troops: ['steppe_bandit', 'steppe_bandit2'], boss: 'steppe_bandit_boss', biomes: ['steppe', 'plains'], culture: 'steppe', size: [8, 24], desc: 'Obasız atlılar; rüzgâr gibi gelir, rüzgâr gibi gider.' },
  { id: 'sea_raiders', name: 'Deniz Korsanları', troops: ['sea_raider', 'sea_raider2'], boss: 'sea_raider_boss', biomes: ['beach', 'snow', 'taiga'], culture: 'north', size: [10, 28], desc: 'Sisle gelen ejderha başlı gemilerin tayfası.' },
  { id: 'desert_nomads', name: 'Çöl Haramileri', troops: ['desert_bandit', 'desert_bandit2'], boss: 'desert_bandit_boss', biomes: ['desert', 'oasis'], culture: 'desert', size: [8, 22], desc: 'Kuyu başlarında pusu kuran kum gölgeleri.' },
];
export const MERCENARY_IDS = TROOP_IDS.filter(id => TROOPS[id].faction === 'mercenary');
export const MILITIA = { spear: 'militia_spear', archer: 'militia_archer', veteran: 'militia_veteran', veteranArcher: 'militia_vet_archer' };
export const CARAVAN = { master: 'caravan_master', guard: 'caravan_guard', veteran: 'caravan_veteran' };
export const PEASANTS = ['peasant', 'peasant_woman', 'villager'];
