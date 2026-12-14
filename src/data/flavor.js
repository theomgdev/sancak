// Sancak — Turkish text pools: rumors, notables, lord greetings, quests, songs,
// tournament & battle lines, settlement descriptions, backgrounds and wanderers.
//
// Templates use {placeholders}. Turkish case suffixes follow vowel harmony
// automatically: {town|e} -> "Karakent'e", {town|de}, {town|den}, {town|in},
// {town|i}, {town|le}. Prefix with ~ to omit the apostrophe (common nouns):
// {good|~i} -> "tahılı".

import { tx } from '../i18n/index.js';
import { MORE_WANDERERS } from './companions.js';

// ---------------------------------------------------------------- TEMPLATE ENGINE
const BACK = 'aıou', FRONT = 'eiöü', VOWELS = BACK + FRONT + 'âîû';
const VOICELESS = 'fstkçşhp';
function lastVowel(w) {
  const s = String(w).toLocaleLowerCase('tr');
  for (let i = s.length - 1; i >= 0; i--) {
    const c = s[i];
    if (c === 'â') return 'a';
    if (c === 'î') return 'i';
    if (c === 'û') return 'u';
    if (VOWELS.includes(c)) return c;
  }
  return 'e';
}
function lastLetter(w) {
  const s = String(w).toLocaleLowerCase('tr').replace(/[^a-zçğıöşüâîû]/g, '');
  return s[s.length - 1] || 'e';
}
const two = v => (BACK.includes(v) ? 'a' : 'e');
const four = v => ({ a: 'ı', ı: 'ı', o: 'u', u: 'u', e: 'i', i: 'i', ö: 'ü', ü: 'ü' })[v] || 'i';

// Attach a Turkish case suffix. kind: e (dative), de (locative), den (ablative),
// in (genitive), i (accusative), le (instrumental), ler (plural).
export function suffix(word, kind, apostrophe = true) {
  if (word == null) return '';
  const w = String(word);
  const v = lastVowel(w), end = lastLetter(w);
  const endsVowel = VOWELS.includes(end);
  const hard = VOICELESS.includes(end);
  let s = '';
  switch (kind) {
    case 'e': case 'a': s = (endsVowel ? 'y' : '') + two(v); break;
    case 'de': case 'da': s = (hard ? 't' : 'd') + two(v); break;
    case 'den': case 'dan': s = (hard ? 't' : 'd') + two(v) + 'n'; break;
    case 'in': case 'ın': s = (endsVowel ? 'n' : '') + four(v) + 'n'; break;
    case 'i': case 'ı': s = (endsVowel ? 'y' : '') + four(v); break;
    case 'le': case 'la': s = (endsVowel ? 'y' : '') + 'l' + two(v); break;
    case 'ler': case 'lar': s = 'l' + two(v) + 'r'; break;
    default: return w;
  }
  return w + (apostrophe ? "'" : '') + s;
}

// {player} is always the player's own name; callers often pass it as {name}, so fall back to that and
// then to the running game, so a raw "{player}" never reaches the screen.
function livePlayerName() {
  try { const g = globalThis.window?.__sancak?.g; const h = g && g.heroes?.[g.player?.heroId]; return h?.name ?? null; } catch (e) { return null; }
}
// Fill a template. Unknown placeholders are left intact so missing data is visible.
// In another language the template is looked up in that language's dictionary first; a translated
// template carries plain {name} slots (no Turkish case endings), and word values such as goods are
// translated too. An untranslated template keeps its Turkish endings so it still reads as Turkish.
export function fill(template, vars = {}) {
  if (Array.isArray(template)) template = template[0];
  const src = String(template ?? ''), tr = tx(src), foreign = tr !== src;
  return tr.replace(/\{(\w+)(?:\|(~?)(\w+))?\}/g, (m, key, noApos, kind) => {
    let v = vars[key];
    if (typeof v === 'function') v = v();
    if (v == null && key === 'player') v = vars.name ?? livePlayerName();
    if (v == null) return m;
    if (foreign) return typeof v === 'string' ? tx(v) : String(v);
    return kind ? suffix(v, kind, !noApos) : String(v);
  });
}
// Pick one entry (seeded RNG from src/core/rng.js or Math.random-like fn) and fill it.
export function pickLine(rng, pool, vars) {
  if (!pool || !pool.length) return '';
  const r = rng && typeof rng.next === 'function' ? rng.next() : typeof rng === 'function' ? rng() : Math.random();
  const t = pool[Math.floor(r * pool.length) % pool.length];
  return fill(typeof t === 'string' ? t : t.text, vars);
}

// ---------------------------------------------------------------- TAVERN RUMORS
export const RUMORS = [
  { kind: 'trade', text: '{town|de} {good} bulunmaz olmuş derler. Elinde varsa şimdi tam satma vakti.' },
  { kind: 'trade', text: 'Kervancılar {town|in} pazarında {good|~in} yok pahasına satıldığını anlatıyor.' },
  { kind: 'trade', text: '{village} köylüleri bu yıl o kadar çok {good} çıkarmış ki ambarlar taşıyor.' },
  { kind: 'trade', text: '{town|in} loncaları yeni bir atölye için ortak arıyormuş. Kesesi dolu olana kapı açıkmış.' },
  { kind: 'trade', text: 'Duydun mu? {town|e} giden yolda bir kervan tuz yerine kum taşıyormuş. Tüccar hâlâ ağlıyor.' },
  { kind: 'war', text: '{realm} ile {enemy} arasında barış uzun sürmez. Sınırda atlılar görülmüş.' },
  { kind: 'war', text: '{lord}, {castle|i} kuşatmak için asker topluyormuş. Paralı askerlerin yüzü gülüyor.' },
  { kind: 'war', text: '{enemy} beyleri geçen ay {village|i} yakmış. Duman üç gün dinmemiş.' },
  { kind: 'war', text: '{castle} surlarının bir burcu çatlak diyorlar. Akıllı bir kumandan bunu duymak isterdi.' },
  { kind: 'war', text: 'Ordular kışlağa çekilmeden bir savaş daha olacak, iddiaya girerim.' },
  { kind: 'bandit', text: '{village} yakınlarındaki ormanda {bandits} yuvalanmış. Kimse gece yola çıkmıyor.' },
  { kind: 'bandit', text: '{bandits} geçen hafta bir düğün alayını soymuş; gelinin çeyizini bile bırakmamışlar.' },
  { kind: 'bandit', text: 'Dağ yolunda {count} kişilik bir haydut çetesi görmüşler. Elebaşları tek gözlüymüş.' },
  { kind: 'bandit', text: 'Kıyıda ejderha başlı bir gemi görüldü. Balıkçılar ağlarını toplayıp eve kaçtı.' },
  { kind: 'lord', text: '{lord} yeni bir eş arıyormuş. Ama sofrasında oturan herkes ondan önce kızını saklıyor.' },
  { kind: 'lord', text: '{lord} kumarda bir köy kaybetmiş derler. Doğru mu bilmem, ama yüzü pek asık.' },
  { kind: 'lord', text: '{lord|in} hazinesi boşmuş; askerlerine iki aydır ücret ödenmemiş.' },
  { kind: 'lord', text: '{lord} bir turnuvada mızrağını kırmadan devrilmiş. Hâlâ alay konusu.' },
  { kind: 'lord', text: 'Sarayda {lord} ile {rival} arasında kan davası başlamış. İkisi aynı odada durmuyor.' },
  { kind: 'gossip', text: '{town|in} hamamcısının karısı, kocasının müşterilerinden daha çok sır biliyor.' },
  { kind: 'gossip', text: 'Bu şarap mı? Ben {town|de} bundan iyisini atlara içirdiklerini gördüm.' },
  { kind: 'gossip', text: 'Ozanlar {player|in} adını anmaya başladı. Henüz şarkı değil ama, olacak.' },
  { kind: 'gossip', text: '{notable} borçlarını ödemeyenlerin kapısına gece yarısı adam gönderiyormuş.' },
  { kind: 'gossip', text: 'Eski imparatorluğun kayıp mühür yüzüğü bir çobanın sürüsünde bulunmuş; çoban şimdi kayıp.' },
  { kind: 'omen', text: 'Dün gece gökte kuyruklu bir yıldız gördüm. Ya büyük bir doğum ya büyük bir ölüm olacak.' },
  { kind: 'omen', text: 'Kuzgunlar {castle} üstünde üç gündür dönüyor. Hayra alamet değil.' },
  { kind: 'omen', text: 'Bu kış çetin geçecek; ayılar inlerine erken çekildi.' },
  { kind: 'tournament', text: '{town|de} yakında bir turnuva var. Ödül {gold} altın ve bir at, derler.' },
  { kind: 'tournament', text: 'Geçen turnuvayı adı sanı bilinmeyen bir yolcu kazanmış, ödülünü alıp gece kaybolmuş.' },
  { kind: 'wanderer', text: 'Köşedeki masada oturan {name|i} görüyor musun? Kılıcı kadar dili de keskin. Bir efendi arıyor.' },
  { kind: 'wanderer', text: '{town|in} hanında bir hekim kalıyor; parası bitmiş, ama elleri hâlâ altın.' },
];

