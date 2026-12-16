import { passage, HOURS, costTime } from './rest.js';
// Tavern screens: the innkeeper's counter (drinks, feasts, the back door), the bard who sings about
// you, and the odd visitors a town turns up. Adult matters stay off-stage: a line, a cost, a consequence.
import { LANG, tx, t as Tt } from '../i18n/index.js';
import { choice, toast, fmt } from './ui.js';
import { playerHero, playerParty, addRenown, addTrait, giveSkillXp, partyLimit } from '../sim/player.js';
import { troopCount, addTroops } from '../sim/game.js';
import { recruitsFor } from '../data/troops.js';
import { strainsOf, strainLine, noteIntel } from '../sim/strain.js';
import { chiefRumors, bounty, famed, TEMPERS } from '../sim/chiefs.js';
import { fill } from '../data/flavor.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import {
  roundCost, feastCost, canRound, buyRound, canFeast, holdFeast, songOffer, commissionSong, knownSong,
  hasPleasureHouse, pleasureCost, sendMenToHouse, visitorsAt, sorcererTell, SORCERY, sorceryOutcome, swindleOutcome,
} from '../sim/tavern.js';

import { GOSSIP, gossipCost, gossipWait, spreadGossip, INTEL_COST, buyIntel, canSpy, sendSpy, spyOdds, SPY_DAYS } from '../sim/intrigue.js';

const KIND_TR = { fraud: 'şarlatan', novice: 'acemi', renowned: 'namlı' };

