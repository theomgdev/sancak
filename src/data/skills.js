// Sancak — attributes, skills, perks and progression curves.
import { t as Tt } from '../i18n/index.js';
import { clamp } from '../core/rng.js';

export const MAX_ATTR = 10, MAX_FOCUS = 5, MAX_SKILL = 300, MAX_LEVEL = 62;

export const ATTRIBUTES = [
  { id: 'might', name: 'Bilek', short: 'BİL', desc: 'Kolun gücü, darbenin ağırlığı. Yakın dövüşün temelidir.' },
  { id: 'aim', name: 'Nişan', short: 'NİŞ', desc: 'Gözün keskinliği ve elin sabrı. Yay, arbalet ve cirit ona bağlıdır.' },
  { id: 'grit', name: 'Dayanç', short: 'DAY', desc: 'Yorgunluğa, yaraya, uzun yola katlanma gücü.' },
  { id: 'cunning', name: 'Kurnazlık', short: 'KUR', desc: 'Düşmanın aklından önce geçeni bilmek; yolu, pusuyu, hileyi sezmek.' },
  { id: 'heart', name: 'Gönül', short: 'GÖN', desc: 'İnsanların sana uyması, sana inanması, seninle pazarlık etmesi.' },
  { id: 'mind', name: 'Akıl', short: 'AKL', desc: 'Defter, ilaç, hesap ve kale; düşünerek kazanılan her şey.' },
];
export const ATTRIBUTE_INDEX = Object.fromEntries(ATTRIBUTES.map(a => [a.id, a]));

export const EFFECT_KEYS = ['partySpeed', 'partySize', 'wage', 'morale', 'foodUse', 'tradePrice', 'recruitCost', 'healRate', 'battlePower', 'battlePowerCls', 'siegeSpeed', 'renown', 'relationGain', 'persuasion', 'prisonerEscape', 'viewRange', 'xpGain', 'workshopProfit', 'caravanProfit', 'ransom', 'influence', 'lootQuality', 'tournamentPower', 'smithingStamina', 'craftQuality', 'upgradeCost', 'garrisonWage', 'prosperity', 'raidSpeed', 'bribe'];
// Turkish label per key. For costs (wage, foodUse, ...) a negative value is good.
const EFFECT_LABEL = {
  partySpeed: 'Grup hızı', partySize: 'Grup büyüklüğü sınırı', wage: 'Asker ücretleri', morale: 'Moral', foodUse: 'Yiyecek tüketimi',
  tradePrice: 'Alım satımda fiyat avantajı', recruitCost: 'Asker toplama bedeli', healRate: 'İyileşme hızı', battlePower: 'Ordunun savaş gücü',
  battlePowerCls: 'savaş gücü', siegeSpeed: 'Kuşatma yapım hızı', renown: 'Kazanılan şöhret', relationGain: 'Kazanılan ilişki puanı',
  persuasion: 'İkna şansı', prisonerEscape: 'Esirlerin kaçma olasılığı', viewRange: 'Görüş mesafesi', xpGain: 'Askerlerin kazandığı tecrübe',
  workshopProfit: 'Atölye kârı', caravanProfit: 'Kervan kârı', ransom: 'Fidye geliri', influence: 'Kazanılan nüfuz', lootQuality: 'Ganimet kalitesi',
  tournamentPower: 'Turnuvada dövüş gücü', smithingStamina: 'Demircilik dayanıklılığı', craftQuality: 'Dövme kalitesi', upgradeCost: 'Terfi bedeli',
  garrisonWage: 'Garnizon ücretleri', prosperity: 'Yönettiğin yerleşimlerin refahı', raidSpeed: 'Yağma hızı', bribe: 'Ödenen rüşvet',
};
const CLS_GENITIVE = { inf: 'Piyadelerin', spear: 'Mızrakçıların', shield: 'Kalkanlı piyadelerin', arc: 'Okçuların', xbow: 'Arbaletçilerin', cav: 'Hafif süvarilerin', hcav: 'Ağır süvarilerin', harc: 'Atlı okçuların', skirm: 'Ciritçilerin' };