// ---------------------------------------------------------------- NOTABLES
export const NOTABLE_TYPES = [
  { id: 'merchant', name: 'Tüccar', settlement: 'town', desc: 'Pazarın nabzını tutar, kervanların yolunu bilir.' },
  { id: 'artisan', name: 'Usta', settlement: 'town', desc: 'Loncasının sözcüsü; atölyelerin efendisi.' },
  { id: 'gang', name: 'Çete Başı', settlement: 'town', desc: 'Arka sokakların görünmez hükümdarı.' },
  { id: 'headman', name: 'Muhtar', settlement: 'village', desc: 'Köyün sözünü dinlediği ihtiyar.' },
  { id: 'landowner', name: 'Ağa', settlement: 'village', desc: 'Tarlaların ve borç senetlerinin sahibi.' },
];
export const NOTABLE_PERSONALITIES = [
  { id: 'greedy', name: 'Açgözlü', desc: 'Her selamın bir fiyatı vardır.', greetings: [
    'Hoş geldin {player}. Söyle bakalım, bugün kesemi mi dolduracaksın, vaktimi mi çalacaksın?',
    'Ah, {player}! Tam da altın kokusu aldığım bir anda geldin.',
    'Kapım herkese açık. Ama içerisi bedava değil.' ] },
  { id: 'kind', name: 'Merhametli', desc: 'Kimsenin kapıdan eli boş dönmesini istemez.', greetings: [
    'Gel, otur {player}. Yolun tozunu bir çorbayla atalım önce.',
    'Yüzünde yorgunluk var evlat. Sana nasıl yardım edebilirim?',
    'Hoş geldin. Bu kapı dertliye de, dertsize de açıktır.' ] },
  { id: 'proud', name: 'Mağrur', desc: 'Soyunu ve şanını herkesin bilmesini ister.', greetings: [
    '{player}. Adını duydum. Benimkini duyduğunu umarım.',
    'Bu ocak yedi kuşaktır {settlement|in} en saygın ocağıdır. Edebinle gir.',
    'Seni beklemiyordum. Ama gelmişken dinleyeyim.' ] },
  { id: 'cautious', name: 'Temkinli', desc: 'Önce dinler, sonra düşünür, en son konuşur.', greetings: [
    'Kapıyı kapat, {player}. Duvarların kulağı var.',
    'Selam. Kim gönderdi seni? Yoksa kendi ayağınla mı geldin?',
    'Acele etme. Ne istediğini yavaşça anlat.' ] },
  { id: 'jovial', name: 'Şakacı', desc: 'Kahkahası pazarın öbür ucundan duyulur.', greetings: [
    'Hah! {player}! Seni gören de bir ordu getirdin sanır. Gel, bir kadeh içelim.',
    'Vay, kimler gelmiş! Dur tahmin edeyim: başın dertte, kesen boş.',
    'Bugün kimse bana kötü haber getiremez, haberin olsun!' ] },
  { id: 'stern', name: 'Sert', desc: 'Az konuşur, sözünden dönmez.', greetings: [
    'Söyle.',
    '{player}. Vaktim az. Kısa kes.',
    'İşin varsa konuş, yoksa yolun açık olsun.' ] },
  { id: 'sly', name: 'Sinsi', desc: 'Gülümsemesinin ardında hep bir hesap vardır.', greetings: [
    'Ne güzel tesadüf, {player}. Ben de tam senin gibi birini arıyordum.',
    'Otur dostum, otur. Sırlarımı paylaşabileceğim pek kimse kalmadı.',
    'Duyduklarım doğruysa, sen işini bilen birisin. Doğru mu?' ] },
  { id: 'honest', name: 'Dürüst', desc: 'Lafı dolandırmaz; doğruyu yüzüne söyler.', greetings: [
    'Hoş geldin {player}. Ne istiyorsan açıkça söyle, ben de açıkça cevap vereyim.',
    'Sana yalan söylemem. Bu sıralar işler kötü.',
    'Selam. Elimden geleni yaparım, gelmeyeni de söylerim.' ] },
  { id: 'pious', name: "Dindar", desc: "Her işe duayla başlar; yalanı da, yalancıyı da sevmez.", giftMul: 1.0, greetings: [
    "Tanrı yolunu açık etsin, {player}. Otur, bir lokma ekmeğimizi paylaş.",
    "Bu ocağa giren dua ile girer. Hoş geldin.",
    "Kan kokuyorsun, evlat. Ama tövbenin kapısı kapanmaz.",
  ] },
  { id: 'gossip', name: "Dedikoducu", desc: "Kimin kiminle ne konuştuğunu herkesten önce bilir; anlatmadan da duramaz.", giftMul: 1.0, greetings: [
    "{player}! Gel gel, sana anlatacaklarım var. Kimseye söyleme ama...",
    "Dün akşam kimi gördüm, bil bakalım? Neyse, sonra. Önce sen anlat.",
    "Senin hakkında da bir şeyler duydum, biliyor musun? Hepsi iyi değil, hepsi kötü de değil.",
  ] },
  { id: 'bitter', name: "Küskün", desc: "Bir zamanlar her şeyi varmış; şimdi herkese bir kırgınlığı var.", giftMul: 0.7, greetings: [
    "Ne var? Herkes bir şey ister, kimse bir şey getirmez.",
    "Babamın zamanında bu kapıya beyler gelirdi. Şimdi sen geliyorsun.",
    "Otur bakalım. Ama uzun sürmesin, sırtım ağrıyor.",
  ] },
  { id: 'ambitious', name: "Hırslı", desc: "Gözü hep bir üst basamakta; işine yarayanla dost olur.", giftMul: 1.2, greetings: [
    "{player}! Tam da konuşmak istediğim kişi. Büyük işler, büyük kazançlar...",
    "Bu kasabada benden büyük biri olmayacak. Bana yardım edene de kapım açık.",
    "Adın yükseliyor diye duydum. Yükselenlerle iş yapmayı severim.",
  ] },
  { id: 'weary', name: "Yorgun", desc: "Çok şey görmüş, çok şey kaybetmiş; artık sadece huzur ister.", giftMul: 1.0, greetings: [
    "Gel otur. Ayakta konuşacak yaşı geçtim.",
    "Savaş, vergi, haydut... Hep aynı hikâye. Sen yeni bir şey anlat.",
    "Hoş geldin. Kapıyı arkandan kapat, rüzgâr kemiklerime işliyor.",
  ] },
  { id: 'openhanded', name: "Eli açık", desc: "Verdiğini saymaz, aldığını unutmaz.", giftMul: 1.4, greetings: [
    "Hoş geldin! Aç mısın? Elbette açsın. Sofra kurulsun!",
    "Senin gibi yolcular olmasa bu kapı ne işe yarar? Gir, gir.",
    "Bir şey lazımsa söyle. Bende yoksa komşuda vardır.",
  ] },
];