export async function innkeeperTalk(ctx, s, { rumor, rest, upstairs }) {
  const g = ctx.g;
  while (true) {
    const r = canRound(g, s), f = canFeast(g, s), men = troopCount(playerParty(g));
    const opts = [
      { label: Tt('Dedikodu var mı?') + ' · ' + tx(g.player.gold >= 2 ? '2 altın' : '0 altın'), value: 'rumor' },
      { label: Tt('Bölüğe bir tur ısmarla ({p1} altın)', { p1: fmt(roundCost(g)) })+costTime(HOURS.round), value: 'round', disabled: !r.ok, tip: r.soon ? 'Bugün zaten bir tur ısmarladın; yarın yine.' : Tt('{p1} adama bir kadeh. Moral birkaç gün yüksek kalır.', { p1: men }) },
      s.kind === 'town' ? { label: Tt('Şölen ver ({p1} altın)', { p1: fmt(feastCost(g)) })+costTime(HOURS.banquet), value: 'feast', disabled: !f.ok, tip: f.wait ? Tt('Son şölenin üstünden bir hafta geçmedi ({p1} gün kaldı).', { p1: f.wait }) : 'Kuzu çevirme, testi testi şarap. Adamların bir hafta coşkulu kalır, ileri gelenler seni hatırlar.' } : null,
      hasPleasureHouse(s) && upstairs ? { label: 'Arka sokaktaki evi kim işletiyor?', value: 'up', tip: 'Hancı başıyla merdiveni gösteriyor: evin hanımı üst katta, paravananın ardında oturur. Adamların için kapıyı o aralar; dostluğunu kazanırsan fiyatı da yumuşar.' }
      : hasPleasureHouse(s) ? { label: Tt('Adamlara arka sokaktaki evin yolunu göster ({p1} altın)', { p1: fmt(pleasureCost(g)) })+costTime(HOURS.house), value: 'house', tip: 'Moral yükselir. Kavga, hastalık ve yankesicilik de çıkabilir. Bazıları bunu duyunca kaşlarını çatar.' } : null,
      chiefRumors(g, s.x, s.y).length ? { label: 'Başına ödül konmuş biri var mı?', value: 'heads', tip: 'Adı duyulmuş haydut reisleri, başlarındaki ödül ve yuvalarının kabaca nerede olduğu.' } : null,
      { label: 'Kulağına eğil...', value: 'whisper', tip: 'Para karşılığı dedikodu yaydırmak, bir beyin izini sürmek, birini bir sarayın içine sokmak.' },
      { label: Tt('Oda tut (20 altın)')+costTime(HOURS.room), value: 'rest', disabled: g.player.gold < 20 },
      { label: 'Hoşça kal', value: 'bye' },
    ].filter(Boolean);
    const v = await choice('Hancı', `<p><i>“${innLine(g, s)}”</i></p>`, opts, { cls: 'sk-enc' });
    if (v === 'rumor') { await rumor(); continue; }
    if (v === 'round') {
      const res = buyRound(g, s); if (!res) continue;
      ctx.audio?.sfx?.('coins');
      await passage(ctx,'round');
      await choice('Bir tur', Tt('<p>Hancı fıçının tıpasını çekiyor. Kadehler masadan masaya geçiyor; biri bir türkü tutturuyor, ötekiler eşlik ediyor. Adamların adını bağırarak kadeh kaldırıyor.</p><p class="muted">{p1} altın harcadın. Moral birkaç gün yüksek.</p>', { p1: fmt(res.cost) }), [{ label: 'Şerefe', primary: true }]);
      ctx.refresh(); continue;
    }
    if (v === 'feast') {
      const bard = await choice('Şölen', '<p>Hancı ellerini ovuşturuyor: <i>“Kuzular hazır, şarap mahzende. Ozanı da çağırayım mı? Ozanlı şölen başka olur, ama o da kesesini ister.”</i></p>',
        [{ label: 'Ozanı da çağır (+60 altın)', value: 1, primary: true, disabled: g.player.gold < feastCost(g) + 60 }, { label: 'Ozansız olsun', value: 2 }, { label: 'Vazgeç', value: 0 }]);
      if (!bard) continue;
      const res = holdFeast(g, s, bard === 1); if (!res) continue;
      addRenown(g, res.renown); addTrait(g, 'generosity', 6);
      ctx.audio?.sfx?.('coins');
      await passage(ctx,'banquet');
      await choice('Şölen', Tt('<p>Avluya uzun sofralar kuruluyor. Ateşin başında kuzular dönüyor, şarap testileri boşaldıkça doluyor.{p1} Gece yarısı {p2} sokaklarında hâlâ senin sofrandan söz ediliyor.</p>{p3}<p class="muted">{p4} altın. Adamların bir hafta coşkulu, ünün +{p5}.</p>', { p1: bard === 1 ? ' Ozan sazını göğsüne bastırıp senin adını anıyor; kalabalık nakarata katılıyor.' : '', p2: s.name, p3: res.touched.length ? Tt('<p class="muted">{p1} sofrana uğradı.</p>', { p1: res.touched.join(', ') }) : '', p4: fmt(res.cost), p5: res.renown }), [{ label: 'Gece uzun olsun', primary: true }]);
      ctx.refresh(); continue;
    }
    if (v === 'house') {
      const res = sendMenToHouse(g, s); if (!res) { toast('Kese buna yetmiyor.', 'war'); continue; }
      const h = playerHero(g);
      if ((h.traits.honor || 0) > 0) addTrait(g, 'honor', -2);
      const lines = ['<p>Adamların fenerlerin söndüğü sokağa dağılıyor. Sen hanın önünde oturup gecenin sesini dinliyorsun.</p>', '<p>Sabah dönüyorlar: uykusuz, sırıtkan, keseleri hafif.</p>'];
      if (res.fight) lines.push('<p class="neg">Gece yarısı bir kavga çıktı; şehir bekçileri araya girdi. Kasabanın ileri gelenleri bunu duydu; adın biraz lekelendi.</p>');
      if (res.sick) lines.push(Tt('<p class="neg">{p1} adam halsiz döndü; birkaç gün sırt üstü yatacaklar.</p>', { p1: res.sick }));
      if (res.robbed) lines.push(Tt('<p class="neg">Biri kesesini unuttu, biri de seninkinden {p1} altın çaldırdı.</p>', { p1: fmt(res.robbed) }));
      await passage(ctx,'house');
      await choice('Gece', lines.join('') + Tt('<p class="muted">{p1} altın. Moral birkaç gün yüksek.</p>', { p1: fmt(res.cost) }), [{ label: 'Yeni gün', primary: true }]);
      ctx.refresh(); continue;
    }
    if (v === 'rest') { await rest(); return; }
    if (v === 'up') { await choice('Hancı', '<p><i>“Ben şarap satarım, o başka şeyler. Merdivenden çık, en sondaki paravananın ardında. Kapıyı vurmadan girme; o hanım saygı ister.”</i></p>', [{ label: 'Üst kata çık', primary: true }], { cls: 'sk-enc' }); upstairs(); return; }
    if (v === 'whisper') { await whisper(ctx, s); continue; }
    if (v === 'heads') { await heads(ctx, s); continue; }
    return;
  }
}

