import { passage, HOURS, costTime } from './rest.js';
// Screens for the town's temple and bathhouse, and the feast calendar. The rules live in sim/faith.js and sim/bath.js;
// this file only asks, shows and reports.
import { LANG, t as Tt, tx } from '../i18n/index.js';
import { calendarDay, civilDate } from '../sim/calendar.js';
import { choice, el, esc, toast, fmt } from './ui.js';
import { playerHero } from '../sim/player.js';
import { renderPortrait, makeGenes } from '../gfx/portrait.js';
import { CULTURES } from '../data/cultures.js';
import { SKILL_INDEX } from '../data/skills.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import {
  faithOf, festivalAt, upcomingFestivals, joinFeast, joinFeastCheck, joinedFeast, priestOf, priestGreeting,
  canPray, pray, offeringCost, canOffer, makeOffering, woundedCount, healCost, healWounded, HEAL_PER,
  ALMS, canAlms, giveAlms, penanceInfo, doPenance, libraryOf, loreKeeping, readBook, BOOK_XP, weekday, isMarketDay, daysToMarket, WEEKDAYS, marketDayOf,
  MARKET_DAY_BUY, MARKET_DAY_SELL,
} from '../sim/faith.js';
import { bathName, bathStyle, BATH_LINE, bathCost, canBathe, bathe, isClean, BARBER_COST, canBarber, barber, benchMate, canBench, sitOnBench, BENCH_LINES } from '../sim/bath.js';

const skillName = id => Tt(SKILL_INDEX?.[id]?.name || id);
const pct = x => Math.round(Math.abs(1 - x) * 100);

export function priestPortrait(g, s, size = 96) {
  const pr = priestOf(g, s);
  try {
    const genes = makeGenes(new RNG(hash(hashStr(s.id), 8802)), { culture: s.culture, female: pr.female });
    const cols = CULTURES[s.culture]?.colors || [];
    // plain undyed robes: the cloth of every faith here is poor on purpose
    const c = renderPortrait(genes, { age: pr.age, female: pr.female, culture: s.culture, size, attire: { tier: 1, colors: ['#6b5a44', '#4a4034', cols[2] || '#b89a60', '#3a3228'] }, frame: true });
    const out = document.createElement('canvas'); out.width = size; out.height = size; out.getContext('2d').drawImage(c, 0, 0, size, size); return out;
  } catch (e) { return null; }
}

// --- the priest ---------------------------------------------------------------------------------------
export async function priestTalk(ctx, s, redraw = () => {}) {
  const g = ctx.g, f = faithOf(s.culture), pr = priestOf(g, s);
  const title = `${pr.name} · ${Tt(pr.title)}`;
  let first = true, result = '';
  while (true) {
    const fest = festivalAt(g, s);
    const body = (result ? `<p class="pos">${esc(result)}</p>` : '') +
      (first ? `<p><i>“${Tt(priestGreeting(g, s))}”</i></p>` : '') +
      `<p>${Tt('{p1} burada {p2} yolunu bekliyor.', { p1: Tt(pr.title), p2: Tt(f.name) })}${fest ? ' ' + Tt('Bugün {p1}: {p2}', { p1: Tt(fest.name), p2: Tt(fest.line) }) : ''}</p>`;
    first = false;
    result = '';
    const v = await choice(title, body, [
      { label: 'İnancınızı anlat', value: 'creed' },
      { label: 'Bayramlar ne zaman?', value: 'cal', tip: 'Yakın diyarların bayramları ve pazar günleri' },
      fest ? { label: Tt('{p1}: {p2}', { p1: Tt(fest.name), p2: Tt(fest.act.label) }), value: 'feast', primary: !joinedFeast(g, s, fest), disabled: joinedFeast(g, s, fest) } : null,
      woundedCount(g) ? { label: Tt('Yaralılarımı emanet et ({p1} altın)', { p1: fmt(healCost(g)) }), value: 'heal', disabled: g.player.gold < healCost(g) } : null,
      { label: 'Hoşça kal', value: 'bye' },
    ].filter(Boolean), { portrait: priestPortrait(g, s, 140) });
    if (v === 'creed') await choice(Tt(f.name), `<p><i>“${Tt(f.creed)}”</i></p><p class="muted">${Tt(f.hall)}</p>`, [{ label: 'Anlıyorum', primary: true }], { portrait: priestPortrait(g, s, 140) });
    else if (v === 'cal') await feastCalendar(ctx, s);
    else if (v === 'feast') { await feast(ctx, s, fest); redraw(); }
    else if (v === 'heal') { result = await infirmary(ctx, s, true); redraw(); }
    else return;
  }
}

