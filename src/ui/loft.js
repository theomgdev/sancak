import { passage, HOURS, costTime } from './rest.js';
// Screens for the rooms above the inn: the house's mistress, the quiet table, the thin wall.
import { t as Tt, locale } from '../i18n/index.js';
import { choice, toast, fmt } from './ui.js';
import { playerHero, addTrait, addRenown, giveSkillXp } from '../sim/player.js';
import { troopCount, healthyCount } from '../sim/game.js';
import { renderPortrait, makeGenes } from '../gfx/portrait.js';
import { CULTURES } from '../data/cultures.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import { SECRETS } from '../sim/intrigue.js';
import { pleasureCost, sendMenToHouse } from '../sim/tavern.js';
import {
  hostessOf, hostessRel, hostessGreeting, houseDiscount, secretOffer, buySecret, favorOffer, FAVORS, favorOdds, favorChoice,
  highTableOpen, highRoller, HIGH_STAKES, dealHand, cheatOdds, cheat, caughtCheating, settleHand, eavesdrop, WALL_NOTHING, WALL_TRADE, HOSTESS_TEMPERS,
} from '../sim/loft.js';

const DIE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const dice = d => `<span class="sk-dice">${d.map(x => DIE[x]).join(' ')}</span> <b>${d[0] + d[1] + d[2]}</b>`;

export function hostessPortrait(g, s, size = 96) {
  const h = hostessOf(g, s); if (!h) return null;
  try {
    const genes = makeGenes(new RNG(hash(hashStr(s.id), 6122)), { culture: s.culture, female: true });
    const cols = CULTURES[s.culture]?.colors || [];
    // a modest, well-cut robe in the house's dark colours: she is a woman of business, not a show
    const c = renderPortrait(genes, { age: h.age, female: true, culture: s.culture, size, attire: { tier: 6, colors: [cols[3] || '#5a2a3a', cols[1] || '#2a2a3a', cols[2] || '#c8a060', cols[0] || '#3a2a2a'] }, frame: true });
    const out = document.createElement('canvas'); out.width = size; out.height = size; out.getContext('2d').drawImage(c, 0, 0, size, size); return out;
  } catch (e) { return null; }
}

