// The rooms above the inn. Up the stairs a town keeps what it does not say aloud downstairs:
// - the mistress of the back-alley house keeps her ledger behind a screen. She sends your men through her door,
//   hears more than anyone in town, and now and then needs a hand with trouble she cannot take to the watch;
// - the quiet table, where merchants and young lords play for real money and a loaded die can end in a knife;
// - a wall thin enough to hear through.
// Adult matters stay off-stage: a line, a cost, a consequence. Nothing here is shown.
import { t as Tt } from '../i18n/index.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { makeName } from '../data/cultures.js';
import { SECRETS } from './intrigue.js';
import { hasPleasureHouse } from './tavern.js';
import { troopCount, healthyCount } from './game.js';

const week = g => Math.floor(g.day / 7);
const book = g => (g.player.loft ||= {});
const at = (g, s) => (book(g)[s.id] ||= { rel: 0 });
const heroOf = g => g.heroes[g.player.heroId];
const partyOf = g => g.parties[g.player.partyId];

// ---- the mistress of the house ------------------------------------------------------------------
export const HOSTESS_TEMPERS = {
  sakin: { name: 'Ağırbaşlı', hello: ['Otur. Burada kimse bağırmaz, kimse acele etmez.', 'Merdiveni sessiz çıktın. Bunu severim.'] },
  alaycı: { name: 'Alaycı', hello: ['Kılıcını kapıda bırakmayı unutmuşsun; neyse, burada kimse onu saymaz.', 'Yine mi sen? Defterimde adının yanına bir yıldız koymalıyım.'] },
  şefkatli: { name: 'Şefkatli', hello: ['Yüzün yorgun. Önce bir bardak ıhlamur, sonra iş.', 'Adamların iyi mi? Geçen seferkiler sağ salim döndü mü?'] },
  kurnaz: { name: 'Kurnaz', hello: ['Ne istediğini söyleme; tahmin edeyim, sonra fiyatını konuşuruz.', 'Bu şehirde iki defter vardır: sarrafınki ve benimki. Benimki daha doğru tutulur.'] },
};
export function hostessOf(g, s) {
  if (!hasPleasureHouse(s)) return null;
  const r = new RNG(hash(hashStr(s.id), 6121));
  const temper = Object.keys(HOSTESS_TEMPERS)[r.int(0, 3)];
  return { id: 'hostess:' + s.id, name: makeName(r, s.culture, true), temper, age: r.int(34, 52) };
}
export const hostessRel = (g, s) => at(g, s).rel || 0;
function addRel(g, s, n) { const b = at(g, s); b.rel = clamp((b.rel || 0) + n, -50, 60); return b.rel; }
export function hostessGreeting(g, s) {
  const h = hostessOf(g, s); if (!h) return '';
  const r = new RNG(hash(g.day, hashStr(s.id), 77));
  const rel = hostessRel(g, s);
  if (rel <= -15) return 'Sana bu kapı kapalı değil, ama defterimde adının yanı kara. Kısa kes.';
  if (rel >= 25) return r.pick(['Gel, gel. Senin için hep bir sandalye boş tutarım.', 'İyiliğini unutmadım. Bu evde adın temiz.']);
  return r.pick(HOSTESS_TEMPERS[h.temper].hello);
}
// her friendship cuts the price of the house for your men
export function houseDiscount(g, s) { return clamp(hostessRel(g, s) / 200, 0, 0.3); }

// ---- secrets she sells ----------------------------------------------------------------------------
// One a week, about a lord of this town's realm whose tongue loosened under her roof. Not for everyone.
export function secretOffer(g, s) {
  const h = hostessOf(g, s); if (!h) return null;
  const b = at(g, s);
  if (hostessRel(g, s) < 0) return { why: 'Bana güvenmeyen birine sır satmam.' };
  if (b.secretWeek === week(g)) return { why: 'Bu hafta kulağıma değer bir şey çalınmadı. Haftaya gel.' };
  const k = g.kingdomOfSettlement(s); if (!k) return { why: 'Bu şehre uğrayan beyler ağızlarını sıkı tutuyor.' };
  const known = new Set((g.player.secrets || []).map(x => x.lord));
  const lords = (k.clans || []).flatMap(cid => g.clans[cid]?.members || []).map(id => g.heroes[id])
    .filter(x => x?.alive && x.id !== g.player.heroId && !x.wanderer && !known.has(x.id) && g.clans[x.clan]?.leader === x.id);
  if (!lords.length) return { why: 'Bu krallığın beyleri hakkında bildiğim her şeyi zaten biliyorsun.' };
  const r = new RNG(hash(week(g), hashStr(s.id), 515));
  const lord = r.pick(lords);
  const kind = r.pick(Object.keys(SECRETS));
  const price = Math.round(clamp(180 + (g.clans[lord.clan]?.tier || 1) * 60, 180, 600) * (1 - houseDiscount(g, s)));
  return { lord, kind, price };
}
export function buySecret(g, s) {
  const o = secretOffer(g, s); if (!o || o.why || g.player.gold < o.price) return null;
  g.player.gold -= o.price;
  at(g, s).secretWeek = week(g);
  (g.player.secrets ||= []).push({ lord: o.lord.id, kind: o.kind, day: g.day, from: 'hostess' });
  addRel(g, s, 2);
  return o;
}

