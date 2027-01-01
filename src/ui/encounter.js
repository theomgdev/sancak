import { passage } from './rest.js';
import { battlePractice } from '../sim/player.js';
import { present } from '../sim/presence.js';
// Encounters on the map: talk, fight (battle scene), flee, surrender; battle aftermath & loot.
import { t as Tt, tx as TXe, LANG, dsep } from '../i18n/index.js';
import { withdrawalPlan, withdraw } from '../sim/withdrawal.js';
import { fieldArmy, armyTotals, armyState } from '../sim/army.js';
import { breachAgainst } from '../sim/pacts.js';
import { campaignWin } from '../sim/expedition.js';
import { witness, loseRelic } from '../sim/annals.js';
import { el, choice, panel, toast, fmt, canvasCopy, clear, esc } from './ui.js';
import { remember } from '../sim/memory.js';
import { dogAfterBattle } from '../sim/hunt.js';
import { bountyOf, payBounty } from '../sim/bounty.js';
import { feedNeed, foodCarried, giveFood, settleTargets, settleColumn, volunteers, takeVolunteers, robColumn } from '../sim/refugees.js';
import { strainsOf, strainSeen, strainLine, lureOffer, lureOdds, lure } from '../sim/strain.js';
import { companionsJudge } from './livelihood.js';
import { veteransAfterBattle, syncVeterans, veteranTitle, SCARS } from '../sim/veterans.js';
import { chiefOfParty, TEMPERS, bounty, famed, chiefDuelOdds, chiefFalls } from '../sim/chiefs.js';
import { playerHero, playerParty, playerClan, addRenown, giveSkillXp, addTrait, changeRelation, addItem, partyLimit, perkEffects, roleHolder } from '../sim/player.js';
import { troopCount, healthyCount, partyPower, addTroops } from '../sim/game.js';
import { partyName, stackFor, terrainFor, shareCasualties } from '../sim/sim.js';
import { TROOPS } from '../data/troops.js';
import { battleWeather, terrainEffects, terrainName } from '../sim/combat.js';
import { ITEMS } from '../data/items.js';
import { GOODS, FOOD_IDS } from '../data/goods.js';
import { renderShield } from '../gfx/heraldry.js';
import { lordGreeting, relationBand } from '../data/flavor.js';
import { RNG, hash } from '../core/rng.js';
import { openLordTalk } from './talk.js';
import { demandOutcome } from '../sim/demand.js';
import { difficultyOf } from '../sim/difficulty.js';
import { isWayfarer } from '../sim/wayfarers.js';
import { openWayfarer } from './wayfarer.js';
import { canTakeSettlers, addSettlers, settlersScatter } from '../sim/founding.js';

export function shieldOf(g, clanId, size = 96) {
  const c = g.clans[clanId]; if (!c?.banner) return null;
  try { return canvasCopy(renderShield(c.banner, size), size, size); } catch (e) { return null; }
}
function strengthLine(g, p, q) {
  const present = fieldArmy(g,q);
  const army = present.length ? armyTotals(g,present) : null;
  const a = army ? army.power : partyPower(p, g), b = partyPower(q, g);
  const r = b / Math.max(1, a);
  const word = Tt(r > 2 ? 'ezici biçimde üstün' : r > 1.2 ? 'senden güçlü' : r > 0.8 ? 'seninle denk' : r > 0.45 ? 'senden zayıf' : 'çok zayıf');
  const mine = army ? Tt('Ordunda {p1} sancak altında <em>{p2}</em> kişi var.', { p1: army.parties, p2: fmt(army.men) })
    : healthyCount(p) ? Tt('Senin yanında <em>{p1}</em> kişi var.', { p1: fmt(healthyCount(p)) })
    : LANG === 'en' ? 'No soldiers are fit to fight beside you.' : 'Yanında savaşabilecek askerin yok.';
  let ground = '';
  try { const t = terrainFor(g.world.biome(p.x, p.y)), fx = terrainEffects(t, battleWeather(g.weatherAt(p.x, p.y))); if (fx.length) ground = `<p class="muted">${terrainName(t)}: ${fx.join(', ')}.</p>`; } catch (e) { }
  return ground + Tt('<p class="sk-enc__str">Karşındaki birlik <em>{p1}</em> sağlam savaşçıdan oluşuyor ve {p2} görünüyor. {p3}</p>', { p1: fmt(healthyCount(q)), p2: word, p3: mine });
}

