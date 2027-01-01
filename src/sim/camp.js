// The camp: wait outside a settlement long enough and the company pitches tents, posts a watch and drives
// stakes. A pitched camp heals faster, keeps spirits up and makes a night raid less tempting. Now and then,
// at the fire after dark, something happens that asks for a word from you: never more than once in three days,
// always one card with two or three answers, and always skippable.

import { MORE_CAMP_EVENTS } from '../data/campEvents.js';

export const CAMP_HOURS = 4; // hours of waiting before the tents go up
export function campState(g, p) {
  const now = g.day * 24 + g.hour;
  if (!g.player.waiting || p.inSettlement || p.prisonerHold || g.player.enlisted || g._sailing) { g.player.campSince = 0; return null; }
  if (!g.player.campSince) g.player.campSince = now;
  return now - g.player.campSince >= CAMP_HOURS ? 'pitched' : 'pitching';
}
export function isPitched(g) {
  const p = g.parties?.[g.player.partyId];
  return !!(g.player.campSince && g.player.waiting && !g.player.enlisted && !g._sailing &&
    !p?.inSettlement && !p?.prisonerHold && g.day * 24 + g.hour - g.player.campSince >= CAMP_HOURS);
}
export const CAMP_HEAL = 1.5, CAMP_MORALE = 3, CAMP_GUARD = 1.25; // bandits want this much more strength to try a fortified camp

// Fireside events. Each choice: text shown after, and effects { morale, honor, mercy, generosity, valor, gold, relComp }.
export const CAMP_EVENTS = [
  { id: 'bread', title: 'Kayıp ekmek', text: 'Erzak sandığından iki somun eksik. Nöbetçiler genç bir acemiyi gösteriyor; adam yere bakıyor, yanakları kızarmış.',
    choices: [
      { label: 'Herkesin önünde cezalandır', fx: { morale: -2, mercy: -2, honor: 1 }, after: 'Çocuk sopayı yiyor. Kimse bir daha sandığa elini sürmeyecek, ama ateşin başı sessiz.' },
      { label: 'Kenara çek, neden yaptığını sor', fx: { morale: 2, mercy: 2 }, after: 'Köyde açlıktan ölen kardeşleri için saklıyormuş. Payından kesiyorsun; adam sana minnetle bakıyor.' },
      { label: 'Görmezden gel', fx: { morale: -1 }, after: 'Ertesi sabah bir somun daha eksik.' }] },
  { id: 'song', title: 'Ateş başında türkü', text: 'Askerlerden biri sazını çıkarmış, memleket türküleri söylüyor. Bir ara sana dönüp “Sen de bir tane söyle, beyim!” diye bağırıyor.',
    choices: [
      { label: 'Kalk ve söyle', fx: { morale: 4 }, after: 'Sesin pek güzel değil, ama nakaratta bütün bölük sana katılıyor.' },
      { label: 'Gülümse, onları dinle', fx: { morale: 2 }, after: 'Türkü gece yarısına kadar sürüyor.' },
      { label: 'Erken yatın, yarın yol var', fx: { morale: -1, valor: 1 }, after: 'Saz susuyor. Uyuyorlar, ama söylenerek.' }] },
  { id: 'rivals', needsRivals: true, title: 'Atışma', text: '{a} ile {b} yine birbirine girmiş. {a} parmağını sallıyor: “{why}” {b} geri durmuyor: “{why2}” İkisi de sana dönüyor.',
    choices: [
      { label: '{a} haklı', fx: { morale: 0, sideA: 4 }, after: '{a} başıyla seni selamlıyor. {b} kalkıp çadırına gidiyor.' },
      { label: '{b} haklı', fx: { morale: 0, sideB: 4 }, after: '{b} gülümsüyor. {a} bir şey demiyor ama yüzü asık.' },
      { label: 'İkinize de yeter, bu bölük tek yürek', fx: { morale: 1, relComp: -1 }, after: 'İkisi de susuyor. Adamlar başlarını sallıyor; beyleri kimseyi kayırmadı.' }] },
  { id: 'brawl', title: 'Kavga', needsComps: 2, text: '{a} ile {b} ateşin başında birbirine girmiş. Biri ötekinin payından et aldığını söylüyor; adamlar halka olmuş, bahis tutuyor.',
    choices: [
      { label: 'Araya gir, ikisini de cezalandır', fx: { morale: -1, honor: 1, relComp: -2 }, after: 'İkisi de sana dargın, ama kavga bitti.' },
      { label: 'Bırak dövüşsünler, sonra barıştır', fx: { morale: 2, relComp: 1 }, after: 'Burunlar kanıyor, sonra aynı tasta et yiyorlar.' },
      { label: 'Kendi payından ikisine de et ver', fx: { morale: 1, generosity: 2, gold: -10, relComp: 3 }, after: 'Herkes güldü. Kimin haklı olduğunu kimse hatırlamıyor.' }] },
  { id: 'deserter', title: 'Kaçmaya çalışan', text: 'Nöbetçiler gece yarısı bir askeri, sırtında heybesiyle çalılıklarda yakalamış. Ailesinin hasta olduğunu, eve dönmek istediğini söylüyor.',
    choices: [
      { label: 'Bırak gitsin, yol parası ver', fx: { morale: 1, mercy: 3, gold: -20, troop: -1 }, after: 'Ellerine sarılıyor. Ötekiler bunu konuşuyor; onlar da sana güveniyor.' },
      { label: 'Kalmasını emret', fx: { morale: -1, honor: 1 }, after: 'Başını eğip çadırına dönüyor.' },
      { label: 'Ötekilere ibret olsun', fx: { morale: -3, mercy: -3, valor: 1, troop: -1 }, after: 'Sabah kimse gözünün içine bakmıyor.' }] },
  { id: 'wolves', title: 'Kurtlar', text: 'Gece atların huzursuz. Karanlıkta gözler parlıyor; bir sürü kurt ordugâhın etrafında dolanıyor.',
    choices: [
      { label: 'Meşalelerle üstlerine yürü', fx: { morale: 2, valor: 2 }, after: 'Kurtlar dağılıyor. Bir tanesinin postu çadırının önünde kuruyor.' },
      { label: 'Ateşleri büyüt, atları içeri al', fx: { morale: 1 }, after: 'Sabaha kadar kimse uyumuyor, ama bir at bile kaybolmuyor.' }] },
  { id: 'dice', title: 'Zar', text: 'Bir çadırın önünde zar atılıyor, bağırış çağırış. Biri bütün haftalığını kaybetmiş, ağlamaklı.',
    choices: [
      { label: 'Kaybettiğini sen öde', fx: { morale: 2, generosity: 2, gold: -25 }, after: 'Adam sana bir ömür borçlu olduğunu söylüyor.' },
      { label: 'Zarı yasakla', fx: { morale: -2, honor: 1 }, after: 'Zarlar torbaya giriyor. Söylenmeler sabaha kadar sürüyor.' },
      { label: 'Sen de bir el at', fx: { morale: 1, gold: 'dice' }, after: null }] },
  { id: 'story', title: 'Kıdemlinin hikâyesi', needsVet: true, text: '{v} ateşin başında yıllar önceki bir kuşatmayı anlatıyor. Acemiler ağızları açık dinliyor.',
    choices: [
      { label: 'Sen de dinle, sonunda kadeh kaldır', fx: { morale: 3 }, after: 'Hikâye her anlatışta biraz daha büyüyor. Kimse itiraz etmiyor.' },
      { label: 'Ondan acemilere talim yaptırmasını iste', fx: { morale: 1, xp: 40 }, after: 'Ertesi sabah meydanda kalkanlar çatırdıyor.' }] },
  { id: 'stranger', title: 'Yolcu', text: 'Ateşin ışığına yorgun bir yolcu çıkıyor. Açlıktan bitmiş; bir lokma ekmek ve bir gece ateşin yanında yer istiyor.',
    choices: [
      { label: 'Buyur et, karnını doyur', fx: { mercy: 2, generosity: 1, food: -1, rumor: true }, after: null },
      { label: 'Yoluna devam etsin', fx: {}, after: 'Karanlığa geri dönüyor.' }] },
];