// Wanted men: what the innkeeper has heard about the named chiefs, and once in a while exactly where they sleep.
async function heads(ctx, s) {
  const g = ctx.g, rng = new RNG(hash(hashStr(s.id), g.day, 91));
  const lines = chiefRumors(g, s.x, s.y).map(o => {
    const sure = !g.player.known[o.lair.id] && rng.next() < o.sure;
    if (sure) { g.player.known[o.lair.id] = true; ctx.markSettlementsDirty && ctx.markSettlementsDirty(); }
    const where = g.player.known[o.lair.id] ? Tt('yuvası {p1}', { p1: o.lair.name }) : Tt('{p1}, {p2} günlük yolda bir yerde saklanıyor', { p1: Tt(o.dir), p2: o.days });
    return Tt('<p><b>{p1}</b> · {p2}, {p3}. Başında <b>{p4}</b> altın. {p5}Derler ki {p6}.{p7}</p>', { p1: o.c.name, p2: TEMPERS[o.c.temper].name.toLowerCase(), p3: famed(o.c), p4: fmt(bounty(o.c)), p5: o.c.villages ? (Tt('{p1} köy bastı.', { p1: o.c.villages }) + ' ') : '', p6: where, p7: sure ? ' <span class="pos">(Haritana işaretledin.)</span>' : '' });
  });
  await choice('Ödüllü başlar', Tt('<p>Hancı sesini alçaltıyor: <i>“Duvara asılı fermanları okuyamayanlar bana sorar.”</i></p>{p1}', { p1: lines.join('') }), [{ label: 'Akılda tutarım', primary: true }], { cls: 'sk-enc' });
}

