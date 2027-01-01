import { HOURS, costTime, clock } from './rest.js';
// "Bread money": the honest and the less honest ways to fill a purse in a village or a town,
// and the knives that wait in dark lanes. Numbers live in sim/livelihood.js.
import { LANG, t as Tt } from '../i18n/index.js';
import { choice, toast, fmt } from './ui.js';
import { playerHero, playerParty, addTrait, addRenown, giveSkillXp, changeRelation } from '../sim/player.js';
import { GOODS } from '../data/goods.js';
import { companionsReact, companionLeaves } from '../sim/standing.js';
import {
  canSellCompany, sellCompany, isNight, nightOf, fieldHours, fieldWork, canBeg, beg, youngKin, sendKinToBeg, rustle, rustleOdds, herdsOf, NIGHT_JOBS, nightOdds, nightJob,
  rollStreetAmbush, fightThugs, bandSkill, companionsWithYou, crimeIn,
} from '../sim/livelihood.js';

const pct = x => `%${Math.round(x * 100)}`;
const goodName = id => Tt(GOODS[id]?.name || id).toLocaleLowerCase(LANG);

export async function breadMoney(ctx, s, { wait, redraw }) {
  const g = ctx.g, h = playerHero(g);
  const rog = bandSkill(g, 'roguery');
  const opts = [];
  const night = isNight(g), en = LANG === 'en';
  if (s.kind === 'village') {
    const hours = fieldHours(g), worked = g.player.fieldWork?.[s.id] === g.day;
    const tip = worked ? Tt('Bugün zaten çalıştın.') : !hours
      ? (en ? 'Field work needs at least two hours of daylight.' : 'Tarla işi için en az iki saat gün ışığı gerek.')
      : hours < HOURS.field
        ? (en ? 'A short shift until dusk. Pay follows hours worked. Only one shift per day.' : 'Gün batımına dek kısa iş. Ücret çalıştığın süreye göre. Günde bir kez çalışabilirsin.')
        : Tt('Sen ve gönüllü adamların harman yerinde çalışır. Köylüler biraz ısınır.');
    opts.push({ label: 'Tarlada çalış', value: 'field', hours, disabled: !hours || worked, tip });
    const rustled = g.player.rustled?.[s.id] === nightOf(g);
    for (const what of [...herdsOf(s), 'grain']) {
      opts.push({ label: what === 'grain' ? 'Harman yerinden buğday çal' : Tt('Ağıldan {p1} çal', { p1: goodName(what) }), value: 'rustle:' + what, disabled: !night || rustled,
        tip: !night ? 'Bunun için gece olmalı.' : rustled ? 'Bu gece burada zaten iş çevirdin; köpekler ayakta.' : Tt('Başarı şansı aşağı yukarı {p1}. Yakalanırsan köy ve diyarın sana düşman olur.{p2}', { p1: pct(rustleOdds(g, s)), p2: rog.who ? (' ' + Tt('İşi {p1} üstlenir.', { p1: rog.who.name })) : '' }) });
    }
  }
  if (s.kind === 'town') {
    for (const [id, j] of Object.entries(NIGHT_JOBS)) {
      const done = g.player.nightJobs?.[s.id] === nightOf(g);
      opts.push({ label: j.label, value: 'night:' + id, disabled: !night || done,
        tip: !night ? 'Bunun için gece olmalı.' : done ? 'Bu gece şansını zaten denedin.' : Tt('Başarı şansı aşağı yukarı {p1}. Hilekâr yoldaşlar işini kolaylaştırır; yakalanırsan ceza, yara ve kara liste.', { p1: pct(nightOdds(g, s, id)) }) });
    }
  }
  if (canSellCompany(g, s)) {
    const done = g.player.nightJobs?.[s.id] === nightOf(g);
    opts.push({ label: 'Bir yolcunun gecesine eşlik et', value: 'company', disabled: done, danger: true,
      tip: done ? 'Bu gece başka bir iş kovaladın.' : 'Biraz altın getirir. Onurun ağır yara alır; tanınırsan hanedanının adı da. Yoldaşların bunu hoş karşılamayabilir.' });
  }
  if (canBeg(g)) opts.push({ label: 'Dilen', value: 'beg', tip: 'Kesen bomboş. Birkaç kuruş ve biraz utanç.' });
  const kin = youngKin(g);
  if (kin.length && g.player.gold < 100) opts.push({ label: Tt('{p1} dilensin', { p1: kin[0].name }), value: 'kin', tip: 'Birkaç kuruş getirir, ama çocuk sana küser ve dersinden geri kalır. Hanedanın adı da zarar görür.' });
  if (!opts.length) return choice('Ekmek parası', '<p>Burada şu saatte yapılacak bir iş yok.</p>', [{ label: 'Tamam', primary: true }]);
  for(const o of opts) o.label=Tt(o.label)+costTime(o.hours ?? HOURS[o.value.split(':')[0]]);
  opts.push({ label: 'Vazgeç', value: 'x' });
  const lead = night ? Tt('<p>Gece çökmüş. Sokak fenerleri seyrek; bekçilerin adımları uzaktan duyuluyor.</p>') : Tt('<p>Kesenin dibini gördüğün günler de olur. Ya da daha hızlı bir yol ararsın.</p>');
  const sun = g.daylight;
  const at = h => clock(Math.ceil(h*60)/60);
  const daylight = sun ? `<p class="muted">${en ? 'Daylight' : 'Gün ışığı'} · ${at(sun.rise)}–${at(sun.set)}</p>` : '';
  const crime = crimeIn(g, s);
  const v = await choice('Ekmek parası', lead + daylight + (crime ? Tt('<p class="muted">Bu diyarda adın {p1} ({p2}).</p>', { p1: crime > 30 ? 'kara listede' : 'şüpheli', p2: crime }) : ''), opts, { cls: 'sk-enc' });
  if (!v || v === 'x') return;

  if (v === 'field') {
    const r = fieldWork(g, s); if (!r || r.tired) return;
    // Include the wage and practice in the time passage's autosave.
    g.player.gold += r.gold; giveSkillXp(g, 'athletics', r.xp);
    if (r.lowly) addRenown(g, -1);
    await wait(r.hours,false,'field');
    const hands = r.hands ? ' ' + Tt('Adamlarından {p1} kişi de kollarını sıvadı.', { p1:r.hands }) : '';
    const pay = en ? `The steward counts ${fmt(r.gold)} gold into your palm.` : `Köyün kâhyası ${fmt(r.gold)} altını avucuna sayıyor.`;
    const warning = r.lowly ? Tt('<p class="muted">Bir yolcu seni tanıdı; adı duyulmuş birinin tarlada ne işi var diye fısıldaşıyorlar.</p>') : '';
    await choice('Tarla', `<p>${pay}${hands}</p>${warning}`, [{ label: 'Ekmeğimizi çıkardık', primary: true }]);
  } else if (v.startsWith('rustle:')) {
    const what = v.slice(7);
    const r = rustle(g, s, what); if (!r || r.tired) return;
    giveSkillXp(g, 'roguery', 40);
    await wait(HOURS[v.split(':')[0]],false,v.split(':')[0]);
    if (r.ok) {
      addTrait(g, 'honor', -2); await companionsJudge(ctx, 'theft');
      await choice('Gece', Tt('<p>Köpekler havlamadı, çoban uyandı ama geç uyandı. {p1} {p2} şimdi senin.</p><p class="muted">Sabah köylüler bir şeylerin eksik olduğunu fark edecek.</p>', { p1: r.n, p2: goodName(what) }), [{ label: 'Sessizce uzaklaş', primary: true }]);
    } else if (r.chase) {
      addTrait(g, 'honor', -3);
      await choice('Gece', '<p>Bir köpek havladı, sonra bir kapı açıldı. Meşaleler, tırpanlar, bağrışmalar. Eli boş kaçıyorsun.</p><p class="neg">Köy ve diyar adını not etti.</p>', [{ label: 'Kaç', primary: true }]);
      return 'leave';
    } else {
      addTrait(g, 'honor', -3);
      await choice('Gece', Tt('<p>Çitten atlarken yakalandın. Köylüler seni dövüp sopayla kovaladı.</p><p class="neg">{p1} yara. Köy ve diyar adını not etti.</p>', { p1: r.hurt }), [{ label: 'Kalk', primary: true }]);
      playerHero(g).hp = Math.max(10, (playerHero(g).hp ?? 100) - r.hurt);
      return 'leave';
    }
  } else if (v.startsWith('night:')) {
    const job = v.slice(6), r = nightJob(g, s, job); if (!r || r.tired) return;
    giveSkillXp(g, 'roguery', 60); await wait(HOURS[v.split(':')[0]],false,v.split(':')[0]);
    if (r.ok) {
      addTrait(g, 'honor', -3); addTrait(g, 'mercy', job === 'waylay' ? -2 : 0); await companionsJudge(ctx, 'robbery');
      const helpers = companionsWithYou(g).filter(c => (c.skills?.roguery || 0) > 40);
      await choice('Gece', job === 'waylay'
        ? Tt('<p>Kemerinde kesesi şişkin bir tüccar meyhaneden çıktı, sarhoş adımlarla dar sokağa saptı. Bir gölge, bir itiş, bir bıçak parıltısı. {p1} altın.{p2}</p>', { p1: fmt(r.gold), p2: helpers.length ? (' ' + Tt('{p1} köşede gözcülük etti.', { p1: helpers[0].name })) : '' })
        : Tt('<p>Arka duvar alçak, köpek yaşlıydı. Sandığın kilidi ilk denemede açıldı: {p1} altın değerinde gümüş ve sikke.{p2}</p>', { p1: fmt(r.gold), p2: helpers.length ? (' ' + Tt('{p1} kilitle uğraşırken sen pencerede bekledin.', { p1: helpers[0].name })) : '' }), [{ label: 'Gölgelerde kaybol', primary: true }]);
    } else {
      addTrait(g, 'honor', -3);
      await choice('Gece', Tt('<p>Bir bekçinin düdüğü, koşan ayak sesleri. Duvardan düşüp kaçtın ama gördüler.</p><p class="neg">{p1} yara, {p2} altın ceza. Bu diyarda adın kötüye çıktı ({p3}).</p>', { p1: r.hurt, p2: fmt(r.fine), p3: r.crime }), [{ label: 'Kaç', primary: true }]);
      if (r.crime > 40) return 'leave';
    }
  } else if (v === 'company') {
    const r = sellCompany(g, s); if (!r || r.tired) return;
    await wait(HOURS[v.split(':')[0]],false,v.split(':')[0]);
    addTrait(g, 'honor', -3); if (r.seen) addRenown(g, -3);
    await companionsJudge(ctx, 'company');
    await choice('Gece', Tt('<p>Meyhanenin arka odasında, mumun ışığında bir pazarlık. Kapı kapanır.</p><p class="muted">…</p><p>Şafak sökerken sokağa çıkıyorsun. {p1}</p>{p2}', { p1: r.robbed ? Tt('Adam keseni hafifletip sıvışmış; elinde kalan {p1} altın.', { p1: fmt(r.gold) }) : Tt('Avucunda {p1} altın.', { p1: fmt(r.gold) }), p2: r.seen ? '<p class="neg">Biri seni tanıdı. Bu hikâye çarşıda dolaşacak.</p>' : '' }), [{ label: 'Kimseye bir şey söyleme', primary: true }]);
  } else if (v === 'beg') {
    const r = beg(g, s); if (!r) return;
    await wait(HOURS[v.split(':')[0]],false,v.split(':')[0]);
    g.player.gold += r.gold; if (r.shame) { addRenown(g, -1); }
    await choice('Dilenmek', Tt('<p>Kapıların önünde avuç açtın. Kimisi başını çevirdi, kimisi bir kuruş attı. Akşama {p1} altın.</p>{p2}', { p1: fmt(r.gold), p2: r.shame ? '<p class="muted">Seni tanıyanlar oldu. Ün kolay kazanılmaz, kolay kaybedilir.</p>' : '' }), [{ label: 'Ekmek alınır', primary: true }]);
  } else if (v === 'kin') {
    const r = sendKinToBeg(g, s, kin[0]);
    await wait(HOURS[v.split(':')[0]],false,v.split(':')[0]);
    g.player.gold += r.gold; addTrait(g, 'honor', -2); addRenown(g, -1);
    await choice('Dilenmek', Tt('<p>{p1} akşama {p2} altınla döndü. Gözlerini senden kaçırıyor; o gün ders yerine kapı önlerinde geçti.</p><p class="muted">{p3} sana biraz küstü. Hanedanının adı da biraz zarar gördü.</p>', { p1: r.name, p2: fmt(r.gold), p3: r.name }), [{ label: 'Bir daha olmayacak', primary: true }]);
  }
  redraw && redraw(); ctx.refresh();
}

