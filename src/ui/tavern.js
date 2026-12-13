// Tavern screens: the innkeeper's counter (drinks, feasts, the back door), the bard who sings about
// you, and the odd visitors a town turns up. Adult matters stay off-stage: a line, a cost, a consequence.
import { t as Tt } from '../i18n/index.js';
import { choice, toast, fmt } from './ui.js';
import { playerHero, playerParty, addRenown, addTrait, giveSkillXp } from '../sim/player.js';
import { troopCount } from '../sim/game.js';
import { strainsOf, strainLine, noteIntel } from '../sim/strain.js';
import { chiefRumors, bounty, famed, TEMPERS } from '../sim/chiefs.js';
import { fill } from '../data/flavor.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import {
  roundCost, feastCost, canRound, buyRound, canFeast, holdFeast, songworthyDeed, commissionSong, knownSong,
  hasPleasureHouse, pleasureCost, sendMenToHouse, visitorsAt, sorcererTell, SORCERY, sorceryOutcome, swindleOutcome,
} from '../sim/tavern.js';

import { GOSSIP, gossipCost, spreadGossip, INTEL_COST, buyIntel, canSpy, sendSpy, spyOdds, SPY_DAYS } from '../sim/intrigue.js';

const KIND_TR = { fraud: 'şarlatan', novice: 'acemi', renowned: 'namlı' };