// ---------------------------------------------------------------- LORD GREETINGS
export const RELATION_BANDS = [
  { id: 'hostile', min: -101, max: -30, name: 'Düşmanca' },
  { id: 'cold', min: -30, max: -5, name: 'Soğuk' },
  { id: 'neutral', min: -5, max: 10, name: 'Tarafsız' },
  { id: 'friendly', min: 10, max: 40, name: 'Dostça' },
  { id: 'close', min: 40, max: 101, name: 'Yakın' },
];
export function relationBand(rel) { return (RELATION_BANDS.find(b => rel >= b.min && rel < b.max) || RELATION_BANDS[2]).id; }
export const LORD_TRAITS = [
  { id: 'honor', name: 'Onur', pos: 'Onurlu', neg: 'Sözü Güvenilmez' },
  { id: 'mercy', name: 'Merhamet', pos: 'Merhametli', neg: 'Acımasız' },
  { id: 'valor', name: 'Yiğitlik', pos: 'Yiğit', neg: 'Temkinli' },
  { id: 'calculating', name: 'Hesap', pos: 'Hesaplı', neg: 'Düşüncesiz' },
  { id: 'generosity', name: 'Cömertlik', pos: 'Cömert', neg: 'Cimri' },
];
export const LORD_GREETINGS = {
  hostile: {
    honor: ['Adını ağzıma almaya utanırım, {player}. Kılıcın kınındayken söyle sözünü ve git.', 'Yeminimi bozmayayım diye seni şu an asmıyorum. Unutma bunu.'],
    mercy: ['Seni affetmek isterdim {player}. Ama yaktığın köylerin dumanı hâlâ gözlerimde.', 'Yüzümü gördün, şimdi git. Merhametim sabrımdan kısadır.'],
    valor: ['Yine mi sen? Meydanda karşılaşalım da kimin haklı olduğu belli olsun!', 'Korkağın biri olmasaydın seni çoktan düelloya çağırırdım. Yoksa çağırayım mı?'],
    calculating: ['Seninle konuşmanın bana ne kazandıracağını düşünüyorum, {player}. Şimdilik hiçbir şey.', 'Düşmanımın düşmanı olabilirsin. Ama bugün değil.'],
    generosity: ['Soframa bir kez oturdun ve tabağıma tükürdün. Bir daha oturamazsın.', 'Sana verdiğim her ekmeğin hesabını bir gün soracağım.'],
  },
  cold: {
    honor: ['{player}. Hakkında duyduklarım iç açıcı değil. Umarım yanılıyorumdur.', 'Sözünü tut, ben de sana kötü davranmayayım.'],
    mercy: ['Yorgun görünüyorsun. Yine de seni sevdiğimi söyleyemem.', 'Ne istiyorsun? Kısa olsun, dertlerim kendime yeter.'],
    valor: ['Kılıç taşıyan herkes savaşçı değildir, {player}. Kendini kanıtla.', 'Meydanda adın geçmiyor. Neden seninle konuşayım?'],
    calculating: ['Seninle iş yapmak riskli. Ama riski seviyorsam söylerim.', 'Bana ne getirdin? Elin boşsa sözün de boştur.'],
    generosity: ['Kapım açık, ama sofram değil. Henüz.', 'Bir kese altınla gelseydin belki gülümserdim.'],
  },
  neutral: {
    honor: ['Selam {player}. {realm} topraklarında doğruluğun karşılığı vardır.', 'Adını duydum ama tanımıyorum. Tanışalım öyleyse.'],
    mercy: ['Hoş geldin yolcu. Adamların aç mı? Ambarım sana da yeter.', 'Selam {player}. Kan dökmeden konuşabileceğimiz bir şey mi var?'],
    valor: ['Bir savaşçının yürüyüşü var sende. Hangi meydanlarda bulundun?', 'Selam! Atın iyi, kılıcın iyi. Bakalım yüreğin nasıl?'],
    calculating: ['{player}. Gözlerin hesap yapıyor, benimkiler gibi. Konuş bakalım.', 'Her tanışma bir fırsattır. Bu hangisi olacak?'],
    generosity: ['Gel, ateşin başına geç. Şarap getirin misafire!', 'Hoş geldin. Benim kapımdan kimse aç dönmez.'],
  },
  friendly: {
    honor: ['Dostum {player}! Sözüne güvenilir adam bu zamanda kıymetlidir.', 'Seni görmek iyi geldi. Yeminli bir dostun varlığı insanı uyutur.'],
    mercy: ['Ah {player}, seni gördüğüme sevindim. Yaralıların var mı? Hekimim emrinde.', 'Gel, otur. Yüzünü görmek dertlerimi hafifletti.'],
    valor: ['{player}! Son savaşındaki hücumunu ozanlar anlatıyor. Bir gün yan yana at sürelim!', 'Kılıcın paslanmamış görüyorum. Güzel! Bana iyi haber getirdin mi?'],
    calculating: ['İşte işini bilen biri. Seninle konuşmak her zaman kârlı, {player}.', 'Tam zamanında geldin. Aklımda senin için bir iş var.'],
    generosity: ['{player}! Ziyafet sofrası kurulsun! Dostum geldi!', 'Seni eli boş göndermem. Bir at mı istersin, bir kılıç mı?'],
  },
  close: {
    honor: ['Kardeşim {player}. Senin için kılıcımı da, adımı da ortaya koyarım.', 'Ant içtiğim kadar yakınımdasın. Söyle, ne istersen.'],
    mercy: ['Sevgili dostum! Seni sağ salim görmek bana dua gibi geldi.', 'Gel {player}, yorgunluğunu benim ocağımda at.'],
    valor: ['Kan kardeşim! Bir sonraki savaşta sancağım senin yanında dalgalanacak.', 'Dünya iki yiğidi bir arada nadir görür. İşte buradayız, {player}!'],
    calculating: ['Sana sırlarımı anlatırım {player}, çünkü sen onları benden iyi kullanırsın.', 'Planlarımın yarısı sensiz yürümez. Otur, konuşalım.'],
    generosity: ['Hazinem senin hazinendir {player}. Bunu her zaman bil.', 'Ne istersen iste, yeter ki bu akşam soframa otur.'],
  },
};
export function lordGreeting(rng, relation, trait, vars) {
  const band = relationBand(relation);
  const pool = (LORD_GREETINGS[band] && LORD_GREETINGS[band][trait]) || LORD_GREETINGS.neutral.honor;
  return pickLine(rng, pool, vars);
}