const GOODS_NAME = id => GOODS[id]?.name || id;
export async function openEncounter(ctx, partyId, forced) {
  const g = ctx.g, q = g.parties[partyId], p = playerParty(g);
  if (!q || !p) return;
  const h = q.leader ? g.heroes[q.leader] : null;
  if (q.owner === 'player') return ownCaravan(ctx, q);
  if (isWayfarer(q)) return openWayfarer(ctx, q, forced);
  const hostile = g.hostile(p, q);
  // Clicking on a pursuer just before contact must not turn an ambush into
  // a voluntary meeting with a free pass.
  if (hostile && !forced && !(g.player.safeUntil > g.day * 24 + g.hour) &&
      (q.target?.id === p.id || Math.hypot(p.x-q.x, p.y-q.y) <= 1.6) && ctx.sim.wantsAttack(q, p)) forced = true;
  if (forced && p.target?.type === 'party' && p.target.id === q.id) p.target = p.path = null;
  const art = h ? ctx.heroPortrait(h, 140) : shieldOf(g, q.clan, 120);
  const name = partyName(g, q);
  let text = '';
  const rng = new RNG(hash(g.day, g.hour | 0, partyId.length));
  if (q.kind === 'bandit') text = Tt('<p>{p1} {p2}, silahlarını çekmiş bekliyor. Başlarındaki iri adam sırıtıyor: <i>“Keseni bırak, canını al git.”</i></p>', { p1: Tt(forced ? 'Yol kenarındaki çalılıklardan çıkan' : 'Yaklaştığın'), p2: TXe(name) });
  const chief = chiefOfParty(g, q);
  if (chief) text = Tt('<p>{p1} kalabalığın önünde biri var: <b>{p2}</b>. {p3}; başına {p4} altın ödül konmuş.</p><p class="muted">{p5}</p>', { p1: forced ? 'Yolu kesen' : 'Yaklaştığın', p2: chief.name, p3: famed(chief), p4: fmt(bounty(chief)), p5: TEMPERS[chief.temper].hint });
  else if (q.kind === 'hunter') text = Tt('<p>Tozlu pelerinli atlılar yolu tutmuş. Öndeki bir kâğıt açıyor; üstünde senin eşkâlin var. <i>“{p1} başına {p2} altın koydu. İstersen o parayı sen öde, biz de işimize bakalım. İstemezsen, kolay ya da zor, bizimle geleceksin.”</i></p>', { p1: g.kingdoms[q.kingdom]?.name || 'Diyar', p2: fmt(bountyOf(g, q.kingdom)) });
  else if (q.kind === 'deserter') text = `<p>Yırtık pırtık sancaksız bir bölük. Zırhlar paslı, gözler aç. Birinin göğsünde sökülmüş bir arma izi var. <i>“Biz kimsenin askeri değiliz artık,”</i> diyor öndeki. <i>“Ama karnımız hâlâ doyacak.”</i></p>`;
  else if (q.kind === 'caravan') text = Tt('<p>{p1} yolda ilerliyor. Kervanbaşı seni görünce muhafızlarına işaret ediyor.</p>', { p1: name });
  else if (q.kind === 'refugee') text = Tt('<p>Yolda ağır ağır ilerleyen bir kafile: {p1} kişi, birkaç öküz arabası, sırtlarda bohçalar. {p2} yandı; {p3} gidiyorlar. Çocuklar sana bakıyor, büyükler bakmamaya çalışıyor.</p>', { p1: fmt(troopCount(q)), p2: g.settlements[q.home]?.name || 'Köyleri', p3: g.settlements[q.dest]?.name || 'şehre' });
  else if (q.kind === 'villager') text = Tt('<p>{p1} öküz arabalarıyla pazara mal taşıyor. Seni görünce tedirginleşiyorlar.</p>', { p1: name });
  else if (h) {
    text = Tt(forced ? '<p><b>{p1}</b> ({p2}) birliğini üzerine sürdü.</p>' : '<p><b>{p1}</b> ({p2}) atını yanına çekti.</p>', { p1: h.name, p2: TXe(g.clans[h.clan]?.name || '') });
    try { text += `<p><i>“${lordGreeting(rng, h.relation || 0, Object.entries(h.traits).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]?.[0], { name: playerHero(g).name, lord: h.name })}”</i></p>`; } catch (e) { }
  }
  text += strengthLine(g, p, q);
  // what your scouts or a hancı told you about his men's troubles
  const seen = q.kind === 'lord' && strainSeen(g, q, p, ctx.sim.sight(p));
  const strains = seen ? strainsOf(g, q, ctx.sim.partyLimit(q)) : [];
  if (strains.length) text += Tt('<p class="pos">Gözcülerin fısıldıyor: {p1}.</p>', { p1: strainLine(strains).toLocaleLowerCase('tr') });
  const lureRoom = partyLimit(g, ctx.sim).total - troopCount(p);
  const offer = seen && h ? lureOffer(g, q, lureRoom) : null;
  const opts = [];
  if (hostile || q.kind !== 'lord') opts.push({ label: hostile ? 'Saldır!' : 'Saldır (düşmanlık ilan eder)', value: 'attack', primary: hostile, danger: !hostile });
  if (hostile) opts.push({ label: 'Teslim olmalarını iste', value: 'demand', tip: 'Ne kadar güçlü göründüğüne bakarlar. Zayıfsan alay ederler, tek başınaysan seni deli sanabilirler.' });
  if (h) opts.push({ label: 'Konuş', value: 'talk' });
  if (q.kind === 'caravan' && !hostile) opts.push({ label: 'Kervandan haraç iste', value: 'extort', tip: 'Hilekârlık izi bırakır, kervanın krallığıyla aran bozulur.' });
  if (q.kind === 'villager' && !hostile) opts.push({ label: 'Köylülerin mallarına el koy', value: 'extort' });
  if (q.kind === 'deserter') { const n = healthyCount(q), cost = n * 12, room = partyLimit(g, ctx.sim).total - troopCount(p);
    opts.push({ label: Tt('Onları bölüğüne al ({p1} altın)', { p1: fmt(cost) }), value: 'hire', disabled: g.player.gold < cost || room < n, tip: room < n ? 'Bölüğünde bu kadar adama yer yok.' : 'Kaçak askerler eğitimli ve ucuzdur. Kaçtıkları diyarda bunu duyan beyler hoşlanmaz.' }); }
  if (offer) opts.push({ label: Tt('Maaşsız askerlerine el altından teklif götür ({p1} altın)', { p1: fmt(offer.cost) }), value: 'lure', disabled: g.player.gold < offer.cost, tip: Tt('{p1} kadar adam bir aylık parayı peşin görürse sancağını değiştirir. Tutma şansı aşağı yukarı %{p2}. Duyulursa {p3} bunu unutmaz; şerefin de lekelenir.', { p1: offer.men, p2: Math.round(lureOdds(g) * 100), p3: h.name }) });
  if (q.kind === 'refugee' && !hostile) {
    const need = feedNeed(q), have = foodCarried(g, FOOD_IDS, GOODS);
    opts.push({ label: Tt('Ekmeğini paylaş ({p1} birim erzak)', { p1: need }), value: 'rf_feed', disabled: have < need, tip: have < need ? 'Heybende bu kadar erzak yok.' : 'İki günlük açlıklarını giderir. Merhametin ve adın büyür; yandığı köyün halkı unutmaz.' });
    const fiefs = settleTargets(g, p);
    if (fiefs.length) opts.push({ label: Tt('Tımarına yerleştir: {p1}', { p1: fiefs[0].name }), value: 'rf_settle', tip: fiefs[0].kind === 'village' ? 'Köyüne yeni haneler katılır.' : 'Şehrinin refahı artar.' });
    if (canTakeSettlers(g)) opts.push({ label: Tt('Yeni bir köy için seninle gelsinler ({p1} kişi)', { p1: troopCount(q) }), value: 'rf_follow', tip: 'Kurmak istediğin köyün ilk ocakları olurlar. Seninle yürür, ekmeğinden yer ve yürüyüşü biraz yavaşlatırlar.' });
    const vol = volunteers(g, q), room = partyLimit(g, ctx.sim).total - troopCount(p);
    if (vol.n > 0) opts.push({ label: Tt('Gençlerinden gönüllü al ({p1} kişi)', { p1: Math.min(vol.n, Math.max(0, room)) }), value: 'rf_recruit', disabled: room <= 0, tip: room <= 0 ? 'Bölüğünde yer yok.' : 'Acemi ama öfkeli adamlar. Ailelerinden ayrılırlar.' });
    opts.push({ label: 'Üstlerinde ne varsa al', value: 'rf_rob', danger: true, tip: 'Şerefin ve merhametin düşer, diyarda suç kaydın kabarır, yoldaşların bunu görür.' });
  }
  if (q.kind === 'hunter' && bountyOf(g, q.kingdom)) { const b = bountyOf(g, q.kingdom); opts.push({ label: Tt('Ödülü öde ({p1} altın)', { p1: fmt(b) }), value: 'paybounty', disabled: g.player.gold < b, tip: 'Diyardaki suç kaydın silinir, avcılar çekip gider.' }); }
  if (chief?.temper === 'proud' && hostile) opts.push({ label: Tt('{p1} ile teke tek dövüş', { p1: chief.name }), value: 'single', tip: Tt('Kazanırsan reis düşer, çetesi dağılır. Kaybedersen yaralanır, kesenin üçte birini bırakırsın. Şansın aşağı yukarı %{p1}.', { p1: Math.round(chiefDuelOdds(playerHero(g).power || 80, chief) * 100) }) });
  const caught = forced && hostile;
  const escape = caught ? withdrawalPlan(ctx.sim, p, q) : null;
  const toll = caught ? tributeFor(g, p, q) : null;
  if (caught && toll) opts.push({ label: Tt('Haraç ver ({p1})', { p1: toll.label }), value: 'tribute', tip: toll.tip });
  if (escape) {
    const en = LANG === 'en', pace = s => dsep(s.toFixed(2));
    if (escape.route) text += `<p class="muted">${en ? 'Escape pace' : 'Kaçış hızı'} · ${en ? 'You' : 'Sen'} <b>${pace(escape.ours)}</b> · ${en ? 'Pursuer' : 'Takipçi'} <b>${pace(escape.theirs)}</b></p>`;
    const tip = escape.reason === 'blocked' ? (en ? 'No clear route away from them.' : 'Geri çekilmek için açık yol yok.')
      : escape.reason === 'short' ? (en ? 'Too few fit soldiers to hold them back.' : 'Yolu tutacak kadar sağlam askerin yok.')
      : escape.cost ? (en ? 'You cannot pull ahead. The rearguard will not return.' : 'Arayı açamazsın. Yolu tutan artçılar geri dönmez.')
      : 'Senin bölüğün onlardan hızlı; arkana bakmadan uzaklaşırsın.';
    const label = escape.cost ? (en ? `Leave ${escape.cost} behind and flee` : `Artçıları bırakıp kaç (${escape.cost} kişi)`) : 'Geri çekil';
    opts.push({ label, value:'flee', disabled:!escape.ok, danger:!!escape.cost, tip });
    opts.push({ label: 'Teslim ol', value: 'surrender', danger: true });
  } else opts.push({ label: 'Yoluna devam et', value: 'leave' });
  // caught on the road by people who mean harm: there is no stepping out of this moment, only a choice
  const v = await choice(name, text, opts, { portrait: art, cls: 'sk-enc', locked: caught });
  if (v === 'tribute') return payTribute(ctx, q, toll);
  if (v === 'paybounty') { const paid = payBounty(g, q.kingdom); if (paid) { toast(Tt('{p1} altın ödedin. Avcılar atlarını çevirip gidiyor; {p2} artık seni aramıyor.', { p1: fmt(paid), p2: g.kingdoms[q.kingdom]?.name || 'diyar' }), 'good'); ctx.refresh(); } return; }
  if (v === 'single') return singleCombat(ctx, q, chief);
  if (v === 'lure') {
    await lureMen(ctx, q, h, lureRoom, name, art);
    if (caught && g.parties[q.id] && g.hostile(p,q)) return openEncounter(ctx, q.id, true);
    return;
  }
  if (v && String(v).startsWith('rf_')) return refugeeDeed(ctx, q, v, name, art);
  if (v === 'attack') {
    if (!hostile) declareHostile(ctx, q);
    return fight(ctx, q, 'player');
  }
  if (v === 'demand') return demand(ctx, q, forced);
  if (v === 'hire') {
    const n = healthyCount(q), cost = n * 12; if (g.player.gold < cost) return;
    g.player.gold -= cost; for (const t of q.troops) { const k = t.count - (t.wounded || 0); if (k > 0) addTroops(p, t.id, k); }
    g.removeParty(q); addTrait(g, 'honor', -1);
    toast(Tt('{p1} kaçak asker sancağının altına girdi. {p2} altın.', { p1: n, p2: fmt(cost) }), 'good'); ctx.refresh(); return;
  }
  if (v === 'talk') { await openLordTalk(ctx, h, { party: q }); if (g.parties[q.id] && g.hostile(p, q) && forced) return openEncounter(ctx, partyId, true); return; }
  if (v === 'extort') {
    breachAgainst(g,g.partyKingdomId(q));
    const ratio = partyPower(p, g) / Math.max(1, partyPower(q, g));
    if (ratio > 1.3) {
      const take = Math.round(q.gold * 0.5) + 80; q.gold = Math.max(0, q.gold - take); g.player.gold += take;
      for (const [gid, n] of Object.entries(q.cargo)) { const k = Math.floor(n * 0.4); if (k > 0) { g.player.inventory.goods[gid] = (g.player.inventory.goods[gid] || 0) + k; q.cargo[gid] -= k; } }
      addTrait(g, 'honor', -15); addTrait(g, 'mercy', -6); toast(Tt('{p1} altın ve bir miktar mal aldın. Bu duyulacak.', { p1: fmt(take) }), 'war');
      const k = g.kingdoms[g.partyKingdomId(q)]; if (k) { const r = g.heroes[g.clans[k.ruler]?.leader]; if (r) changeRelation(g, r, -8); }
    } else { toast('Seni ciddiye almadılar. Saldırmaya hazırlanıyorlar!', 'war'); declareHostile(ctx, q); return fight(ctx, q, 'enemy'); }
    return;
  }
  if (v === 'flee' && escape) {
    if (!withdraw(ctx.sim, p, q, escape.cost)) return openEncounter(ctx, q.id, true);
    if (escape.cost) toast(LANG === 'en' ? `${escape.cost} stayed behind as a rearguard.` : `${escape.cost} kişi artçı olarak geride kaldı.`, 'war');
    ctx.refresh();
    return;
  }
  if (v === 'surrender') return playerCaptured(ctx, q);
}