export const ALL_CAMP_EVENTS = [...CAMP_EVENTS, ...MORE_CAMP_EVENTS];

export function campEventDue(g, rng) {
  if (!isPitched(g) || !g.isNight) return false;
  if (g.day - (g.player.lastCampEvent ?? -99) < 3) return false;
  return rng.next() < 0.35;
}
// What the fire knows about the evening: where, when, who is in the tents.
export function campFits(e, { comps = 0, vets = 0, rivals = false, biome = null, season = null, wounded = 0, prisoners = 0, troops = 0 }) {
  return (!e.needsComps || comps >= e.needsComps) && (!e.needsVet || vets > 0) && (!e.needsRivals || rivals)
    && (!e.biome || e.biome.includes(biome)) && (!e.season || e.season.includes(season))
    && (!e.needsWounded || wounded > 0) && (!e.needsPrisoners || prisoners > 0) && (!e.minTroops || troops >= e.minTroops);
}
export function pickCampEvent(g, rng, ctx) {
  const seen = g.player.campSeen || [];
  const ok = ALL_CAMP_EVENTS.filter(e => campFits(e, ctx));
  const fresh = ok.filter(e => !seen.includes(e.id));
  return rng.pick(fresh.length ? fresh : ok);
}
export function markCampEvent(g, e) {
  g.player.lastCampEvent = g.day;
  const seen = (g.player.campSeen ||= []); seen.push(e.id); if (seen.length > 12) seen.shift();
}