export async function innkeeperTalk(ctx, s, { rumor, rest }) {
  const g = ctx.g;
  while (true) {
    const r = canRound(g, s), f = canFeast(g, s), men = troopCount(playerParty(g));
    const opts = [
      { label: 'Dedikodu var mı?', value: 'rumor' },
      { label: Tt('Bölüğe bir tur ısmarla ({p1} altın)', { p1: fmt(roundCost(g)) }), value: 'round', disabled: !r.ok, tip: r.soon ? 'Bugün zaten bir tur ısmarladın; yarın yine.' : Tt('{p1} adama bir kadeh. Moral birkaç gün yüksek kalır.', { p1: men }) },
      s.kind === 'town' ? { label: Tt('Şölen ver ({p1} altın)', { p1: fmt(feastCost(g)) }), value: 'feast', disabled: !f.ok, tip: f.wait ? Tt('Son şölenin üstünden bir hafta geçmedi ({p1} gün kaldı).', { p1: f.wait }) : 'Kuzu çevirme, testi testi şarap. Adamların bir hafta coşkulu kalır, ileri gelenler seni hatırlar.' } : null,
      hasPleasureHouse(s) ? { label: Tt('Adamlara arka sokaktaki evin yolunu göster ({p1} altın)', { p1: fmt(pleasureCost(g)) }), value: 'house', tip: 'Moral yükselir. Kavga, hastalık ve yankesicilik de çıkabilir. Bazıları bunu duyunca kaşlarını çatar.' } : null,
      chiefRumors(g, s.x, s.y).length ? { label: 'Başına ödül konmuş biri var mı?', value: 'heads', tip: 'Adı duyulmuş haydut reisleri, başlarındaki ödül ve yuvalarının kabaca nerede olduğu.' } : null,
      { label: 'Kulağına eğil...', value: 'whisper', tip: 'Para karşılığı dedikodu yaydırmak, bir beyin izini sürmek, birini bir sarayın içine sokmak.' },
      { label: 'Oda tut (20 altın)', value: 'rest', disabled: g.player.gold < 20 },
      { label: 'Hoşça kal', value: 'bye' },
    ].filter(Boolean);
    const v = await choice('Hancı', `<p><i>“${innLine(g, s)}”</i></p>`, opts, { cls: 'sk-enc' });
    if (v === 'rumor') { await rumor(); continue; }
    if (v === 'round') {
      const res = buyRound(g, s); if (!res) continue;
      ctx.audio?.sfx?.('coin');
      await choice('Bir tur', Tt('<p>Hancı fıçının tıpasını çekiyor. Kadehler masadan masaya geçiyor; biri bir türkü tutturuyor, ötekiler eşlik ediyor. Adamların adını bağırarak kadeh kaldırıyor.</p><p class="muted">{p1} altın harcadın. Moral birkaç gün yüksek.</p>', { p1: fmt(res.cost) }), [{ label: 'Şerefe', primary: true }]);
      ctx.refresh(); continue;
    }
    if (v === 'feast') {
      const bard = await choice('Şölen', '<p>Hancı ellerini ovuşturuyor: <i>“Kuzular hazır, şarap mahzende. Ozanı da çağırayım mı? Ozanlı şölen başka olur, ama o da kesesini ister.”</i></p>',
        [{ label: 'Ozanı da çağır (+60 altın)', value: 1, primary: true, disabled: g.player.gold < feastCost(g) + 60 }, { label: 'Ozansız olsun', value: 2 }, { label: 'Vazgeç', value: 0 }]);
      if (!bard) continue;
      const res = holdFeast(g, s, bard === 1); if (!res) continue;
      addRenown(g, res.renown); addTrait(g, 'generosity', 6);
      ctx.audio?.sfx?.('coin');
      await choice('Şölen', `<p>Avluya uzun sofralar kuruluyor. Ateşin başında kuzular dönüyor, şarap testileri boşaldıkça doluyor.${bard === 1 ? ' Ozan sazını göğsüne bastırıp senin adını anıyor; kalabalık nakarata katılıyor.' : ''} Gece yarısı ${s.name} sokaklarında hâlâ senin sofrandan söz ediliyor.</p>${res.touched.length ? Tt('<p class="muted">{p1} sofrana uğradı.</p>', { p1: res.touched.join(', ') }) : ''}<p class="muted">${fmt(res.cost)} altın. Adamların bir hafta coşkulu, ünün +${res.renown}.</p>`, [{ label: 'Gece uzun olsun', primary: true }]);
      ctx.refresh(); continue;
    }
    if (v === 'house') {
      const res = sendMenToHouse(g, s); if (!res) { toast('Kese buna yetmiyor.', 'war'); continue; }
      const h = playerHero(g);
      if ((h.traits.honor || 0) > 0) addTrait(g, 'honor', -2);
      const lines = ['<p>Adamların fenerlerin söndüğü sokağa dağılıyor. Sen hanın önünde oturup gecenin sesini dinliyorsun.</p>', '<p>Sabah dönüyorlar: uykusuz, sırıtkan, keseleri hafif.</p>'];
      if (res.fight) lines.push('<p class="neg">Gece yarısı bir kavga çıktı; şehir bekçileri araya girdi. Kasabanın ileri gelenleri bunu duydu; adın biraz lekelendi.</p>');
      if (res.sick) lines.push(`<p class="neg">${res.sick} adam halsiz döndü; birkaç gün sırt üstü yatacaklar.</p>`);
      if (res.robbed) lines.push(`<p class="neg">Biri kesesini unuttu, biri de seninkinden ${fmt(res.robbed)} altın çaldırdı.</p>`);
      await choice('Gece', lines.join('') + `<p class="muted">${fmt(res.cost)} altın. Moral birkaç gün yüksek.</p>`, [{ label: 'Yeni gün', primary: true }]);
      ctx.refresh(); continue;
    }
    if (v === 'rest') { await rest(); return; }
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
    const where = g.player.known[o.lair.id] ? `yuvası ${o.lair.name}` : `${o.dir}, ${o.days} günlük yolda bir yerde saklanıyor`;
    return `<p><b>${o.c.name}</b> · ${TEMPERS[o.c.temper].name.toLowerCase()}, ${famed(o.c)}. Başında <b>${fmt(bounty(o.c))}</b> altın. ${o.c.villages ? (Tt('{p1} köy bastı.', { p1: o.c.villages }) + ' ') : ''}Derler ki ${where}.${sure ? ' <span class="pos">(Haritana işaretledin.)</span>' : ''}</p>`;
  });
  await choice('Ödüllü başlar', `<p>Hancı sesini alçaltıyor: <i>“Duvara asılı fermanları okuyamayanlar bana sorar.”</i></p>${lines.join('')}`, [{ label: 'Akılda tutarım', primary: true }], { cls: 'sk-enc' });
}