// what a stronger party asks to let you pass: gold first, then goods from the packs
function tributeFor(g, p, q) {
  const mine = partyPower(p, g), theirs = partyPower(q, g);
  if (theirs < mine * 0.8) return null; // they would not dare ask, and you would not pay
  const bandit = q.kind === 'bandit' || q.kind === 'deserter';
  const chief = chiefOfParty(g, q);
  if (chief?.temper === 'cruel') return null; // he wants blood, not silver
  const want = Math.round(((bandit ? 40 : 120) + g.player.gold * (bandit ? 0.22 : 0.3) + healthyCount(q) * (bandit ? 2 : 3)) * (chief?.temper === 'greedy' ? 1.5 : 1));
  const gold = Math.min(g.player.gold, want);
  const short = want - gold;
  const goods = [];
  if (short > 0) {
    let need = short;
    const inv = g.player.inventory.goods;
    for (const [gid, n] of Object.entries(inv).sort((a, b) => (GOODS[b[0]]?.basePrice || 0) - (GOODS[a[0]]?.basePrice || 0))) {
      if (need <= 0 || !n) continue;
      const price = Math.max(1, GOODS[gid]?.basePrice || 10), k = Math.min(n, Math.ceil(need / price));
      goods.push([gid, k]); need -= k * price;
    }
    if (need > want * 0.5) return null; // nothing worth taking: they want blood or men
  }
  const parts = [gold ? Tt('{p1} altın', { p1: fmt(gold) }) : null, goods.length ? 'yükünden mal' : null].filter(Boolean);
  return {
    gold, goods, label: parts.join(' ve '),
    tip: bandit ? 'Haydutlar keseni alır, canını bırakır. Onurun biraz zedelenir ama adamların sağ kalır.'
      : 'Bey geçişin bedelini ister. Adın ödeyen biri olarak anılır; ilişkin bozulmaz ama nam kaybedersin.',
  };
}
async function payTribute(ctx, q, toll) {
  const g = ctx.g, p = playerParty(g);
  g.player.gold -= toll.gold; q.gold = (q.gold || 0) + toll.gold;
  for (const [gid, k] of toll.goods) { g.player.inventory.goods[gid] = Math.max(0, (g.player.inventory.goods[gid] || 0) - k); q.cargo = q.cargo || {}; q.cargo[gid] = (q.cargo[gid] || 0) + k; }
  addTrait(g, 'valor', -2); addRenown(g, -1);
  if (g.player.escort) ctx.caravanLost && ctx.caravanLost('toll');
  const who = q.kind === 'bandit' ? 'Haydutlar' : partyName(g, q);
  toast(Tt('{p1} haracı alıp yol verdi.', { p1: who }), 'war');
  // they are done with you for a while; you get a head start
  g.player.safeUntil = g.day * 24 + g.hour + 8; q.target = null; q.disorganized = 2;
  ctx.sim.fleeFrom && ctx.sim.fleeFrom(q, p);
  ctx.refresh();
}