// ---------------------------------------------------------------- QUESTS
export const QUESTS = {
  deliver_goods: {
    givers: ['merchant', 'artisan'], days: [5, 12],
    title: ['{town|e} {count} Yük {good}', 'Acil Sevkiyat: {good}'],
    desc: ['{town|in} pazarındaki ortağım {count} yük {good} bekliyor. Malı {days} gün içinde ulaştırırsan {gold} altın senin.', 'Kervanım dağıldı, mal ortada kaldı. {count} yük {good|~i} {town|e} götürecek güvenilir birine ihtiyacım var.'],
    success: ['Mal eksiksiz geldi. Sözünü tuttun; bu kapı sana hep açık.', 'Ortağım mektubunda seni övüyor. Al şu keseyi, hak ettin.'],
    fail: ['Mal yok, zaman yok, sen de yoksun. Bir daha yüzümü göremezsin.', 'Ortağım iflas etti, sen de onunla birlikte adını yaktın.'],
  },
  hunt_bandits: {
    givers: ['headman', 'landowner', 'merchant'], days: [10, 20],
    title: ['{bandits} Belası', 'Yolları Temizle'],
    desc: ['{bandits} köyümüzün yolunu kesti. Tarlaya giden dönmüyor. Yuvalarını dağıtırsan {gold} altın toplarız.', 'Her hafta bir kervan, her ay bir düğün... {bandits} artık durdurulmalı. Elebaşlarını getir bana.'],
    success: ['Yollar yeniden güvenli! Çocuklar dereye inebiliyor. Allah senden razı olsun.', 'Elebaşının kılıcını duvarıma asacağım. Senin adınla birlikte.'],
    fail: ['Haydutlar hâlâ orada ve şimdi bizi daha da cesurca soyuyorlar.', 'Sana güvenmiştik. Güvenimizi de onlara kaptırdın.'],
  },
  escort_caravan: {
    givers: ['merchant'], days: [6, 14],
    title: ['{town|e} Kervan Muhafızlığı', 'Değerli Yük'],
    desc: ['Kervanım {town|e} gidiyor ve yolda {bandits} kol geziyor. Yanında yürürsen {gold} altın öderim.', 'Bu kervanda sadece mal değil, kızımın çeyizi de var. Sağ salim götür.'],
    success: ['Kervan tek bir sandık kaybetmeden vardı. Seni yine çağıracağım.', 'Yolda ne olduğunu kervancılar anlattı. Sen sadece muhafız değil, bir kahramansın.'],
    fail: ['Kervan yağmalandı. Kaybımın yarısını senden isteyeceğim, bilesin.', 'Develerimden geriye sadece ayak izleri kaldı.'],
  },
  find_person: {
    givers: ['headman', 'landowner', 'artisan'], days: [10, 25],
    title: ['Kayıp {relative}', 'Dönmeyen Yolcu'],
    desc: ['{relative} {days} gün önce {town|e} gitti ve dönmedi. Son görüldüğü yer bir han. Onu bul, ne istersen veririm.', 'Bir sabah kalktık, {relative} yoktu. Kimisi haydutlar diyor, kimisi aşk. Bana gerçeği getir.'],
    success: ['Onu geri getirdin! Bu ocakta adın dua ile anılacak.', 'Gerçek acı ama bilmek bilmemekten iyidir. Teşekkür ederim.'],
    fail: ['Aradın ama bulamadın. Belki hiç aramadın.', 'Umudumu da yanında götürdün.'],
  },
  retrieve_debt: {
    givers: ['merchant', 'gang', 'landowner'], days: [7, 15],
    title: ['Ödenmemiş Borç', '{target|in} Senedi'],
    desc: ['{target} bana {gold} altın borçlu ve {village|e} kaçtı. Parayı getir, onda birini sana bırakırım.', 'Elimde mühürlü bir senet var, karşımda da yüzsüz bir borçlu. Nasıl alacağın seni ilgilendirir.'],
    success: ['Para kuruşu kuruşuna burada. Seninle iş yapmak keyif.', 'Borçlunun yüzündeki ifadeyi görmek isterdim! Al payını.'],
    fail: ['Ne para var ne borçlu. Ya kandırıldın ya kandırıyorsun.', 'Senet hâlâ elimde, şimdi bir de senin adını üstüne yazacağım.'],
  },
  train_militia: {
    givers: ['headman', 'landowner'], days: [10, 20],
    title: ['Köy Gönüllülerini Eğit', 'Yaba ile Mızrak Arası'],
    desc: ['Gençlerimiz yaba tutmayı bilir ama mızrak tutmayı bilmez. {count} tanesini yanına al, adam et, geri getir.', 'Akıncılar gelirse kendimizi savunacak kimse yok. Bizim çocukları eğit, {gold} altın toplarız.'],
    success: ['Giden çocuklar, dönen askerler! Köyümüz artık korkmuyor.', 'Annelerin gözyaşı sevince döndü. Sağ ol.'],
    fail: ['Gençlerimizi götürdün ve ancak yarısını geri getirdin.', 'Eğittiğin çocuklar ilk baskında kaçtı. Ne öğrettin onlara?'],
  },
  rival_dispute: {
    givers: ['landowner', 'gang', 'merchant'], days: [8, 18],
    title: ['{target} ile Hesaplaşma', 'Eski Bir Husumet'],
    desc: ['{target} tarlama el koydu, kanunu da yanına aldı. Ona haddini bildir; nasıl yapacağını sana bırakıyorum.', '{target} ile aramızdaki kavga yıllardır sürüyor. Bitir şunu, ama kimse ölmesin. Mümkünse.'],
    success: ['{target} artık bana selam veriyor. Ne dedin ona bilmiyorum, bilmek de istemiyorum.', 'Husumet bitti. Huzur bedava değilmiş; al şu altınları.'],
    fail: ['{target} şimdi bana gülüyor. Senin yüzünden!', 'Kavgayı bitirmedin, büyüttün.'],
  },
  deliver_message: {
    givers: ['lord', 'merchant', 'artisan'], days: [4, 10],
    title: ['{target|e} Mühürlü Mektup', 'Acil Haber'],
    desc: ['Bu mektubu {target|e} {days} gün içinde ulaştır. Mührü bozulursa başın da bozulur.', 'Haberci atı çatladı, mektup hâlâ burada. {town|e} gidip {target|e} teslim eder misin?'],
    success: ['Mektup yerine ulaşmış, cevabı da geldi. Bu iyiliğini unutmam.', 'Zamanında yetiştirdin. Belki de bir savaşı önledin.'],
    fail: ['Mektup geç kaldı. Geç kalan haber, yanlış haberden beterdir.', 'Mühür bozulmuş! Sana bir daha güvenmem.'],
  },
  recruit_troops: {
    givers: ['lord', 'landowner'], days: [10, 20],
    title: ['Sancağa Asker', '{count} Yiğit Lazım'],
    desc: ['{castle} garnizonu eriyip gidiyor. Bana {count} {troops} getir; başına {gold} altın öderim.', 'Savaş yaklaşıyor ve sancağımın altında yeterince kılıç yok. Köyleri dolaş, adam bul.'],
    success: ['İyi adamlar getirmişsin. Surlar şimdi daha güvende.', 'Bu askerlerle bir sefer daha yaparım. Teşekkürler.'],
    fail: ['Söz verdiğin askerler nerede? Surları boş bıraktın.', 'Getirdiklerin ancak tarla bekçisi olur.'],
  },
  protect_village: {
    givers: ['headman'], days: [3, 7],
    title: ['{village|i} Koru', 'Akıncılar Geliyor'],
    desc: ['Gözcüler {enemy} akıncılarının {days} gün içinde geleceğini söylüyor. Köyde kal ve bizi koru, sahip olduğumuz her şey senin.', 'Ambarlarımız dolu, çitlerimiz zayıf. Akıncılar bunu biliyor. Sen de bil ve kal.'],
    success: ['Akıncılar köyün dumanını değil, senin sancağını gördü ve döndü. Bu köy sana borçlu.', 'Çocuklar seni anlatan bir türkü uydurmuşlar bile.'],
    fail: ['Köy yandı. Sen nereye bakıyordun?', 'Ambarlar boş, evler kül. Bir de kahraman dediler sana.'],
  },
  caravan_guard: {
    givers: ['merchant'], days: [6, 14],
    title: ['{town|e} Kervan Yolu', 'Develer ve Denkler'],
    desc: ['Kervanım {town|e} gidiyor, muhafızlarım geçen ay haydutlara kanını verdi. Yanında yürü, kervan sağ salim varsın; {gold} altın senin.', 'Yolda haydutlar konaklıyor diye duydum. {days} gün içinde {town|e} varmalıyız. Bölüğün yanımızda olursa denkler de yerinde kalır, kese de sana dolar: {gold} altın.'],
    success: ['Denkler sapasağlam. Kervancılar arasında adın güvenilir diye anılacak.', 'Yol bitti, can kaybı yok. Bir dahaki sefere yine seni ararım.'],
    fail: ['Kervanım yağmalandı! Bu yolu bir daha seninle yürümem.', 'Yolda bıraktın bizi. Kervancılar unutmaz.'],
  },
  smuggle: {
    givers: ['gang'], days: [5, 12],
    title: ['Gece Yükü', 'Sorgusuz Teslimat'],
    desc: ['Bir sandık var, içine bakmayacaksın. {town|e} götüreceksin, kapıdaki muhafızlara görünmeyeceksin. {gold} altın.', 'Gümrükçüler benim malımdan pay istiyor. Ben de paylaşmayı sevmem. Malı kaçırırsan kârı bölüşürüz.'],
    success: ['Sandık yerine ulaştı ve kimse bir şey görmedi. Tam istediğim gibi.', 'Bu işte iyisin. Belki daha büyük işler konuşuruz.'],
    fail: ['Muhafızlar sandığı açtı. Şimdi ikimizi de arıyorlar. Sağ ol!', 'Mal da gitti, adamlarım da. Bunun hesabını soracağım.'],
  },
  relic_retrieval: {
    givers: ['artisan', 'merchant', 'lord'], days: [15, 30],
    title: ['Kayıp {item}', 'Eski Zamanların Emaneti'],
    desc: ['Atalarımdan kalan {item} {bandits} tarafından çalındı. Onu geri getir; bedeli altınla ölçülmez ama ben ölçeceğim: {gold}.', 'Eski imparatorluk harabelerinde bir {item} olduğu söyleniyor. Bul, getir, adını tarihe yazdırırım.'],
    success: ['{item} yeniden yerinde! Atalarım rahat uyuyacak.', 'Bunun gerçekten var olduğuna inanmamıştım. Sen bir efsanesin.'],
    fail: ['{item} artık bir yabancının ocağını süslüyor. Ve bu senin suçun.', 'Efsaneler peşinden koşanları yutar derler. Seni yutmamış, ama eli boş göndermiş.'],
  },
};
export const QUEST_KINDS = Object.keys(QUESTS);
export const RELATIVES = ['oğlum', 'kızım', 'kardeşim', 'yeğenim', 'çırağım', 'eşim', 'damadım', 'gelinim'];
export const RELICS = ['gümüş kandil', 'kartal mühür', 'tunç kalkan', 'yazma kitap', 'altın kemer', 'ata kılıcı', 'fildişi kutu', 'inci tespih'];

// ---------------------------------------------------------------- BARD SONGS
export const BARD_SONGS = {
  spring: [
    ["Kar eridi dağlardan, dere coştu yatağında,", "Kılıçlar bilendi, atlar şahlandı ahırında.", "Bahar gelir sefer gelir, analar kapıda bekler,", "Kimi döner yüzü gülerek, kimi hiç dönmez meğer."],
    ["Erik dalı çiçek açtı, {place} yollarında,", "Bir yiğit at sürüyor sevdiğinin anısında."],
  ],
  summer: [
    ["Harman yeri toz duman, orak sesi çınlıyor,", "Ekmek pişer tandırda, vergici kapıyı yokluyor."],
    ["Güneş tepeye dikildi, gölge kalmadı ovada,", "Su tulumu boşaldı, sabır kaldı kafada."],
  ],
  autumn: [
    ["Yapraklar sarardı, kuşlar göçtü güneye,", "Ordular kışlağa döner, yaralılar evine."],
    ["Bağ bozumu bitti, küpler doldu şarapla,", "{place} meyhanesinde ozan çalar sabaha kadar."],
  ],
  winter: [
    ["Kar yağar sessizce, ocak tüter derinden,", "Dedeler hikâye anlatır, çocuklar dinler yerinden."],
    ["Kurt ulur dağ başında, nöbetçi üşür surda,", "Bahar gelsin de görelim, kim kalır kim yolda."],
  ],
  legend: [
    ["Derler ki {place} denen yerde bir sır yatar,", "Geceleri taşlar konuşur, rüzgâr ağıt yakar.", "Giden döner mi bilinmez, dönen konuşmaz,", "Ozan da bilmez sonunu, türkü burada durmaz."],
  ],
  chief: [
    ["{name} derler adına, dağlarda gezer,", "Köylü kapısını sürgüler, yolcu yolunu değiştirir.", "Başına {gold} altın konmuş, alan yok hâlâ,", "Bir yiğit çıksa da bitse bu kara bela."],
  ],
  fallen_chief: [
    ["{name} yattı toprağa, dağlar derin bir nefes aldı,", "{winner|in} kılıcı parladı, köylü bayram yaptı."],
  ],
  victory: [
    ['Sabah oldu, borular çaldı {place} ovasında,', '{winner} sancağı yükseldi rüzgârın sırtında.', 'Kaçtı {loser}, kaçtı ardına bakmadan,', 'Kılıçlar sustu, kuzgunlar doydu akşam olmadan.'],
    ['{count} kişiydi gelen, bir avuç kaldı giden,', 'Bu şarkı {winner|in}, ölümü hiç bilmeyen.'],
    ['Atlar köpürdü, mızraklar kırıldı,', '{loser|in} gururu {place|de} yere serildi.'],
  ],
  defeat: [
    ['Kara bir gün doğdu {place} üstüne,', 'Analar ağladı, dağlar düştü yasa.', '{loser} çekildi yaralı, yorgun,', 'Ama ozan der: hikâye burada bitmez daha.'],
    ['Kırık sancak, kırık kalkan, kırık yürek,', '{loser|in} adamları döndü eksik eksik.'],
  ],
  siege: [
    ['Taş taş üstünde durmaz oldu {place} surunda,', '{winner|in} mancınıkları gürledi gece boyunca.', 'Kapılar açıldı, bayrak indi kuleden,', 'Yeni bir efendi var artık bu şehirde.'],
    ['Kırk gün açlık, kırk gün susuzluk,', '{place} düştü, kaldı bir avuç kül.'],
  ],
  tournament: [
    ['{place} meydanında mızraklar kırıldı birer birer,', '{winner} ayakta kaldı, ötekiler hep yerde.'],
    ['Kızlar çiçek attı, beyler kese açtı,', '{winner} şampiyon oldu, adı ufuklara kaçtı.'],
  ],
  hero: [
    ['Kimdir bu yolcu, tozlu pelerinli?', 'Adı {player}, yüreği demirli.', 'Köylü sever onu, eşkıya korkar,', 'Gittiği yerde bir şafak parlar.'],
    ['{player} geçti buradan, iz bıraktı taşta,', 'Bir gün türküler yazılacak bu savaşta.'],
  ],
  death: [
    ['Toprak aldı {name|i}, gök ağladı,', 'Atı başsız döndü, kılıcı kınsız.', 'Bir sancak indi, bir ocak söndü,', 'Ozanlar susmaz, ama yürek yorgun.'],
  ],
  betrayal: [
    ['Ekmeğini yediği sofraya hançer sapladı,', '{name}, yemini yel gibi savurdu.', 'Kim inanır şimdi bir beyin sözüne,', 'Ne zaman ki kılıç döner sahibinin yüzüne.'],
  ],
  romance: [
    ['{name} baktı, bir bakışta tutuldu,', 'Savaşın ortasında bir gönül kuruldu.', 'Kılıçlar kınında, sözler dudakta,', 'Düğün davulu çalar yakında uzakta.'],
  ],
};