// --- the altar: prayer and offering -------------------------------------------------------------------
export async function altar(ctx, s, redraw = () => {}) {
  const g = ctx.g, f = faithOf(s.culture), me = playerHero(g), own = me?.culture === s.culture;
  const cost = offeringCost(g);
  const v = await choice(Tt('{p1} sunağı', { p1: Tt(f.name) }),
    `<p>${Tt(f.hall)}</p>${own ? '' : `<p class="muted">${Tt('Senin halkının inancı değil; ama yabancının adağı burada hep konuşulur.')}</p>`}`, [
      { label: Tt('Dua et')+costTime(HOURS.prayer), value: 'pray', disabled: !canPray(g, s), tip: canPray(g, s) ? 'Bölüğe iki günlük küçük bir huzur. Günde bir.' : 'Bugün burada dua ettin.' },
      { label: Tt('Adak sun ({p1} altın)', { p1: fmt(cost) })+costTime(HOURS.offering), value: 'offer', primary: canOffer(g, s), disabled: !canOffer(g, s) || g.player.gold < cost, tip: canOffer(g, s) ? Tt('Bir hafta boyunca “{p1}”: moral yükselir.{p2}', { p1: Tt(f.blessing), p2: own ? '' : ' ' + Tt('İleri gelenler de unutmaz.') }) : 'Bu hafta adağını sundun.' },
      { label: 'Vazgeç', value: 0 },
    ]);
  if (v === 'pray' && pray(g, s).ok) { await passage(ctx,'prayer'); ctx.audio?.sfx?.('bell'); toast(Tt('Diz çöküp sessizce dua ettin. Adamların bir süre daha sakin.'), 'good'); }
  if (v === 'offer') { const r = makeOffering(g, s); if (r.ok) { await passage(ctx,'offering',HOURS.offering,{paid:cost}); ctx.audio?.sfx?.('coins'); toast(Tt('Adağın sunağa kondu: {p1}.', { p1: Tt(f.blessing) }) + (r.own ? '' : ' ' + Tt('Kasabanın ileri gelenleri bunu duydu.')), 'good'); } }
  redraw();
}

// --- the infirmary ------------------------------------------------------------------------------------
export async function infirmary(ctx, s, inTalk = false) {
  const g = ctx.g, n = woundedCount(g), cost = healCost(g);
  if (!n) return choice('Şifahane', '<p>Sedirler boş. Bölüğünde yaralı yok; rahipler buna da şükrediyor.</p>', [{ label: 'Tamam', primary: true }]);
  const ok = await choice('Şifahane', Tt('<p>Rahipler yaraları sirkeyle yıkar, merhemler ve dualarla sarar. {p1} yaralın var; adam başı {p2} altın.</p><p class="muted">Çoğu birkaç saat içinde ayağa kalkar, ağır yaralılar biraz daha yatar.</p>', { p1: n, p2: HEAL_PER }), [
    { label: Tt('Yaralıları bırak ({p1} altın)', { p1: fmt(cost) })+costTime(HOURS.heal), value: 1, primary: true, disabled: g.player.gold < cost },
    { label: 'Vazgeç', value: 0 }]);
  if (!ok) return;
  const r = healWounded(g);
  if (!r.ok) return;
  await passage(ctx, 'heal', HOURS.heal, { paid: r.cost });
  const msg = Tt('{p1} adamın sargıları değişti, ayağa kalktı.', { p1: r.healed });
  if (inTalk) return msg;
  toast(msg, 'good');
}