async function demand(ctx, q, forced) {
  const g = ctx.g, p = playerParty(g), h = playerHero(g);
  const name = partyName(g, q), lh = q.leader ? g.heroes[q.leader] : null;
  const art = lh ? ctx.heroPortrait(lh, 140) : shieldOf(g, q.clan, 120);
  const out = demandOutcome(g, p, q);
  const who = lh ? `<b>${lh.name}</b>` : q.kind === 'bandit' ? 'Haydut başı' : q.kind === 'hunter' ? 'Avcıbaşı' : 'Kervanbaşı';
  const say = Tt('<p>Atını öne sürüp {p1} birliğine silahlarını bırakmalarını buyuruyorsun.</p><p>{p2}: <i>{p3}</i></p>', { p1: name, p2: who, p3: out.line });
  if (out.kind === 'arrest') {
    await choice(name, say + '<p>Muhafızlar etrafını sarıyor. Kılıcını çekmeye fırsat bulamadan atından indiriliyorsun.</p>', [{ label: 'Eyvah', primary: true }], { portrait: art, cls: 'sk-enc' });
    return playerCaptured(ctx, q, { text: Tt('<p>{p1} seni deli sanıp zincire vurdurdu. Kesendeki altının bir kısmına “hekim parası” diye el kondu.</p>', { p1: lh?.name || 'Bey' }) });
  }
  if (out.kind === 'mock') {
    const attacks = forced || q.kind === 'bandit' || (q.kind === 'lord' && healthyCount(q) > 0);
    await choice(name, say + (attacks ? '<p>Kahkahalar dinmeden üzerine yürüyorlar.</p>' : '<p>Gülerek yollarına devam ediyorlar.</p>'), [{ label: attacks ? 'Savaşa hazırlan' : 'Utanç içinde çekil', primary: true }], { portrait: art, cls: 'sk-enc' });
    if (lh) changeRelation(g, lh, -3);
    if (attacks) return fight(ctx, q, 'enemy');
    return;
  }
  if (out.kind === 'refuse') {
    await choice(name, say, [{ label: 'Peki', primary: true }], { portrait: art, cls: 'sk-enc' });
    return openEncounter(ctx, q.id, forced);
  }
  if (out.kind === 'ransom') {
    const gold = Math.round(Math.min(q.gold || 0, 600) * 0.6 + healthyCount(q) * 6);
    g.player.gold += gold; q.gold = Math.max(0, (q.gold || 0) - gold);
    if (lh) changeRelation(g, lh, -6);
    addRenown(g, 2);
    await choice(name, say + Tt('<p>Ayaklarının dibine {p1} altınlık bir kese düşüyor.</p>', { p1: fmt(gold) }), [{ label: 'Kabul et', primary: true }], { portrait: art, cls: 'sk-enc' });
    q.disorganized = 8; ctx.sim.fleeFrom(q, p); g.player.safeUntil = g.day * 24 + g.hour + 2; ctx.refresh(); return;
  }
  // they lay down their arms
  let men = 0;
  for (const st of q.troops) { const n = st.count; if (n > 0) { addTroops({ troops: p.prisoners }, st.id, n); men += n; } }
  const freed = q.prisoners.splice(0).filter(t => t.count > 0);
  for (const st of freed) addTroops(p, st.id, st.count);
  let lines = Tt('<p>{p1} kişi silahını bırakıp zincire vuruldu.</p>', { p1: fmt(men) });
  if (freed.length) lines += Tt('<p>Ellerindeki {p1} tutsak serbest kaldı ve saflarına katıldı.</p>', { p1: fmt(freed.reduce((a, t) => a + t.count, 0)) });
  const gold = Math.round((q.gold || 0) * 0.8); g.player.gold += gold; q.gold = 0;
  if (gold) lines += Tt('<p>Keselerinden {p1} altın çıktı.</p>', { p1: fmt(gold) });
  for (const [gid, n] of Object.entries(q.cargo || {})) { const k = Math.floor(n * 0.6); if (k > 0) g.player.inventory.goods[gid] = (g.player.inventory.goods[gid] || 0) + k; }
  if (q.kind === 'caravan' || q.kind === 'villager') { addTrait(g, 'honor', -10); addTrait(g, 'mercy', -4); }
  if (out.kind === 'lordYields' && lh) {
    lh.prisonerOf = 'player'; lh.party = null; g.player.prisonerHeroes.push(lh.id); q.leader = null; changeRelation(g, lh, -8); remember(g, lh, 'captured');
    g.chronicle(Tt('{p1}, kılıç bile çekmeden {p2} karşısında teslim oldu.', { p1: lh.name, p2: h.name }));
    lines += Tt('<p>{p1} artık senin esirin.</p>', { p1: lh.name });
  }
  addRenown(g, q.kind === 'lord' ? 6 : 2); addTrait(g, 'valor', 2);
  if (q.kind === 'bandit') {
    const lair = g.settlements[q.home];
    if (lair && lair.kind === 'hideout' && !lair.cleared && !g.player.known[lair.id]) { g.player.known[lair.id] = true; lines += Tt('<p>Esirlerden biri yuvalarının yerini söyledi: {p1}.</p>', { p1: lair.name }); ctx.markSettlementsDirty && ctx.markSettlementsDirty(); }
  }
  await choice(name, say + lines, [{ label: 'Tamam', primary: true }], { portrait: art, cls: 'sk-enc' });
  q.troops = [];
  ctx.questsOnVictory && ctx.questsOnVictory(q);
  g.emit('playerVictory', { party: q });
  if (q.kind === 'lord') ctx.sim.disband(q); else g.removeParty(q);
  ctx.refresh();
}

export function declareHostile(ctx, q) {
  const g = ctx.g;
  const kid = g.partyKingdomId(q);
  if (q.kind === 'bandit' || q.kind === 'deserter') return;
  breachAgainst(g,kid);
  if (!g.player.hostileTo.includes(q.id)) g.player.hostileTo.push(q.id);
  const k = g.kingdoms[kid];
  if (k && !g.atWar(g.playerKingdomId(), kid)) {
    addTrait(g, 'honor', -8);
    const ruler = g.heroes[g.clans[k.ruler]?.leader]; if (ruler) changeRelation(g, ruler, -12);
    const h = q.leader && g.heroes[q.leader]; if (h) changeRelation(g, h, -25);
    g.player.crimes = (g.player.crimes || {}); g.player.crimes[kid] = (g.player.crimes[kid] || 0) + 20;
    g.notify(Tt('{p1} topraklarında suç işledin. Muhafızlar seni hatırlayacak.', { p1: k.name }), 'war');
  }
}