// ---------------------------------------------------------------- TOURNAMENT
export const TOURNAMENT_LINES = {
  open: ['Duyduk duymadık demeyin! {town} turnuvası başlıyor! Ödül {gold} altın ve şan!', 'Ey ahali! Bugün {town} meydanında yiğitler yiğitliğini, korkaklar korkaklığını gösterecek!', 'Bayraklar asıldı, kum serildi, kalabalık toplandı. Savaşçılar meydana!'],
  round: ['{round}. tur başlıyor! {a} ile {b} karşı karşıya!', 'Sıradaki eşleşme: {a} ve {b}! Bahisler açık!', 'Meydana çıkıyorlar: {a} sağdan, {b} soldan!'],
  hit: ['Ne darbe! {a} sendeledi!', 'Kalabalık ayağa kalktı! {a} tam isabet aldı!', 'Kalkan yarıldı, ama {a} hâlâ ayakta!', 'Ah! O darbe kemikte bitti!'],
  down: ['{a} kuma düştü! Kalkamıyor!', 'Ve {a} yerde! Hakem eli kaldırıyor!', '{a} teslim oluyor! Bugün onun günü değil.'],
  win: ['Galip {a}! Kalabalık adını haykırıyor!', '{a} bir tur daha atladı. Bu gidişle kimse durduramaz!'],
  final: ['Ve işte büyük final! Bu meydanda sadece biri ayakta kalacak!', 'İki savaşçı kaldı, iki efsane doğabilir, ama yalnızca bir şampiyon!'],
  champion: ['{town} turnuvasının şampiyonu: {a}! Altınlar, çiçekler, şan onun!', 'Tarihe yazın! {a}, {town} şampiyonu!'],
  playerWin: ['{player}! {player}! Kalabalık senin adını haykırıyor!', 'Bu meydanda böyle bir dövüş görülmedi, {player}! Ödül senin!'],
  playerLose: ['Bugün kum seni sevmedi, {player}. Ama kalabalık yine de alkışlıyor.', 'Düştün ama onurunla düştün. Bir dahaki sefere!'],
};

// ---------------------------------------------------------------- BATTLE CHRONICLE
export const BATTLE_LINES = {
  victory: ['{winner}, {place} yakınlarında {loser|i} bozguna uğrattı.', '{place} ovasında {winner|in} sancağı galip geldi; {loser} çekilmek zorunda kaldı.', '{winner}, {count} adamıyla {loser|in} saflarını dağıttı.', 'Akşam çöktüğünde {place} {winner|in} elindeydi.'],
  defeat: ['{loser}, {place|de} ağır bir yenilgi aldı.', '{winner} karşısında tutunamayan {loser}, ölülerini bile toplayamadan çekildi.', '{loser|in} ordusu {place|de} dağıldı; sağ kalanlar ormana kaçtı.'],
  siegeWon: ['{place} surları {winner|in} saldırısıyla düştü.', 'Kuşatmanın {days}. gününde {place} kapıları açıldı ve {winner} şehre girdi.', '{winner} merdivenleri dayadı, burçları aldı, {place|i} ele geçirdi.'],
  siegeLost: ['{place} surları dayandı; {loser} ağır kayıplarla geri çekildi.', 'Kuşatma kulesi yandı, merdivenler devrildi: {place} düşmedi.'],
  raid: ['{winner|in} akıncıları {place|i} yağmaladı.', '{place} köyü yakıldı; ambarlar boşaltıldı, sürüler götürüldü.', 'Duman sütunları {place} üzerinde yükseldi.'],
  ambush: ['{winner}, {place} geçidinde pusu kurdu ve {loser|i} hazırlıksız yakaladı.', 'Ormandan yağan oklar {loser|in} kolunu ikiye böldü.'],
  flee: ['{loser}, {winner|in} ordusunu görünce savaşmadan kaçtı.', 'Toz bulutu ufukta kayboldu; {loser} kaçmayı seçmişti.'],
  heavyLosses: ['Zafer kazanıldı ama bedeli ağırdı: {count} yiğit toprağa verildi.', 'Kazanan da kaybeden de ölülerini saymaktan yoruldu.'],
  captured: ['{name}, savaştan sonra esir düştü.', '{name} zincire vuruldu ve {winner|in} ardından yürütüldü.'],
  slain: ['{name} savaş alanında düştü. Adı türkülerde yaşayacak.'],
};