// Companions judge what you do. Each who minds it says so once; one pushed too far walks off.
const SAID = {
  theft: ['başını çevirip yere tükürdü.', 'bir şey demedi ama sabah selam vermedi.'],
  robbery: ['“Biz haydut muyuz?” diye mırıldandı.', 'gece boyunca ateşin öte yanında oturdu.'],
  raid: ['yanan ahırlara uzun uzun baktı.', '“Bunu unutmayacağım,” dedi.'],
  desert: ['“Sözümüz bu kadar mıydı?” dedi.'],
  company: ['dudak büktü.'],
};
export async function companionsJudge(ctx, deed) {
  const g = ctx.g, out = companionsReact(g, deed);
  const sour = out.filter(o => o.d < 0), glad = out.filter(o => o.d > 0);
  for (const o of sour.filter(o => !o.leaves).slice(0, 2)) { const l = SAID[deed] || SAID.theft; toast(`${o.c.name} ${Tt(l[(o.c.id.length + g.day) % l.length])}`, 'info'); }
  if (glad.length) toast(Tt('{p1} bundan hoşlandı.', { p1: glad.map(o => o.c.name).join(', ') }), 'good');
  for (const o of out.filter(o => o.warn)) {
    await choice(o.c.name, Tt('<p>{p1} seni ateşten uzağa çekiyor. <i>“Bunu bir kez söyleyeceğim. Seninle yola bu işler için çıkmadım. Bir daha olursa yollarımız ayrılır.”</i></p><p class="muted">Bir daha böyle bir şey yaparsan {p2} bölükten ayrılabilir.</p>', { p1: o.c.name, p2: o.c.name }), [{ label: 'Anlıyorum', primary: true }], { portrait: ctx.heroPortrait?.(o.c, 120) });
  }
  for (const o of out.filter(o => o.leaves)) {
    await choice(o.c.name, Tt('<p><i>“Seninle yola düşerken başka biri sanmıştım seni. Bu son oldu.”</i></p><p class="muted">{p1} eşyasını toplayıp bölükten ayrıldı.</p>', { p1: o.c.name }), [{ label: 'Yolun açık olsun', primary: true }], { portrait: ctx.heroPortrait?.(o.c, 120) });
    companionLeaves(g, o.c);
  }
}