// --------------------------------------------------------------------------------------------
export function playerSide(ctx) {
  const g = ctx.g, p = playerParty(g), h = playerHero(g);
  const ef = perkEffects(g);
  const clsPower = {};
  for (const [k, v] of Object.entries(ef)) if (k.startsWith('battlePowerCls:')) clsPower[k.slice(15)] = v;
  const surgeon = roleHolder(g, 'surgeon') || h;
  const woundRateBonus = Math.min(0.18, (surgeon?.skills?.medicine || 0) / 1200);
  const heroes = [h, ...g.player.companions.map(id => g.heroes[id]).filter(x => present(g,x) && x.hp > 20)].map(x => ({ id: x.id, name: x.name, power: x.power, hp: x.hp }));
  return {
    name: playerClan(g).name, color: playerClan(g).color || '#7a1f1f', isPlayer: true,
    leader: { name: h.name, tactics: h.skills.tactics, leadership: h.skills.leadership },
    heroes, troops: p.troops.map(stackFor).filter(Boolean), morale: p.morale, taken: difficultyOf(g).taken,
    powerMul: 1 + (ef.battlePower || 0), clsPower, woundRateBonus,
  };
}
export function fight(ctx, q, attacker = 'player', extra = {}) {
  const g = ctx.g, p = playerParty(g);
  const me = playerSide(ctx), them = ctx.sim.sideFromParty(q);
  // Resolve art only for the visible encounter. Keep simulation and saves canvas-free.
  me.bannerCanvas = ctx.clanBannerCanvas?.(g.player.clan);
  me.leader.portraitCanvas = ctx.heroPortrait?.(playerHero(g), 104);
  const opponent = g.heroes[q.leader];
  them.bannerCanvas = ctx.clanBannerCanvas?.(q.clan || opponent?.clan);
  if (opponent?.genes) them.leader.portraitCanvas = ctx.heroPortrait?.(opponent, 104);
  // the player's own army marches into battle with them
  for (const a of fieldArmy(g,q)) {
    me.troops.push(...a.troops.map(stackFor).filter(Boolean)); (extra.allies ||= []).push(a.id);
    const ah = g.heroes[a.leader]; if (ah) me.heroes.push({ id: ah.id, name: ah.name, power: ah.power, hp: ah.hp });
  }
  if (extra.siege && q.kind === 'garrison') {
    for (const guard of ctx.sim.stationedLords(g.settlements[q.home])) {
      them.troops.push(...guard.troops.map(stackFor).filter(Boolean));
      (extra.enemyAllies ||= []).push(guard.id);
    }
  }
  // allies nearby join (friendly lords within 6 units)
  for (const a of ctx.sim.nearbyParties(p, 6)) {
    if (a === q || a.kind !== 'lord' || a.inSettlement || a.army === p.id || a.prisonerHold || a.hidden) continue;
    if (g.hostile(a, q) && !g.hostile(a, p)) { me.troops.push(...a.troops.map(stackFor).filter(Boolean)); (extra.allies ||= []).push(a.id); }
    else if (g.hostile(a, p) && !g.hostile(a, q) && a !== q) { them.troops.push(...a.troops.map(stackFor).filter(Boolean)); (extra.enemyAllies ||= []).push(a.id); }
  }
  const setup = {
    attacker: attacker === 'player' ? me : them, defender: attacker === 'player' ? them : me,
    terrain: terrainFor(g.world.biome(p.x, p.y)), timeOfDay: g.hour, daylight: g.daylight, weather: extra.weather || battleWeather(g.weatherAt(p.x, p.y)),
    seed: hash(g.day, g.hour * 100 | 0, q.id.length), siege: extra.siege || null,
  };
  return new Promise(res => {
    import('../scenes/battleScene.js').then(({ openBattleScene }) => {
      const host = el('div.sk-battlehost'); document.body.append(host);
      ctx.audio.music(setup.siege ? 'siege' : 'battle', playerHero(g).culture);
      ctx.audio.ambience?.('battle');
      const scene = openBattleScene(host, setup, {
        audio: ctx.audio,
        onFinish: async (result) => {
          scene.close && scene.close(); host.remove();
          ctx.audio.music('map', playerHero(g).culture);
          ctx.audio.ambience?.(ctx.inTown ? 'town' : 'map');
          const side = attacker === 'player' ? 'attacker' : 'defender';
          const captured = await aftermath(ctx, q, result, side, extra);
          if (!captured && !extra.siege && !extra.temporary) await passage(ctx,'battle');
          res(result);
        },
      });
    });
  });
}
async function aftermath(ctx, q, result, side, extra) {
  const g = ctx.g, p = playerParty(g), h = playerHero(g);
  const enemySide = side === 'attacker' ? 'defender' : 'attacker';
  const won = result.winner === side;
  const pre = Object.fromEntries(p.troops.map(t => [t.id, t.count])), preHurt = Object.fromEntries(p.troops.map(t => [t.id, t.wounded || 0]));
  const allies = (extra.allies || []).map(id => g.parties[id]).filter(Boolean);
  const ef = perkEffects(g);
  const surgeon = roleHolder(g, 'surgeon') || h;
  if (ef.xpGain && result.xp?.[side]) {
    const xm = 1 + Math.max(0, ef.xpGain);
    for (const id of Object.keys(result.xp[side])) result.xp[side][id] = Math.round(result.xp[side][id] * xm);
  }
  const [lost] = shareCasualties([p, ...allies], result, side);
  // the veterans' odds come from what our own stacks lost, not the whole side's
  const cas = Object.fromEntries(Object.keys(pre).map(id => { const t = p.troops.find(x => x.id === id); return [id, { killed: pre[id] - (t?.count || 0), wounded: Math.max(0, (t?.wounded || 0) - preHurt[id]) }]; }));
  vetNews(ctx, veteransAfterBattle(g, new RNG(hash(g.day, g.hour | 0, 313)), { pre, cas, won, medicine: surgeon?.skills?.medicine || 0, battles: g.player.stats.battles || 0 }));
  { const d = dogAfterBattle(g, won, () => new RNG(hash(g.day, g.hour | 0, 919)).next()); if (d) g.notify(Tt('{p1} savaştan dönmedi. Ordugâhta ateşin yanındaki yeri boş.', { p1: d.name }), 'war'); }
  syncVeterans(g, p);
  for (const a of allies) { if (won && a?.leader && g.heroes[a.leader]) { changeRelation(g, g.heroes[a.leader], 2); remember(g, g.heroes[a.leader], 'aided'); } }
  if (won && allies.some(a => a.army === p.id)) { const st = armyState(g); st.cohesion = Math.min(100, st.cohesion + 4); st.log.unshift({ day: g.day, text: 'Zafer orduyu kenetledi: birlik +4.' }); }
  const enemyTotals = result.totals?.[enemySide] || {};
  const opponents = [q, ...(extra.enemyAllies || []).map(id => g.parties[id]).filter(Boolean)];
  shareCasualties(opponents, result, enemySide);
  for (const a of opponents) { a.disorganized = 6; a.lastBattle = g.day; }
  const xpHero = Math.round((enemyTotals.killed || 0) * 4 + (enemyTotals.wounded || 0) * 2);
  battlePractice(g, xpHero);
  // hero wounds
  for (const [id, w] of Object.entries(result.heroWounds || {})) { const x = g.heroes[id]; if (x && (x.isPlayer || x.companionOf)) x.hp = Math.max(1, x.hp - w); }
  g.player.stats.battles++;
  giveSkillXp(g, 'tactics', xpHero * 0.8); giveSkillXp(g, 'leadership', xpHero * 0.5);
  giveSkillXp(g, h.equip?.horse ? 'riding' : 'athletics', xpHero * 0.4);
  const wskill = ['oneHanded', 'twoHanded', 'polearm', 'bow', 'crossbow', 'throwing'].sort((a, b) => (h.skills[b] || 0) - (h.skills[a] || 0))[0]; giveSkillXp(g, wskill, xpHero * 0.9);
  if (won) {
    g.player.stats.won++; g.player.recentWins = (g.player.recentWins || 0) + 1;
    // a deed the bards can sing: where, against whom, how many fell
    { const near = g.settlementsNear(p.x, p.y, 60, ['town', 'castle', 'village'])[0];
      (g.player.deeds ||= []).push({ day: g.day, kind: 'victory', place: near?.name || '', foe: partyName(g, q), count: (enemyTotals.killed || 0) + (enemyTotals.wounded || 0), strong: partyPower(q, g) > partyPower(p, g) });
      witness(g, near?.name, partyName(g, q));
      campaignWin(g,q);
      if (g.player.deeds.length > 30) g.player.deeds.shift(); }
    addRenown(g, result.renown || 1);
    if (q.kind === 'bandit') {
      addTrait(g, 'valor', 4);
      const ch = chiefOfParty(g, q); if (ch) await chiefDown(ctx, ch, 'battle');
      const lair = g.settlements[q.home];
      if (lair && lair.kind === 'hideout' && !lair.cleared && !g.player.known[lair.id]) { g.player.known[lair.id] = true; g.notify(Tt('Sağ kalan bir haydut yuvalarının yerini söyledi: {p1}.', { p1: lair.name }), 'war', { type: 'settlement', id: lair.id }); ctx.markSettlementsDirty && ctx.markSettlementsDirty(); }
    }
    if (partyPower(q, g) > partyPower(p, g)) addTrait(g, 'valor', 6);
    await loot(ctx, q, result, enemyTotals, extra);
  } else {
    g.player.recentLosses = (g.player.recentLosses || 0) + 1;
    if (g.player.escort) ctx.caravanLost && ctx.caravanLost('beaten');
    if (healthyCount(p) <= 0 || result.winner) {
      if (healthyCount(p) <= 0) {
        if (extra.temporary || extra.siege) g.removeParty(q);
        await playerCaptured(ctx, q);
        return true;
      }
      await choice('Geri çekildin', Tt('<p>Meydanı terk ettin. {p1} adamın toprağa düştü, {p2} yaralı var.</p>', { p1: fmt(lost.killed), p2: fmt(lost.wounded) }), [{ label: 'Toparlan', primary: true }]);
      g.player.safeUntil = g.day * 24 + g.hour + 4;
      // A failed wall assault falls back to camp, not a field retreat that
      // silently cancels the blockade under the still-open siege council.
      if (!extra.siege) {
        const ang = Math.atan2(p.y - q.y, p.x - q.x);
        ctx.sim.setDestination(p, p.x + Math.cos(ang) * 10, p.y + Math.sin(ang) * 10, { type: 'point' });
      }
    }
  }
  ctx.refresh();
}
async function loot(ctx, q, result, totals, extra) {
  const g = ctx.g, p = playerParty(g), h = playerHero(g);
  const rng = new RNG(hash(g.day, q.id.length, g.hour * 10 | 0));
  const ef = perkEffects(g);
  const lootMul = 1 + Math.max(0, ef.lootQuality || 0);
  const gold = Math.round(((q.gold || 0) * 0.7 + (result.loot || 0) * (1 + (h.skills.roguery || 0) / 300)) * lootMul);
  g.player.gold += gold; q.gold = 0;
  const items = [];
  for (const st of q.troops.concat(Object.keys(result.casualties?.[result.winner === 'attacker' ? 'defender' : 'attacker'] || {}).map(id => ({ id, count: 2 })))) {
    const tr = TROOPS[st.id]; if (!tr?.gear) continue;
    for (const gid of tr.gear) if (ITEMS[gid] && rng.chance((0.06 + (h.skills.roguery || 0) / 2000) * lootMul)) items.push(gid);
  }
  const uniq = [...new Set(items)].slice(0, 6);
  for (const id of uniq) addItem(g, id);
  const goods = [];
  for (const [gid, n] of Object.entries(q.cargo || {})) { const k = Math.floor(n * 0.7); if (k > 0) { g.player.inventory.goods[gid] = (g.player.inventory.goods[gid] || 0) + k; goods.push(`${k} ${GOODS[gid]?.name || gid}`); } }
  q.cargo = {};
  // prisoners: enemy wounded & captured
  const prisoners = [];
  for (const st of q.troops) { const n = Math.round(st.wounded * 0.6); if (n > 0) { prisoners.push([st.id, n]); st.count -= n; st.wounded -= n; } }
  q.troops = q.troops.filter(t => t.count > 0);
  // freed prisoners (from the enemy party)
  const freed = q.prisoners.splice(0).filter(t => t.count > 0);
  // lord capture
  let captured = null;
  if (q.leader) {
    const lh = g.heroes[q.leader];
    if (lh && rng.chance(0.75)) { captured = lh; lh.prisonerOf = 'player'; lh.party = null; g.player.prisonerHeroes.push(lh.id); q.leader = null; changeRelation(g, lh, -10); remember(g, lh, 'captured'); g.chronicle(Tt('{p1}, {p2} tarafından esir alındı.', { p1: lh.name, p2: h.name })); }
    else if (lh) remember(g, lh, 'defeated');
  }
  const body = el('div.sk-loot', {},
    el('div.sk-loot__head', {}, el('div.sk-loot__seal', {}, '✠'), el('div', {}, el('h3', {}, 'Zafer'), el('div.muted', {}, Tt('{p1} düşman öldü, {p2} yaralandı. Ün +{p3}', { p1: fmt(totals.killed || 0), p2: fmt(totals.wounded || 0), p3: result.renown || 1 })))),
    el('div.sk-section', {}, 'Ganimet'),
    el('div', {}, Tt('{p1} altın', { p1: fmt(gold) }), goods.length ? ' · ' + goods.join(', ') : ''),
    uniq.length ? el('div.sk-loot__items', {}, uniq.map(id => el('span.sk-chip', {}, ITEMS[id].name))) : null,
  );
  const prisBox = el('div');
  if (prisoners.length) {
    body.append(el('div.sk-section', {}, 'Esirler'), prisBox);
    for (const [id, n] of prisoners) prisBox.append(el('div.sk-loot__row', {}, el('span', {}, `${n} × ${TXe(TROOPS[id]?.name)}`),
      el('button.sk-btn.small', { onclick: e => { addTroops({ troops: p.prisoners }, id, n); e.target.closest('.sk-loot__row').classList.add('done'); e.target.replaceWith(el('span.muted', {}, 'zincire vuruldu')); } }, 'Esir al'),
      el('button.sk-btn.small', { onclick: e => { addTrait(g, 'mercy', 2); e.target.closest('.sk-loot__row').classList.add('done'); e.target.parentNode.querySelectorAll('button').forEach(b => b.remove()); } }, 'Serbest bırak')));
  }
  if (freed.length) {
    body.append(el('div.sk-section', {}, 'Kurtarılanlar'));
    for (const st of freed) body.append(el('div.sk-loot__row', {}, el('span', {}, `${st.count} × ${TXe(TROOPS[st.id]?.name)}`),
      el('button.sk-btn.small.green', { onclick: e => { addTroops(p, st.id, st.count); e.target.replaceWith(el('span.pos', {}, 'saflarına katıldı')); } }, 'Bölüğe kat')));
  }
  if (captured) body.append(el('div.sk-section', {}, 'Soylu esir'), el('div', {}, Tt('{p1} artık senin esirin. Bir şehirde fidye için bekletebilir ya da serbest bırakabilirsin.', { p1: captured.name })));
  await new Promise(res => {
    const pn = panel('Savaşın ardından', { onClose: res });
    pn.body.append(body, el('div', { style: { marginTop: '1rem' } }, el('button.sk-btn.primary', { onclick: () => pn.close() }, 'Tamam')));
  });
  if (healthyCount(q) <= 3 || !q.troops.length || (q.kind === 'lord' && !q.leader)) { if (q.kind === 'lord') ctx.sim.disband(q); else g.removeParty(q); }
  else { q.disorganized = 8; ctx.sim.fleeFrom(q, p); }
  g.emit('playerVictory', { party: q });
  // quests
  ctx.questsOnVictory && ctx.questsOnVictory(q);
}