// ---------------------------------------------------------------- SETTLEMENTS
// prosperity bands: poor | modest | rich
export const SETTLEMENT_DESC = {
  town: {
    steppe: {
      poor: '{name}, rüzgârın savurduğu keçe çadırlar ve yarı yıkık bir kerpiç surdan ibaret. Pazarın yarısı boş, atlar bile zayıf.',
      modest: '{name}, kervan yollarının kesiştiği bir konak kenti. Keçe otağlar ile kerpiç hanlar yan yana; pazarda kımız ve deri kokusu.',
      rich: '{name}, bozkırın altın tokası. Ak keçeli otağlar, mavi çinili kervansaraylar ve dörtnala gelen ulakların tozu hiç dinmiyor.' },
    north: {
      poor: '{name}, çamurlu sokaklar ve kararmış çim çatılı ahşap evler. Limanda çürümüş tekneler, sokakta aç köpekler.',
      modest: '{name}, fiyortun ağzında kurulmuş hareketli bir liman. Balık, katran ve tuz kokusu; meyhanelerde destanlar.',
      rich: '{name}, ejderha başlı gemilerin yuvası. Uzun salonların oyma kirişlerinde altın parlıyor, rıhtımda yabancı diller konuşuluyor.' },
    west: {
      poor: '{name}, eğri büğrü sokaklar ve yıkık bir şatonun gölgesinde sinmiş bir kasaba. Kapıdaki muhafız bile uykulu.',
      modest: '{name}, arduvaz çatılar ve taş köprülerle süslü düzenli bir kasaba. Lonca bayrakları, çan sesleri, kalabalık bir pazar.',
      rich: '{name}, sivri kuleleri ve renkli camlı salonlarıyla batının gururu. Loncaların sarayları şövalyelerinkine taş çıkarıyor.' },
    desert: {
      poor: '{name}, kumun yuttuğu bir kerpiç kent. Kuyuların yarısı kurumuş, çarşıda sinekten başka müşteri yok.',
      modest: '{name}, hurmalıkların arasında beyaz düz damlı evler. Avlularda çeşmeler, çarşıda baharat ve pazarlık sesi.',
      rich: '{name}, çölün incisi. Kubbeli çarşılar, mozaikli avlular, gece boyunca yanan kandiller ve dünyanın dört bir yanından tüccarlar.' },
    empire: {
      poor: '{name}, eski görkeminin enkazında yaşayan bir şehir. Mermer sütunlar devrilmiş, su kemerleri çatlamış.',
      modest: '{name}, kiremit çatılar, taş döşeli caddeler ve hâlâ işleyen bir hamam. İmparatorluk hatırası her köşede.',
      rich: '{name}, mozaikli meydanları, mor sancakları ve devasa kubbesiyle eski imparatorluğun yaşayan kalbi.' },
    forest: {
      poor: '{name}, bataklığa gömülmüş ahşap kazıklar ve sazdan damlar. Duman her yerde, umut hiçbir yerde.',
      modest: '{name}, kalın kütüklerden çitlerle çevrili bir kent. Soğan kubbeli bir kule, bal ve kürk satan bir pazar.',
      rich: '{name}, oyma kapıları ve yaldızlı kubbeleriyle ormanın tacı. Kürk tüccarları, demirciler ve ozanlar kapıda sıra bekliyor.' },
    highland: {
      poor: '{name}, kayalık bir yamaca tutunmuş taş kulübeler. Sis hiç kalkmıyor, insanlar da gülmüyor.',
      modest: '{name}, taş surlar ve sazdan çatılarla dolu sert ama sıcak bir kent. Meydanda gayda ve kavga eksik olmaz.',
      rich: '{name}, klanların buluştuğu büyük kale kenti. Ziyafet salonlarında yüz ocak yanıyor, sokaklar sığır ve gümüşle dolu.' },
  },
  village: {
    steppe: {
      poor: '{name}, birkaç yırtık çadır ve sürüsü erimiş bir oba.',
      modest: '{name}, otlakta kurulmuş huzurlu bir oba; yılkılar ve koyun sürüleri ufka kadar uzanıyor.',
      rich: '{name}, beyaz keçe çadırların gerdanlık gibi dizildiği varlıklı bir oba. Atlar parlak, çocuklar tombul.' },
    north: {
      poor: '{name}, kayalara sığınmış birkaç çim damlı kulübe; ağlar boş, ocaklar soğuk.',
      modest: '{name}, kıyıda balıkçı teknelerinin sıralandığı sakin bir köy.',
      rich: '{name}, büyük bir uzun salonun etrafında toplanmış zengin bir köy; tuzlu balık fıçıları taşıyor.' },
    west: {
      poor: '{name}, toprak ağasının borcu altında ezilen çamurlu bir köy.',
      modest: '{name}, küçük bir şapel, bir değirmen ve sıra sıra tarlalar.',
      rich: '{name}, taş evleri ve dolu ambarlarıyla bolluk içinde bir köy; panayırı uzaklardan ziyaretçi çekiyor.' },
    desert: {
      poor: '{name}, kuyusu acılaşmış, hurmaları kurumuş bir vaha köyü.',
      modest: '{name}, hurma ağaçlarının gölgesinde düz damlı kerpiç evler.',
      rich: '{name}, su kanallarıyla yeşillenmiş bereketli bir vaha; bahçelerden nar ve baharat kokusu taşıyor.' },
    empire: {
      poor: '{name}, eski bir villanın yıkıntıları arasına sıkışmış bir köy.',
      modest: '{name}, zeytinlikler ve bağlarla çevrili kiremit damlı bir köy.',
      rich: '{name}, mermer çeşmesi ve geniş bağlarıyla taşradaki bir saray gibi.' },
    forest: {
      poor: '{name}, ormanın içinde unutulmuş birkaç kütük ev.',
      modest: '{name}, açıklıkta kurulmuş, çitlerle çevrili sıcak bir köy; arılar vızıldıyor.',
      rich: '{name}, oyma evleri ve dolu ambarlarıyla ormanın en zengin köyü.' },
    highland: {
      poor: '{name}, rüzgâra ve sise teslim olmuş taş kulübeler.',
      modest: '{name}, vadinin dibinde sığır sürüleri ve dumanı tüten ocaklar.',
      rich: '{name}, bir klan reisinin konağı etrafında büyümüş varlıklı bir yayla köyü.' },
  },
};
export function prosperityBand(prosperity, kind = 'town') {
  const p = prosperity || 0;
  const [lo, hi] = kind === 'village' ? [250, 700] : [2500, 6000];
  return p < lo ? 'poor' : p < hi ? 'modest' : 'rich';
}
export function describeSettlement(kind, culture, prosperity, vars) {
  const k = SETTLEMENT_DESC[kind] || SETTLEMENT_DESC.town;
  const c = k[culture] || k.west;
  return fill(c[prosperityBand(prosperity, kind)], vars);
}