// ---- trouble she cannot take to the watch -------------------------------------------------------
// Once a week, maybe. Each asks something different of you: coin, a hard look, a quick tongue, a night's watch.
export const FAVORS = {
  drunk: {
    title: 'Hesabı ödemeyen çavuş',
    text: 'Paralı bir çavuş üç gecedir burada; hesabını ödemiyor, adamlarıyla kapıda dikilip kızları korkutuyor. Bekçiye gitsem bekçi onun eski arkadaşı.',
    opts: [
      { id: 'pay', label: 'Hesabını sen kapat', cost: 70, tip: 'Altınla biter; çavuş da yoluna gider.' },
      { id: 'face', label: 'Çavuşla yüz yüze konuş', check: 'might', tip: 'Bileğin ve bölüğünün kalabalığı konuşur. Tutmazsa kavga çıkar.' },
      { id: 'talk', label: 'Onu tatlı dille ikna et', check: 'charm', tip: 'Gönül ve cazibe. Tutarsa hesabı kendi öder.' },
    ],
  },
  watch: {
    title: 'Bekçibaşının haracı',
    text: 'Yeni bekçibaşı her hafta bir kese istiyor; vermezsem kapıma mühür vuracakmış. Ben vergimi bey divanına öderim, ona değil.',
    opts: [
      { id: 'talk', label: 'Bekçibaşıyla konuş', check: 'charm', tip: 'Ünün ve dilin onu durdurabilir.' },
      { id: 'pay', label: 'Bu haftaki kesesini sen ver', cost: 120, tip: 'Bir hafta sessizlik. Sonrası belli değil.' },
      { id: 'threat', label: 'Ona gece bir ziyaret yap', check: 'cunning', crime: 6, tip: 'Hilekârlık. Tutarsa bir daha gelmez; tutmazsa bu şehirde adın suçluya çıkar.' },
    ],
  },
  rival: {
    title: 'Karşı sokağın kundak tehdidi',
    text: 'Karşı sokaktaki evin sahibi müşterilerimi kıskanıyor. Dün gece kapıma yağlı bir paçavra bırakmışlar. Bir gece birilerinin nöbet tutması gerek.',
    opts: [
      { id: 'guard', label: 'Adamlarından nöbetçi ver', men: 10, tip: 'Bölüğünde en az 10 sağlam adam gerekir. Bir gece sürer; biri hafif yaralanabilir.' },
      { id: 'pay', label: 'Karşı eve barış hediyesi gönder', cost: 150, tip: 'Pahalı ama kan dökülmez.' },
      { id: 'talk', label: 'Karşı evin sahibini korkut', check: 'cunning', tip: 'Kurnazlık. Doğru sözü bulursan ateşin adı bile anılmaz.' },
    ],
  },
  noble: {
    title: 'Borcunu ödemeyen beyzade',
    text: 'Bir beyzade aylardır burada yiyip içti, adını kefil gösterdi. Şimdi beni tanımıyor. Ben bir beyzadenin kapısını çalamam; sen çalabilirsin.',
    opts: [
      { id: 'talk', label: 'Beyzadeye borcunu hatırlat', check: 'charm', tip: 'Tutarsa borç ödenir, sana da bir pay düşer.' },
      { id: 'face', label: 'Kapısına bölüğünle dayan', check: 'might', honor: -1, tip: 'Korkutur, ama bir soyluya bunu yapmak dilden dile dolaşır.' },
      { id: 'pay', label: 'Borcu sen öde, beyzade sana borçlu kalsın', cost: 200, tip: 'Paranı bir gün başka türlü geri alırsın: ünün artar.' },
    ],
  },
  fever: {
    title: 'Evde ateşli hastalık',
    text: 'Evde iki kişi ateşler içinde. Şehrin hekimi buraya adım atmaz, kocakarı ilaçları da tutmadı. Bölüğünde bu işten anlayan biri var mı?',
    opts: [
      { id: 'heal', label: 'Hekimliği bilen birini gönder', check: 'medicine', tip: 'Bölükteki en iyi hekimin işe yarar. Tutarsa iki can kurtulur.' },
      { id: 'pay', label: 'Şehrin hekimine kese ver, gelsin', cost: 90, tip: 'Altınla hekim bile yolunu değiştirir.' },
    ],
  },
};
export function favorOffer(g, s) {
  if (!hostessOf(g, s) || hostessRel(g, s) < -10) return null;
  const b = at(g, s);
  if (b.favorWeek === week(g)) return null;
  const r = new RNG(hash(week(g), hashStr(s.id), 919));
  if (r.next() > 0.6) return null;
  return { id: r.pick(Object.keys(FAVORS)), seed: r.int(0, 1e6) };
}
function bestMedic(g) {
  const p = partyOf(g); let best = heroOf(g);
  for (const id of g.player.companions || []) { const h = g.heroes[id]; if (h?.alive && (h.skills?.medicine || 0) > (best?.skills?.medicine || 0)) best = h; }
  void p; return best;
}
// odds 0..1 for a check, shown in the tip so a choice is never blind
export function favorOdds(g, check) {
  const h = heroOf(g), a = h?.attrs || {}, sk = h?.skills || {};
  const renown = g.clans[g.player.clan]?.renown || 0, men = troopCount(partyOf(g));
  let v = 0.3;
  if (check === 'might') v = 0.15 + (a.might || 0) * 0.06 + Math.min(0.3, men / 150) + Math.min(0.15, renown / 2000);
  if (check === 'charm') v = 0.15 + (a.heart || 0) * 0.06 + (sk.charm || 0) / 400 + Math.min(0.15, renown / 2000);
  if (check === 'cunning') v = 0.15 + (a.cunning || 0) * 0.06 + (sk.roguery || 0) / 400;
  if (check === 'medicine') v = 0.2 + (bestMedic(g)?.skills?.medicine || 0) / 180;
  return clamp(v, 0.08, 0.92);
}
export function favorChoice(g, s, offer, optId) {
  const f = FAVORS[offer.id]; const o = f?.opts.find(x => x.id === optId); if (!o) return null;
  if (o.cost && g.player.gold < o.cost) return null;
  const p = partyOf(g);
  if (o.men && healthyCount(p) < o.men) return null;
  const b = at(g, s); b.favorWeek = week(g);
  const r = new RNG(hash(offer.seed, hashStr(optId)));
  const out = { ok: true, rel: 0, gold: 0, crime: 0, honor: 0, renown: 0, wounded: 0, line: '' };
  if (o.cost) {
    g.player.gold -= o.cost; out.gold = -o.cost; out.rel = 8;
    if (offer.id === 'noble') out.renown = 15;
    out.line = 'Altın elden ele geçti; iş sessizce kapandı.';
  } else if (o.men) {
    out.rel = 14;
    if (r.next() < 0.35) { for (const t of p.troops) { if (t.count - t.wounded > 0) { t.wounded += 1; out.wounded = 1; break; } } }
    out.line = out.wounded ? 'Gece yarısı karanlıkta bir boğuşma oldu; adamlarından biri hafif yaralandı ama kundakçılar kaçtı. Sabah kapıda yalnızca bir paçavra kaldı.' : 'Bütün gece sokak başında fener yaktınız. Kimse gelmedi; gelmeyi de düşünmedi.';
  } else {
    out.ok = r.next() < favorOdds(g, o.check);
    if (out.ok) {
      out.rel = 15;
      if (offer.id === 'noble') { out.gold = 60; g.player.gold += 60; }
      if (offer.id === 'drunk' && optId === 'talk') { out.gold = 20; g.player.gold += 20; }
      out.line = 'Tuttu. Sorun kapının önünden çekip gitti.';
    } else {
      out.rel = optId === 'heal' ? 4 : 2;
      out.line = optId === 'face' ? 'Kavga çıktı. Birkaç sandalye kırıldı, sen de birkaç morluk topladın.' : optId === 'heal' ? 'Elinden geleni yaptın; biri iyileşti, öteki hâlâ ateşler içinde.' : 'Sözlerin duvara çarptı. Ama denediğini gördü.';
      if (optId === 'face') { const h = heroOf(g); h.hp = Math.max(10, (h.hp ?? 100) - 12); }
    }
    if (o.crime && !out.ok) {
      const kid = g.kingdomOfSettlement(s)?.id; if (kid) { (g.player.crimes ||= {})[kid] = ((g.player.crimes || {})[kid] || 0) + o.crime; out.crime = o.crime; }
    }
    if (o.honor) out.honor = o.honor;
  }
  addRel(g, s, out.rel);
  return out;
}