export async function playerCaptured(ctx, q, opts = {}) {
  const g = ctx.g, p = playerParty(g), h = playerHero(g);
  if (g.player.escort) ctx.caravanLost && ctx.caravanLost('beaten');
  const goldLost = Math.round(g.player.gold * 0.4);
  g.player.gold -= goldLost;
  loseRelic(g,q);
  const capRng = new RNG(hash(g.seed, g.day, Math.floor(g.hour), Math.round(p.x), Math.round(p.y)));
  const days = capRng.int(2, 5);
  p.troops = p.troops.filter(() => false);
  p.prisoners = [];
  const scattered = settlersScatter(g);
  for (const pid of g.player.prisonerHeroes) { const x = g.heroes[pid]; if (x) x.prisonerOf = null; }
  g.player.prisonerHeroes = [];
  await choice('Esir düştün', opts.text ? Tt('{p1}<p>Kesendeki {p2} altın gitti. {p3} gün sonra bir fırsatını bulup kaçtın.</p>', { p1: opts.text, p2: fmt(goldLost), p3: days }) : Tt('<p>{p1} seni yere serdi. Adamların dağıldı ya da zincire vuruldu. Kesendeki {p2} altın gitti.</p><p>{p3} gün boyunca bir arabanın arkasında sürüklendin. Sonunda bir gece, nöbetçi uyuklarken iplerini kemirip kaçtın.</p>', { p1: partyName(g, q), p2: fmt(goldLost), p3: days }), [{ label: 'Yeniden başla', primary: true }]);
  if (scattered) toast(Tt('Seninle yürüyen {p1} göçmen baskında dağıldı; kimi köylerine döndü, kimi yollarda kayboldu.', { p1: scattered }), 'war');
  const camp = g.settlements[p.besieging];
  if (camp?.siege?.by === p.id) ctx.sim.endSiege(camp);
  p.target=null; p.path=null; p.besieging=null;
  g.player.waiting=false; g.player.waitUntil=0;
  await passage(ctx,'captivity',days*24,{save:false});
  if(!h.alive) return;
  const near = g.settlementsNear(p.x, p.y, 200, ['town', 'castle']).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (near) { const spot = g.findDrySpot(near.x, near.y, 3, 12, capRng); p.x = spot.x; p.y = spot.y; }
  h.hp = 30; p.morale = 40; p.path = null; p.target = null;
  g.player.safeUntil = g.day * 24 + g.hour + 12;
  ctx.map.focus(p.x, p.y, true);
  ctx.refresh(); ctx.save?.();
}
export const openPlayerCaptured = playerCaptured;