// ---------------------------------------------------------------- CHARACTER CREATION
// attrs keys: might, aim, grit, cunning, heart, mind. skills keys: skill ids from skills.js.
export const BACKGROUNDS = {
  origin: {
    steppe: { title: 'Bozkırda Doğdun', text: 'Bir oba çadırında, at kişnemeleri arasında doğdun. Yürümeyi öğrenmeden önce ata binmeyi öğrendin.', attrs: { grit: 1 }, skills: { riding: 20, bow: 10 } },
    north: { title: 'Fiyortlarda Doğdun', text: 'Tuzlu rüzgâr ve uzun kışlar arasında, kürek çeken ellerin yanında büyüdün.', attrs: { might: 1 }, skills: { athletics: 15, twoHanded: 10, throwing: 5 } },
    west: { title: 'Batı Ovalarında Doğdun', text: 'Çan sesleri, şato gölgeleri ve sonsuz tarlalar; dünya sana düzenli ve katı göründü.', attrs: { might: 1 }, skills: { oneHanded: 10, crossbow: 10, riding: 10 } },
    desert: { title: 'Vahada Doğdun', text: 'Kumun ortasında bir yeşil ada; kervanlar senin masallarındı, yıldızlar haritan.', attrs: { cunning: 1 }, skills: { riding: 10, throwing: 10, trade: 10 } },
    empire: { title: 'Eski İmparatorluk Topraklarında Doğdun', text: 'Yıkık sütunlar ve hâlâ ayakta duran yasalar arasında, büyük bir geçmişin gölgesinde büyüdün.', attrs: { mind: 1 }, skills: { polearm: 10, engineering: 10, steward: 10 } },
    forest: { title: 'Ormanda Doğdun', text: 'Kütük evler, ayı hikâyeleri ve kurt ulumaları... Orman sana hem anne hem öğretmen oldu.', attrs: { aim: 1 }, skills: { bow: 10, scouting: 15, polearm: 5 } },
    highland: { title: 'Yaylada Doğdun', text: 'Sisli dağlar, sert klanlar ve sığır baskınları. Sabır ve öfkeyi aynı anda öğrendin.', attrs: { grit: 1 }, skills: { athletics: 10, bow: 10, twoHanded: 10 } },
  },
  childhood: [
    { id: 'herder', title: 'Çoban Çocuğu', text: 'Sürüleri kurtlardan korudun; sapanla taş atmayı, yıldızlarla yön bulmayı öğrendin.', cultureText: { steppe: 'At sürülerini otlağa götürdün; tay gibi koştun, kartal gibi baktın.', highland: 'Sisli yamaçlarda keçilerin peşinden tırmandın.' }, attrs: { aim: 1 }, skills: { throwing: 10, scouting: 10, riding: 5 } },
    { id: 'smith', title: 'Demirci Çırağı', text: 'Örsün başında büyüdün. Kömür karası ellerin ve çelik sesine alışkın kulakların var.', attrs: { might: 1 }, skills: { smithing: 20, oneHanded: 5 } },
    { id: 'merchant_child', title: 'Tüccar Evladı', text: 'Babanın tezgâhında tartıyı, pazarlığı ve gülümseyerek yalan söylemeyi öğrendin.', cultureText: { desert: 'Babanın kervanında baharat kokuları arasında büyüdün.', empire: 'Babanın deposunda eski imparatorluk sikkelerini saydın.' }, attrs: { heart: 1 }, skills: { trade: 15, charm: 10 } },
    { id: 'noble_child', title: 'Konak Çocuğu', text: 'Soylu bir ailenin küçük oğlu ya da kızı olarak, hocalardan ders, seyislerden at bilgisi aldın.', cultureText: { west: 'Şatonun avlusunda tahta kılıçla şövalyecilik oynadın.', north: 'Uzun salonda yarlın dizinin dibinde destanlar dinledin.' }, attrs: { heart: 1 }, skills: { leadership: 10, riding: 10, oneHanded: 5 } },
    { id: 'street', title: 'Sokak Çocuğu', text: 'Kentin arka sokaklarında büyüdün. Kese kesmeyi, kaçmayı ve kimseye güvenmemeyi öğrendin.', attrs: { cunning: 1 }, skills: { roguery: 15, athletics: 10 } },
    { id: "foundling", title: "Kimsesiz", text: "Bir tapınağın basamaklarına bırakıldın. Rahiplerin çorbası, dilencilerin masalları ve soğuk taşlar seni büyüttü; anneni de babanı da hiç tanımadın.", attrs: {heart: 1}, skills: {medicine: 10, charm: 10}, note: "Ailen yok: ne yardım eden ne de yük olan." },
    { id: "fisher", title: "Balıkçı Çocuğu", text: "Ağ örmeyi, fırtınayı kokusundan tanımayı ve sabırla beklemeyi öğrendin. Ellerin tuzdan çatlak, gözlerin ufka alışkın.", cultureText: {north: "Babanın teknesinde, buzlu fiyort sularında kürek çektin.", desert: "Vahanın kuyusundan değil, uzak bir kıyının tuzlu sularından geçindin."}, attrs: {grit: 1}, skills: {athletics: 10, throwing: 10} },
    { id: "farmhand", title: "Köylü Çocuğu", text: "Şafaktan akşama tarlada çalıştın. Sırtın güçlü, sabrın derin; bir yılın emeğinin bir dolu yağmuruyla gidebileceğini erken öğrendin.", attrs: {might: 1}, skills: {athletics: 10, steward: 5, polearm: 5} },
    { id: "stable", title: "Seyis Çocuğu", text: "Bir hanın ahırında büyüdün. Atların huyunu insanlarınkinden iyi bilirsin; tekme yemeden nala çivi çakmayı da.", cultureText: {steppe: "Bir obanın yılkı sürüsünde, tayların arasında büyüdün."}, attrs: {grit: 1}, skills: {riding: 20} },
    { id: "miner", title: "Maden Çocuğu", text: "Dağın karnında, kandil ışığında taş taşıdın. Karanlıktan korkmazsın; bir dikmenin ne zaman çökeceğini sesinden anlarsın.", attrs: {might: 1}, skills: {engineering: 10, athletics: 10} },
  ],
  youth: [
    { id: 'caravan', title: 'Kervanlarla Yol Aldın', text: 'Bir kervana katıldın; hanları, geçitleri ve kervan yağmacılarını tanıdın.', attrs: { grit: 1 }, skills: { trade: 10, riding: 10, scouting: 5 } },
    { id: 'guard', title: 'Kent Muhafızı Oldun', text: 'Kapılarda nöbet tuttun, sarhoşları ayırdın, ilk kanını bir hırsızla döktün.', attrs: { might: 1 }, skills: { polearm: 15, tactics: 5, crossbow: 5 } },
    { id: 'hunter', title: 'Avcıya Çıraklık Ettin', text: 'Yaşlı bir avcının peşinde iz sürmeyi, sessizce beklemeyi ve tek okla öldürmeyi öğrendin.', cultureText: { forest: 'Kurt avcılarının peşinde kış ormanlarını dolaştın.', steppe: 'Kartalla av yapan bir ihtiyarın yanında atlı avcılığı öğrendin.' }, attrs: { aim: 1 }, skills: { bow: 15, scouting: 10 } },
    { id: 'scholar', title: 'Kâtiplerin Yanında Okudun', text: 'Bir medresede, bir manastırda ya da bir saray kâtibinin yanında okumayı, hesap yapmayı, ilaç hazırlamayı öğrendin.', attrs: { mind: 1 }, skills: { medicine: 10, steward: 10, engineering: 5 } },
    { id: 'gang', title: 'Bir Çeteye Katıldın', text: 'Gençlik öfkesi seni yanlış insanların yanına sürükledi. Yol kesmeyi, pazarlık etmeyi ve sırtını duvara vermeyi öğrendin.', attrs: { cunning: 1 }, skills: { roguery: 10, oneHanded: 10, charm: 5 } },
    { id: "squire", title: "Silahtarlık Yaptın", text: "Bir beyin silahlarını taşıdın, atını tımar ettin, ilk mızrağını onun yanında kırdın. Saygıyı ve kibri aynı sofrada gördün.", cultureText: {steppe: "Bir beyin nökeri oldun; at sırtında uyumayı, ok yağmurunda gülmeyi öğrendin.", north: "Bir yarlın kalkan taşıyıcısı oldun; kalkan duvarında ilk kez o zaman durdun."}, attrs: {might: 1}, skills: {riding: 10, polearm: 10, oneHanded: 5} },
    { id: "sailor", title: "Gemilerde Çalıştın", text: "Bir tüccar gemisinde halat çektin, korsan bayrağı gördün, üç limanda üç ayrı dil öğrendin.", attrs: {grit: 1}, skills: {athletics: 15, trade: 5, throwing: 5} },
    { id: "wrestler", title: "Panayır Güreşçisi", text: "Panayır meydanlarında yağlanıp güreştin. Omuzların yere geldi, ama her seferinde kalktın; kalabalık seni sevdi.", attrs: {might: 1}, skills: {athletics: 15, charm: 5, oneHanded: 5} },
    { id: "performer", title: "Cambazlarla Gezdin", text: "Bir cambaz topluluğuyla köy köy dolaştın: hokkabazlık, bıçak atmak ve bir kalabalığın ruhunu okumak.", attrs: {cunning: 1}, skills: {throwing: 15, charm: 10} },
    { id: "pilgrim", title: "Kutsal Yollarda Yürüdün", text: "Uzak bir türbeye yürüyen kalabalıklara katıldın. Yolda hastalara baktın, yolunu kaybedenlere yol gösterdin.", attrs: {heart: 1}, skills: {scouting: 10, medicine: 10} },
  ],
  adulthood: [
    { id: 'mercenary', title: 'Paralı Asker', text: 'Bir bölüğe yazıldın, üç savaş gördün, iki efendi değiştirdin. Kılıç ekmek, ekmek kılıçtır.', attrs: { might: 1 }, skills: { oneHanded: 10, tactics: 10, leadership: 10 }, gold: 150 },
    { id: 'trader', title: 'Gezgin Tüccar', text: 'Kendi kervanını kurdun. Biri battı, biri kurtuldu; ama hesabını hiç şaşırmadın.', attrs: { heart: 1 }, skills: { trade: 20, charm: 10 }, gold: 600 },
    { id: 'scout', title: 'Öncü Atlı', text: 'Bir beyin ordusunda öncülük ettin; düşmanı ilk sen gördün, ilk sen kaçtın, ilk sen döndün.', attrs: { cunning: 1 }, skills: { scouting: 15, riding: 10, bow: 5 } },
    { id: 'courtier', title: 'Saray Adamı', text: 'Bir soylunun hizmetinde mektup yazdın, ziyafet düzenledin, entrikaları dinledin.', attrs: { heart: 1 }, skills: { charm: 15, steward: 10, leadership: 5 }, renown: 20 },
    { id: 'smuggler', title: 'Kaçakçı', text: 'Gümrüksüz yollar, gece yükleri ve rüşvet yemiş muhafızlar. Kanunun açıklarını kanundan iyi bildin.', attrs: { cunning: 1 }, skills: { roguery: 15, trade: 10, athletics: 5 }, gold: 300 },
    { id: 'healer', title: 'Sefer Hekimi', text: 'Savaş alanlarının ardında yaraları dikip kemik bağladın; ölümün yüzüne herkesten çok baktın.', attrs: { mind: 1 }, skills: { medicine: 20, steward: 5, engineering: 5 } },
    { id: "homeless", title: "Evsiz Dilenci", text: "Her şeyini kaybettin. Köprü altlarında uyudun, kapı önlerinde sadaka topladın. Ama sokaklar sana kimsenin bilmediği şeyleri öğretti: kim yalan söyler, kim cömerttir, hangi kapı gece açık kalır.", attrs: {grit: 1, cunning: 1}, skills: {athletics: 15, roguery: 15, charm: 15, scouting: 10}, gold: -960, troops: -4, goods: {grain: -5, meat: -3}, kit: ["club", "rags"], note: "Zor başlangıç: paçavralar, bir sopa, iki dilenci yoldaş ve neredeyse boş bir kese." },
    { id: "heir", title: "Varlıklı Mirasçı", text: "Babandan kalan bir servet ve adını bilen bir şehir. Altın kapıları açar, ama kılıç tutmayı öğretmez; yolun asıl sınavını henüz vermedin.", attrs: {heart: 1}, skills: {steward: 10, charm: 10, riding: 10}, gold: 2400, renown: 35, troops: 4, goods: {horses: 2, wine: 2}, kitTier: 2, note: "Savaş deneyimin az; dolu kesen de eşkıyanın gözünde." },
    { id: "farmer", title: "Toprak Sahibi Köylü", text: "Kendi tarlanı sürdün, ambarını doldurdun. Kıtlık yılında köy sana güvendi; sen de yükü taşımayı öğrendin.", attrs: {grit: 1}, skills: {steward: 15, polearm: 10, athletics: 5}, goods: {grain: 12, cheese: 3} },
    { id: "hermit", title: "İnzivadaki Bilge", text: "Yıllarca bir dağ inzivasında yaşadın: sessizlik, şifalı otlar ve kimsenin okumadığı el yazmaları. Dünyaya döndün, çünkü öğrendiklerin içine sığmadı.", attrs: {mind: 1}, skills: {medicine: 15, engineering: 10, steward: 5} },
    { id: "outlaw", title: "Eski Haydut", text: "Bir zamanlar yol kestin. Sonra çetenin reisini kendi ellerinle gömdün ve kaçtın. Bazı ormanlarda adın hâlâ fısıltıyla anılır.", attrs: {might: 1}, skills: {oneHanded: 10, roguery: 10, scouting: 10}, gold: 200 },
    { id: "pitfighter", title: "Çukur Dövüşçüsü", text: "Han bodrumlarında, bahisçilerin bağırışları arasında para için dövüştün. Kırık burnun ve hiç düşmeyen çenen var.", attrs: {might: 1}, skills: {twoHanded: 15, athletics: 10}, gold: 120 },
  ],
  // Event that set you on the road (cosmetic + small bonus)
  calling: [
    { id: 'revenge', title: 'İntikam', text: 'Ailen eşkıyaların elinde can verdi. Kardeşlerin dağıldı. Yollara düştün, çünkü bir hesabın var.', skills: { tactics: 5, oneHanded: 5 } },
    { id: 'wanderlust', title: 'Ufkun Çağrısı', text: 'Bir sabah kalktın ve ufuk seni çağırdı. Arkanda bırakacak pek bir şey yoktu.', skills: { scouting: 5, riding: 5 } },
    { id: 'exile', title: 'Sürgün', text: 'Yapmadığın ya da yaptığın bir şey yüzünden yurdundan kovuldun. Artık geri dönmek için bir neden arıyorsun.', skills: { roguery: 5, charm: 5 } },
    { id: 'ambition', title: 'Hırs', text: 'Bir sancağın, bir kalenin, belki bir tahtın hayalini kuruyorsun. Kimse sana bunu veremez; sen alacaksın.', skills: { leadership: 5, trade: 5 } },
    { id: "oath", title: "Yemin", text: "Ölmekte olan birine bir söz verdin. O söz seni yola çıkardı ve tutulana dek bırakmayacak.", skills: {leadership: 5, charm: 5} },
    { id: "lostlove", title: "Kayıp Sevda", text: "Sevdiğin biri bir kervanla uzaklara gitti ve dönmedi. Her handa onun adını soruyorsun.", skills: {scouting: 5, charm: 5} },
    { id: "prophecy", title: "Falcının Sözü", text: "Yaşlı bir kadın avucuna bakıp \"Sancağın çok uzaklardan görünecek\" dedi. Güldün; ama aklından hiç çıkmadı.", skills: {leadership: 5, tactics: 5}, renown: 5 },
    { id: "debt", title: "Ödenmemiş Hesap", text: "Bir zamanlar biri ailene büyük bir borç bıraktı ve ortadan kayboldu. O hesabı kapatmadan rahat yok.", skills: {trade: 5, roguery: 5}, gold: 100 },
    { id: "captivity", title: "Tutsaklıktan Kaçış", text: "Yağmacılar seni yakalayıp sattılar. Bir gece zincirini kırdın ve karanlığa koştun. Özgürlüğünü bir daha kimseye bırakmayacaksın.", skills: {athletics: 5, oneHanded: 5} },
  ],
};