export async function hostessTalk(ctx, s) {
  const g = ctx.g, h = hostessOf(g, s); if (!h) return;
  const title = Tt('{p1} Hanım', { p1: h.name });
  const portrait = () => hostessPortrait(g, s, 140);
  while (true) {
    const rel = hostessRel(g, s), disc = houseDiscount(g, s);
    const cost = Math.round(pleasureCost(g) * (1 - disc));
    const sec = secretOffer(g, s), fav = favorOffer(g, s);
    const opts = [
      { label: Tt('Adamlar için kapıyı arala ({p1} altın)', { p1: fmt(cost) }), value: 'house', disabled: g.player.gold < cost, tip: Tt('Moral yükselir. Kavga, hastalık ve yankesicilik de çıkabilir; bazıları bunu duyunca kaşlarını çatar.{p1}', { p1: disc > 0 ? ' ' + Tt('Dostluğunuz hatırına %{p1} indirim.', { p1: Math.round(disc * 100) }) : '' }) },
      { label: sec && !sec.why ? Tt('Kulağına ne çalındı? ({p1} altın)', { p1: fmt(sec.price) }) : 'Kulağına ne çalındı?', value: 'secret', disabled: !!sec?.why || !sec || g.player.gold < (sec?.price || 0), tip: sec?.why || 'Bu çatı altında dilleri çözülen beylerin sırları. Haftada bir.' },
      fav ? { label: Tt('Bir derdin var gibi: {p1}', { p1: FAVORS[fav.id].title }), value: 'favor', primary: true, tip: 'Bekçiye götüremediği bir sorun. Çözersen dostluğunuz pekişir.' } : null,
      ctx.openDefter ? { label: locale().startsWith('en') ? 'The secret council' : 'Gizli meclis', value: 'shadows' } : null,
      { label: 'Hoşça kal', value: 'bye' },
    ].filter(Boolean);
    const relLine = rel >= 25 ? '<p class="pos">Sana güveniyor.</p>' : rel <= -15 ? '<p class="neg">Sana soğuk.</p>' : '';
    const v = await choice(title, Tt('<p class="muted">Paravananın ardında, mum ışığında bir defter. {p1} bir kadın, sade ama iyi dikilmiş bir entari giymiş; kalemini bırakıp sana bakıyor.</p><p><i>“{p2}”</i></p>{p3}', { p1: Tt(HOSTESS_TEMPERS[h.temper].name), p2: Tt(hostessGreeting(g, s)), p3: relLine }), opts, { portrait: portrait(), cls: 'sk-enc' });
    if (v === 'shadows') return ctx.openDefter('shadows');
    if (v === 'house') {
      const res = sendMenToHouse(g, s, disc); if (!res) { toast('Kese buna yetmiyor.', 'war'); continue; }
      if ((playerHero(g).traits.honor || 0) > 0) addTrait(g, 'honor', -2);
      const lines = ['<p>Bir işaretiyle arka kapı aralanıyor. Adamların fenerlerin söndüğü sokağa dağılıyor; sen merdivenin başında gecenin sesini dinliyorsun.</p>', '<p>Sabah dönüyorlar: uykusuz, sırıtkan, keseleri hafif.</p>'];
      if (res.fight) lines.push('<p class="neg">Gece yarısı bir kavga çıktı; şehir bekçileri araya girdi. Kasabanın ileri gelenleri bunu duydu; adın biraz lekelendi.</p>');
      if (res.sick) lines.push(Tt('<p class="neg">{p1} adam halsiz döndü; birkaç gün sırt üstü yatacaklar.</p>', { p1: res.sick }));
      if (res.robbed) lines.push(Tt('<p class="neg">Biri kesesini unuttu, biri de seninkinden {p1} altın çaldırdı.</p>', { p1: fmt(res.robbed) }));
      await passage(ctx,'house');
      await choice('Gece', lines.join('') + Tt('<p class="muted">{p1} altın. Moral birkaç gün yüksek.</p>', { p1: fmt(res.cost) }), [{ label: 'Yeni gün', primary: true }], { cls: 'sk-enc' });
      ctx.refresh(); continue;
    }
    if (v === 'secret') {
      const o = buySecret(g, s); if (!o) continue;
      ctx.audio?.sfx?.('coins');
      await choice(title, Tt('<p>Sesini alçaltıyor: <i>“{p1} geçen ay burada üç gece kaldı. Şarap dili çözer, yastık daha da çözer.”</i></p><p>Sonra {p2} hakkında bildiklerini anlatıyor. {p3}</p><p class="muted">{p4} altın. Artık {p5} ile konuşurken bu sırrı kullanabilirsin: susmanın bedelini isteyebilir, hükümdarına açabilir ya da sırrın sende güvende olduğunu söyleyebilirsin.</p>', { p1: o.lord.name, p2: Tt(SECRETS[o.kind].name), p3: Tt(SECRETS[o.kind].blurb), p4: fmt(o.price), p5: o.lord.name }), [{ label: 'Aramızda kalsın', primary: true }], { portrait: portrait(), cls: 'sk-enc' });
      ctx.refresh(); continue;
    }
    if (v === 'favor') { await favor(ctx, s, fav, title, portrait); continue; }
    return;
  }
}

async function favor(ctx, s, fav, title, portrait) {
  const g = ctx.g, f = FAVORS[fav.id];
  const men = healthyCount(g.parties[g.player.partyId]);
  const opts = f.opts.map(o => ({
    label: o.cost ? Tt('{p1} ({p2} altın)', { p1: Tt(o.label), p2: o.cost }) : o.check ? Tt('{p1} (aşağı yukarı %{p2})', { p1: Tt(o.label), p2: Math.round(favorOdds(g, o.check) * 100) }) : Tt(o.label),
    value: o.id, disabled: (o.cost && g.player.gold < o.cost) || (o.men && men < o.men), tip: Tt(o.tip),
  }));
  for (const o of opts) o.label+=costTime(HOURS.favour);
  opts.push({ label: 'Bu benim işim değil', value: 'no', tip: 'Ayıplamaz, ama bir dahaki sefere sana daha az anlatır.' });
  const v = await choice(Tt(f.title), `<p><i>“${Tt(f.text)}”</i></p>`, opts, { portrait: portrait(), cls: 'sk-enc' });
  if (!v || v === 'no') return;
  const out = favorChoice(g, s, fav, v); if (!out) return;
  if (out.honor) addTrait(g, 'honor', out.honor);
  if (out.renown) addRenown(g, out.renown);
  if (out.crime) toast(Tt('Bu şehirde adın suçluya çıktı (+{p1}).', { p1: out.crime }), 'war');
  giveSkillXp(g, v === 'talk' ? 'charm' : v === 'threat' ? 'roguery' : v === 'heal' ? 'medicine' : 'leadership', 25);
  await passage(ctx,'favour');
  const extras = [];
  if (out.gold > 0) extras.push(Tt('+{p1} altın', { p1: out.gold }));
  if (out.renown) extras.push(Tt('Ün +{p1}', { p1: out.renown }));
  await choice(title, Tt('<p>{p1}</p><p><i>“{p2}”</i></p><p class="muted">Dostluğunuz +{p3}.{p4}</p>', { p1: Tt(out.line), p2: out.ok ? 'Bunu unutmam. Bu evde senin hesabın ayrı tutulur.' : 'Denedin ya. Herkes denemez.', p3: out.rel, p4: extras.length ? ' ' + extras.join(' · ') : '' }), [{ label: 'Devam', primary: true }], { portrait: portrait(), cls: 'sk-enc' });
  ctx.refresh();
}