// --- alms box: alms and penance -----------------------------------------------------------------------
export async function almsBox(ctx, s, redraw = () => {}) {
  const g = ctx.g, pi = penanceInfo(g, s), can = canAlms(g, s);
  const names = ['Bir avuç sikke', 'Bir kese', 'Bir sandık ekmek ve odun'];
  const opts = ALMS.map((a, i) => ({ label: Tt('{p1} ({p2} altın)', { p1: Tt(names[i]), p2: a }), value: 'a' + i, disabled: !can || g.player.gold < a, tip: can ? Tt('Cömertlik +{p1}; kasabanın ileri gelenleri duyar.', { p1: (i + 1) * 2 }) : 'Bu hafta sadakanı verdin.' }));
  if (pi.crime > 0) opts.push({ label: Tt('Kefaret öde ({p1} altın)', { p1: fmt(pi.cost) })+costTime(HOURS.penance), value: 'pen', danger: false, disabled: !pi.ready || g.player.gold < pi.cost, tip: pi.ready ? Tt('{p1} defterindeki suçun {p2} puan hafifler. Haftada bir.', { p1: pi.k.name, p2: pi.cut }) : 'Bu hafta kefaretini ödedin.' });
  opts.push({ label: 'Vazgeç', value: 0 });
  const v = await choice('Sadaka sandığı', `<p>${Tt('Demir kuşaklı bir sandık. Üstündeki yarığın kenarı, yıllardır atılan sikkelerden parlamış.')}</p>${pi.crime > 0 ? `<p class="muted">${Tt('Bu diyarın defterinde adın {p1} suç puanıyla yazılı. Rahipler bağışla birlikte yapılan tövbeyi kadıya da duyurur.', { p1: pi.crime })}</p>` : ''}`, opts);
  if (typeof v === 'string' && v[0] === 'a') { const r = giveAlms(g, s, ALMS[+v.slice(1)]); if (r.ok) { ctx.audio?.sfx?.('coins'); toast('Sandığın içinde sikkelerin sesi. Kapıdaki dilenciler seni gözleriyle uğurluyor.', 'good'); } }
  if (v === 'pen') { const r = doPenance(g, s); if (r.ok) await passage(ctx,'penance',HOURS.penance,{paid:r.cost}); if (r.ok) toast(r.left ? Tt('Kefaretin kabul edildi. Defterde hâlâ {p1} puan var.', { p1: r.left }) : 'Kefaretin kabul edildi. Bu diyarın defterinde adın temizlendi.', 'good'); }
  redraw();
}

// --- the library --------------------------------------------------------------------------------------
export async function library(ctx, s) {
  const g = ctx.g, k = loreKeeping(s.culture);
  let result = '';
  while (true) {
    const books = libraryOf(g, s);
    const v = await choice(k.spot, result ? `<p class="pos">${esc(result)}</p>` : `<p>${Tt(k.intro)}</p>`, [
      ...books.map(b => ({ label: `${Tt(b.title)}${b.read ? ' ✓' : costTime(HOURS.book)}`, value: b.key, disabled: b.read, tip: b.read ? k.heard : skillName(b.skill)+' +'+BOOK_XP+' XP'+costTime(HOURS.book) })),
      { label: k.leave, value: 0 }]);
    if (!v) return;
    const r = readBook(g, s, v);
    if (r.ok) {
      const receipt = await passage(ctx, 'book');
      if (receipt?.interrupt || playerHero(g)?.alive === false) return;
      result = Tt(k.done, { p1: Tt(r.book.title), p2: skillName(r.book.skill) });
    }
  }
}