// The innkeeper's quieter trade: tales for hire, what his guests let slip, and doors into great houses.
function lordsAround(g, s) {
  const k = g.kingdomOfSettlement(s); if (!k) return [];
  return (k.clans || []).map(cid => g.heroes[g.clans[cid]?.leader]).filter(h => h?.alive && h.id !== g.player.heroId).slice(0, 8);
}
async function whisper(ctx, s) {
  const g = ctx.g, lords = lordsAround(g, s);
  const comps = (g.player.companions || []).map(id => g.heroes[id]).filter(c => c?.alive && c.wanderer);
  const wait = gossipWait(g, s);
  const delay = wait ? Tt('Hancı bir hafta dolmadan yeni bir söz yaymaz. {p1} gün bekle.', { p1: wait }) : '';
  const v = await choice('Hancı', '<p>Hancı bezini omzuna atıp sesini alçaltıyor: <i>“Ne lazım?”</i></p>', [
    { label: Tt('{p1} ({p2} altın)', { p1: tx(GOSSIP.praise.label), p2: fmt(gossipCost(g, 'praise')) }), value: 'praise', disabled: !!wait || g.player.gold < gossipCost(g, 'praise'), tip: delay || GOSSIP.praise.tip },
    { label: Tt('{p1} ({p2} altın)', { p1: tx(GOSSIP.slander.label), p2: fmt(gossipCost(g, 'slander')) }), value: 'slander', disabled: !!wait || !lords.length || g.player.gold < gossipCost(g, 'slander'), tip: delay || GOSSIP.slander.tip },
    { label: Tt('Bir beyin nerede olduğunu sor ({p1} altın)', { p1: INTEL_COST }), value: 'intel', disabled: !lords.length || g.player.gold < INTEL_COST, tip: 'Hancının müdavimleri bir beyin nerede olduğunu, yanında kaç adam olduğunu ve adamlarının derdini bilir. Bedava değil.' },
    { label: 'Bir yoldaşını bir beyin hanesine sok', value: 'spy', disabled: !lords.length || !comps.length, tip: comps.length ? Tt('Yoldaşın {p1}–{p2} gün bölükten ayrılır. Dönerse bir sır getirebilir; yakalanırsa yaralı ve eli boş döner.', { p1: SPY_DAYS[0], p2: SPY_DAYS[1] }) : 'Bunun için güvendiğin bir yoldaş gerek.' },
    { label: 'Boş ver', value: 'x' }], { cls: 'sk-enc' });
  if (!v || v === 'x') return;
  const pickLord = async (q) => { const r = await choice('Hancı', `<p class="muted">${q}</p>`, [...lords.map(h => ({ label: h.name, value: h.id })), { label: 'Vazgeç', value: 'x' }], { cls: 'sk-enc' }); return r && r !== 'x' ? g.heroes[r] : null; };
  if (v === 'praise') {
    const r = spreadGossip(g, s, 'praise'); if (!r) return;
    if (r.soon) { toast(Tt('Bu kasabada adın zaten dilden dile. {p1} gün bekle.', { p1: r.soon }), 'info'); return; }
    await choice('Hancı', Tt('<p>O akşam hanın her masasında senin adın geçiyor. Hancı her anlatışta düşmanların sayısını biraz daha artırıyor.</p><p class="muted">{p1} altın. Ünün +{p2}. Adın bir süre çok anılacak; yalanların varsa daha çok sorgulanır.</p>', { p1: fmt(r.cost), p2: r.renown }), [{ label: 'Güzel', primary: true }], { cls: 'sk-enc' });
  } else if (v === 'slander') {
    const t = await pickLord('Kimin adını karalayacaksın?'); if (!t) return;
    const r = spreadGossip(g, s, 'slander', t); if (!r) return;
    if (r.soon) { toast(Tt('Hancı bir hafta dolmadan yeni bir söz yaymaz. {p1} gün bekle.', { p1: r.soon }), 'info'); return; }
    addTrait(g, 'honor', -2);
    const clan = g.clans[t.clan]?.name || t.name;
    const result = LANG === 'en'
      ? `<p>Within days, ugly words about ${t.name} spread from market to palace.</p><p class="muted">${clan} · Influence −${r.loss}</p>`
      : `<p>Birkaç gün içinde ${t.name} hakkında çirkin sözler çarşıdan saraya kadar uzanıyor.</p><p class="muted">${clan} · Nüfuz −${r.loss}</p>`;
    const traced = r.traced ? Tt('<p class="neg">Sözün kaynağı sana kadar izlendi. {p1} bunu öğrendi.</p>', { p1: t.name }) : '';
    await choice('Hancı', result + traced, [{ label: 'Devam', primary: true }], { cls: 'sk-enc' });
  } else if (v === 'intel') {
    const t = await pickLord('Kimi soruyorsun?'); if (!t) return;
    const r = buyIntel(g, t); if (!r) return;
    const lp = t.party && g.parties[t.party];
    const st = lp ? strainsOf(g, lp, ctx.sim.partyLimit(lp)) : [];
    if (lp) noteIntel(g, t.id);
    const trouble = st.length ? (' ' + Tt('Adamları dertli ama: {p1}.', { p1: strainLine(st).toLocaleLowerCase('tr') })) : lp ? ' Ne aç ne açıkta, keyifleri yerinde.' : '';
    await choice('Hancı', Tt('<p><i>“{p1} mi? Son duyduğuma göre {p2}.{p3}{p4}”</i></p><p class="muted">{p5} altın. Haberler birkaç günlük olabilir.</p>', { p1: t.name, p2: r.where, p3: r.men ? (' ' + Tt('Yanında aşağı yukarı {p1} adam var{p2}.', { p1: Math.round(r.men / 10) * 10 || r.men, p2: r.army ? Tt(', bir ordunun parçası') : '' })) : '', p4: trouble, p5: INTEL_COST }), [{ label: 'Sağ ol', primary: true }], { cls: 'sk-enc' });
  } else if (v === 'spy') {
    const t = await pickLord('Kimin hanesine?'); if (!t) return;
    const cid = await choice('Hancı', '<p class="muted">Kimi göndereceksin? Hileye ve söze yatkın olanlar daha kolay sızar; bir kadın nedime ya da eğlence için çağrılan biri olarak kapıdan daha rahat geçer.</p>', [...comps.map(c => ({ label: Tt('{p1} (aşağı yukarı {p2}%)', { p1: c.name, p2: Math.round(spyOdds(g, c, t) * 100) }), value: c.id, disabled: !canSpy(g, c, t).ok, tip: canSpy(g, c, t).why || '' })), { label: 'Vazgeç', value: 'x' }], { cls: 'sk-enc' });
    if (!cid || cid === 'x') return;
    const c = g.heroes[cid]; const m = sendSpy(g, c, t); if (!m) return;
    await choice('Hancı', Tt('<p>{p1} başka bir kılıkta, başka bir adla {p2} hanesinin kapısını çalacak. {p3} gün sonra dönmesi gerek.</p><p class="muted">O dönene dek bölükte değil.</p>', { p1: c.name, p2: t.name, p3: m.until - g.day }), [{ label: 'Kolay gelsin', primary: true }], { cls: 'sk-enc' });
    ctx.refresh();
  }
}
function innLine(g, s) {
  const rng = new RNG(hash(g.day, hashStr(s.id), 7));
  const men = troopCount(playerParty(g));
  return rng.pick([
    men > 30 ? 'Bu kadar adamı bir arada görünce fıçılarım titriyor. Ama keseni de görüyorum.' : 'Gel otur yolcu, ayakların tozlu.',
    'Şarap taze, ekmek dünkü, dedikodu her zaman bol.',
    'Kavga çıkaranı kapı dışarı ederim, ama parasını önce alırım.',
    'Yolun nereye? Nereye olursa olsun, önce bir kadeh.',
  ]);
}