// ---- the quiet table ------------------------------------------------------------------------------
// Three bone dice each. You see yours before you decide: raise, call, or fold for half. A loaded die can turn
// a bad throw, but the men at this table have seen every trick. Caught, you leave by the window.
export const HIGH_STAKES = [100, 300, 1000];
export function highTableOpen(g, s) {
  if (s.kind !== 'town') return { ok: false, why: 'Bu kasabada böyle bir masa kurulmaz.' };
  const b = at(g, s);
  if ((b.bannedUntil || 0) > g.day) return { ok: false, why: Tt('Masadakiler seni hatırlıyor. {p1} gün kimse seninle oynamaz.', { p1: b.bannedUntil - g.day }) };
  const n = nightAt(g, s);
  if (n.net >= NIGHT_WIN_CAP) return { ok: false, why: 'Bu gece kesesini yeterince hafiflettin. Karşındaki kalkıp gitti; masaya kimse oturmuyor.' };
  if (n.hands >= HANDS_A_NIGHT) return { ok: false, why: 'Mumlar dibine indi. Bu masa bir gecede üç elden fazla oynamaz; yarın yine gel.' };
  if (g.player.gold < HIGH_STAKES[0]) return { ok: false, why: 'Yüksek masaya boş keseyle oturulmaz.' };
  return { ok: true };
}
// The quiet table keeps its own customs: three hands a night, the house takes a tenth of a winner's pot,
// a tie stays with the man who keeps the table, and a winner the table has had enough of finds it empty.
export const HANDS_A_NIGHT = 3, HOUSE_SHARE = 0.1, NIGHT_WIN_CAP = 1500;
export function nightAt(g, s) {
  const b = at(g, s);
  if (!b.night || b.night.day !== g.day) b.night = { day: g.day, hands: 0, net: 0 };
  return b.night;
}
export function highRoller(g, s) {
  const r = new RNG(hash(g.day, hashStr(s.id), 3301));
  const kind = r.pick(['tüccar', 'beyzade', 'kervanbaşı', 'gemi sahibi']);
  return { name: makeName(r, s.culture, r.next() < 0.2), kind, nerve: r.next() };
}
const throw3 = r => [r.int(1, 6), r.int(1, 6), r.int(1, 6)];
const sum = d => d[0] + d[1] + d[2];
export function dealHand(g, s, stake, seed) {
  if (!Number.isFinite(stake) || stake <= 0) return null;
  const r = new RNG(hash(seed, stake, g.day));
  return { stake, mine: throw3(r), theirs: throw3(r), seed: r.int(0, 1e9), cheated: false };
}
// swap your lowest die for a loaded one. Odds of being seen fall with roguery but never vanish.
// Every swap this week at the same table makes the next one likelier to be seen.
export function cheatOdds(g, s) {
  const sk = heroOf(g)?.skills?.roguery || 0;
  const b = s ? at(g, s) : null, recent = b && g.day - (b.cheatWeek?.day ?? -99) < 7 ? b.cheatWeek.n : 0;
  return clamp(clamp(0.45 - sk / 500, 0.15, 0.45) + recent * 0.1, 0.15, 0.8);
}
export function cheat(g, s, hand) {
  const r = new RNG(hash(hand.seed, 7));
  const odds = cheatOdds(g, s);
  const b = at(g, s); b.cheatWeek = { day: b.cheatWeek && g.day - b.cheatWeek.day < 7 ? b.cheatWeek.day : g.day, n: (b.cheatWeek && g.day - b.cheatWeek.day < 7 ? b.cheatWeek.n : 0) + 1 };
  hand.cheated = true;
  if (r.next() < odds) return { caught: true };
  const i = hand.mine.indexOf(Math.min(...hand.mine)); hand.mine[i] = 6;
  return { caught: false };
}
export function caughtCheating(g, s, hand) {
  const b = at(g, s); b.bannedUntil = g.day + 7;
  const lost = Math.min(g.player.gold, hand.stake);
  g.player.gold -= lost;
  const kid = g.kingdomOfSettlement(s)?.id; if (kid) (g.player.crimes ||= {})[kid] = ((g.player.crimes || {})[kid] || 0) + 4;
  const h = heroOf(g); h.hp = Math.max(10, (h.hp ?? 100) - 10);
  return { lost };
}
// how the hand ends. raise: you double; the other side folds on a weak throw unless his nerve holds.
// raise: you double, and he answers by his own throw; a steady man meets a raise on less than a nervous one.
export function settleHand(g, s, hand, how) {
  const mine = sum(hand.mine), theirs = sum(hand.theirs), hr = highRoller(g, s), night = nightAt(g, s);
  night.hands++;
  const done = (result, delta, extra = {}) => { g.player.gold = Math.max(0, g.player.gold + delta); night.net += delta; return { result, delta, mine, theirs, ...extra }; };
  const won = x => x - Math.ceil(x * HOUSE_SHARE);
  if (how === 'fold') return done('fold', -Math.min(g.player.gold, Math.ceil(hand.stake / 2)));
  let pot = hand.stake;
  if (how === 'raise') {
    pot = hand.stake * 2;
    if (g.player.gold < pot) pot = hand.stake;
    else if (theirs < (hr.nerve < 0.65 ? 10 : 8)) return done('theyFold', won(hand.stake), { share: Math.ceil(hand.stake * HOUSE_SHARE) });
  }
  if (mine > theirs) return done('win', won(pot), { pot, share: Math.ceil(pot * HOUSE_SHARE) });
  if (mine < theirs) return done('lose', -pot, { pot });
  return done('tie', -pot, { pot });
}