// ---- the quiet table ---------------------------------------------------------------------------------
export async function highTable(ctx, s) {
  const g = ctx.g, open = highTableOpen(g, s);
  if (!open.ok) return choice('Yüksek masa', `<p><i>“${Tt(open.why)}”</i></p>`, [{ label: 'Peki', primary: true }], { cls: 'sk-enc' });
  const hr = highRoller(g, s);
  const stakes = HIGH_STAKES.filter(x => g.player.gold >= x);
  const v = await choice('Yüksek masa', Tt('<p>Mumların ışığında kemik zarlar, yeşil bir çuha, kimsenin yüksek sesle konuşmadığı bir masa. Karşında bir {p1} oturuyor: {p2}. Parmaklarında yüzükler, gözlerinde sabır.</p><p class="muted">Herkes üç zar atar. Kendi zarını görüp karar verirsin: bahsi ikiye katla, gör ya da yarısını bırakıp çekil. Zarını değiştirmek de bir yol; ama bu masadakiler her hileyi görmüştür.</p><p class="muted">Masanın âdeti: gecede üç el oynanır, ev kazananın payından onda birini alır, beraberlikte kese masayı kuranda kalır.</p>', { p1: Tt(hr.kind), p2: hr.name }),
    [...stakes.map(x => ({ label: Tt('{p1} altınlık masaya otur', { p1: fmt(x) })+costTime(HOURS.highTable), value: x })), { label: 'Kalk', value: 0 }], { cls: 'sk-enc' });
  if (!v) return;
  let seed = hash(hashStr(s.id), g.hour, (g.player.loftHands = (g.player.loftHands || 0) + 1));
  const hand = dealHand(g, s, v, seed);
  ctx.audio?.sfx?.('dice');
  while (true) {
    const odds = Math.round(cheatOdds(g, s) * 100);
    const r = await choice('Yüksek masa', Tt('<p>Zarların: {p1}</p><p class="muted">{p2} zarlarını avucunda tutuyor, yüzü taş gibi.</p>', { p1: dice(hand.mine), p2: hr.name }), [
      { label: Tt('Bahsi ikiye katla ({p1})', { p1: fmt(v * 2) }), value: 'raise', disabled: g.player.gold < v * 2, tip: 'Zarı zayıfsa rakibin çekilebilir; güçlüyse kaybın iki katına çıkar.' },
      { label: 'Gör', value: 'call', primary: true },
      { label: Tt('Çekil (yarısını bırak: {p1})', { p1: fmt(Math.ceil(v / 2)) }), value: 'fold' },
      !hand.cheated ? { label: Tt('En küçük zarı yüklü olanla değiştir (yakalanma %{p1})', { p1: odds }), value: 'cheat', danger: true, tip: 'Yakalanırsan bahsi kaybedersin, masadan atılırsın, bir hafta bu masaya oturamazsın ve adın suçluya çıkar.' } : null,
    ].filter(Boolean), { cls: 'sk-enc', locked: true });
    if (r === 'cheat') {
      const c = cheat(g, s, hand);
      giveSkillXp(g, 'roguery', 30);
      if (c.caught) {
        const out = caughtCheating(g, s, hand);
        addTrait(g, 'honor', -3);
        await passage(ctx,'highTable');
        await choice('Yüksek masa', Tt('<p>Avucun masaya inerken {p1} bileğini yakalıyor. Yüklü zar çuhanın üstüne yuvarlanıyor; masada bıçaklar çekiliyor.</p><p class="neg">{p2} altın gitti, birkaç da yumruk yedin. Bir hafta bu masaya oturamazsın; şehirde adın suçluya çıktı.</p>', { p1: hr.name, p2: fmt(out.lost) }), [{ label: 'Merdivenlerden in', primary: true }], { cls: 'sk-enc' });
        ctx.refresh(); return;
      }
      continue;
    }
    const out = settleHand(g, s, hand, r);
    await passage(ctx,'highTable');
    ctx.audio?.sfx?.('coins');
    const res = out.result === 'fold' ? Tt('<p>Zarlarını kapatıp çekiliyorsun. {p1} omuz silkiyor.</p><p class="neg">−{p2} altın.</p>', { p1: hr.name, p2: fmt(-out.delta) })
      : out.result === 'theyFold' ? Tt('<p>Bahsi ikiye katlıyorsun. {p1} bir an sana bakıyor, sonra zarlarını kapatıyor.</p><p class="pos">+{p2} altın. Zarlarını görmedi bile. Evin payı: {p3}.</p>', { p1: hr.name, p2: fmt(out.delta), p3: fmt(out.share) })
      : Tt('<p>Sen: {p1} · {p2}: {p3}</p>{p4}', { p1: dice(hand.mine), p2: hr.name, p3: dice(hand.theirs), p4: out.result === 'win' ? Tt('<p class="pos">+{p1} altın. Masadakiler kadehlerini sana kaldırıyor. Evin payı: {p2}.</p>', { p1: fmt(out.delta), p2: fmt(out.share) }) : out.result === 'lose' ? Tt('<p class="neg">−{p1} altın. {p2} hiç gülümsemeden keseyi çekiyor.</p>', { p1: fmt(-out.delta), p2: hr.name }) : Tt('<p class="neg">Berabere. Masanın âdeti: {p1} altın masayı kuranda kalır.</p>', { p1: fmt(-out.delta) }) });
    const next = highTableOpen(g, s);
    const again = await choice('Yüksek masa', res, [{ label: 'Bir el daha', value: 'again', primary: true, disabled: !next.ok || g.player.gold < v, tip: next.ok ? '' : Tt(next.why) }, { label: 'Kalk', value: 'x' }], { cls: 'sk-enc' });
    ctx.refresh();
    if (again === 'again') return highTable(ctx, s);
    return;
  }
}