export async function bardTalk(ctx, s, { oldBard }) {
  const g = ctx.g;
  const known = knownSong(g, s);
  const offer = songOffer(g);
  const opts = [{ label: Tt('Bir şey çal') + ' · ' + tx(g.player.gold >= 10 ? '10 altın' : '0 altın'), value: 'play', primary: !known }];
  if (known) opts.unshift({ label: 'Benim türkümü çal', value: 'mine', primary: true });
  if (offer) opts.push({ label: Tt('{p1} ({p2} altın)', { p1: LANG === 'en' ? 'Commission a song · ' + offer.deed.foe : 'Türkü yazdır · ' + offer.deed.foe, p2: fmt(offer.cost) }) + costTime(HOURS.song), value: 'commission', disabled: g.player.gold < offer.cost, tip: 'Ozana para verip bir zaferini türkü yaptır. Türkü kasabadan kasabaya yürür; gittiği yerde adını taşır.' });
  opts.push({ label: 'Hoşça kal', value: 'bye' });
  const intro = known && known.town !== s.id ? `<p>Ozan seni görünce gülümsüyor: <i>“Senin türkün buraya senden önce geldi, yolcu.”</i></p>` : '<p>Ozan sazının tellerini yokluyor.</p>';
  const v = await choice('Ozan', intro, opts, { cls: 'sk-enc' });
  if (v === 'play') return oldBard();
  if (v === 'mine') {
    const lines = songLines(g, known);
    const bday = (g.player.bardSongDay ||= {});
    const fresh = bday[s.id] !== g.day;
    if (fresh) { bday[s.id] = g.day; addRenown(g, 1); }
    await choice('Senin türkün', Tt('<blockquote class="sk-song">{p1}</blockquote><p class="muted">{p2}</p>', { p1: lines, p2: fresh ? 'Meyhanedekiler sana dönüp bakıyor. Bazıları kadehini kaldırıyor.' : 'Türkü yeniden çalınıyor; meyhanedekiler bugün zaten yeterince dinledi.' }), [{ label: 'Bir altın da benden', primary: true, value: 'tip', disabled: g.player.gold < 1 }, { label: 'Dinledim', value: 'x' }])
      .then(r => { if (r === 'tip' && g.player.gold >= 1) g.player.gold -= 1; });
    return;
  }
  if (v === 'commission') {
    const res = commissionSong(g, s);
    if (!res) return;
    if (res.already) return choice('Ozan', '<p><i>“O zaferin türküsü zaten yazıldı. Yeni bir şey yap ki yeni bir şey yazayım.”</i></p>', [{ label: 'Haklısın', primary: true }]);
    if (res.poor) return choice('Ozan', Tt('<p><i>“Türkü ucuz değildir, yolcu. {p1} altın getir, ömür boyu söylensin.”</i></p>', { p1: fmt(res.cost) }), [{ label: 'Sonra', primary: true }]);
    addRenown(g, 2); giveSkillXp(g, 'charm', 20);
    await passage(ctx,'song',HOURS.song,{paid:res.cost});
    await choice('Yeni bir türkü', Tt('<p>Ozan bir gece boyunca seni dinliyor, sorular soruyor, sonra sabaha karşı sazını alıp ilk kez söylüyor:</p><blockquote class="sk-song">{p1}</blockquote><p class="muted">{p2} altın. Türkü bu kasabadan başlayıp yollara düşecek.</p>', { p1: songLines(g, res.song), p2: fmt(res.cost) }), [{ label: 'Güzel olmuş', primary: true }]);
  }
}
function songLines(g, song) {
  const h = playerHero(g);
  const rng = new RNG(hash(song.day, song.count, 55));
  const a = rng.pick([Tt('{p1} ovasında toz kalktı bir sabah,', { p1: song.place || 'Bozkır' }), Tt('Gün doğmadan yola düştü {p1},', { p1: h.name }), Tt('{p1} kıyısında borular öttü,', { p1: song.place || 'Yol' })]);
  const b = song.strong ? rng.pick([Tt('Karşısında {p1}, kalabalık, gözü dönmüş,', { p1: song.foe }), Tt('Az idi sancağı, çoktu {p1}', { p1: song.foe })]) : rng.pick([Tt('{p1} yolunu kesti, kılıçlar parladı,', { p1: song.foe }), Tt('{p1} geldi, geldiği gibi gitti,', { p1: song.foe })]);
  const c = song.count > 30 ? Tt('{p1} kişi düştü, kargalar doydu akşamüstü,', { p1: song.count }) : Tt('Kısa sürdü kavga, uzun sürecek anısı,');
  const d = rng.pick([Tt('Türküsü kaldı {p1}\'in, dillerde dolaşır.', { p1: h.name }), Tt('Bu türkü {p1} için, ufka dek yürür.', { p1: h.name }), Tt('Kadehler kalksın, {p1} geçti buradan.', { p1: h.name })]);
  return [a, b, c, d].join('<br>');
}