// called as you walk into a town after dark
export async function maybeStreetAmbush(ctx, s) {
  const g = ctx.g;
  const a = rollStreetAmbush(g, s); if (!a) return true;
  const comps = companionsWithYou(g);
  const v = await choice('Karanlık sokak', Tt('<p>Hanlara giden dar sokakta önünü {p1} kişi kesiyor; ellerinde sopa ve bıçak. Biri sırıtıyor: <i>“Kesen ağır görünüyor, yolcu. {p2} altın bırak, yoluna devam et.”</i></p>{p3}', { p1: a.thugs, p2: fmt(a.want), p3: comps.length ? Tt('<p class="muted">Yanında {p1} var.</p>', { p1: comps.map(c => c.name).join(', ') }) : '<p class="muted">Yanında yoldaşın yok; adamların kapının dışında, ordugâhta.</p>' }), [
    { label: comps.length ? 'Yoldaşlarınla göğüs ger' : 'Kılıcını çek', value: 'fight', primary: true },
    { label: Tt('{p1} altını ver', { p1: fmt(a.want) }), value: 'pay', disabled: g.player.gold < a.want },
    { label: 'Geri dönüp koş', value: 'run' },
  ], { cls: 'sk-enc', locked: true });
  if (v === 'pay') { g.player.gold -= a.want; addTrait(g, 'valor', -1); toast('Keseni hafiflettiler. Sokak yine sessiz.', 'war'); ctx.refresh(); return true; }
  if (v === 'run') { const h = playerHero(g); h.hp = Math.max(10, (h.hp ?? 100) - 5); toast('Arkandan taş atıp güldüler. Şehre bu gece girmesen iyi olur.', 'war'); return false; }
  const r = fightThugs(g, s, a);
  giveSkillXp(g, 'oneHanded', 40);
  for (const c of comps) changeRelation(g, c, 2);
  if (r.win) { addTrait(g, 'valor', 2); await choice('Karanlık sokak', Tt('<p>Kısa ve pis bir kavga. {p1} Birinin düşürdüğü kesede {p2} altın vardı.</p>{p3}', { p1: r.helpers ? 'Yoldaşların sırtını kolladı; haydutlar kanlı burunlarla dağıldı.' : 'Haydutlar kanlı burunlarla dağıldı.', p2: fmt(r.purse), p3: r.hurt ? Tt('<p class="muted">{p1} yara aldın.</p>', { p1: r.hurt }) : '' }), [{ label: 'Yoluna devam et', primary: true }]); }
  else await choice('Karanlık sokak', Tt('<p>Fazlaydılar. Yere serildin; kendine geldiğinde kesen {p1} altın hafiflemişti.</p><p class="neg">{p2} yara.</p>', { p1: fmt(r.lost), p2: r.hurt }), [{ label: 'Doğrul', primary: true }]);
  ctx.refresh();
  return true;
}