// --- feasts -------------------------------------------------------------------------------------------
export async function feast(ctx, s, f) {
  const g = ctx.g;
  if (!f || g.parties[g.player.partyId]?.inSettlement !== s.id) return;
  const chk = joinFeastCheck(g, s, f);
  const today = festivalAt(g, s);
  if (!today || today.id !== f.id || today.year !== f.year) return toast(chk.why, 'info');
  const a = today.act;
  const bits = [];
  if (a.cost) bits.push(Tt('{p1} altın', { p1: a.cost }));
  if (a.skill) bits.push(Tt('{p1} deneyimi', { p1: skillName(a.skill) }));
  if (a.prize) bits.push(Tt('kazanana {p1} altın', { p1: a.prize }));
  if (a.hurt) bits.push(Tt('kaybedersen hırpalanırsın'));
  const last = civilDate(calendarDay(g) + today.left - 1, LANG === 'en');
  const until = today.left === 1 ? Tt('Bugün bayramın son günü.') : (LANG === 'en' ? 'Last day · ' : 'Son gün · ') + last;
  const v = await choice(Tt(today.name), `<p>${Tt(today.line)}</p><p class="muted">${until}</p>${bits.length ? `<p class="muted">${bits.join(' · ')}</p>` : ''}`, [
    { label: Tt(a.label)+costTime(HOURS.feast), value: 1, primary: true, disabled: !chk.ok, tip: chk.ok ? null : Tt(chk.why) },
    { label: 'Uzaktan izle', value: 0 }]);
  if (!v || g.parties[g.player.partyId]?.inSettlement !== s.id) return;
  const r = joinFeast(g, s, f);
  if (!r.ok) return toast(r.why, 'info');
  const receipt = await passage(ctx, 'feast', HOURS.feast, { paid: (r.cost || 0) - r.gold });
  if (receipt?.interrupt || playerHero(g)?.alive === false) return;
  ctx.audio?.sfx?.(a.odds ? 'dice' : 'coins');
  let msg;
  if (a.odds) msg = r.won ? Tt('Kazandın! Kalabalık adını haykırıyor.{p1}', { p1: r.gold ? ' ' + Tt('{p1} altın senin.', { p1: r.gold }) : '' }) : (r.hurt ? 'Bu sefer olmadı; biraz hırpalandın ama herkes cesaretini konuştu.' : 'Bu sefer olmadı. Kalabalık yine de sana bir kadeh uzatıyor.');
  else msg = Tt('{p1} kutlamasına katıldın. Adamların bu günü uzun süre anlatacak.', { p1: Tt(f.name) });
  await choice(Tt(today.name), el('div.sk-choice__text', {}, el('p', {}, msg),
    r.hurt ? el('p.neg', {}, (LANG === 'en' ? 'Health' : 'Can') + ' −' + fmt(r.hurt)) : null),
    [{ label: 'Anlaşıldı.', primary: true }], { sub: s.name });
}

// the calendar: feasts of the peoples around, and the market days of nearby towns
export async function feastCalendar(ctx, s = null) {
  const g = ctx.g, me = playerHero(g);
  const party = g.parties[g.player.partyId];
  const px = s?.x ?? party?.x ?? 0, py = s?.y ?? party?.y ?? 0;
  const towns = Object.values(g.settlements || {}).filter(t => t.kind === 'town').map(t => [t, Math.hypot(t.x - px, t.y - py)]).sort((a, b) => a[1] - b[1]).slice(0, 6).map(x => x[0]);
  const cultures = [s?.culture || me?.culture, ...towns.map(t => t.culture)].filter(Boolean);
  const up = upcomingFestivals(g, cultures, 8);
  const date = d => civilDate(calendarDay(g) + d, LANG === 'en');
  const when = d => d === 0 ? `<b class="pos">${Tt('Bugün')}</b>`
    : (d === 1 ? (LANG === 'en' ? 'Tomorrow' : 'Yarın') : Tt('{p1} gün sonra', { p1: d })) + `<div class="muted">${date(d)}</div>`;
  const row = u => `<tr><td><b>${Tt(u.festival.name)}</b><div class="muted">${Tt(faithOf(u.culture).name)} · ${Tt(CULTURES[u.culture]?.name || '')}</div></td><td>${when(u.inDays)}</td><td class="muted">${Tt(u.festival.line)}</td></tr>`;
  const mrow = t => `<tr><td><b>${esc(t.name)}</b><div class="muted">${Tt(WEEKDAYS[marketDayOf(t)])}</div></td><td>${when(daysToMarket(g, t))}</td></tr>`;
  await choice('Bayram takvimi', `<p class="muted">${date(0)} · ${Tt(weekday(g))}</p>
    <table class="sk-table sk-cal"><tbody>${up.map(row).join('')}</tbody></table>
    <div class="sk-section">${Tt('Yakın şehirlerin pazar günleri')}</div>
    <table class="sk-table sk-cal"><tbody>${towns.map(mrow).join('')}</tbody></table>
    <p class="muted">${Tt('Pazar gününde tezgâhlar kalabalık: alırken %{p1} ucuz, satarken %{p2} pahalı.', { p1: pct(MARKET_DAY_BUY), p2: pct(MARKET_DAY_SELL) })}</p>`, [{ label: 'Kapat', primary: true }], { cls: 'sk-wide' });
}