export function describeEffect(e) {
  if (!e) return '';
  const label = e.key === 'battlePowerCls' ? Tt('{p1} savaş gücü', { p1: CLS_GENITIVE[e.cls] || 'Birliklerin' }) : EFFECT_LABEL[e.key] || e.key;
  const v = e.value;
  const amount = Math.abs(v) < 1 ? `%${Math.round(Math.abs(v) * 100)}` : `${Math.abs(v)}`;
  return `${label} ${amount} ${v >= 0 ? 'artar' : 'azalır'}.`;
}

// Perk row: [name, key, value, cls?]
function perkSet(skill, rows) {
  return rows.map(([level, a, b]) => {
    const mk = (r, side) => {
      const [name, key, value, cls] = r;
      const effect = cls ? { key, value, cls } : { key, value };
      return { id: `${skill}_${level}_${side}`, name, desc: describeEffect(effect), effect };
    };
    return { level, a: mk(a, 'a'), b: mk(b, 'b') };
  });
}

export const SKILLS = [
  { id: 'oneHanded', name: 'Tek El', attr: 'might', desc: 'Kılıç, balta ve topuzla tek elde dövüşmek; kalkanla birlikte savaş sanatı.', perks: perkSet('oneHanded', [
    [25, ['Keskin Ağız', 'battlePowerCls', 0.03, 'inf'], ['Kalkan Ustası', 'battlePowerCls', 0.04, 'shield']],
    [50, ['Seri El', 'tournamentPower', 0.06], ['Süvari Kılıcı', 'battlePowerCls', 0.03, 'cav']],
    [75, ['Saf Disiplini', 'morale', 2], ['Ağır Darbe', 'battlePower', 0.02]],
    [100, ['Kılıç Hocası', 'xpGain', 0.05], ['Ganimet Gözü', 'lootQuality', 0.05]],
    [150, ['Düello Ustası', 'tournamentPower', 0.1], ['Kalkan Duvarı', 'battlePowerCls', 0.06, 'shield']],
    [200, ['Kılıç Ustası', 'battlePowerCls', 0.05, 'inf'], ['Çelik Bilek', 'battlePower', 0.03]],
  ]) },
  { id: 'twoHanded', name: 'Çift El', attr: 'might', desc: 'Büyük kılıç, uzun saplı balta ve gürz; kalkansız, korkusuz.', perks: perkSet('twoHanded', [
    [25, ['Odun Yarar', 'battlePowerCls', 0.03, 'inf'], ['Kapı Kıran', 'siegeSpeed', 0.05]],
    [50, ['Savuruş', 'tournamentPower', 0.05], ['Korku Salan', 'morale', 2]],
    [75, ['Kalkan Yarar', 'battlePower', 0.02], ['Dev Adımı', 'partySpeed', 0.01]],
    [100, ['Kanlı Ağız', 'lootQuality', 0.05], ['Talimci', 'xpGain', 0.05]],
    [150, ['Öfke', 'battlePowerCls', 0.06, 'inf'], ['Destan Kahramanı', 'renown', 0.05]],
    [200, ['Dağ Gibi', 'battlePower', 0.03], ['Kurt Sürüsü', 'recruitCost', -0.05]],
  ]) },
  { id: 'polearm', name: 'Mızrak', attr: 'might', desc: 'Mızrak, kargı ve teber; yayan da, at üstünde de erişimin ustalığı.', perks: perkSet('polearm', [
    [25, ['Mızrak Duvarı', 'battlePowerCls', 0.04, 'spear'], ['Kargı Hücumu', 'battlePowerCls', 0.03, 'cav']],
    [50, ['Uzun Erişim', 'tournamentPower', 0.05], ['At Avcısı', 'battlePower', 0.02]],
    [75, ['Sağlam Saf', 'morale', 2], ['Ağır Kargı', 'battlePowerCls', 0.04, 'hcav']],
    [100, ['Mızrak Hocası', 'xpGain', 0.05], ['Toynak Sesi', 'partySpeed', 0.02]],
    [150, ['Falanks', 'battlePowerCls', 0.06, 'spear'], ['Delici Hücum', 'battlePowerCls', 0.06, 'hcav']],
    [200, ['Sarsılmaz', 'battlePower', 0.03], ['Şan Mızrağı', 'renown', 0.06]],
  ]) },
  { id: 'bow', name: 'Yay', attr: 'aim', desc: 'Kirişi kulağa kadar çekip nefesi tutmak; yayan ya da at üstünde.', perks: perkSet('bow', [
    [25, ['Hızlı Çekiş', 'battlePowerCls', 0.04, 'arc'], ['Atlı Nişan', 'battlePowerCls', 0.04, 'harc']],
    [50, ['Avcı Sofrası', 'foodUse', -0.05], ['Keskin Göz', 'viewRange', 0.05]],
    [75, ['Ok Yağmuru', 'battlePower', 0.02], ['Okçu Talimi', 'xpGain', 0.04]],
    [100, ['Rüzgâr Okuyan', 'tournamentPower', 0.06], ['Uzak Atış', 'battlePowerCls', 0.03, 'arc']],
    [150, ['Bulut Delen', 'battlePowerCls', 0.06, 'arc'], ['Dönüp Vuran', 'battlePowerCls', 0.06, 'harc']],
    [200, ['Usta Okçu', 'battlePower', 0.03], ['Sadak Dolu', 'lootQuality', 0.05]],
  ]) },
  { id: 'crossbow', name: 'Arbalet', attr: 'aim', desc: 'Kurması uzun, vuruşu ağır; surun ve siperin silahı.', perks: perkSet('crossbow', [
    [25, ['Mazgal Gözü', 'battlePowerCls', 0.04, 'xbow'], ['Kurma Ustası', 'siegeSpeed', 0.04]],
    [50, ['Siper', 'battlePowerCls', 0.03, 'xbow'], ['Sur Savunucusu', 'garrisonWage', -0.05]],
    [75, ['Zırh Delen', 'battlePower', 0.02], ['Lonca Bağı', 'recruitCost', -0.05]],
    [100, ['Sabırlı Nişan', 'tournamentPower', 0.05], ['Ağır Yay', 'battlePowerCls', 0.03, 'xbow']],
    [150, ['Kale Muhafızı', 'garrisonWage', -0.08], ['Ok Fırtınası', 'battlePowerCls', 0.06, 'xbow']],
    [200, ['Arbalet Üstadı', 'battlePower', 0.03], ['Ganimet Avcısı', 'lootQuality', 0.05]],
  ]) },
  { id: 'throwing', name: 'Fırlatma', attr: 'aim', desc: 'Cirit, atma baltası ve bıçak; kısa menzilin ölümcül sanatı.', perks: perkSet('throwing', [
    [25, ['Cirit Oyunu', 'battlePowerCls', 0.04, 'skirm'], ['Taş Yağmuru', 'battlePower', 0.01]],
    [50, ['Sağlam Bilek', 'tournamentPower', 0.05], ['Çapraz Atış', 'battlePowerCls', 0.03, 'skirm']],
    [75, ['Avcı Ciriti', 'foodUse', -0.04], ['Kalkan Bozan', 'battlePowerCls', 0.03, 'inf']],
    [100, ['Ciritçi Hocası', 'xpGain', 0.05], ['Hızlı Ayak', 'partySpeed', 0.02]],
    [150, ['Ölüm Yağmuru', 'battlePowerCls', 0.06, 'skirm'], ['Yorulmaz Kol', 'battlePower', 0.02]],
    [200, ['Göz Kırpmadan', 'battlePower', 0.03], ['Destan Atışı', 'renown', 0.05]],
  ]) },
  { id: 'riding', name: 'Binicilik', attr: 'grit', desc: 'Atı anlamak, atla bir olmak; hücumda da, uzun yolda da.', perks: perkSet('riding', [
    [25, ['Tımar Bilgisi', 'partySpeed', 0.02], ['Eyer Ustası', 'battlePowerCls', 0.03, 'cav']],
    [50, ['Yılkı Gözü', 'recruitCost', -0.05], ['Atlı Keşif', 'viewRange', 0.06]],
    [75, ['Uzun Yol', 'partySpeed', 0.03], ['Hücum Borusu', 'battlePowerCls', 0.04, 'hcav']],
    [100, ['At Hekimi', 'healRate', 0.05], ['Bozkır Rüzgârı', 'battlePowerCls', 0.04, 'harc']],
    [125, ['Akın', 'raidSpeed', 0.1], ['Atlı Talim', 'xpGain', 0.04]],
    [150, ['Dörtnala', 'partySpeed', 0.04], ['Demir Toynak', 'battlePowerCls', 0.05, 'hcav']],
    [200, ['At Üstünde Doğan', 'battlePower', 0.03], ['Yarış Atlısı', 'tournamentPower', 0.08]],
  ]) },
  { id: 'athletics', name: 'Atiklik', attr: 'grit', desc: 'Koşmak, tırmanmak, yük taşımak; yayan askerin can damarı.', perks: perkSet('athletics', [
    [25, ['Uzun Adım', 'partySpeed', 0.02], ['Sağlam Bacak', 'battlePowerCls', 0.02, 'inf']],
    [50, ['Yük Taşıyan', 'partySize', 3], ['Koşu Talimi', 'xpGain', 0.03]],
    [75, ['Yürüyüş Marşı', 'morale', 2], ['Dağ Keçisi', 'battlePowerCls', 0.03, 'skirm']],
    [100, ['Sabahçı', 'partySpeed', 0.03], ['Kalkanla Koşan', 'battlePowerCls', 0.03, 'shield']],
    [125, ['Demir Ciğer', 'healRate', 0.05], ['Sert Talim', 'upgradeCost', -0.05]],
    [150, ['Bitmeyen Nefes', 'battlePower', 0.02], ['Çevik Ayak', 'tournamentPower', 0.06]],
    [200, ['Ordunun Ayakları', 'partySpeed', 0.04], ['Yorgunluk Bilmez', 'morale', 3]],
  ]) },
  { id: 'smithing', name: 'Demircilik', attr: 'grit', desc: 'Cevheri eritmek, çeliği katlamak, kendi silahını dövmek.', perks: perkSet('smithing', [
    [25, ['Körük Başında', 'smithingStamina', 0.1], ['Kömür Hesabı', 'craftQuality', 0.02]],
    [50, ['Demir Kokusu', 'workshopProfit', 0.05], ['Hurdacı', 'lootQuality', 0.04]],
    [75, ['Su Verme', 'craftQuality', 0.04], ['Örs Nefesi', 'smithingStamina', 0.15]],
    [100, ['Lonca Ustası', 'tradePrice', 0.02], ['Ordu Demircisi', 'upgradeCost', -0.06]],
    [150, ['Katlanmış Çelik', 'craftQuality', 0.06], ['Tezgâh Düzeni', 'smithingStamina', 0.2]],
    [200, ['Hare Sırrı', 'craftQuality', 0.08], ['Silahhane', 'battlePower', 0.02]],
    [250, ['Usta Damgası', 'craftQuality', 0.1], ['Demirci Piri', 'workshopProfit', 0.1]],
  ]) },
  { id: 'scouting', name: 'İzcilik', attr: 'cunning', desc: 'İz sürmek, yol bulmak, ufukta beliren tozu okumak.', perks: perkSet('scouting', [
    [25, ['Keskin Bakış', 'viewRange', 0.08], ['Patika Bilgisi', 'partySpeed', 0.02]],
    [50, ['Av Bilgisi', 'foodUse', -0.05], ['İz Sürücü', 'viewRange', 0.05]],
    [75, ['Gece Yürüyüşü', 'partySpeed', 0.03], ['Pusu Sezen', 'battlePower', 0.02]],
    [100, ['Ormancı', 'partySpeed', 0.03], ['Kum Kâşifi', 'viewRange', 0.06]],
    [125, ['Gözcü Ağı', 'viewRange', 0.1], ['Çapul Bilgisi', 'raidSpeed', 0.1]],
    [150, ['Kestirme', 'partySpeed', 0.04], ['Şifalı Otlar', 'healRate', 0.08]],
    [200, ['Yıldız Okuyan', 'partySpeed', 0.03], ['Sessiz Konak', 'prisonerEscape', -0.1]],
    [250, ['Bozkır Kurdu', 'viewRange', 0.15], ['Yolların Efendisi', 'morale', 4]],
  ]) },
  { id: 'tactics', name: 'Taktik', attr: 'cunning', desc: 'Araziyi, rüzgârı ve düşmanın sabrını kullanarak savaşı daha başlamadan kazanmak.', perks: perkSet('tactics', [
    [25, ['Arazi Okuma', 'battlePower', 0.02], ['Dar Geçit', 'battlePowerCls', 0.03, 'spear']],
    [50, ['Yedek Kuvvet', 'battlePowerCls', 0.03, 'inf'], ['Kuşatma Hesabı', 'siegeSpeed', 0.05]],
    [75, ['Pusu', 'battlePower', 0.03], ['Düzenli Çekilme', 'morale', 3]],
    [100, ['Kanat Hücumu', 'battlePowerCls', 0.04, 'cav'], ['Okçu Mevzii', 'battlePowerCls', 0.04, 'arc']],
    [125, ['Savaş Meclisi', 'xpGain', 0.05], ['Esir Düzeni', 'prisonerEscape', -0.15]],
    [150, ['Çember', 'battlePower', 0.04], ['Kale Bilgisi', 'siegeSpeed', 0.08]],
    [200, ['Usta Komutan', 'battlePower', 0.05], ['Ün Getiren Zafer', 'renown', 0.1]],
    [250, ['Savaş Sanatı', 'battlePower', 0.06], ['Korkusuz Ordu', 'morale', 5]],
  ]) },
  { id: 'roguery', name: 'Haydutluk', attr: 'cunning', desc: 'Yağma, rüşvet, kara pazar ve esir ticareti; kanunun gölgesinde yaşamak.', perks: perkSet('roguery', [
    [25, ['Yağma Payı', 'lootQuality', 0.06], ['Kara Pazar', 'tradePrice', 0.02]],
    [50, ['Rüşvet Dili', 'bribe', -0.15], ['Zincir Ustası', 'prisonerEscape', -0.15]],
    [75, ['Gece Akını', 'raidSpeed', 0.15], ['Haydut Dostu', 'recruitCost', -0.06]],
    [100, ['Fidye Pazarlığı', 'ransom', 0.15], ['Sahte Mühür', 'persuasion', 0.05]],
    [125, ['Çapulcu Gözü', 'lootQuality', 0.08], ['Sessiz Adım', 'viewRange', 0.05]],
    [150, ['Kara Şöhret', 'renown', 0.05], ['Kaçakçı Yolu', 'caravanProfit', 0.06]],
    [200, ['Gölge Lonca', 'bribe', -0.25], ['Esir Taciri', 'ransom', 0.25]],
    [250, ['Haydutlar Kralı', 'recruitCost', -0.15], ['Kara Kese', 'lootQuality', 0.12]],
  ]) },
  { id: 'charm', name: 'Cazibe', attr: 'heart', desc: 'Tatlı dil, yerinde söz, doğru hediye; kapıları kılıçsız açmak.', perks: perkSet('charm', [
    [25, ['Tatlı Dil', 'persuasion', 0.05], ['Sofra Adabı', 'relationGain', 0.05]],
    [50, ['Hoş Sohbet', 'relationGain', 0.06], ['Yumuşak Pazarlık', 'tradePrice', 0.02]],
    [75, ['Söz Ustası', 'persuasion', 0.08], ['Halkın Sevgilisi', 'prosperity', 0.02]],
    [100, ['Saray Adabı', 'influence', 0.05], ['Rüşvetsiz Kapı', 'bribe', -0.1]],
    [125, ['Kalp Kazanan', 'relationGain', 0.1], ['İkna Gücü', 'persuasion', 0.1]],
    [150, ['Barış Elçisi', 'influence', 0.08], ['Esir Gönlü', 'recruitCost', -0.05]],
    [200, ['Altın Dil', 'persuasion', 0.12], ['Herkesin Dostu', 'relationGain', 0.15]],
    [250, ['Efsanevi Cazibe', 'influence', 0.12], ['Türkülerin Kahramanı', 'renown', 0.08]],
  ]) },
  { id: 'leadership', name: 'Önderlik', attr: 'heart', desc: 'Adamların ardından gelmesi, açken bile şarkı söylemesi, ölürken bile adını anması.', perks: perkSet('leadership', [
    [25, ['Ateşli Nutuk', 'morale', 3], ['Sancak Altında', 'partySize', 5]],
    [50, ['Asker Babası', 'wage', -0.05], ['Talim Borusu', 'xpGain', 0.06]],
    [75, ['Sarsılmaz İnanç', 'morale', 4], ['Disiplin', 'upgradeCost', -0.08]],
    [100, ['Yemin Bağı', 'partySize', 8], ['Hakça Pay', 'lootQuality', 0.04]],
    [125, ['Gönüllüler', 'recruitCost', -0.08], ['Kardeşlik', 'morale', 3]],
    [150, ['Önden Giden', 'battlePower', 0.03], ['Ün Salan', 'renown', 0.06]],
    [175, ['Kumandan', 'partySize', 10], ['Eski Kurtlar', 'xpGain', 0.08]],
    [200, ['Ordu Başı', 'partySize', 12], ['Ucuz Sadakat', 'wage', -0.08]],
    [250, ['Destansı Önder', 'morale', 8], ['Bir Halkın Umudu', 'influence', 0.1]],
  ]) },
  { id: 'trade', name: 'Ticaret', attr: 'heart', desc: 'Ucuza alıp pahalıya satmak, kervan kurmak, atölye işletmek.', perks: perkSet('trade', [
    [25, ['Pazar Bilgisi', 'tradePrice', 0.02], ['Kervan Hesabı', 'caravanProfit', 0.05]],
    [50, ['Tartı Ustası', 'tradePrice', 0.03], ['Dükkân Sahibi', 'workshopProfit', 0.05]],
    [75, ['Yol Ağı', 'caravanProfit', 0.08], ['Gümrük Dostu', 'bribe', -0.1]],
    [100, ['Lonca Üyesi', 'workshopProfit', 0.08], ['Esir Pazarı', 'ransom', 0.1]],
    [125, ['Toptancı', 'tradePrice', 0.04], ['Kervansaray', 'caravanProfit', 0.1]],
    [150, ['Borç Senedi', 'influence', 0.03], ['Ucuz Ücret', 'wage', -0.04]],
    [200, ['Tüccarlar Prensi', 'tradePrice', 0.05], ['Ticaret Yolları', 'prosperity', 0.03]],
    [250, ['Altın Kesesi', 'workshopProfit', 0.15], ['Bütün Yollar', 'caravanProfit', 0.15]],
  ]) },
  { id: 'steward', name: 'Kâhyalık', attr: 'mind', desc: 'Kilerin, hazinenin ve ordugâhın düzeni; görünmeyen ama her şeyi taşıyan iş.', perks: perkSet('steward', [
    [25, ['Kiler Düzeni', 'foodUse', -0.05], ['Ordu Defteri', 'wage', -0.03]],
    [50, ['Çeşitli Sofra', 'morale', 2], ['Garnizon Kâtibi', 'garrisonWage', -0.06]],
    [75, ['Akıllı Kâhya', 'prosperity', 0.02], ['Ordu Kampı', 'partySize', 5]],
    [100, ['Vergi Defteri', 'influence', 0.04], ['Tasarruf', 'upgradeCost', -0.05]],
    [125, ['Ambar', 'foodUse', -0.08], ['Ordugâh Düzeni', 'partySpeed', 0.02]],
    [150, ['İskân', 'prosperity', 0.04], ['Ücret Pazarlığı', 'wage', -0.05]],
    [175, ['Kâhyalar Kâhyası', 'garrisonWage', -0.1], ['Büyük Konak', 'partySize', 10]],
    [200, ['Hazine Bekçisi', 'workshopProfit', 0.06], ['Bolluk', 'prosperity', 0.05]],
    [250, ['Devlet Adamı', 'influence', 0.1], ['Adil Yönetim', 'relationGain', 0.1]],
  ]) },
  { id: 'medicine', name: 'Hekimlik', attr: 'mind', desc: 'Yara sarmak, kemik bağlamak, ölümle pazarlık etmek.', perks: perkSet('medicine', [
    [25, ['Yara Sarma', 'healRate', 0.1], ['Temiz Su', 'foodUse', -0.03]],
    [50, ['Şifacı Elleri', 'healRate', 0.12], ['Sağ Kurtaran', 'morale', 2]],
    [75, ['Kemik Bağlayan', 'healRate', 0.1], ['Salgın Önleyen', 'prosperity', 0.02]],
    [100, ['Cerrah', 'healRate', 0.15], ['Esir Hekimi', 'ransom', 0.08]],
    [150, ['Merhem Ustası', 'healRate', 0.15], ['Hastabakıcılar', 'xpGain', 0.03]],
    [200, ['Ölümün Kapısında', 'battlePower', 0.02], ['Şifahane', 'prosperity', 0.04]],
    [250, ['Lokman Eli', 'healRate', 0.25], ['Uzun Ömür', 'morale', 4]],
  ]) },
  { id: 'engineering', name: 'Mühendislik', attr: 'mind', desc: 'Mancınık, kuşatma kulesi, lağım ve sur; taşla tahtanın hesabı.', perks: perkSet('engineering', [
    [25, ['Kazma Kürek', 'siegeSpeed', 0.08], ['Sur Tamiri', 'garrisonWage', -0.04]],
    [50, ['Mancınık Hesabı', 'siegeSpeed', 0.1], ['Köprü Kuran', 'partySpeed', 0.02]],
    [75, ['Lağımcı', 'siegeSpeed', 0.1], ['Sağlam Duvar', 'prosperity', 0.02]],
    [100, ['Kuşatma Kulesi', 'battlePower', 0.02], ['Tahkimat', 'battlePowerCls', 0.04, 'xbow']],
    [150, ['Usta Mimar', 'prosperity', 0.04], ['Hızlı Kuşatma', 'siegeSpeed', 0.15]],
    [200, ['Kale Yıkan', 'siegeSpeed', 0.2], ['Su Kemerleri', 'prosperity', 0.05]],
    [250, ['Asırlık Eser', 'influence', 0.08], ['Ateş Kazanı', 'battlePower', 0.03]],
  ]) },
];
export const SKILL_INDEX = Object.fromEntries(SKILLS.map(s => [s.id, s]));
export const SKILL_IDS = SKILLS.map(s => s.id);
export const PERK_INDEX = {};
for (const s of SKILLS) for (const p of s.perks) { PERK_INDEX[p.a.id] = { ...p.a, skill: s.id, level: p.level, side: 'a', other: p.b.id }; PERK_INDEX[p.b.id] = { ...p.b, skill: s.id, level: p.level, side: 'b', other: p.a.id }; }