// ---- the thin wall ---------------------------------------------------------------------------------
export async function thinWall(ctx, s) {
  const g = ctx.g, out = eavesdrop(g, s);
  let html;
  if (out.kind === 'again') html = '<p class="muted">Bugün yeterince dinledin. Duvarın öbür yanı da artık uyuyor.</p>';
  else if (out.kind === 'caught') { addTrait(g, 'honor', -1); html = '<p>Kulağını tahtaya dayamışken kapı açılıyor. Uykulu bir yolcu seni bir süre süzüyor, sonra kapıyı yüzüne çarpıyor.</p><p class="neg">Utanç verici. Onurun biraz zedelendi.</p>'; }
  else if (out.kind === 'secret') html = Tt('<p>Duvarın öbür yanında iki adam fısıldaşıyor. Biri bir isim söylüyor: {p1}. Sonra {p2} hakkında anlatıyor. {p3}</p><p class="pos">Bir sır öğrendin. {p4} ile konuşurken kullanabilirsin.</p>', { p1: out.lord.name, p2: Tt(SECRETS[out.secret].name), p3: Tt(SECRETS[out.secret].blurb), p4: out.lord.name });
  else if (out.kind === 'trade') html = `<p>${Tt(WALL_TRADE[out.line], { p1: out.town.name })}</p><p class="muted">${Tt('{p1} haritana işaretlendi.', { p1: out.town.name })}</p>`;
  else html = `<p>${Tt(WALL_NOTHING[out.line])}</p>`;
  if (out.kind !== 'again') { giveSkillXp(g, 'roguery', 8); await passage(ctx,'wall'); }
  await choice('İnce duvar', html, [{ label: 'Devam', primary: true }], { cls: 'sk-enc' });
  ctx.refresh();
}
