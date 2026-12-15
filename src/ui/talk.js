// Conversations with lords, ladies and rulers: politics, service, ransom, courtship, quests.
import { t as Tt, tx } from '../i18n/index.js';
import { el, choice, toast, fmt, esc } from './ui.js';
import { remember, memoryGreeting, memoriesOf, wantsDuel, duelOdds, settleDuel, refuseDuel, canCallFavour, callFavour, MEMORY_KINDS } from '../sim/memory.js';
import { playerHero, playerParty, playerClan, addRenown, changeRelation, giveSkillXp, addTrait, perkEffects, TIER_RENOWN } from '../sim/player.js';
import { troopCount, partyPower, addTroops } from '../sim/game.js';
import { RNG, hash } from '../core/rng.js';
import { lordGreeting, relationBand } from '../data/flavor.js';
import { enlistCheck, enlist, RANKS, LEAVE_AFTER } from '../sim/enlist.js';
import { oathTrustNeed, lordDoubt, prejudice, APPEALS, canPetition, petitionTurn, petitionResult } from '../sim/standing.js';
import { TROOPS } from '../data/troops.js';
import { GOODS } from '../data/goods.js';
import { quirkOf, canChat, canGift, chatAbout, giveQuirkGift } from '../sim/quirks.js';
import { LIES, canLie, tellLie, doubtFor, answerDoubt, secretsOn, useSecret, SECRETS } from '../sim/intrigue.js';
import { defectionOffer, acceptDefection, playerRulesKingdom } from '../sim/sovereign.js';