// Sum chosen perks into an effects table: {key: total, 'battlePowerCls:inf': total, ...}
export function sumPerkEffects(perkIds) {
  const out = {};
  for (const id of perkIds || []) {
    const p = PERK_INDEX[id]; if (!p) continue;
    const k = p.effect.key === 'battlePowerCls' ? `battlePowerCls:${p.effect.cls}` : p.effect.key;
    out[k] = +((out[k] || 0) + p.effect.value).toFixed(4);
  }
  return out;
}

// ---------------------------------------------------------------- PROGRESSION
// Cumulative skill XP needed to reach `skillLevel` (0..300). Quadratic-ish growth.
export function xpForLevel(skillLevel) {
  const L = clamp(Math.floor(skillLevel), 0, MAX_SKILL);
  return Math.round(L * 20 + L * L * 1.6 + Math.pow(L, 3) * 0.012);
}
// Skill level for a cumulative XP amount.
export function levelForXp(xp) {
  let lo = 0, hi = MAX_SKILL;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (xpForLevel(m) <= xp) lo = m; else hi = m - 1; }
  return lo;
}
// Level a skill can comfortably reach given attribute (0..10) and focus (0..5).
export function learningLimit(attr, focus) {
  return Math.round(30 + clamp(attr, 0, MAX_ATTR) * 12 + clamp(focus, 0, MAX_FOCUS) * 28);
}
// XP multiplier for practising a skill. Grows with attribute & focus, fades smoothly to ~0
// as the current level approaches and passes the learning limit.
export function learningRate(attr, focus, level) {
  const a = clamp(attr, 0, MAX_ATTR), f = clamp(focus, 0, MAX_FOCUS);
  const base = 0.25 + a * 0.12 + f * 0.45;
  const limit = learningLimit(a, f);
  const margin = level - limit;
  let fade = 1;
  if (margin > -40) fade = Math.max(0, (limit + 10 - level) / 50); // soft wall ~40 below limit .. 10 above
  return +(base * clamp(fade, 0, 1)).toFixed(4);
}
// Cumulative character XP needed for character `level` (1 = start, 0 xp).
export function characterLevelXp(level) {
  const L = clamp(Math.floor(level), 1, MAX_LEVEL) - 1;
  return Math.round(L * 600 + Math.pow(L, 2.4) * 45);
}
export function characterLevelFromXp(xp) {
  let L = 1; while (L < MAX_LEVEL && characterLevelXp(L + 1) <= xp) L++;
  return L;
}
// Character XP gained from skill XP (all skill XP feeds the character level).
export const SKILL_TO_CHAR_XP = 1;
// Points gained per character level.
export const attributePointsAt = level => Math.floor(level / 4);   // +1 attribute every 4 levels
export const focusPointsAt = level => Math.max(0, level - 1);        // +1 focus every level