// ---- the thin wall --------------------------------------------------------------------------------
// Once a day. Mostly nothing worth the ear; now and then a lord's secret, a road, or a price.
export function eavesdrop(g, s) {
  const b = at(g, s);
  if (b.listenDay === g.day) return { kind: 'again' };
  b.listenDay = g.day;
  const h = heroOf(g), cun = (h?.attrs?.cunning || 0);
  const r = new RNG(hash(g.day, hashStr(s.id), 2025));
  const roll = r.next() - cun * 0.015;
  if (r.next() < 0.08) return { kind: 'caught' };
  if (roll < 0.12) {
    const k = g.kingdomOfSettlement(s);
    const known = new Set((g.player.secrets || []).map(x => x.lord));
    const lords = k ? (k.clans || []).map(cid => g.heroes[g.clans[cid]?.leader]).filter(x => x?.alive && x.id !== g.player.heroId && !known.has(x.id)) : [];
    if (lords.length) {
      const lord = r.pick(lords), kind = r.pick(Object.keys(SECRETS));
      (g.player.secrets ||= []).push({ lord: lord.id, kind, day: g.day, from: 'wall' });
      return { kind: 'secret', lord, secret: kind };
    }
  }
  if (roll < 0.45) {
    // a merchant counting out loud: where a good of his fetches a price
    const far = Object.values(g.settlements).filter(x => x.kind === 'town' && x.id !== s.id && Math.hypot(x.x - s.x, x.y - s.y) < 260);
    if (far.length) { const town = r.pick(far); g.player.known[town.id] = true; return { kind: 'trade', town, line: r.int(0, 3) }; }
  }
  return { kind: 'nothing', line: r.int(0, 5) };
}
export const WALL_NOTHING = [
  'İki kervancı bir devenin kime ait olduğunu tartışıyor. Deve, anlaşılan, ikisinden de bıkmış.',
  'Biri horluyor. Uzun, sabırlı, aralıksız.',
  'Genç bir ses ezberlediği bir şiiri tekrar ediyor; her seferinde aynı dizede takılıyor.',
  'Bir kadın, kocasının neden üç gündür eve gelmediğini soruyor. Koca, anlaşılan, tam da burada.',
  'Zar sesi, küfür, gülüş. Sonra uzun bir sessizlik.',
  'Biri dua ediyor; ne için olduğunu anlamıyorsun, ama içtenliğini duyuyorsun.',
];
export const WALL_TRADE = [
  'Bir tüccar kesesini sayarken arkadaşına fısıldıyor: “{p1} pazarında elinde ne varsa kapışıyorlar, gidene altın yağıyor.”',
  'Bir kervanbaşı ertesi günün yolunu anlatıyor: “{p1} yolunda haydut yok artık, oradan geçeriz, mallar da orada iyi gider.”',
  'İki tüccar kavga ediyor; biri ötekini {p1} pazarını kendine saklamakla suçluyor.',
  'Biri yüksek sesle hesap yapıyor: “{p1} çarşısında aldığımın iki katına sattım, inanır mısın?”',
];