// --- the bathhouse ------------------------------------------------------------------------------------
export async function soak(ctx, s, redraw = () => {}) {
  const g = ctx.g, st = bathStyle(s), cost = bathCost(g);
  const v = await choice(Tt(bathName(s)), `<p>${Tt(BATH_LINE[st])}</p><p class="muted">${Tt('Bütün bölük sırayla yıkanır, çamaşırlar kaynatılır.')}</p>`, [
    { label: Tt('Bölüğü yıkat ({p1} altın)', { p1: fmt(cost) })+costTime(HOURS.bath), value: 1, primary: true, disabled: !canBathe(g, s) || g.player.gold < cost, tip: canBathe(g, s) ? 'Moral yükselir, küçük yaralar kapanır; birkaç gün temiz görünürsün.' : 'Bugün yıkandınız.' },
    { label: 'Vazgeç', value: 0 }]);
  if (!v) return;
  const r = bathe(g, s);
  if (r.ok) { await passage(ctx,'bath',HOURS.bath,{paid:cost}); toast(Tt('Sıcak su, sabun, temiz çamaşır. Adamların gülüyor.{p1}', { p1: r.healed ? ' ' + Tt('{p1} yaralı ayağa kalktı.', { p1: r.healed }) : '' }), 'good'); }
  redraw();
}
export async function barberChair(ctx, s, redraw = () => {}) {
  const g = ctx.g;
  const v = await choice('Berber', `<p>${Tt('Berber usturasını kayışa sürterken seni baştan aşağı süzüyor. “Sakal mı, saç mı, ikisi birden mi? Yol tozu da bedava.”')}</p>`, [
    { label: Tt('Tıraş ol ({p1} altın)', { p1: BARBER_COST })+costTime(HOURS.barber), value: 1, primary: true, disabled: !canBarber(g, s) || g.player.gold < BARBER_COST, tip: canBarber(g, s) ? 'Beş gün temiz ve derli toplu görünürsün: ileri gelenler hediyeni daha sıcak karşılar.' : 'Bugün tıraş oldun.' },
    { label: 'Vazgeç', value: 0 }]);
  if (v && barber(g, s).ok) { await passage(ctx,'barber',HOURS.barber,{paid:BARBER_COST}); ctx.audio?.sfx?.('coins'); toast('Ustura iki kez kayıştan geçti, bir kez yüzünden. Aynada başka biri var.', 'good'); }
  redraw();
}
export async function bathBench(ctx, s, { rumor, redraw = () => {} } = {}) {
  const g = ctx.g;
  if (!canBench(g, s)) return choice('Sıcak taş', '<p>Bugün yeterince ter döktün. Taş seni tanıyor artık.</p>', [{ label: 'Tamam', primary: true }]);
  const m = sitOnBench(g, s);
  await passage(ctx,'bench');
  if (m) {
    const n = m.notable;
    await choice(n.name, `<p>${Tt(BENCH_LINES[m.line])}</p><p class="muted">${Tt('{p1} ile buharın içinde uzun uzun konuştun. Burada kimse unvanını giymiyor.', { p1: n.name })}</p>`, [{ label: 'Kalkmadan önce bir şey daha sor', value: 1, primary: true }]);
    toast(Tt('{p1} ile aran ısındı.', { p1: n.name }), 'good');
  }
  if (rumor) { const gold = g.player.gold; g.player.gold += 2; await rumor(); g.player.gold = gold; }
  redraw();
}
export const bathAttendantTalk = (ctx, s, redraw) => soak(ctx, s, redraw);
export { isClean };