// Meeting your own caravan on the road: a report from its master, and a chance to send it elsewhere.
async function ownCaravan(ctx, q) {
  const g = ctx.g;
  const cap = q.captain && g.heroes[q.captain];
  const dest = q.target?.type === 'settlement' ? g.settlements[q.target.id] : null;
  const cargo = Object.entries(q.cargo || {}).map(([gid, n]) => `${n} ${GOODS_NAME(gid)}`).join(', ') || 'boş sandıklar';
  const text = Tt('<p>{p1} atından inip selam veriyor. <i>“Efendim, {p2}. Yükümüz: {p3}. Bu sefer şimdiye dek {p4} altın kazandırdık.”</i></p>', { p1: cap ? `<b>${cap.name}</b>` : Tt('Kervanbaşın'), p2: dest ? Tt('{p1} yolundayız', { p1: dest.name }) : Tt('mola veriyoruz'), p3: cargo, p4: fmt(q.earned || 0) });
  const towns = g.settlementsNear(q.x, q.y, 500, ['town']).filter(s => !g.atWar(g.kingdomOfSettlement(s)?.id, g.playerKingdomId())).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y)).slice(0, 4);
  const opts = towns.map(s => ({ label: Tt('{p1} yönüne gönder', { p1: s.name }), value: s.id }));
  opts.push({ label: 'Yolunuza devam edin', value: null, primary: true });
  const v = await choice(q.name || 'Kervanın', text, opts, { portrait: cap ? ctx.heroPortrait(cap, 140) : shieldOf(g, g.player.clan, 120), cls: 'sk-enc' });
  if (v) { const s = g.settlements[v]; ctx.sim.setDestination(q, s.x, s.y, { type: 'settlement', id: s.id }); q.mode = 'trade'; toast(`${q.name} ${s.name} yoluna koyuldu.`); }
}