const tierOf = c => c.tier || 0;
function topTrait(h) { return Object.entries(h.traits || {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]?.[0] || 'honor'; }
function relWord(r) { return r >= 50 ? 'dost' : r >= 15 ? 'yakın' : r > -10 ? 'tarafsız' : r > -40 ? 'soğuk' : 'düşman'; }

export function isRuler(g, h) { const k = g.kingdomOfClan(h.clan); return !!k && k.ruler === h.clan && g.clans[h.clan]?.leader === h.id; }

export function joinKingdom(g, k, mercenary) {
  const c = playerClan(g);
  const old = c.kingdom && g.kingdoms[c.kingdom];
  if (old) old.clans = old.clans.filter(x => x !== c.id);
  c.kingdom = k.id; if (!k.clans.includes(c.id)) k.clans.push(c.id);
  c.mercenary = !!mercenary;
  g.player.mercenaryOf = mercenary ? k.id : null;
  g.player.joinedDay = g.day;
  if (g.player.rebelFrom === k.id) g.player.rebelFrom = null;
  if (g.player.hostileKingdoms) g.player.hostileKingdoms = g.player.hostileKingdoms.filter(id => id !== k.id);
  const pp = playerParty(g); pp.kingdom = k.id;
  for (const sid of c.fiefs) { /* fiefs follow the clan */ }
  g.emit('owner', {});
}
export function leaveKingdom(g, betray = false) {
  const c = playerClan(g); const k = g.kingdoms[c.kingdom]; if (!k) return;
  k.clans = k.clans.filter(x => x !== c.id); c.kingdom = null; c.mercenary = false; g.player.mercenaryOf = null; playerParty(g).kingdom = null;
  const ruler = g.heroes[g.clans[k.ruler]?.leader];
  if (ruler) { changeRelation(g, ruler, betray ? -30 : -5); if (betray) remember(g, ruler, 'betrayed'); }
  if (betray && c.fiefs.length) { addTrait(g, 'honor', -20); g.chronicle(Tt('{p1}, {p2} ile bağını kopardı ve topraklarıyla birlikte ayrıldı.', { p1: c.name, p2: k.name })); }
  g.emit('owner', {});
}
export function mercenaryWage(g) { return Math.max(20, Math.round(Math.pow(partyPower(playerParty(g), g), 0.85) * 1.2)); }

export async function openLordTalk(ctx, h, opt = {}) {
  const g = ctx.g, me = playerHero(g), clan = playerClan(g);
  const rng = new RNG(hash(g.day, h.id.length, g.hour | 0));
  const k = g.kingdomOfClan(h.clan);
  const pk = g.playerKingdomId();
  const ruler = isRuler(g, h);
  let greet = '';
  try { greet = lordGreeting(rng, h.relation || 0, topTrait(h), { name: me.name, lord: h.name, clan: clan.name }); } catch (e) { }
  const title = `${h.name}${ruler ? (' ' + Tt('· {p1} Hükümdarı', { p1: k?.name })) : k ? ` · ${g.clans[h.clan]?.name}` : ''}`;
  let first = true;
  const doubt = doubtFor(g, h);
  if (doubt) {
    const L = LIES[doubt.kind];
    const v = await choice(title, Tt('<p><i>“Bana anlattıklarını düşündüm durdum. {p1}”</i></p><p class="muted">Yalanı yalanla örtebilir ya da itiraf edebilirsin. Zincir uzadıkça kopması kolaylaşır.</p>', { p1: doubt.kind === 'lineage' ? 'Soyunu soruşturdum; o adı taşıyan kimseyi hatırlayan yok.' : doubt.kind === 'deeds' ? 'O zaferi kimse görmemiş. Türküsünü de kimse bilmiyor.' : 'Hükümdara selamını ilettim. Seni pek hatırlamadı.' }), [
      { label: 'Daha büyük bir yalanla ört', value: 'lie', tip: Tt('Tutarsa yalan bir süre daha yaşar (zincir: {p1}). Tutmazsa her şey ortaya çıkar.', { p1: doubt.chain }) },
      { label: 'İtiraf et', value: 'confess', primary: true, tip: 'Biraz hatır kaybedersin ama yalan biter.' }], { portrait: ctx.heroPortrait(h, 140), locked: true });
    const r = answerDoubt(g, doubt, v);
    if (r.confessed) { addTrait(g, 'honor', 2); await choice(title, '<p><i>“En azından şimdi doğruyu söylüyorsun. Bunu unutmam, ama affederim.”</i></p>', [{ label: 'Sağ ol.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); }
    else if (r.holds) { addTrait(g, 'honor', -2); await choice(title, '<p><i>“Hm. Öyleyse ben yanlış kişilere sormuşum.”</i></p><p class="muted">Şimdilik inandı. Bu yalanın artık daha çok bekçiye ihtiyacı var.</p>', [{ label: 'Elbette.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); }
    else { addTrait(g, 'honor', -4); g.chronicle(Tt('{p1}, {p2} huzurunda yalanının üstüne yalan söylerken yakalandı.', { p1: me.name, p2: h.name })); await choice(title, '<p><i>“Yeter! Yüzüme baka baka. Çık git ve bir daha karşıma çıkma.”</i></p><p class="neg">Yalanın ortaya çıktı. Bu söz onun diyarında dolaşacak.</p>', [{ label: 'Çekil', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); ctx.refresh(); return; }
  }
  // a grudge answered with steel, if he is the kind of man who asks
  const grudge = !h.prisonerOf && wantsDuel(g, h);
  if (grudge) {
    const odds = duelOdds(me.power || 80, h.power || 80);
    const dv = await choice(title, Tt('<p><i>“{p1} Bunu sözle kapatamayız. Yarın şafakta, kılıçla.”</i></p><p class="muted">{p2} seni düelloya çağırıyor. Kabul edersen kin kapanır, kim kazanırsa kazansın. Reddedersen herkes bunu konuşur.</p>', { p1: MEMORY_KINDS[grudge.kind].say(grudge.place), p2: h.name }), [
      { label: 'Kabul ediyorum', value: 'y', primary: true, tip: Tt('Kazanma şansın aşağı yukarı %{p1}. Kaybetsen de kin kapanır.', { p1: Math.round(odds * 100) }) },
      { label: 'Kılıcımı senin için çekmem', value: 'n', tip: 'Ün −5, aranız biraz daha bozulur.' }], { portrait: ctx.heroPortrait(h, 140), locked: true });
    if (dv === 'y') {
      const won = rng.chance(odds); settleDuel(g, h, won);
      giveSkillXp(g, 'oneHanded', 60); giveSkillXp(g, 'athletics', 30);
      if (won) { addRenown(g, 8); g.chronicle(Tt('{p1}, kan davası yüzünden {p2} ile düello etti ve kazandı.', { p1: me.name, p2: h.name })); }
      else { me.hp = Math.max(20, (me.hp || 100) - 30); g.chronicle(Tt('{p1}, {p2} ile düello etti ve onu yere serdi.', { p1: h.name, p2: me.name })); }
      await choice(title, won ? Tt('<p>Şafak serinliğinde kılıçlar üç kez çarpıştı. Dördüncüde {p1} yere düştü. Elini uzattın; tuttu.</p><p><i>“Hesabımız kapandı.”</i></p>', { p1: h.name }) : `<p>Kılıcı kılıcından hızlıydı. Toprağa düşerken onun sesini duydun:</p><p><i>“Kalk. Hesabımız kapandı.”</i></p>`, [{ label: 'Devam', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
    } else { refuseDuel(g, h); addRenown(g, -5); g.chronicle(Tt('{p1}, {p2} düello çağrısını geri çevirdi.', { p1: me.name, p2: h.name })); }
  } else {
    const mg = memoryGreeting(g, h); if (mg) greet = mg;
  }
  while (true) {
    const lines = [];
    if (first && greet) lines.push(`<p><i>“${greet}”</i></p>`);
    first = false;
    lines.push(Tt('<p class="muted">İlişki: {p1} ({p2}) · Yaş {p3}{p4}</p>', { p1: h.relation || 0, p2: relWord(h.relation || 0), p3: Math.floor(g.age(h)), p4: h.spouse ? (' ' + Tt('· Eşi {p1}', { p1: g.heroes[h.spouse]?.name || '—' })) : '' }));
    const opts = [];
    opts.push({ label: 'Krallığın ahvali nasıl?', value: 'news' });
    { const q = quirkOf(h);
      if (q && !h.prisonerOf) {
        opts.push({ label: q.topic, value: 'qchat', disabled: !canChat(g, h), tip: 'Merakını paylaşan biriyle konuşmak hoşuna gider. Birkaç günde bir.' });
        if (canGift(g, h)) opts.push({ label: Tt('Hediye ver: {good}', { good: tx(GOODS[q.good]?.name || q.good) }), value: 'qgift', tip: 'En sevdiği şey. Elinde var; ilişki iyice ısınır.' });
      } }
    if (ruler && !pk && tierOf(clan) >= 1) opts.push({ label: 'Kılıcımı paralı asker olarak sunuyorum.', value: 'merc', tip: Tt('Günlük {p1} altın.', { p1: fmt(mercenaryWage(g)) }) });
    if (ruler && (!pk || g.player.mercenaryOf === k.id) && tierOf(clan) >= 2) opts.push({ label: 'Size sadakat yemini etmek istiyorum.', value: 'vassal', primary: (h.relation || 0) >= 0 });
    if (ruler && pk === k.id && g.player.mercenaryOf === k.id) opts.push({ label: 'Sözleşmemi bitirmek istiyorum.', value: 'endmerc' });
    if (ruler && pk === k.id && !g.player.mercenaryOf) opts.push({ label: 'Yeminimden çözülmek istiyorum.', value: 'leave', danger: true });
    if (pk && pk === k?.id && !g.player.mercenaryOf && ruler) opts.push({ label: 'Hizmetlerimin karşılığında bir tımar istiyorum.', value: 'fief' });
    opts.push({ label: 'Senin için yapabileceğim bir iş var mı?', value: 'quest' });
    if ((h.relation || 0) > -10 && Object.keys(LIES).some(kd => canLie(g, h, kd))) opts.push({ label: 'Kendinden biraz söz et...', value: 'lie', tip: 'Gerçeği biraz eğip bükmek. İnanırsa yakınlaşırsınız; ama her yalan bir gün sorgulanır.' });
    if (secretsOn(g, h).length) opts.push({ label: 'Senin hakkında bir şey biliyorum.', value: 'blackmail', danger: true, tip: 'Elindeki sırrı ona aç: susmanın bedelini iste ya da sırrın onda güvende olduğunu söyle.' });
    const revealable = ruler ? (g.player.secrets || []).filter(x => { const o = g.heroes[x.lord]; return o && o.id !== h.id && g.kingdomOfClan(o.clan)?.id === k?.id; }) : [];
    if (revealable.length) opts.push({ label: 'Beylerinden biri hakkında bilmeniz gereken bir şey var.', value: 'reveal', tip: 'Bir sırrı hükümdara anlat. O beyin hanedanı nüfuz kaybeder; senden duyduğunu öğrenirse sana düşman olur.' });
    if (h.alive && !h.prisonerOf && !(opt.party && g.hostile(playerParty(g), opt.party)) && (h.relation || 0) >= 0 && g.clans[h.clan]?.leader === h.id && !g.player.enlisted) opts.push({ label: 'Senden bir yardım isteyeceğim.', value: 'petition', tip: 'Zengin ve keyfi yerinde bir beyden altın ya da asker istemek. Sözünü iyi seç: her bey başka bir şeye kulak verir. Ne olursa olsun biraz hatırın gider.' });
    const theirMen = g.player.prisonerHeroes.map(id => g.heroes[id]).filter(x => x && g.kingdomOfClan(x.clan) === k && x.id !== h.id);
    if (theirMen.length) opts.push({ label: Tt('Elimdeki esirleriniz için fidye konuşalım ({p1})', { p1: theirMen.length }), value: 'ransom' });
    if (canCourt(g, me, h)) opts.push({ label: courtLabel(g, h), value: 'court' });
    if (h.prisonerOf === 'player') opts.push({ label: 'Seni serbest bırakıyorum.', value: 'free' });
    if (opt.party && !g.hostile(playerParty(g), opt.party) && opt.party.kind === 'lord') opts.push({ label: 'Bana katıl, birlikte sefere çıkalım.', value: 'follow', tip: 'İlişki 20 ve üzeri gerekir.' });
    if (opt.party && opt.party.kind === 'lord' && opt.party.leader === h.id && !g.hostile(playerParty(g), opt.party) && !pk && !g.player.enlisted) opts.push({ label: 'Sancağının altında er olarak yürümek istiyorum.', value: 'enlist', tip: Tt('Bölüğüne katılır, savaşlarında saf tutar, er ücreti alırsın. {p1} gün sonra izin isteyebilirsin.', { p1: LEAVE_AFTER }) });
    const defo = defectionOffer(g, ctx.sim, h);
    if (defo) opts.push({ label: Tt('{p1} sancağı altına gel.', { p1: playerRulesKingdom(g).short }), value: 'defect', tip: defo.landed ? 'Topraklarıyla gelir; eski krallığı sana savaş açar.' : 'Topraksız hanedanlar altın ve dostlukla kazanılır.' });
    if (canCallFavour(g, h) && g.clans[h.clan]?.leader === h.id && !(opt.party && g.hostile(playerParty(g), opt.party)) && !h.prisonerOf) opts.push({ label: 'Bana bir borcun var, hatırlatmak isterim.', value: 'favour', tip: 'Eski bir iyiliğin karşılığını iste. Bir kez olur; sonra ödeşmiş sayılırsınız.' });
    opts.push({ label: 'Hoşça kal.', value: 'bye' });
    const v = await choice(title, lines.join(''), opts, { portrait: ctx.heroPortrait(h, 140), cls: 'sk-talk' });
    if (v === 'bye' || v == null) return;
    if (v === 'qchat') {
      const r = chatAbout(g, h, me, new RNG(hash(g.day, 17, h.level || 1)).next());
      changeRelation(g, h, r.rel); giveSkillXp(g, quirkOf(h).skill, 20); giveSkillXp(g, 'charm', 10);
      await choice(title, Tt('<p><i>“{p1}”</i></p><p class="muted">İlişki +{p2}.</p>', { p1: Tt(r.line), p2: r.rel }), [{ label: 'Güzel', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
      continue;
    }
    if (v === 'qgift') {
      const n = giveQuirkGift(g, h); changeRelation(g, h, n); addTrait(g, 'generosity', 1);
      await choice(title, Tt('<p>{p1} hediyeni görünce yüzü aydınlanıyor. <i>“Bunu nereden bildin? Unutmam.”</i></p><p class="muted">İlişki +{p2}.</p>', { p1: h.name, p2: n }), [{ label: 'Güzel', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
      continue;
    }
    if (v === 'news') {
      const wars = (k?.wars || []).map(id => g.kingdoms[id]?.name).filter(Boolean).map(esc);
      const fiefs = k ? Object.values(g.settlements).filter(s => s.owner && k.clans.includes(s.owner) && s.kind !== 'village').length : 0;
      const marshalHero = k?.marshal ? (g.heroes[k.marshal] || g.heroes[g.clans[k.marshal]?.leader]) : null;
      await choice(title, `<p>${k ? Tt('{p1}, {p2} hanedan ve {p3} kale ile şehre hükmediyor.', { p1: esc(k.name), p2: k.clans.length, p3: fiefs }) : 'Bir krallığa bağlı değilim.'} ${wars.length ? Tt('Şu an {p1} ile savaştayız.', { p1: wars.join(', ') }) : 'Şimdilik sınırlarımız sakin.'}</p>${k?.marshal ? Tt('<p>Ordumuzun başında {p1} var.</p>', { p1: esc(marshalHero?.name || 'bir mareşal') }) : ''}`, [{ label: 'Anladım.', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
    } else if (v === 'merc') {
      const w = mercenaryWage(g);
      const r = await choice(title, Tt('<p><i>“Kılıcın keskin, adın duyuluyor. Sana günde <b>{p1}</b> altın veririm. Otuz gün boyunca düşmanlarım senin de düşmanın olacak.”</i></p>', { p1: fmt(w) }), [{ label: 'Anlaştık.', value: 'y', primary: true }, { label: 'Biraz düşüneyim.', value: 'n' }], { portrait: ctx.heroPortrait(h, 140) });
      if (r === 'y') { joinKingdom(g, k, true); g.player.mercWage = w; g.player.mercUntil = g.day + 30; toast(Tt('{p1} hizmetine paralı asker olarak girdin.', { p1: k.name }), 'good'); g.chronicle(Tt('{p1} hanedanı {p2} hizmetine paralı asker olarak girdi.', { p1: clan.name, p2: k.name })); changeRelation(g, h, 3); }
    } else if (v === 'endmerc') {
      leaveKingdom(g, false); toast('Sözleşmen sona erdi.');
    } else if (v === 'vassal') {
      const need = oathTrustNeed(g) + Math.round(lordDoubt(g, h) / 2);
      if ((h.relation || 0) < need) { await choice(title, Tt('<p><i>“{p1}”</i></p><p class="muted">Bu yemin için ilişkin en az {p2} olmalı (şimdi {p3}).</p>', { p1: need > 10 ? 'Adın sözünü tutmayanlarla anılıyor. Yeminini neden ciddiye alayım?' : prejudice(g, h.culture) > 0.5 && need > -5 ? 'Bir kadının yemini... Önce kılıcının sözünü dinleyelim.' : 'Sana güvenmiyorum. Önce sadakatini kanıtla.', p2: need, p3: h.relation || 0 }), [{ label: 'Peki.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); continue; }
      const r = await choice(title, Tt('<p><i>“Diz çök ve yemin et: {p1} tacına sadık kalacak, savaşta yanımda duracak, barışta öğüdünü esirgemeyeceksin. Karşılığında hanedanın soyluların arasında yer alacak.”</i></p>', { p1: k.name }), [{ label: 'Yemin ediyorum.', value: 'y', primary: true }, { label: 'Henüz değil.', value: 'n' }], { portrait: ctx.heroPortrait(h, 140) });
      if (r === 'y') { joinKingdom(g, k, false); clan.influence = (clan.influence || 0) + 20; changeRelation(g, h, 10); remember(g, h, 'oath'); addRenown(g, 25); toast(Tt('Artık {p1} vasalısın.', { p1: k.name }), 'good'); g.chronicle(Tt('{p1}, {p2} huzurunda diz çöküp {p3} tacına yemin etti.', { p1: me.name, p2: h.name, p3: k.name })); g.emit('vassal', { kingdom: k.id }); }
    } else if (v === 'leave') {
      const r = await choice(title, `<p><i>“Demek gidiyorsun.”</i> ${clan.fiefs.length ? 'Tımarlarınla birlikte ayrılmak ihanet sayılır ve krallık sana savaş açar.' : ''}</p>`, [{ label: 'Yolumu ayırıyorum.', value: 'y', danger: true }, { label: 'Vazgeçtim.', value: 'n' }]);
      if (r === 'y') {
        const fiefs = clan.fiefs.length;
        leaveKingdom(g, fiefs > 0);
        if (fiefs) {
          g.player.rebelFrom = k.id;
          g.player.hostileKingdoms ||= [];
          if (!g.player.hostileKingdoms.includes(k.id)) g.player.hostileKingdoms.push(k.id);
          g.notify(Tt('{p1} sana savaş açtı!', { p1: k.name }), 'war', null, true);
        }
        toast('Yeminini çözdün.');
      }
    } else if (v === 'fief') {
      const avail = clan.influence || 0;
      if (avail < 80 || (h.relation || 0) < 10) { await choice(title, Tt('<p><i>“Toprak, sadakatin kanıtlandığında verilir.”</i> (Gerekli: 80 nüfuz ve 10 ilişki. Sende {p1} nüfuz var.)</p>', { p1: fmt(avail) }), [{ label: 'Anladım.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); continue; }
      const rulerClan = g.clans[k.ruler];
      const cand = (rulerClan?.fiefs || []).map(id => g.settlements[id]).filter(s => s && s.kind === 'castle')[0] || (rulerClan?.fiefs || []).map(id => g.settlements[id]).filter(s => s && s.kind === 'village')[0];
      if (!cand) { await choice(title, '<p><i>“Şu an verebileceğim boş bir toprak yok.”</i></p>', [{ label: 'Tamam.', primary: true }]); continue; }
      clan.influence -= 80; g.setOwner(cand, clan); toast(Tt('{p1} artık senin tımarın!', { p1: cand.name }), 'good'); g.chronicle(Tt('{p1}, {p2} tımarını {p3} hanedanına bağışladı.', { p1: h.name, p2: cand.name, p3: clan.name }));
    } else if (v === 'defect') {
      const o = defectionOffer(g, ctx.sim, h); const pk = playerRulesKingdom(g);
      if (!o) continue;
      if (o.atWarWithUs) { await choice(title, `<p><i>“Krallığımız seninle savaştayken mi? Kılıcımı arkadaşlarımın sırtına saplamam.”</i></p>`, [{ label: 'Anlaşıldı.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); continue; }
      if (!o.ok) { await choice(title, Tt('<p><i>“{p1}? Seni daha yeterince tanımıyorum.”</i></p><p class="muted">İlişki {p2}, en az {p3} gerekir.</p>', { p1: esc(pk.name), p2: o.rel, p3: o.need }), [{ label: 'Peki.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); continue; }
      const r = await choice(title, Tt('<p><i>“{p1}Sancağının altına gelirim; ama hanedanımın geleceği güvence ister: <b>{p2}</b> altın.”</i></p>{p3}', { p1: o.old ? o.old.name + Tt(' bana hak ettiğimi vermedi. ') : '', p2: fmt(o.price), p3: o.landed ? Tt('<p class="muted">{p1} toprağıyla birlikte gelir. {p2}</p>', { p1: o.clan.fiefs.length, p2: o.old ? o.old.name + Tt(' sana savaş açacaktır.') : '' }) : '' }),
        [{ label: Tt('Anlaştık ({p1} altın)', { p1: fmt(o.price) }), value: 'y', primary: true, disabled: g.player.gold < o.price }, { label: 'Şimdi değil', value: 'n' }], { portrait: ctx.heroPortrait(h, 140) });
      if (r === 'y' && acceptDefection(g, ctx.sim, h)) { giveSkillXp(g, 'charm', 80); toast(Tt('{p1} sancağına katıldı.', { p1: o.clan.name }), 'good'); return; }
    } else if (v === 'quest') {
      const q = ctx.offerQuest ? await ctx.offerQuest({ type: 'hero', hero: h }) : null;
      if (!q) await choice(title, '<p><i>“Şu an sana verebileceğim bir iş yok.”</i></p>', [{ label: 'Tamam.', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
    } else if (v === 'ransom') {
      const total = theirMen.reduce((a, x) => a + ransomFor(g, x), 0);
      const r = await choice(title, Tt('<p>{p1} için <b>{p2}</b> altın fidye öneriyor.</p>', { p1: theirMen.map(x => x.name).join(', '), p2: fmt(total) }), [{ label: 'Kabul et', value: 'y', primary: true }, { label: 'Hayır', value: 'n' }]);
      if (r === 'y') { for (const x of theirMen) { x.prisonerOf = null; g.player.prisonerHeroes = g.player.prisonerHeroes.filter(i => i !== x.id); changeRelation(g, x, 5); } g.player.gold += total; changeRelation(g, h, 4); toast(Tt('{p1} altın fidye aldın.', { p1: fmt(total) }), 'good'); }
    } else if (v === 'free') {
      h.prisonerOf = null; g.player.prisonerHeroes = g.player.prisonerHeroes.filter(i => i !== h.id); changeRelation(g, h, 20); remember(g, h, 'freed'); addTrait(g, 'mercy', 6); addTrait(g, 'honor', 3); toast(Tt('{p1} serbest. Bu iyiliği unutmayacak.', { p1: h.name }), 'good'); return;
    } else if (v === 'court') {
      await courtship(ctx, h);
    } else if (v === 'lie') {
      const kinds = Object.keys(LIES).filter(kd => canLie(g, h, kd));
      const kd = await choice(title, '<p class="muted">Ne anlatacaksın?</p>', [...kinds.map(x => ({ label: LIES[x].label, value: x })), { label: 'Vazgeç', value: 'x' }], { portrait: ctx.heroPortrait(h, 140) });
      if (!kd || kd === 'x') continue;
      const r = tellLie(g, h, kd); if (!r) continue;
      addTrait(g, 'honor', -2); giveSkillXp(g, 'charm', 20);
      await choice(title, `<p>“${LIES[kd].say}”</p>${r.believed ? '<p><i>“Bak sen! Bunu bilmiyordum. Otur, otur.”</i></p><p class="muted">İnandı. Aranız ısındı. Bir gün sorulursa cevabın hazır olsa iyi olur.</p>' : '<p><i>“Öyle mi?”</i> Kaşının biri havada kaldı.</p><p class="neg">İnanmadı. Aranız biraz soğudu.</p>'}`, [{ label: 'Devam', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
      continue;
    } else if (v === 'blackmail') {
      const sec = secretsOn(g, h)[0];
      const r = await choice(title, Tt('<p>Sesini alçaltıyorsun ve {p1} hakkında bildiklerini sayıyorsun.</p><p><i>Yüzü bembeyaz.</i></p>', { p1: SECRETS[sec.kind].name }), [{ label: 'Susmamın bir bedeli var', value: 'y', danger: true }, { label: 'Bil ki sırrın bende güvende', value: 'keep', tip: 'Sırrı ona geri verirsin. Altın yok, ama bunu unutmaz; aranız ısınır, onurun artar.' }, { label: 'Boş ver, unut', value: 'n' }], { portrait: ctx.heroPortrait(h, 140) });
      if (r === 'keep') {
        const out = useSecret(g, sec, 'protect'); addTrait(g, 'honor', 2);
        await choice(title, Tt('<p>Bir süre sana bakıyor. Sonra omuzları düşüyor.</p><p><i>“Bunu neden yaptın, bilmiyorum. Ama unutmayacağım.”</i></p><p class="pos">İlişki +{p1}. Onurun arttı.</p>', { p1: out.rel }), [{ label: 'Aramızda kalsın', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
        ctx.refresh(); continue;
      }
      if (r !== 'y') continue;
      const out = useSecret(g, sec, 'blackmail'); addTrait(g, 'honor', -5); addTrait(g, 'mercy', -2);
      await choice(title, Tt('<p><i>“Al şu altını ve bir daha gölgeni görmeyeyim.”</i></p><p class="good">{p1} altın.</p><p class="neg">Bunu asla unutmayacak.</p>', { p1: fmt(out.gold) }), [{ label: 'Çekil', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
      ctx.refresh(); return;
    } else if (v === 'reveal') {
      const list = (g.player.secrets || []).filter(x => { const o = g.heroes[x.lord]; return o && o.id !== h.id && g.kingdomOfClan(o.clan)?.id === k?.id; });
      const pick = await choice(title, '<p class="muted">Kimin sırrını anlatacaksın?</p>', [...list.map((x, i) => ({ label: `${g.heroes[x.lord].name}: ${SECRETS[x.kind].name}`, value: String(i) })), { label: 'Vazgeç', value: 'x' }], { portrait: ctx.heroPortrait(h, 140) });
      if (!pick || pick === 'x') continue;
      const sec = list[+pick], o = g.heroes[sec.lord];
      const out = useSecret(g, sec, 'reveal');
      await choice(title, Tt('<p><i>“{p1} mi? {p2} Bunu öğrendiğim iyi oldu. Sana borçluyum.”</i></p><p class="muted">{p3} hanedanı sarayda nüfuz kaybetti.{p4}</p>', { p1: o.name, p2: SECRETS[sec.kind].blurb, p3: o.name, p4: out.traced ? (' ' + Tt('{p1} kimin konuştuğunu öğrendi ve sana kin bağladı.', { p1: o.name })) : '' }), [{ label: 'Hizmetimdir.', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
      continue;
    } else if (v === 'favour') {
      const f = callFavour(g, h, g.clans[h.clan]?.gold || 0); g.player.gold += f.gold;
      if (g.clans[h.clan]) g.clans[h.clan].gold = Math.max(0, (g.clans[h.clan].gold || 0) - f.gold);
      g.chronicle(Tt('{p1}, {p2} ile eski bir hesabı kapattı.', { p1: h.name, p2: me.name }));
      await choice(title, Tt('<p><i>“Haklısın. Borç borçtur.”</i> Kâhyasına işaret ediyor; ağır bir kese getiriliyor.</p><p class="pos">+{p1} altın. Artık ödeştiniz.</p>', { p1: fmt(f.gold) }), [{ label: 'Sağ ol.', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
    } else if (v === 'petition') {
      await petition(ctx, h, opt, title); continue;
    } else if (v === 'enlist') {
      const c = enlistCheck(g, h);
      if (!c.ok) { await choice(title, `<p>${c.why.startsWith('“') ? `<i>${c.why}</i>` : c.why}</p>`, [{ label: 'Peki.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); continue; }
      const r = await choice(title, Tt('<p><i>“Kılıç tutan ele her zaman iş var. Günde {p1} altın, karnın doyar, ganimetten payın olur. Emrimden çıkmayacaksın; {p2} gün dolmadan gidersen kaçak sayılırsın.”</i></p><p class="muted">Bölüğün yanında yürür. Haritada beyle birlikte hareket edersin; haritaya tıklayınca hizmet durumunu görürsün.</p>', { p1: RANKS[0].wage, p2: LEAVE_AFTER }), [{ label: 'Emrindeyim.', value: 'y', primary: true }, { label: 'Düşüneyim.', value: 'n' }], { portrait: ctx.heroPortrait(h, 140) });
      if (r !== 'y') continue;
      enlist(g, h); toast(Tt('{p1} sancağının altındasın. Rütben: {p2}.', { p1: h.name, p2: RANKS[0].name }), 'good'); ctx.refresh(); return;
    } else if (v === 'follow') {
      if ((h.relation || 0) < 20 || (pk !== g.partyKingdomId(opt.party))) { await choice(title, '<p><i>“Kendi işlerim var. Belki başka zaman.”</i></p>', [{ label: 'Peki.', primary: true }]); continue; }
      opt.party.army = g.player.partyId; opt.party.follow = g.player.partyId; toast(Tt('{p1} birliğine katıldı.', { p1: h.name }), 'good');
      g.player.army = (g.player.army || []);
      if (!g.player.army.includes(opt.party.id)) g.player.army.push(opt.party.id);
      return;
    }
  }
}
// ------------------------------------------------------------------ asking for help
const NODS = { win: ['Kaşlarını kaldırıp dinliyor.', 'Hafifçe gülümsedi.', '“Devam et.”'], lose: ['Yüzü asıldı.', 'Sözünü kesip şarabına döndü.', '“Bunu duymak istemiyorum.”'] };
async function petition(ctx, h, opt, title) {
  const g = ctx.g;
  const c = canPetition(g, h);
  if (!c.ok) { await choice(title, `<p>${c.why.startsWith('“') ? `<i>${c.why}</i>` : c.why}</p>`, [{ label: 'Peki.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); return; }
  const hisParty = opt.party && opt.party.leader === h.id;
  const want = await choice(title, Tt('<p><i>“Söyle bakalım, ne istiyorsun?”</i></p><p class="muted">Üç kez söz alacaksın. İkisi yerine oturursa ikna olur. Hangi sözün işleyeceği beyin huyuna bağlı: kimi onura, kimi şana, kimi kâra, kimi övgüye kulak verir.{p1}</p>', { p1: prejudice(g, h.culture) > 0.5 ? ' Bu diyarda bir kadının ricası daha az ciddiye alınır.' : '' }), [
    { label: 'Hazinenden biraz altın', value: 'gold', primary: true },
    { label: 'Askerlerinden birkaçını', value: 'troops', disabled: !hisParty, tip: hisParty ? '' : 'Yanında ordusu yok.' },
    { label: 'Vazgeçtim', value: 'x' }], { portrait: ctx.heroPortrait(h, 140) });
  if (!want || want === 'x') return;
  let wins = 0; const log = [];
  for (let turn = 0; turn < 3; turn++) {
    const a = await choice(title, `${log.map(l => `<p>${l}</p>`).join('')}<p class="muted">${Tt('{p1}. söz ({p2} yerine oturdu)', { p1: turn + 1, p2: wins })}</p>`, APPEALS.map(x => ({ label: x.label, value: x.id })), { portrait: ctx.heroPortrait(h, 140), locked: true });
    const r = petitionTurn(g, h, a, turn);
    if (r.win) wins++;
    const pool = r.win ? NODS.win : NODS.lose;
    log.push(`<b>${APPEALS.find(x => x.id === a).label}.</b> ${pool[(turn + a.length) % pool.length]}`);
    giveSkillXp(g, 'charm', 25);
    if (wins >= 2 || (turn + 1 - wins) >= 2) break;
  }
  const out = petitionResult(g, h, wins, want);
  if (out.ok && out.gold) { await choice(title, `${log.map(l => `<p>${l}</p>`).join('')}<p><i>“Peki. Al şunu, ama unutma: bu bir borçtur.”</i></p><p class="good">${Tt('{p1} altın aldın.', { p1: fmt(out.gold) })}</p>`, [{ label: 'Minnettarım.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); }
  else if (out.ok && out.troops) {
    const p = playerParty(g); let n = 0; for (const [id, k] of out.troops) { addTroops(p, id, k); n += k; }
    await choice(title, `${log.map(l => `<p>${l}</p>`).join('')}<p><i>“Şu adamları al. İyi bak onlara.”</i></p><p class="good">${Tt('{p1} asker sana katıldı: {p2}.', { p1: n, p2: out.troops.map(([id, k]) => `${k} ${TROOPS[id]?.name || id}`).join(', ') })}</p>`, [{ label: 'Minnettarım.', primary: true }], { portrait: ctx.heroPortrait(h, 140) });
  } else { await choice(title, `${log.map(l => `<p>${l}</p>`).join('')}<p><i>“Hayır. Bu konuyu bir daha açma.”</i></p><p class="muted">Hatırın biraz zedelendi. Bir ay geçmeden yeniden isteyemezsin.</p>`, [{ label: 'Anlaşıldı.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); }
  ctx.refresh();
}

export function ransomFor(g, h) { const c = g.clans[h.clan]; const mul = 1 + Math.max(0, perkEffects(g).ransom || 0); return Math.round((300 + (c?.tier || 1) * 400 + (h.power || 50) * 2) * mul); }

// ------------------------------------------------------------------ courtship
function canCourt(g, me, h) {
  if (!h.alive || h.spouse || me.spouse || h.female === me.female) return false;
  const a = g.age(h); if (a < 18 || a > 45) return false;
  if (h.clan === g.player.clan) return false;
  const c = g.clans[h.clan]; if (c && c.leader === h.id && isRuler(g, h)) return false;
  return true;
}
function courtLabel(g, h) {
  const st = (g.player.courting || {})[h.id] || 0;
  return ['Seninle biraz konuşabilir miyim?', 'Yeniden görüşmek güzel. Yürüyelim mi?', 'Ailenle konuşmak istiyorum.'][Math.min(2, st)];
}
async function courtship(ctx, h) {
  const g = ctx.g, me = playerHero(g);
  const cs = (g.player.courting ||= {});
  const st = cs[h.id] || 0;
  const last = (g.player.courtDay ||= {})[h.id] || -99;
  if (g.day - last < 3) { await choice(h.name, '<p><i>“Daha dün konuştuk. Biraz zaman ver.”</i></p>', [{ label: 'Elbette.', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); return; }
  g.player.courtDay[h.id] = g.day;
  if (st < 2) {
    const topics = [
      { label: 'Şiirden ve eski destanlardan söz et', skill: 'charm', trait: 'mercy' },
      { label: 'Sefer hikâyeleri anlat', skill: 'leadership', trait: 'valor' },
      { label: 'Ticaret ve dünyanın hâlinden konuş', skill: 'trade', trait: 'calculating' },
      { label: 'Ailenin şanından bahset', skill: 'charm', trait: 'honor' },
    ];
    const rng = new RNG(hash(h.id.length, g.day, st));
    const picks = rng.shuffle([...topics]).slice(0, 3);
    const v = await choice(h.name, Tt('<p>{p1} seninle yürümeyi kabul ediyor. Ne hakkında konuşacaksın?</p>', { p1: h.name }), picks.map((t, i) => ({ label: t.label, value: i })), { portrait: ctx.heroPortrait(h, 140) });
    const t = picks[v]; if (!t) return;
    const pers = (perkEffects(g).persuasion || 0) * 60;
    const lik = (h.traits?.[t.trait] || 0) * 18 + (me.skills[t.skill] || 0) * 0.35 + (h.relation || 0) * 0.3 + pers + rng.int(-15, 30);
    giveSkillXp(g, 'charm', 25);
    if (lik > 25) { cs[h.id] = st + 1; changeRelation(g, h, 6); await choice(h.name, Tt('<p>{p1}. <i>“Seninle konuşmak hoşuma gidiyor.”</i></p>', { p1: h.female ? 'Gözleri parlıyor' : 'Yüzünde bir gülümseme beliriyor' }), [{ label: 'Devam', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); }
    else { changeRelation(g, h, -2); await choice(h.name, '<p>Sohbet tatsız geçti. Belki başka bir zaman, başka bir konu.</p>', [{ label: 'Devam', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); }
    return;
  }
  // final: talk to clan leader, dowry/bride price
  const c = g.clans[h.clan]; const head = g.heroes[c?.leader];
  const price = Math.round(800 + (c?.tier || 1) * 600 - playerClan(g).renown * 0.5);
  const r = await choice(head?.name || h.name, Tt('<p><i>“{p1} ile evlenmek istiyorsun, öyle mi? Hanedanımızın şanına yaraşır bir başlık parası isterim: <b>{p2}</b> altın.”</i></p>', { p1: h.name, p2: fmt(Math.max(200, price)) }), [{ label: 'Kabul ediyorum', value: 'y', primary: true, disabled: g.player.gold < Math.max(200, price) }, { label: 'Pazarlık et (Hitabet)', value: 'b' }, { label: 'Şimdi değil', value: 'n' }], { portrait: head ? ctx.heroPortrait(head, 140) : null });
  let pay = Math.max(200, price);
  if (r === 'b') { const disc = Math.min(0.6, (me.skills.charm || 0) / 400 + (perkEffects(g).persuasion || 0) * 0.5); pay = Math.round(pay * (1 - disc)); giveSkillXp(g, 'charm', 40); const r2 = await choice(head?.name || h.name, Tt('<p><i>“Peki, {p1} altın.”</i></p>', { p1: fmt(pay) }), [{ label: 'Anlaştık', value: 'y', primary: true, disabled: g.player.gold < pay }, { label: 'Vazgeç', value: 'n' }]); if (r2 !== 'y') return; }
  else if (r !== 'y') return;
  g.player.gold -= pay;
  marry(g, me, h);
  toast(Tt('{p1} ile evlendin!', { p1: h.name }), 'family', null, { big: true });
}
export function marry(g, me, h) {
  const oc = g.clans[h.clan];
  if (oc) {
    oc.members = oc.members.filter(m => m !== h.id);
    if (oc.leader === h.id) {
      const alive = oc.members.map(id => g.heroes[id]).filter(x => x && x.alive);
      const heir = alive.find(x => g.age(x) >= 18) || alive[0] || null;
      oc.leader = heir ? heir.id : null;
    }
  }
  h.clan = g.player.clan; playerClan(g).members.push(h.id); me.spouse = h.id; h.spouse = me.id;
  if (h.party) { const p = g.parties[h.party]; if (p) g.removeParty(p); h.party = null; }
  h.companionOf = g.player.clan; g.player.companions.push(h.id); h.party = g.player.partyId; h.relation = 60;
  if (oc && oc.leader) { const head = g.heroes[oc.leader]; if (head) changeRelation(g, head, 15); }
  g.chronicle(Tt('{p1} ile {p2} evlendi. Düğün şenlikleri günlerce sürdü.', { p1: me.name, p2: h.name }));
  addRenown(g, 20);
}