// ---------------------------------------------------------------- WANDERERS (companions)
// {name} and {hometown} filled elsewhere. skills: suggested bonuses; cls: preferred battle role.
const FIRST_WANDERERS = [
  { id: 'disgraced_knight', title: 'Onuru Kırık Şövalye', cultures: ['west', 'empire'], cls: 'hcav', skills: { riding: 80, polearm: 90, leadership: 50 },
    text: '{name}, {hometown|in} şövalyelerindendi. Bir turnuvada efendisinin oğlunu öldürdü; kaza mıydı, kıskançlık mı, kimse bilmiyor. Şimdi zırhını satmamak için açlığa katlanıyor.',
    hire: 'Bir efendi daha arıyorum. Bu kez sırtımı dönmeyeceğim birini.' },
  { id: 'horse_archer', title: 'Sürgün Atlı Okçu', cultures: ['steppe'], cls: 'harc', skills: { bow: 100, riding: 110, scouting: 60 },
    text: '{name}, obasının beyine kafa tuttuğu için atıyla birlikte bozkıra salıverildi. Yayından başka dostu, rüzgârdan başka evi yok.',
    hire: 'Bana bir at ve bir hedef ver; gerisini düşünme.' },
  { id: 'healer', title: 'Gezgin Hekim', cultures: null, cls: 'arc', skills: { medicine: 120, steward: 40, charm: 30 },
    text: '{name}, {hometown|in} şifahanesinde yetişti ama bir veba yılında herkesin öldüğü yerde tek başına hayatta kaldı. O günden beri ölümü ardında bırakmak için yol yürüyor.',
    hire: 'Yaralıların varsa, benim de yolum seninle.' },
  { id: 'smuggler', title: 'Eski Kaçakçı', cultures: ['desert', 'empire', 'west'], cls: 'skirm', skills: { roguery: 110, trade: 60, throwing: 50 },
    text: '{name}, yıllarca gümrükçülerin burnunun dibinden mal geçirdi. Sonra ortağı onu sattı. Şimdi ortağını ve kayıp malını arıyor.',
    hire: 'Kapalı kapıları açarım, açık kapılardan da sessizce çıkarım.' },
  { id: 'berserker', title: 'Kurt Postlu', cultures: ['north'], cls: 'inf', skills: { twoHanded: 120, athletics: 80 },
    text: '{name}, bir savaşta tek başına bir kalkan duvarını yardığı söylenen bir savaşçı. Ama o günden beri gece uyuyamıyor; kâbuslarını kılıçla susturuyor.',
    hire: 'Savaşa gidiyor musun? Güzel. Ben de.' },
  { id: 'scholar', title: 'Kitapsız Kâtip', cultures: ['empire', 'desert'], cls: 'xbow', skills: { engineering: 100, steward: 80, crossbow: 40 },
    text: '{name}, bir sarayın kütüphanesinde mancınık hesapları yapardı. Kütüphane yandı, saray düştü. Şimdi bildiklerini satacak bir efendi arıyor.',
    hire: 'Bir kaleyi kılıçla değil, hesapla düşürürüm.' },
  { id: 'hunter', title: 'Kurt Avcısı', cultures: ['forest', 'north', 'highland'], cls: 'arc', skills: { bow: 110, scouting: 100, athletics: 40 },
    text: '{name}, {hometown} ormanlarında büyüdü. Köyünü basan eşkıyaların izini üç yıl sürdü; sonuncusunu geçen kış buldu. Şimdi ne yapacağını bilmiyor.',
    hire: 'İz sürmeyi bilirim. İstersen düşmanının izini de sürerim.' },
  { id: 'clan_champion', title: 'Klansız Şampiyon', cultures: ['highland'], cls: 'inf', skills: { twoHanded: 100, oneHanded: 70, leadership: 40 },
    text: '{name}, klanının düello şampiyonuydu. Bir düelloyu kaybetmeyi reddetti ve klanını kaybetti. Gururundan başka bir şeyi kalmadı.',
    hire: 'Bir klanım yok. Belki senin sancağın olur.' },
  { id: 'merchant_widow', title: 'Dul Tüccar', cultures: null, cls: 'cav', skills: { trade: 110, charm: 80, steward: 50 },
    text: '{name}, kocasının kervanını kocası öldükten sonra on yıl yönetti. Sonra borç verenler her şeyi aldı. Ama hesabı onlardan iyi bilir.',
    hire: 'Senin kesenle benim aklım; birlikte çok kazanırız.' },
  { id: 'deserter', title: 'Lejyon Firarisi', cultures: ['empire', 'west'], cls: 'shield', skills: { oneHanded: 90, tactics: 80, polearm: 50 },
    text: '{name}, yirmi yıl lejyonda hizmet etti. Vaat edilen toprak verilmeyince kartalını yere atıp yürüdü. Peşinde hâlâ adamlar var.',
    hire: 'Düzen bilirim, disiplin bilirim. Ama bir daha karşılıksız savaşmam.' },
  { id: 'bard', title: 'Gezgin Ozan', cultures: null, cls: 'skirm', skills: { charm: 120, leadership: 60, throwing: 30 },
    text: '{name}, yüz hanın sofrasında yüz destan söyledi. Şimdi kendi destanını yazacak bir kahraman arıyor; sen olabilirsin.',
    hire: 'Sen savaş, ben anlatayım. Ün dediğin anlatılınca büyür.' },
  { id: 'desert_rider', title: 'Kum Atlısı', cultures: ['desert'], cls: 'cav', skills: { riding: 100, polearm: 80, scouting: 70 },
    text: '{name}, emirinin en hızlı ulağıydı. Bir gün götürdüğü mektubu okudu; içinde kendi ölüm fermanı yazıyordu. O günden beri kaçıyor.',
    hire: 'Çölün her kuyusunu bilirim. Ve her kuyuda bir düşmanım var.' },
  { id: 'smith', title: 'Kaçak Demirci', cultures: ['north', 'highland', 'forest'], cls: 'inf', skills: { smithing: 120, oneHanded: 60, athletics: 50 },
    text: '{name}, loncasının sırrını, hareli çeliğin yapılışını çalmakla suçlandı. Doğru mu? Kılıcına bak da sen karar ver.',
    hire: 'Bana bir örs bul, ben de sana çelik dövülmüş bir ordu.' },
  { id: 'noble_runaway', title: 'Kaçak Soylu', cultures: null, cls: 'cav', skills: { leadership: 90, charm: 70, riding: 60 },
    text: '{name}, istemediği bir evlilikten kaçıp {hometown|den} ayrıldı. Ailesi peşinde, servetiyse geride kaldı.',
    hire: 'Soyumu unuttum, ama adamlara nasıl buyurulacağını unutmadım.' },
  { id: 'spy', title: 'Eski Casus', cultures: null, cls: 'skirm', skills: { roguery: 90, scouting: 90, tactics: 60 },
    text: '{name}, üç ayrı hükümdar için casusluk yaptı ve üçüne de yalan söyledi. Şimdi dördüncüsünü arıyor; belki bu kez dürüst olur.',
    hire: 'Kimin ne düşündüğünü bilmek istemez misin?' },
  { id: 'engineer', title: 'Sur Ustası', cultures: ['west', 'empire', 'highland'], cls: 'xbow', skills: { engineering: 120, crossbow: 70, steward: 40 },
    text: '{name}, {hometown} surlarını inşa eden ustanın oğlu. Surlar ilk kuşatmada düştü; babası asıldı. Şimdi yıkılmayan bir kale inşa etmek istiyor.',
    hire: 'Bana taş ve zaman ver, sana yıkılmaz bir duvar vereyim.' },
];
export const WANDERERS = [...FIRST_WANDERERS, ...MORE_WANDERERS];