// The innkeeper's quieter trade: tales for hire, what his guests let slip, and doors into great houses.
function lordsAround(g, s) {
  const k = g.kingdomOfSettlement(s); if (!k) return [];
  return (k.clans || []).map(cid => g.heroes[g.clans[cid]?.leader]).filter(h => h?.alive && h.id !== g.player.heroId).slice(0, 8);
}
async function whisper(ctx, s) {
  const g = ctx.g, lords = lordsAround(g, s);
  const comps = (g.player.companions || []).map(id => g.heroes[id]).filter(c => c?.alive && c.wanderer);
  const v = await choice('Hancı', '<p>Hancı bezini omzuna atıp sesini alçaltıyor: <i>“Ne lazım?”</i></p>', [
    { label: `${GOSSIP.praise.label} (${fmt(gossipCost(g, 'praise'))} altın)`, value: 'praise', disabled: g.player.gold < gossipCost(g, 'praise'), tip: GOSSIP.praise.tip },
    { label: `${GOSSIP.slander.label} (${fmt(gossipCost(g, 'slander'))} altın)`, value: 'slander', disabled: !lords.length || g.player.gold < gossipCost(g, 'slander'), tip: GOSSIP.slander.tip },
    { label: `Bir beyin nerede olduğunu sor (${INTEL_COST} altın)`, value: 'intel', disabled: !lords.length || g.player.gold < INTEL_COST, tip: 'Hancının müdavimleri bir beyin nerede olduğunu, yanında kaç adam olduğunu ve adamlarının derdini bilir. Bedava değil.' },
    { label: 'Bir yoldaşını bir beyin hanesine sok', value: 'spy', disabled: !lords.length || !comps.length, tip: comps.length ? `Yoldaşın ${SPY_DAYS[0]}–${SPY_DAYS[1]} gün bölükten ayrılır. Dönerse bir sır getirebilir; yakalanırsa yaralı ve eli boş döner.` : 'Bunun için güvendiğin bir yoldaş gerek.' },
    { label: 'Boş ver', value: 'x' }], { cls: 'sk-enc' });
  if (!v || v === 'x') return;
  const pickLord = async (q) => { const r = await choice('Hancı', `<p class="muted">${q}</p>`, [...lords.map(h => ({ label: h.name, value: h.id })), { label: 'Vazgeç', value: 'x' }], { cls: 'sk-enc' }); return r && r !== 'x' ? g.heroes[r] : null; };
  if (v === 'praise') {
    const r = spreadGossip(g, s, 'praise'); if (!r) return;
    if (r.soon) { toast(`Bu kasabada adın zaten dilden dile. ${r.soon} gün bekle.`, 'info'); return; }
    await choice('Hancı', `<p>O akşam hanın her masasında senin adın geçiyor. Hancı her anlatışta düşmanların sayısını biraz daha artırıyor.</p><p class="muted">${fmt(r.cost)} altın. Ünün +${r.renown}. Adın bir süre çok anılacak; yalanların varsa daha çok sorgulanır.</p>`, [{ label: 'Güzel', primary: true }], { cls: 'sk-enc' });
  } else if (v === 'slander') {
    const t = await pickLord('Kimin adını karalayacaksın?'); if (!t) return;
    const r = spreadGossip(g, s, 'slander', t); if (!r) return;
    if (r.soon) { toast(`Hancı bir hafta dolmadan yeni bir söz yaymaz. ${r.soon} gün bekle.`, 'info'); return; }
    addTrait(g, 'honor', -2);
    await choice('Hancı', `<p>Birkaç gün içinde ${t.name} hakkında çirkin sözler çarşıdan saraya kadar uzanıyor.</p><p class="muted">${t.name} hanedanı nüfuz kaybetti (−${r.loss}).</p>${r.traced ? Tt('<p class="neg">Sözün kaynağı sana kadar izlendi. {p1} bunu öğrendi.</p>', { p1: t.name }) : ''}`, [{ label: 'Devam', primary: true }], { cls: 'sk-enc' });
  } else if (v === 'intel') {
    const t = await pickLord('Kimi soruyorsun?'); if (!t) return;
    const r = buyIntel(g, t); if (!r) return;
    const lp = t.party && g.parties[t.party];
    const st = lp ? strainsOf(g, lp, ctx.sim.partyLimit(lp)) : [];
    if (lp) noteIntel(g, t.id);
    const trouble = st.length ? ` Adamları dertli ama: ${strainLine(st).toLocaleLowerCase('tr')}.` : lp ? ' Ne aç ne açıkta, keyifleri yerinde.' : '';
    await choice('Hancı', `<p><i>“${t.name} mi? Son duyduğuma göre ${r.where}.${r.men ? (' ' + Tt('Yanında aşağı yukarı {p1} adam var{p2}.', { p1: Math.round(r.men / 10) * 10 || r.men, p2: r.army ? ', bir ordunun parçası' : '' })) : ''}${trouble}”</i></p><p class="muted">${INTEL_COST} altın. Haberler birkaç günlük olabilir.</p>`, [{ label: 'Sağ ol', primary: true }], { cls: 'sk-enc' });
  } else if (v === 'spy') {
    const t = await pickLord('Kimin hanesine?'); if (!t) return;
    const cid = await choice('Hancı', '<p class="muted">Kimi göndereceksin? Hileye ve söze yatkın olanlar daha kolay sızar; bir kadın nedime ya da eğlence için çağrılan biri olarak kapıdan daha rahat geçer.</p>', [...comps.map(c => ({ label: `${c.name} (aşağı yukarı ${Math.round(spyOdds(g, c, t) * 100)}%)`, value: c.id, disabled: !canSpy(g, c, t).ok, tip: canSpy(g, c, t).why || '' })), { label: 'Vazgeç', value: 'x' }], { cls: 'sk-enc' });
    if (!cid || cid === 'x') return;
    const c = g.heroes[cid]; const m = sendSpy(g, c, t); if (!m) return;
    await choice('Hancı', `<p>${c.name} başka bir kılıkta, başka bir adla ${t.name} hanesinin kapısını çalacak. ${m.until - g.day} gün sonra dönmesi gerek.</p><p class="muted">O dönene dek bölükte değil.</p>`, [{ label: 'Kolay gelsin', primary: true }], { cls: 'sk-enc' });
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
  const deed = songworthyDeed(g);
  const opts = [{ label: 'Bir şey çal', value: 'play', primary: !known }];
  if (known) opts.unshift({ label: 'Benim türkümü çal', value: 'mine', primary: true });
  if (deed) opts.push({ label: 'Son zaferimi türküye dök', value: 'commission', tip: 'Ozana para verip bir zaferini türkü yaptır. Türkü kasabadan kasabaya yürür; gittiği yerde adını taşır.' });
  opts.push({ label: 'Hoşça kal', value: 'bye' });
  const intro = known && known.town !== s.id ? `<p>Ozan seni görünce gülümsüyor: <i>“Senin türkün buraya senden önce geldi, yolcu.”</i></p>` : '<p>Ozan sazının tellerini yokluyor.</p>';
  const v = await choice('Ozan', intro, opts, { cls: 'sk-enc' });
  if (v === 'play') return oldBard();
  if (v === 'mine') {
    const lines = songLines(g, known);
    addRenown(g, 1);
    await choice('Senin türkün', `<blockquote class="sk-song">${lines}</blockquote><p class="muted">Meyhanedekiler sana dönüp bakıyor. Bazıları kadehini kaldırıyor.</p>`, [{ label: 'Bir altın da benden', primary: true, value: 'tip' }, { label: 'Dinledim', value: 'x' }])
      .then(r => { if (r === 'tip' && g.player.gold >= 1) g.player.gold -= 1; });
    return;
  }
  if (v === 'commission') {
    const res = commissionSong(g, s);
    if (!res) return;
    if (res.already) return choice('Ozan', '<p><i>“O zaferin türküsü zaten yazıldı. Yeni bir şey yap ki yeni bir şey yazayım.”</i></p>', [{ label: 'Haklısın', primary: true }]);
    if (res.poor) return choice('Ozan', `<p><i>“Türkü ucuz değildir, yolcu. ${fmt(res.cost)} altın getir, ömür boyu söylensin.”</i></p>`, [{ label: 'Sonra', primary: true }]);
    addRenown(g, 2); giveSkillXp(g, 'charm', 20);
    await choice('Yeni bir türkü', `<p>Ozan bir gece boyunca seni dinliyor, sorular soruyor, sonra sabaha karşı sazını alıp ilk kez söylüyor:</p><blockquote class="sk-song">${songLines(g, res.song)}</blockquote><p class="muted">${fmt(res.cost)} altın. Türkü bu kasabadan başlayıp yollara düşecek.</p>`, [{ label: 'Güzel olmuş', primary: true }]);
  }
}
function songLines(g, song) {
  const h = playerHero(g);
  const rng = new RNG(hash(song.day, song.count, 55));
  const a = rng.pick([`${song.place || 'Bozkır'} ovasında toz kalktı bir sabah,`, `Gün doğmadan yola düştü ${h.name},`, `${song.place || 'Yol'} kıyısında borular öttü,`]);
  const b = song.strong ? rng.pick([`Karşısında ${song.foe}, kalabalık, gözü dönmüş,`, `Az idi sancağı, çoktu ${song.foe}`]) : rng.pick([`${song.foe} yolunu kesti, kılıçlar parladı,`, `${song.foe} geldi, geldiği gibi gitti,`]);
  const c = song.count > 30 ? `${song.count} kişi düştü, kargalar doydu akşamüstü,` : 'Kısa sürdü kavga, uzun sürecek anısı,';
  const d = rng.pick([`Türküsü kaldı ${h.name}'in, dillerde dolaşır.`, `Bu türkü ${h.name} için, ufka dek yürür.`, `Kadehler kalksın, ${h.name} geçti buradan.`]);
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
    const opts = Object.entries(SORCERY).map(([id, sv]) => ({ label: `${sv.label} (${fmt(sv.cost)} altın)`, value: id, disabled: g.player.gold < sv.cost || met[key + ':' + id], tip: met[key + ':' + id] ? 'Bu hafta bunu zaten yaptırdın.' : sv.desc }));
    opts.push({ label: 'Uzak dur', value: 'bye' });
    const k = await choice('Büyücü', `<p>Köşedeki masada, tütsünün mavi dumanı arasında bir adam oturuyor. Önünde kum dolu bir tepsi, kemikler, küçük şişeler.</p><p class="muted"><i>${tell}</i></p>`, opts, { cls: 'sk-enc' });
    if (!SORCERY[k]) return;
    g.player.gold -= SORCERY[k].cost; met[key + ':' + k] = true;
    const rng = new RNG(v.seed + g.day + k.length);
    const out = sorceryOutcome(g, v, k, rng);
    let text = '';
    if (k === 'amulet') text = out.real ? '<p>Muska boynunda ağır ve sıcak. Adamların sana bakarken daha az tedirgin.</p>' : '<p>Muska boynunda hafif. Adamların yine de ona dokunup dua ediyor; inanç da bir şeydir.</p>';
    if (k === 'healing') text = !out.real ? '<p>Tütsü yanıyor, fısıltılar uzuyor. Sabah yaralılar yine yaralı. Büyücü çoktan gitmiş.</p>'
      : `<p>Yağ, tütsü, uzun bir gece. Sabah ${fmt(out.healed || 0)} yaralı ayağa kalkıyor.${out.backfire ? ' Ama tütsünün ağır kokusu başlara vurdu; adamlar homurdanıyor.' : ''}</p>`;
    if (k === 'fortune') text = fortuneText(ctx, s, out, rng);
    await choice('Büyücü', text, [{ label: 'Tamam', primary: true }]);
    ctx.refresh(); return;
  }
  if (v.id === 'swindler') {
    const price = 120;
    const r = await choice('Gezgin satıcı', `<p>Adam bir rulo açıyor: mürekkep lekeli, köşeleri yanık bir harita. <i>“Eski bir beyin hazinesi. Ben gidemem, dizlerim tutmaz. Sana ${price} altına veririm.”</i></p><p class="muted"><i>Haritadaki yer adları tanıdık değil.</i></p>`,
      [{ label: `Haritayı al (${price} altın)`, value: 1, disabled: g.player.gold < price || met[key] }, { label: 'Defol', value: 0, primary: true }], { cls: 'sk-enc' });
    if (!r) return;
    g.player.gold -= price; met[key] = true;
    const out = swindleOutcome(g, v);
    if (out.real) { g.player.gold += out.gold; await choice('Harita', `<p>İnanılmaz ama doğru çıkıyor: yarım gün süren bir aramadan sonra yıkık bir duvarın dibinde ${fmt(out.gold)} altınlık bir çömlek buluyorsun.</p>`, [{ label: 'Şans', primary: true }]); }
    else { addTrait(g, 'calculating', -2); await choice('Harita', '<p>Haritadaki dere yok, tepe yok, ağaç yok. Meyhaneye döndüğünde satıcı da yok.</p>', [{ label: 'Ders olsun', primary: true }]); }
    ctx.refresh(); return;
  }
  if (v.id === 'deserter') {
    const r = await choice('Asker kaçağı', '<p>Masaya eğilip fısıldıyor: <i>“Beyimin ordusundan kaçtım. Ücret yok, ekmek yok. Seninle gelirim, beş altına; ya da kılıcımı satarım.”</i></p>',
      [{ label: 'Bölüğe al (5 altın)', value: 'join', disabled: g.player.gold < 5 || met[key] }, { label: 'Kılıcını al (40 altın)', value: 'sword', disabled: g.player.gold < 40 || met[key] }, { label: 'Git başımdan', value: 0, primary: true }], { cls: 'sk-enc' });
    if (!r) return;
    met[key] = true;
    if (r === 'join') { g.player.gold -= 5; const p = playerParty(g); const tid = p.troops.slice().sort((a, b) => b.count - a.count)[0]?.id; if (tid) { p.troops.find(t => t.id === tid).count++; } toast('Kaçak bölüğe katıldı. Eski beyi onu ararsa diye başını eğik tutuyor.'); addTrait(g, 'honor', -1); }
    if (r === 'sword') { g.player.gold -= 40; g.player.inventory.goods.tools = (g.player.inventory.goods.tools || 0) + 1; toast('Kılıcı aldın; çarşıda alet olarak bile iyi para eder.'); }
    ctx.refresh(); return;
  }
  if (v.id === 'physician') {
    const p = playerParty(g), wounded = p.troops.reduce((a, t) => a + t.wounded, 0);
    const cost = 20 + wounded * 6;
    const r = await choice('Gezgin hekim', `<p><i>“Yaralıların var. Kemik sararım, yara dikerim; büyü yapmam.”</i></p>`, [{ label: `Yaralılara baktır (${fmt(cost)} altın)`, value: 1, disabled: !wounded || g.player.gold < cost || met[key] }, { label: 'Sonra', value: 0, primary: true }], { cls: 'sk-enc' });
    if (!r) return;
    g.player.gold -= cost; met[key] = true;
    let healed = 0; for (const t of p.troops) { const k = Math.ceil(t.wounded * 0.6); t.wounded -= k; healed += k; }
    giveSkillXp(g, 'medicine', 10);
    await choice('Gezgin hekim', `<p>Hekim bütün gün çalışıyor. Akşama ${fmt(healed)} adam ayakta.</p>`, [{ label: 'Sağ ol', primary: true }]);
    ctx.refresh();
  }
}
function fortuneText(ctx, s, out, rng) {
  const g = ctx.g;
  if (!out.real) return `<p>Büyücü kuma bakıp uzun uzun mırıldanıyor: <i>“${rng.pick(['Güneyde bir kapı açılacak.', 'Bir dost seni satacak, bir düşman seni kurtaracak.', 'Kırmızı bir atlı gördüm.'])}”</i></p><p class="muted">Pek bir şey anlamadın.</p>`;
  // a true sight: a hideout you do not know, if one is near
  const lair = (g.player.known ? g.settlementsNear(s.x, s.y, 260, ['hideout']) : []).filter(x => !x.cleared && !g.player.known[x.id])
    .sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
  if (lair && (out.strength >= 1 || rng.next() < 0.5)) {
    g.player.known[lair.id] = true;
    g.notify(`Falda görülen yer: ${lair.name}.`, 'war', { type: 'settlement', id: lair.id });
    return `<p>Kum kendiliğinden kayıyor. Büyücü parmağıyla bir çizgi çekiyor: <i>“Şu yönde, taşların arasında, ateş başında silahlı adamlar.”</i></p><p class="muted">Haritanda bir haydut yuvası belirdi: ${lair.name}.</p>`;
  }
  return '<p>Büyücü kuma bakıyor, sonra sana. <i>“Yolun açık. Şimdilik.”</i></p>';
}
export { fill };