// visitors to the tavern: one line in the people list each, one dialog each
export function visitorPeople(g, s) {
  return visitorsAt(g, s).map(v => ({
    v, name: { sorcerer: 'Büyücü', swindler: 'Gezgin satıcı', deserter: 'Asker kaçağı', physician: 'Gezgin hekim' }[v.id],
    title: { sorcerer: 'Köşedeki masada, tütsü dumanında', swindler: 'Kolunun altında rulo bir harita', deserter: 'Yorgun, çamurlu, tetikte', physician: 'Çantası şişkin, elleri temiz' }[v.id],
  }));
}
export async function visitorTalk(ctx, s, v) {
  const g = ctx.g, h = playerHero(g);
  const met = (g.player.metVisitors ||= {}); const key = `${s.id}:${Math.floor(g.day / 7)}:${v.id}`;
  if (v.id === 'sorcerer') {
    const wits = Math.max(h.skills.roguery || 0, h.skills.charm || 0);
    const tell = sorcererTell(v, wits);
    const wounded = playerParty(g).troops.some(t => t.wounded > 0);
    const opts = Object.entries(SORCERY).map(([id, sv]) => ({ label: Tt('{p1} ({p2} altın)', { p1: tx(sv.label), p2: fmt(sv.cost) }), value: id, disabled: (id === 'healing' && !wounded) || g.player.gold < sv.cost || met[key + ':' + id], tip: id === 'healing' && !wounded ? 'Yaralın yok.' : met[key + ':' + id] ? 'Bu hafta bunu zaten yaptırdın.' : sv.desc }));
    opts.push({ label: 'Uzak dur', value: 'bye' });
    const k = await choice('Büyücü', Tt('<p>Köşedeki masada, tütsünün mavi dumanı arasında bir adam oturuyor. Önünde kum dolu bir tepsi, kemikler, küçük şişeler.</p><p class="muted"><i>{p1}</i></p>', { p1: tell }), opts, { cls: 'sk-enc' });
    if (!SORCERY[k]) return;
    g.player.gold -= SORCERY[k].cost; met[key + ':' + k] = true;
    const rng = new RNG(v.seed + g.day + k.length);
    const out = sorceryOutcome(g, v, k, rng);
    let text = '';
    if (k === 'amulet') text = out.real ? '<p>Muska boynunda ağır ve sıcak. Adamların sana bakarken daha az tedirgin.</p>' : '<p>Muska boynunda hafif. Adamların yine de ona dokunup dua ediyor; inanç da bir şeydir.</p>';
    if (k === 'healing') text = !out.real ? '<p>Tütsü yanıyor, fısıltılar uzuyor. Sabah yaralılar yine yaralı. Büyücü çoktan gitmiş.</p>'
      : Tt('<p>Yağ, tütsü, uzun bir gece. Sabah {p1} yaralı ayağa kalkıyor.{p2}</p>', { p1: fmt(out.healed || 0), p2: out.backfire ? ' Ama tütsünün ağır kokusu başlara vurdu; adamlar homurdanıyor.' : '' });
    if (k === 'fortune') text = fortuneText(ctx, s, out, rng);
    await choice('Büyücü', text, [{ label: 'Tamam', primary: true }]);
    ctx.refresh(); return;
  }
  if (v.id === 'swindler') {
    const price = 120;
    const r = await choice('Gezgin satıcı', Tt('<p>Adam bir rulo açıyor: mürekkep lekeli, köşeleri yanık bir harita. <i>“Eski bir beyin hazinesi. Ben gidemem, dizlerim tutmaz. Sana {p1} altına veririm.”</i></p><p class="muted"><i>Haritadaki yer adları tanıdık değil.</i></p>', { p1: price }),
      [{ label: Tt('Haritayı al ({p1} altın)', { p1: price }), value: 1, disabled: g.player.gold < price || met[key] }, { label: 'Defol', value: 0, primary: true }], { cls: 'sk-enc' });
    if (!r) return;
    g.player.gold -= price; met[key] = true;
    const out = swindleOutcome(g, v);
    if (out.real) { g.player.gold += out.gold; await choice('Harita', Tt('<p>İnanılmaz ama doğru çıkıyor: yarım gün süren bir aramadan sonra yıkık bir duvarın dibinde {p1} altınlık bir çömlek buluyorsun.</p>', { p1: fmt(out.gold) }), [{ label: 'Şans', primary: true }]); }
    else { addTrait(g, 'calculating', -2); await choice('Harita', '<p>Haritadaki dere yok, tepe yok, ağaç yok. Meyhaneye döndüğünde satıcı da yok.</p>', [{ label: 'Ders olsun', primary: true }]); }
    ctx.refresh(); return;
  }
  if (v.id === 'deserter') {
    const p = playerParty(g), full = troopCount(p) >= partyLimit(g).total;
    const r = await choice('Asker kaçağı', '<p>Masaya eğilip fısıldıyor: <i>“Beyimin ordusundan kaçtım. Ücret yok, ekmek yok. Seninle gelirim, beş altına; ya da kılıcımı satarım.”</i></p>',
      [{ label: 'Bölüğe al (5 altın)', value: 'join', disabled: g.player.gold < 5 || met[key] || full, tip: full ? 'Bölük dolu.' : null }, { label: Tt('Kılıcını al (40 altın)') + (LANG === 'en' ? ' · Tools ×1' : ' · Alet ×1'), value: 'sword', disabled: g.player.gold < 40 || met[key] }, { label: 'Git başımdan', value: 0, primary: true }], { cls: 'sk-enc' });
    if (!r) return;
    met[key] = true;
    if (r === 'join') {
      g.player.gold -= 5;
      const tid = recruitsFor(s.culture, false)[0] || 'peasant';
      addTroops(p, tid, 1);
      toast('Kaçak bölüğe katıldı. Eski beyi onu ararsa diye başını eğik tutuyor.');
      addTrait(g, 'honor', -1);
    }
    if (r === 'sword') { g.player.gold -= 40; g.player.inventory.goods.tools = (g.player.inventory.goods.tools || 0) + 1; toast('Kılıcı aldın; çarşıda alet olarak bile iyi para eder.'); }
    ctx.refresh(); return;
  }
  if (v.id === 'physician') {
    const p = playerParty(g), wounded = p.troops.reduce((a, t) => a + t.wounded, 0);
    if (!wounded) return choice('Gezgin hekim', '<p>' + Tt('Yaralın yok.') + '</p>', [{ label: 'Tamam', primary: true }]);
    const cost = 20 + wounded * 6;
    const r = await choice('Gezgin hekim', `<p><i>“Yaralıların var. Kemik sararım, yara dikerim; büyü yapmam.”</i></p>`, [{ label: Tt('Yaralılara baktır ({p1} altın)', { p1: fmt(cost) }), value: 1, disabled: g.player.gold < cost || met[key] }, { label: 'Sonra', value: 0, primary: true }], { cls: 'sk-enc' });
    if (!r) return;
    g.player.gold -= cost; met[key] = true;
    let healed = 0; for (const t of p.troops) { const k = Math.ceil(t.wounded * 0.6); t.wounded -= k; healed += k; }
    giveSkillXp(g, 'medicine', 10);
    await choice('Gezgin hekim', Tt('<p>Hekim bütün gün çalışıyor. Akşama {p1} adam ayakta.</p>', { p1: fmt(healed) }), [{ label: 'Sağ ol', primary: true }]);
    ctx.refresh();
  }
}
function fortuneText(ctx, s, out, rng) {
  const g = ctx.g;
  if (!out.real) return Tt('<p>Büyücü kuma bakıp uzun uzun mırıldanıyor: <i>“{p1}”</i></p><p class="muted">Pek bir şey anlamadın.</p>', { p1: rng.pick(['Güneyde bir kapı açılacak.', 'Bir dost seni satacak, bir düşman seni kurtaracak.', 'Kırmızı bir atlı gördüm.']) });
  // a true sight: a hideout you do not know, if one is near
  const lair = (g.player.known ? g.settlementsNear(s.x, s.y, 260, ['hideout']) : []).filter(x => !x.cleared && !g.player.known[x.id])
    .sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
  if (lair && (out.strength >= 1 || rng.next() < 0.5)) {
    g.player.known[lair.id] = true;
    g.notify(Tt('Falda görülen yer: {p1}.', { p1: lair.name }), 'war', { type: 'settlement', id: lair.id });
    return Tt('<p>Kum kendiliğinden kayıyor. Büyücü parmağıyla bir çizgi çekiyor: <i>“Şu yönde, taşların arasında, ateş başında silahlı adamlar.”</i></p><p class="muted">Haritanda bir haydut yuvası belirdi: {p1}.</p>', { p1: lair.name });
  }
  return '<p>Büyücü kuma bakıyor, sonra sana. <i>“Yolun açık. Şimdilik.”</i></p>';
}
export { fill };