// A named chief falls: the price on his head, his blade, his name in the chronicle and in the songs.
export async function chiefDown(ctx, c, how) {
  const g = ctx.g, h = playerHero(g);
  const gold = chiefFalls(g, c); g.player.gold += gold;
  addRenown(g, 10 + Math.round(c.fame / 8)); addTrait(g, 'valor', 4);
  const pool = Object.keys(ITEMS).filter(id => ['1h', '2h', 'polearm'].includes(ITEMS[id].type) && ITEMS[id].tier >= 4);
  const blade = pool.length ? pool[(c.id.length * 7 + g.day) % pool.length] : null; if (blade) addItem(g, blade);
  g.chronicle(Tt('{p1}, adı korkuyla anılan {p2} haydudunu {p3} yere serdi.', { p1: h.name, p2: c.name, p3: how === 'duel' ? 'teke tek dövüşte' : how === 'lair' ? 'yuvasında' : 'yolda' }));
  (g.player.deeds ||= []).push({ day: g.day, kind: 'victory', place: '', foe: c.name, count: 1, strong: true });
  await choice(Tt('{p1} düştü', { p1: c.name }), Tt('<p>{p1} Köylerde bu akşam ateşler daha rahat yanacak.</p><p class="pos">Başındaki ödül: +{p2} altın{p3}</p>', { p1: how === 'duel' ? 'Kılıcı elinden kaydı, dizleri çözüldü.' : 'Reisleri düşünce çetenin kalanı dört bir yana dağıldı.', p2: fmt(gold), p3: blade ? (' ' + Tt('· {p1} artık senin', { p1: ITEMS[blade].name })) : '' }), [{ label: 'Devam', primary: true }]);
}
async function singleCombat(ctx, q, c) {
  const g = ctx.g, h = playerHero(g);
  const odds = chiefDuelOdds(h.power || 80, c);
  const rng = new RNG(hash(g.day, g.hour | 0, c.id.length));
  giveSkillXp(g, 'oneHanded', 70); giveSkillXp(g, 'athletics', 30);
  if (rng.chance(odds)) {
    g.removeParty(q);
    await chiefDown(ctx, c, 'duel');
  } else {
    const take = Math.round(g.player.gold / 3); g.player.gold -= take; h.hp = Math.max(15, (h.hp || 100) - 40);
    c.fame = Math.min(100, c.fame + 6);
    g.player.safeUntil = g.day * 24 + g.hour + 6;
    await choice('Yenildin', Tt('<p>{p1} kılıcının ucunu boğazına dayıyor, sonra gülerek çekiyor. <i>“Sözüm söz. Canın sende kalsın; keseni ben alayım.”</i></p><p class="neg">−{p2} altın. Yaralısın. Adın onun türküsünde geçecek.</p>', { p1: c.name, p2: fmt(take) }), [{ label: 'Devam', primary: true }]);
  }
  ctx.refresh();
}

// What the battle did to the men with names.
function vetNews(ctx, news) {
  const g = ctx.g;
  for (const e of news) {
    const t = veteranTitle(e.v);
    if (e.kind === 'fell') { g.player.vetGriefUntil = g.day + 4; g.notify(Tt('{p1} düştü. {p2} savaş görmüştü. Adamlar bu akşam onun için kadeh kaldıracak.', { p1: t, p2: e.v.battles }), 'war'); if (e.v.battles >= 8) g.chronicle(Tt('{p1} doğumlu {p2}, {p3}. savaşında can verdi.', { p1: e.v.home, p2: t, p3: e.v.battles })); }
    else if (e.kind === 'scar') g.notify(Tt('{p1} ağır yaralandı ve kalıcı bir iz taşıyacak: {p2}.', { p1: t, p2: SCARS[e.v.scar].name.toLowerCase() }), 'war');
    else g.notify(Tt('Bölükte bir ad dolaşmaya başladı: {p1}, {p2} doğumlu. Savaştan savaşa sağ çıkıyor.', { p1: t, p2: e.v.home }), 'good');
  }
}

// a month's pay in the hand of a man who has had none: some come, and word may reach his lord
async function lureMen(ctx, q, h, room, name, art) {
  const g = ctx.g, p = playerParty(g);
  const r = lure(g, q, p, room); if (!r) return;
  addTrait(g, 'honor', -1);
  if (r.caught) { changeRelation(g, h, -15); remember(g, h, 'lured'); }
  const say = r.ok
    ? Tt('<p>Gece, nöbet değişirken adamların ateşlerin arasında dolaşıyor. Sabah {p1} asker sancağının altında duruyor; ellerinde ilk kez para var.</p><p class="pos">+{p2} asker · −{p3} altın</p>', { p1: fmt(r.men), p2: fmt(r.men), p3: fmt(r.cost) })
    : `<p>Teklif bir çavuşun kulağından beyinin kulağına gitti. Kimse gelmedi.</p>`;
  const tail = r.caught ? Tt('<p class="neg">{p1} ne yaptığını öğrendi.</p>', { p1: h.name }) : '<p class="muted">Kimse görmedi, kimse duymadı. Şimdilik.</p>';
  await choice(name, say + tail, [{ label: 'Devam', primary: true }], { portrait: art, cls: 'sk-enc' });
  await companionsJudge(ctx, 'lure');
  ctx.refresh();
}

// what you do for, or to, people walking away from their ashes
async function refugeeDeed(ctx, q, v, name, art) {
  const g = ctx.g, p = playerParty(g), home = g.settlements[q.home];
  let say = '';
  if (v === 'rf_feed') {
    if (!giveFood(g, feedNeed(q), FOOD_IDS, GOODS)) return;
    addTrait(g, 'mercy', 1); addRenown(g, 2);
    for (const n of home?.notables || []) changeRelation(g, n, 4);
    say = Tt('<p>Çuvallar açılıyor, ekmek elden ele dolaşıyor. Bir kadın elini öpmeye uzanıyor; çekiyorsun. Kafile bu gece aç yatmayacak.</p><p class="pos">Merhamet · ün +2 · {p1} ileri gelenleri seni hayırla anacak</p>', { p1: home?.name || 'köy' });
    await companionsJudge(ctx, 'mercy');
  } else if (v === 'rf_settle') {
    const s = settleTargets(g, p)[0]; if (!s) return;
    const n = settleColumn(g, q, s); addTrait(g, 'mercy', 1);
    say = Tt('<p>Kafileyi {p1} yoluna çeviriyorsun. Kâhyana mektup yazıyorsun: {p2} kişiye toprak, tohum ve bir kış ekmeği.</p>', { p1: esc(s.name), p2: fmt(n) })
      + `<p class="pos">${s.kind === 'village' ? Tt('{p1}: +{p2} hane', { p1: esc(s.name), p2: fmt(n * 3) }) : Tt('{p1}: refah artar', { p1: esc(s.name) })}</p>`;
  } else if (v === 'rf_follow') {
    if (!canTakeSettlers(g)) return;
    const n = troopCount(q); addSettlers(g, n, q.culture || home?.culture); g.removeParty(q); addTrait(g, 'mercy', 1);
    say = Tt('<p>Yaşlılar başlarını sallıyor, çocuklar arabalara bindiriliyor. <i>“Yanmış toprağa dönmektense yeni bir toprağa gidelim.”</i> {p1} kişi bohçasını sırtlayıp ardına düşüyor.</p><p class="pos">+{p1} göçmen · yeni köyün ilk ocakları</p>', { p1: fmt(n) });
  } else if (v === 'rf_recruit') {
    const room = partyLimit(g, ctx.sim).total - troopCount(p);
    const k = takeVolunteers(g, q, p, room); if (!k) return;
    say = Tt('<p>{p1} genç anasına babasına sarılıp sancağının altına geçiyor. <i>“Köyümüzü yakanları bir gün biz de bulacağız.”</i></p><p class="pos">+{p2} acemi</p>', { p1: fmt(k), p2: fmt(k) });
  } else if (v === 'rf_rob') {
    const gold = robColumn(g, q); addTrait(g, 'honor', -2); addTrait(g, 'mercy', -2);
    say = Tt('<p>Bohçalar yere dökülüyor. Birkaç bakır, bir gümüş küpe, bir kaşık. Kimse karşı koymuyor; yalnızca bakıyorlar.</p><p class="neg">+{p1} altın · şeref ve merhamet düştü · suç kaydın kabardı</p>', { p1: fmt(gold) });
    await companionsJudge(ctx, 'robbery');
  }
  await choice(name, say, [{ label: 'Devam', primary: true }], { portrait: art, cls: 'sk-enc' });
  ctx.refresh();
}
