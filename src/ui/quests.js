// Quests: offered by notables and lords, tracked in the journal, resolved on arrival or victory.
import { mapBlock, showOnMap, setOut } from './navigation.js';
import { forecast, openMarket, settleTerms } from './questRoutes.js';
import { fieldGuide } from './questGuide.js';
import { sagaJournal } from './sagas.js';
import { LANG, t as Tt, tx } from '../i18n/index.js';
import { el, esc, choice, panel, toast, fmt, clear, tabs } from './ui.js';
import { playerHero, playerParty, playerClan, partyLimit, addRenown, changeRelation, giveSkillXp, addTrait, findNotable, perkEffects } from '../sim/player.js';
import { troopCount, healthyCount, addTroops, removeTroops } from '../sim/game.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import { QUESTS, fill, RELATIVES, RELICS, NOTABLE_TYPES } from '../data/flavor.js';
import { GOODS } from '../data/goods.js';
import { TROOPS, BANDIT_TYPES, recruitsFor } from '../data/troops.js';
import { makeName } from '../data/cultures.js';
import { calendarDay, civilDate } from '../sim/calendar.js';

const IMPLEMENTED = ['deliver_goods', 'hunt_bandits', 'find_person', 'retrieve_debt', 'deliver_message', 'protect_village', 'relic_retrieval', 'train_militia', 'recruit_troops', 'rival_dispute', 'smuggle', 'caravan_guard'];
const PERIOD = 7;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pickT = (rng, arr) => Array.isArray(arr) ? rng.pick(arr) : arr;
const active = g => g.player.quests.filter(q => q.status === 'active');
const L = (tr,en) => LANG === 'en' ? en : tr;
const delivering = new WeakSet();
const dueDate = (g,q) => civilDate(calendarDay(g,q.deadline), LANG === 'en');
function questTime(q, left) {
  if (q.status !== 'active') return q.status === 'done' ? 'Tamamlandı' : 'Başarısız';
  if (left <= 0) return L('Son gün','Last day');
  return left === 1 && LANG === 'en' ? '1 day' : Tt('{p1} gün', { p1:left });
}

function giverInfo(g, giver) {
  if (giver.type === 'hero') { const h = giver.hero; const k = g.kingdomOfClan(h.clan); const home = Object.values(g.settlements).find(s => s.id === g.parties[h.party]?.inSettlement) || (g.clans[h.clan]?.fiefs.map(id => g.settlements[id]).find(Boolean)); return { id: h.id, name: h.name, kind: 'hero', role: 'lord', settlement: home, culture: h.culture, rel: h }; }
  const n = giver.notable; const s = g.settlements[n.settlement];
  return { id: n.id, name: n.name, kind: 'notable', role: n.type, settlement: s, culture: n.culture, rel: n };
}

export function questFor(g, giver, preview = false, ctx = null) {
  const gi = giverInfo(g, giver); if (!gi.settlement) return null;
  const period = Math.floor(g.day / PERIOD);
  const key = gi.id + ':' + period;
  if (g.player.offered?.[key]) return null;
  if (active(g).some(q => q.giver === gi.id)) return null;
  const rng = new RNG(hash(hashStr(gi.id), period, 77));
  if (!rng.chance(0.72)) return null;
  // merchants trust their bales only to someone with a clean name
  const honor = g.heroes[g.player.heroId]?.traits?.honor || 0;
  const kinds = IMPLEMENTED.filter(k => QUESTS[k].givers.includes(gi.role) && !(k === 'caravan_guard' && (honor < -1 || g.player.escort)));
  if (!kinds.length) return null;
  const kind = rng.pick(kinds);
  const q = buildQuest(g, rng, kind, gi, key, ctx);
  if (q && !preview) q.id = g.uid('q');
  return q;
}

function buildQuest(g, rng, kind, gi, key, ctx) {
  const def = QUESTS[kind]; const s = gi.settlement;
  const days = rng.int(def.days[0], def.days[1]);
  const towns = g.settlementsNear(s.x, s.y, 420, ['town']).filter(t => t.id !== s.id && t.owner && openMarket(g,t));
  const villages = kind === 'retrieve_debt'
    ? g.settlementsNear(s.x, s.y, 300, ['village']).filter(t => t.id !== s.id && openMarket(g,t)) : [];
  const hideouts = g.settlementsNear(s.x, s.y, 360, ['hideout']).filter(t => !t.cleared);
  const castles = g.settlementsNear(s.x, s.y, 300, ['castle']);
  const q = { kind, giver: gi.id, giverKind: gi.kind, giverName: gi.name, from: s.id, status: 'active', stage: 'go', start: g.day, deadline: g.day + days, offerKey: key };
  const vars = { days, town: '', village: '', good: '', count: 0, gold: 0, bandits: '', relative: rng.pick(RELATIVES), target: '', castle: castles[0]?.name || s.name, troops: 'acemi', enemy: 'düşman', item: rng.pick(RELICS) };
  const near = arr => arr.sort((a, b) => dist(a, s) - dist(b, s))[rng.int(0, Math.min(arr.length - 1, 3))];
  switch (kind) {
    case 'deliver_goods': {
      const t = near(towns); if (!t) return null;
      // The company automatically eats rations and uses herbs on the road.
      const opts = Object.keys(GOODS).filter(id => !GOODS[id].foodValue && id !== 'herbs' && GOODS[id].basePrice > 15 && GOODS[id].basePrice < 140);
      const good = rng.pick(opts); const count = rng.int(4, 12);
      q.to = t.id; q.good = good; q.count = count; q.gold = Math.round(count * GOODS[good].basePrice * 0.55 + dist(s, t) * 0.8 + 60);
      q.giveGoods = rng.chance(0.5); // giver hands you the goods (else you must buy them)
      Object.assign(vars, { town: t.name, good: tx(GOODS[good].name).toLocaleLowerCase(L('tr','en')), count, gold: q.gold });
      break;
    }
    case 'hunt_bandits': case 'protect_village': {
      const bt = BANDIT_TYPES.find(b => b.biomes.includes(g.world.biome(s.x, s.y))) || rng.pick(BANDIT_TYPES);
      q.banditType = bt.id; q.need = kind === 'protect_village' ? 1 : rng.int(1, 2); q.done = 0; q.gold = rng.int(180, 420) + q.need * 120;
      q.spawn = true; q.radius = 90;
      Object.assign(vars, { bandits: bt.name, gold: q.gold, village: s.name, enemy: bt.name.toLowerCase() });
      if (kind === 'protect_village') q.deadline = g.day + days;
      break;
    }
    case 'find_person': {
      const t = near(towns); if (!t) return null;
      q.to = t.id; q.person = makeName(rng, gi.culture, rng.chance(0.4)); q.gold = rng.int(250, 600);
      Object.assign(vars, { town: t.name, gold: q.gold });
      break;
    }
    case 'retrieve_debt': {
      const v = near(villages.length ? villages : towns); if (!v) return null;
      q.to = v.id; q.person = makeName(rng, v.culture || gi.culture, false); q.debt = rng.int(400, 1200); q.gold = Math.round(q.debt * 0.15);
      Object.assign(vars, { village: v.name, target: q.person, gold: q.debt });
      break;
    }
    case 'caravan_guard': {
      const far = towns.filter(t => dist(s, t) > 110); const t = near(far.length ? far : towns); if (!t) return null;
      const honor = g.heroes[g.player.heroId]?.traits?.honor || 0;
      q.to = t.id; q.camels = rng.int(8, 20);
      q.gold = Math.round((90 + dist(s, t) * 1.1) * (1 + Math.max(0, honor) * 0.1));
      Object.assign(vars, { town: t.name, gold: q.gold });
      break;
    }
    case 'deliver_message': {
      const t = near(towns); if (!t) return null;
      const n = t.notables?.[0];
      q.to = t.id; q.person = n?.name || 'şehir kethüdası'; q.gold = Math.round(80 + dist(s, t) * 0.7);
      Object.assign(vars, { town: t.name, target: q.person, gold: q.gold });
      break;
    }
    case 'relic_retrieval': {
      const h = near(hideouts); if (!h) return null;
      q.to = h.id; q.item = vars.item; q.gold = rng.int(600, 1400);
      Object.assign(vars, { bandits: h.name, gold: q.gold });
      break;
    }
    case 'train_militia': {
      q.count = rng.int(4, 8); q.gold = q.count * 70 + 120; q.recruit = recruitsFor(gi.culture, false)[0] || 'peasant';
      Object.assign(vars, { count: q.count, gold: q.gold });
      break;
    }
    case 'recruit_troops': {
      q.count = rng.int(6, 14); q.tier = 2; q.gold = q.count * 55;
      Object.assign(vars, { count: q.count, gold: q.gold, troops: 'tecrübeli asker' });
      break;
    }
    case 'rival_dispute': {
      q.person = makeName(rng, gi.culture, rng.chance(0.3)); q.to = s.id; q.gold = rng.int(200, 500);
      Object.assign(vars, { target: q.person, gold: q.gold });
      break;
    }
    case 'smuggle': {
      const t = near(towns); if (!t) return null;
      q.to = t.id; q.gold = rng.int(300, 700);
      Object.assign(vars, { town: t.name, gold: q.gold });
      break;
    }
  }
  // Settlement hotspots only need availability. Price routes on opening
  // the offer, never in the per-person render loop or in the saved contract.
  if (ctx && q.to && q.to !== q.from) {
    q.estimate = settleTerms(ctx,q);
    if (kind === 'deliver_goods') vars.gold = q.gold;
    if (kind !== 'find_person') vars.days = q.deadline - g.day;
  }
  q.title = fill(pickT(rng, def.title), vars);
  q.desc = fill(pickT(rng, def.desc), vars);
  q.successText = fill(pickT(rng, def.success), vars);
  q.failText = fill(pickT(rng, def.fail), vars);
  return q;
}

function routeNotes(g, plan, q) {
  if (!plan) return [];
  const { source, missing, hours, wages, roundTrip } = plan;
  const notes = [];
  if (source) {
    const { n, cost, s } = source;
    notes.push(L(`${s.name} · Bugün ${n} yük ${tx(GOODS[q.good].name)} ≈ ${fmt(cost)} altın. Stok değişebilir.`,
      `${s.name} · ${n} ${n === 1 ? 'load' : 'loads'} of ${tx(GOODS[q.good].name)} ≈ ${fmt(cost)} gold today. Stock may change.`));
    if (cost > g.player.gold) notes.push(L(`Alış için ${fmt(cost-g.player.gold)} altın eksik.`,`You need ${fmt(cost-g.player.gold)} more gold to buy this.`));
    if (n < missing) {
      notes.push(L(`Başka bir pazardan ${missing-n} yük daha bul.`,`Still needed elsewhere · ${missing-n} ${missing-n === 1 ? 'load' : 'loads'}.`));
      return notes;
    }
  }
  if (!Number.isFinite(hours)) {
    notes.push(missing
      ? L('Yakında açık bir pazarda mal bulunamadı. Bir gün sonra stokları yeniden kontrol et.', 'No stock found on a nearby open route. Check the markets again tomorrow.')
      : L('Kara yolu bulunamadı.', 'No overland route found.'));
    return notes;
  }
  const trip = roundTrip ? L('Gidiş dönüş', 'Round trip') : L('Yol', 'Travel');
  const duration = Math.ceil(hours), d = Math.floor(duration / 24), h = duration % 24;
  const period = d ? L(`${d} gün`,`${d} ${d === 1 ? 'day' : 'days'}`) : '';
  const clock = h || !d ? L(`${h} saat`,`${h} ${h === 1 ? 'hour' : 'hours'}`) : '';
  const pay = wages ? L(` · Yaklaşık ${fmt(wages)} altın ulufe`, ` · Est. wages ${fmt(wages)} gold`) : '';
  notes.push(`${trip} ≈ ${[period,clock].filter(Boolean).join(' ')}` + pay);
  if (hours >= (q.deadline - g.day + 1) * 24 - g.hour) {
    notes.push(L('Bu hızla süre yetmeyebilir.', 'You may miss the deadline at this pace.'));
  }
  return notes;
}

export async function offerQuest(ctx, giver) {
  const g = ctx.g;
  const q = questFor(g, giver, false, ctx); if (!q) return null;
  const plan = q.estimate; delete q.estimate;
  const gi = giverInfo(g, giver);
  const art = giver.type === 'hero' ? ctx.heroPortrait(giver.hero, 140) : ctx.notablePortrait?.(giver.notable, 140);
  const extra = [];
  if (q.to) { const t = g.settlements[q.to]; if (t) extra.push(Tt('Hedef: <b>{p1}</b> ({p2} fersah)', { p1: t.name, p2: Math.round(dist(t, playerParty(g))) })); }
  extra.push(Tt('Süre: {p1} gün · Ödül: <b>{p2}</b> altın', { p1: q.deadline - g.day, p2: fmt(q.gold) }) + L(' · Son gün ', ' · Due ') + dueDate(g,q));
  if (q.kind === 'deliver_goods') extra.push(q.giveGoods ? Tt('{p1} yük {p2} sana teslim edilecek.', { p1: q.count, p2: tx(GOODS[q.good].name) }) : Tt('Malı kendin tedarik etmelisin.'));
  extra.push(...routeNotes(g,plan,q).map(esc));
  let roomShort = 0;
  if (q.kind === 'train_militia') {
    extra.push(Tt('{p1} köylü gencini yanına alacaksın; onları en az 2. kademeye yükseltip geri getirmelisin.', { p1: q.count }));
    const room = Math.max(0, partyLimit(g, ctx.sim).total - troopCount(playerParty(g)));
    if (room < q.count) { roomShort = q.count - room; extra.push(Tt('Bölüğünde {p1} kişilik boş yer gerek.', { p1: q.count })); }
  }
  const unavailable = roomShort || (plan && !Number.isFinite(plan.hours));
  const acceptOpts = unavailable
    ? [{ label: 'Reddet', value: 'n', primary: true }]
    : [{ label: 'Kabul ediyorum', value: 'y', primary: true }, { label: 'Reddet', value: 'n' }];
  const v = await choice(q.title, `<p><i>“${questDescription(q)}”</i></p><p class="muted">${extra.join('<br>')}</p>`, acceptOpts, { portrait: art, cls: 'sk-questoffer' });
  // A dismissed offer can be revisited. Only an explicit refusal spends it.
  if (g.player.offered?.[q.offerKey] || unavailable) return false;
  if (v === 'y' || v === 'n') (g.player.offered ||= {})[q.offerKey] = true;
  if (v !== 'y') return false;
  accept(ctx, q);
  return q;
}

function accept(ctx, q) {
  const g = ctx.g, p = playerParty(g);
  g.player.quests.push(q);
  if (q.kind === 'deliver_goods' && q.giveGoods) g.player.inventory.goods[q.good] = (g.player.inventory.goods[q.good] || 0) + q.count;
  if (q.kind === 'train_militia') { addTroops(p, q.recruit, q.count); }
  if (q.kind === 'relic_retrieval' && q.to) { g.player.known[q.to] = true; ctx.markSettlementsDirty && ctx.markSettlementsDirty(); }
  if (q.kind === 'smuggle') { q.crate = true; }
  if (q.kind === 'caravan_guard') {
    g.player.escort = q.id;
    // somewhere on the road a band has heard of the bales
    const a = g.settlements[q.from], b = g.settlements[q.to]; const rng = new RNG(hash(hashStr(q.id), 9));
    if (a && b && rng.chance(0.7)) {
      const f = rng.float(0.35, 0.65);
      const rawX = a.x + (b.x - a.x) * f, rawY = a.y + (b.y - a.y) * f;
      const spot = g.findDrySpot(rawX, rawY, 0, 28, rng);
      const bt = BANDIT_TYPES.find(bb => bb.biomes.includes(g.world.biome(spot.x, spot.y))) || rng.pick(BANDIT_TYPES);
      const bp = g.makeParty('bandit', spot.x, spot.y, { name: bt.name, banditType: bt.id });
      const n = rng.int(bt.size[0] + 6, bt.size[1] + 10);
      for (let j = 0; j < n; j++) addTroops(bp, rng.pick(bt.troops), 1);
      bp.gold = rng.int(100, 300); bp.questOf = q.id; bp.home = null;
      q.parties = [bp.id];
    }
  }
  if (q.spawn) {
    const s = g.settlements[q.from]; const rng = new RNG(hash(hashStr(q.id), 3));
    const bt = BANDIT_TYPES.find(b => b.id === q.banditType) || BANDIT_TYPES[0];
    q.parties = [];
    for (let i = 0; i < q.need; i++) {
      const spot = g.findDrySpot(s.x, s.y, 25, 70, rng);
      const bp = g.makeParty('bandit', spot.x, spot.y, { name: bt.name, banditType: bt.id });
      const n = rng.int(bt.size[0] + 4, bt.size[1] + 8);
      for (let j = 0; j < n; j++) addTroops(bp, rng.pick(bt.troops), 1);
      addTroops(bp, bt.boss, 1); bp.gold = rng.int(150, 400); bp.questOf = q.id; bp.home = null;
      q.parties.push(bp.id);
    }
  }
  toast(Tt('Yeni görev: {p1}', { p1: q.title }), 'good', () => ctx.openQuests());
  ctx.refresh();
}

function releaseParties(g,q) {
  for (const pid of q.parties || []) {
    const bp = g.parties[pid];
    if (bp && bp.questOf === q.id) bp.questOf = null;
  }
}

function finish(ctx, q, ok, opts = {}) {
  const g = ctx.g;
  q.status = ok ? 'done' : 'failed'; q.ended = g.day;
  if (g.player.escort === q.id) g.player.escort = null;
  const giver = q.giverKind === 'hero' ? g.heroes[q.giver] : findNotable(g, q.giver);
  if (ok) {
    const gold = opts.gold ?? q.gold; g.player.gold += gold;
    const fee = q.fee ?? q.gold; // Reimbursement does not grant extra renown.
    if (giver) changeRelation(g, giver, 6 + Math.round(fee / 150));
    addRenown(g, 3 + Math.round(fee / 200));
    if (giver && q.giverKind === 'notable') giver.power = (giver.power || 100) + 10;
    g.player.stats.quests = (g.player.stats.quests || 0) + 1;
    if (!opts.focused) toast(Tt('Görev tamamlandı: {p1} (+{p2} altın)', { p1: q.title, p2: fmt(gold) }), 'good');
  } else {
    if (giver) changeRelation(g, giver, -8);
    if (!opts.focused) toast(Tt('Görev başarısız: {p1}', { p1: q.title }), 'war');
  }
  releaseParties(g,q);
  ctx.refresh();
}

// Keep the speaker's answer in the conversation. Commit the outcome before
// showing it so closing with Escape has the same effect as acknowledging it.
function reply(q, outcome, detail, positive = true) {
  const body = el('div.sk-choice__text', {},
    el('p', { class: positive ? 'pos' : 'neg' }, el('b', {}, outcome)),
    el('p', {}, detail));
  return choice(q.title, body, [{ label: 'Anlaşıldı.', primary: true }], { sub: q.person });
}
function refused(g, q) {
  return reply(q, LANG === 'en' ? 'You could not persuade them.' : 'İkna edemedin.',
    g.day < q.deadline
      ? (LANG === 'en' ? 'Try again tomorrow or choose another approach.' : 'Yarın yeniden dene ya da başka bir yol seç.')
      : (LANG === 'en' ? 'Today is the last day. Try a different approach.' : 'Bugün son gün. Başka bir yol dene.'), false);
}

// called before the settlement screen opens
export async function questsOnArrive(ctx, s, only = null) {
  const g = ctx.g, p = playerParty(g), h = playerHero(g);
  const inv = g.player.inventory.goods;
  for (const q of active(g)) {
    if (only && only !== q) continue;
    const giver = q.giverKind === 'hero' ? g.heroes[q.giver] : findNotable(g, q.giver);
    const gName = q.giverName;
    if (q.kind === 'deliver_goods' && q.to === s.id) {
      if (q.status !== 'active' || delivering.has(q)) continue;
      if ((inv[q.good] || 0) >= q.count) {
        delivering.add(q);
        try {
          await choice(q.title, Tt('<p>{p1} pazarındaki ortak malları teslim aldı ve bir mühürlü kese uzattı.</p><p><i>“{p2}”</i></p>', { p1: s.name, p2: q.successText }), [{ label: 'Kesenin ağırlığı güzel', primary: true }]);
          if (q.status === 'active' && inv[q.good] >= q.count) {
            inv[q.good] -= q.count;
            finish(ctx, q, true);
          }
        } finally { delivering.delete(q); }
      } else toast(Tt('{p1}: Teslim için {p2} yük {p3} gerekiyor, sende {p4} var.', { p1: q.title, p2: q.count, p3: tx(GOODS[q.good].name), p4: Math.floor(inv[q.good] || 0) }), 'war');
    }
    else if (q.kind === 'caravan_guard' && q.to === s.id) {
      await choice(q.title, Tt('<p>Kervan {p1} kapısından geçiyor. Develer çöküp denkler indiriliyor; kervanbaşı keseni sayıp eline bırakıyor.</p><p><i>“{p2}”</i></p>', { p1: s.name, p2: q.successText }), [{ label: 'Hayırlı kazançlar', primary: true }]);
      addTrait(g, 'honor', 2); finish(ctx, q, true);
    }
    else if (q.kind === 'deliver_message' && q.to === s.id) {
      await choice(q.title, Tt('<p>{p1} mektubu aldı, mührü inceledi ve başını salladı.</p><p><i>“{p2}”</i></p>', { p1: q.person, p2: q.successText }), [{ label: 'Tamam', primary: true }]); finish(ctx, q, true);
    }
    else if (q.kind === 'smuggle' && q.to === s.id) {
      const rog = h.skills.roguery || 0; const rng = new RNG(hash(hashStr(q.id), g.day));
      const bCost = Math.max(15, Math.round(60 * Math.max(0.4, 1 + (perkEffects(g).bribe || 0))));
      const v = await choice(q.title, `<p>Kapıdaki muhafızlar arabaları tek tek arıyor. Sandık hâlâ yükün altında.</p>`, [{ label: Tt('Gözlerinden kaçır (Hilekârlık {p1})', { p1: rog }), value: 'sneak', primary: true }, { label: Tt('Muhafıza {p1} altın rüşvet ver', { p1: bCost }), value: 'bribe', disabled: g.player.gold < bCost }, { label: 'Sandığı yol kenarına at', value: 'drop', danger: true }], { locked: true });
      if (v === 'sneak') { giveSkillXp(g, 'roguery', 60); if (rng.int(0, 100) < 40 + rog * 0.4) { await choice(q.title, Tt('<p>Sandık kimsenin dikkatini çekmeden içeri girdi.</p><p><i>“{p1}”</i></p>', { p1: q.successText }), [{ label: 'Tamam', primary: true }]); finish(ctx, q, true); addTrait(g, 'honor', -3); } else { const fine = Math.min(150, g.player.gold); g.player.gold -= fine; g.player.crimes ||= {}; const kid = g.kingdomOfSettlement(s)?.id; if (kid) g.player.crimes[kid] = (g.player.crimes[kid] || 0) + 15; await choice(q.title, LANG === 'en' ? `<p>The guards found the crate. You paid a fine of ${fmt(fine)} gold and were blacklisted.</p>` : `<p>Muhafızlar sandığı buldu. ${fmt(fine)} altın ceza ödedin ve adın kara listeye yazıldı.</p>`, [{ label: 'Lanet olsun', primary: true }]); finish(ctx, q, false); } }
      else if (v === 'bribe') { g.player.gold -= bCost; finish(ctx, q, true); addTrait(g, 'honor', -4); }
      else finish(ctx, q, false);
    }
    else if (q.kind === 'find_person' && q.to === s.id && q.stage === 'go') {
      const rng = new RNG(hash(hashStr(q.id), g.day, 5));
      const tried = q.lastTryDay === g.day;
      const v = await choice(q.title, Tt('<p>Handaki yaşlı bir garson, tarifini verdiğin kişiyi tanıyor: <b>{p1}</b> arka odalardan birinde kalıyormuş. Kapıyı açan yorgun bir yüz…</p><p><i>“Beni geri götürmeye mi geldin? Dönmek istemiyorum.”</i></p>', { p1: q.person }), [
        { label: Tt('İkna et (Hitabet {p1})', { p1: h.skills.charm || 0 }), value: 'charm', primary: true, disabled: tried, tip: tried ? 'Bugün zaten denedin.' : null }, { label: 'Borcunu ödeyeceğimi söyle (100 altın)', value: 'pay', disabled: g.player.gold < 100 }, { label: 'Zorla götür', value: 'force', danger: true }]);
      if (q.stage !== 'go' || q.status !== 'active') continue;
      if (v === 'charm' && q.lastTryDay !== g.day) {
        q.lastTryDay = g.day;
        giveSkillXp(g, 'charm', 50);
        if (rng.int(0, 100) >= 35 + (h.skills.charm || 0) * 0.4 + (perkEffects(g).persuasion || 0) * 100) {
          await refused(g, q);
          continue;
        }
      } else if (v === 'pay' && g.player.gold >= 100) g.player.gold -= 100;
      else if (v === 'force') addTrait(g, 'mercy', -6);
      else continue;
      q.stage = 'return';
      const result = v === 'force' ? Tt('{p1} arabaya bağlandı.', { p1: q.person })
        : v === 'pay' ? (LANG === 'en' ? 'You paid the debt of 100 gold.' : '100 altın borcu ödedin.')
        : (LANG === 'en' ? 'They agreed to return with you.' : 'Seninle dönmeyi kabul etti.');
      await reply(q, result, questProgress(g, q), v !== 'force');
    }
    else if (q.kind === 'retrieve_debt' && q.to === s.id && q.stage === 'go') {
      const rng = new RNG(hash(hashStr(q.id), g.day, 6));
      const v = await choice(q.title, Tt('<p><b>{p1}</b> seni görünce benzi atıyor. <i>“O parayı ödeyecektim, yemin ederim!”</i></p>', { p1: q.person }), [
        { label: Tt('Konuşarak ikna et (Hitabet {p1})', { p1: h.skills.charm || 0 }), value: 'charm', primary: true }, { label: Tt('Tehdit et (Hilekârlık {p1})', { p1: h.skills.roguery || 0 }), value: 'threat' }, { label: 'Borcunu affet', value: 'mercy' }], { locked: true });
      if (q.stage !== 'go' || q.status !== 'active') continue;
      if (v === 'charm' || v === 'threat') {
        const sk = v === 'charm' ? 'charm' : 'roguery'; giveSkillXp(g, sk, 50);
        const pers = v === 'charm' ? (perkEffects(g).persuasion || 0) * 100 : 0;
        const full = rng.int(0, 100) < 40 + (h.skills[sk] || 0) * 0.4 + pers + (v === 'threat' ? troopCount(p) * 0.3 : 0);
        q.stage = 'return';
        q.carry = full ? q.debt : Math.round(q.debt * 0.4);
        g.player.gold += q.carry;
        if (full && v === 'threat') addTrait(g, 'mercy', -3);
        const result = full ? (LANG === 'en' ? 'You collected the debt in full.' : 'Borcun tamamını tahsil ettin.')
          : Tt('Ancak {p1} altın koparabildin.', { p1: fmt(q.carry) });
        await reply(q, result, questProgress(g, q), full);
      } else if (v === 'mercy') {
        addTrait(g, 'mercy', 8); addTrait(g, 'generosity', 4); finish(ctx, q, false, { focused: true });
        await reply(q, LANG === 'en' ? 'You forgave the debt.' : 'Borcu affettin.',
          LANG === 'en' ? 'The quest ended without a reward.' : 'Görev ödülsüz sona erdi.', false);
      }
    }
    else if (q.from === s.id && q.stage === 'return') {
      if (q.kind === 'retrieve_debt') {
        const v = await choice(q.title, Tt('<p>{p1} tahsil ettiğin parayı bekliyor: {p2} altın.</p>', { p1: gName, p2: fmt(q.carry) }), [{ label: 'Parayı teslim et', value: 'y', primary: true, disabled: g.player.gold < q.carry }, { label: 'Henüz değil', value: 'later' }, { label: 'Parayı kendine sakla', value: 'keep', danger: true }]);
        if (q.status !== 'active' || q.stage !== 'return') continue;
        if (v === 'y' && g.player.gold >= q.carry) { g.player.gold -= q.carry; finish(ctx, q, true, { gold: questReward(q) }); addTrait(g, 'honor', 2); }
        else if (v === 'keep') { addTrait(g, 'honor', -12); finish(ctx, q, false); if (giver) changeRelation(g, giver, -25); }
      } else {
        await choice(q.title, `<p><i>“${q.successText}”</i></p>`, [{ label: 'Tamam', primary: true }], {}); finish(ctx, q, true);
      }
    }
    else if (q.from === s.id && (q.kind === 'train_militia' || q.kind === 'recruit_troops')) {
      const transfer = handover(p, q);
      if (transfer.ready < q.count) continue;
      const militia = q.kind === 'train_militia';
      const prompt = militia
        ? Tt('<p>{p1} eğittiğin gençleri görmek istiyor ({p2} kişi, en az 2. kademe).</p>', { p1: gName, p2: q.count })
        : Tt('<p>{p1} sancağına {p2} tecrübeli asker bekliyor.</p>', { p1: gName, p2: q.count });
      const names = transfer.stacks.map(t => tx(TROOPS[t.id].name) + ' ×' + t.count).join(', ');
      const v = await choice(q.title, prompt + '<p class="muted">' + names + '</p>', [{ label: militia ? 'Teslim et' : 'Askerleri teslim et', value: 'y', primary: true }, { label: 'Henüz değil', value: 'n' }]);
      if (v !== 'y') continue;
      for (const t of transfer.stacks) {
        removeTroops(p, t.id, t.count);
        if (!militia && s.garrison) addTroops({ troops: s.garrison }, t.id, t.count);
      }
      if (militia) s.militia = (s.militia || 0) + q.count;
      finish(ctx, q, true);
    }
  }
}

// Preserve the existing order of selection and show the very same stacks in the confirmation.
function handover(p, q) {
  const tier = q.tier || 2, stacks = [];
  const troops = p.troops.filter(t => TROOPS[t.id]?.tier >= tier);
  if (q.kind === 'train_militia') troops.sort((a, b) => TROOPS[a.id].tier - TROOPS[b.id].tier);
  let ready = 0;
  for (const t of troops) {
    const fit = t.count - t.wounded, count = Math.min(q.count - ready, fit);
    if (count > 0) stacks.push({ id: t.id, count });
    ready += fit;
  }
  return { tier, ready, stacks };
}
function questDescription(q) {
  // Existing saves carry the original, already localised contract text.
  if (q.kind !== 'retrieve_debt') return q.desc;
  return (q.desc || '').replace('onda birini sana bırakırım', 'tahsil ettiğinin yüzde on beşini sana bırakırım')
    .replace("I'll leave you a tenth", "I'll leave you 15% of what you collect");
}

function questReward(q) {
  return q.kind === 'retrieve_debt' && q.carry != null ? Math.round(q.carry * 0.15) : q.gold;
}

export function questActionsAt(ctx, s) {
  const g = ctx.g;
  const actions = [];
  for (const q of active(g)) {
    if (q.kind === 'rival_dispute' && q.to === s.id && q.stage === 'go') {
      actions.push({ label: Tt('{p1} ile hesaplaş', { p1: q.person }), run: () => rivalDispute(ctx, q) });
    } else if (q.kind === 'find_person' && q.to === s.id && q.stage === 'go') {
      actions.push({ label: LANG === 'en' ? `Talk to ${q.person}` : `${q.person} ile konuş`, run: () => questsOnArrive(ctx, s, q) });
    } else if ((q.kind === 'deliver_goods' && q.to === s.id) ||
               (q.kind === 'retrieve_debt' && q.from === s.id && q.stage === 'return')) {
      actions.push({ label: Tt('Teslim et') + ' · ' + q.title, run: () => questsOnArrive(ctx, s, q) });
    }
  }
  return actions;
}
async function rivalDispute(ctx, q) {
  if (q.status !== 'active') return;
  const g = ctx.g, h = playerHero(g), p = playerParty(g);
  const rng = new RNG(hash(hashStr(q.id), g.day));
  const tried = q.lastTryDay === g.day;
  const v = await choice(q.title, Tt('<p><b>{p1}</b> konağının kapısında, iki iri uşağıyla seni karşılıyor. <i>“{p2} seni mi gönderdi? Gülünç.”</i></p>', { p1: q.person, p2: q.giverName }), [
    { label: Tt('Aklını başına getir (Hitabet {p1})', { p1: h.skills.charm || 0 }), value: 'charm', primary: true, disabled: tried, tip: tried ? 'Bugün zaten denedin; yarın yeniden dene.' : null },
    { label: Tt('Adamlarını göster ({p1} kişi)', { p1: healthyCount(p) }), value: 'force' },
    { label: 'Ona 200 altın ver, meseleyi kapat', value: 'pay', disabled: g.player.gold < 200 },
    { label: 'Vazgeç', value: 'n' }]);
  if (q.status !== 'active') return;
  if (v === 'charm' && q.lastTryDay !== g.day) {
    q.lastTryDay = g.day;
    giveSkillXp(g, 'charm', 60);
    if (rng.int(0, 100) >= 30 + (h.skills.charm || 0) * 0.45 + (perkEffects(g).persuasion || 0) * 100) return refused(g, q);
    addTrait(g, 'calculating', 3);
  } else if (v === 'force') {
    if (healthyCount(p) < 15) return reply(q, 'Adamların onu korkutmaya yetmedi.',
      LANG === 'en' ? 'Bring at least 15 fit troops or try another approach.' : 'En az 15 sağlam asker getir ya da başka bir yol seç.', false);
    addTrait(g, 'mercy', -4);
  } else if (v === 'pay' && g.player.gold >= 200) {
    g.player.gold -= 200;
    addTrait(g, 'generosity', 3);
  } else return;
  finish(ctx, q, true, { focused: true });
  await reply(q, v === 'pay' ? (LANG === 'en' ? 'You settled the dispute for 200 gold.' : '200 altın verip meseleyi kapattın.')
    : (LANG === 'en' ? 'Your rival backed down.' : 'Rakibin geri adım attı.'),
    Tt('Görev tamamlandı: {p1} (+{p2} altın)', { p1: q.title, p2: fmt(q.gold) }));
}

export function questsOnVictory(ctx, party) {
  const g = ctx.g;
  for (const q of active(g)) {
    if (q.stage !== 'return' && (q.kind === 'hunt_bandits' || q.kind === 'protect_village') && party.kind === 'bandit') {
      const s = g.settlements[q.from];
      if ((q.parties || []).includes(party.id) || (s && dist(s, party) < q.radius)) {
        q.done = (q.done || 0) + 1;
        if (q.done >= q.need) { q.stage = 'return'; toast(Tt('{p1}: haydutlar dağıtıldı. Ödülünü almak için {p2} yerleşimine dön.', { p1: q.title, p2: s.name }), 'good'); }
        else toast(`${q.title}: ${q.done}/${q.need}`, 'good');
      }
    }
  }
}
export function questsOnHideoutCleared(ctx, s) {
  for (const q of active(ctx.g)) if (q.kind === 'relic_retrieval' && q.to === s.id) { q.stage = 'return'; toast(Tt('{p1} bulundu! {p2} yerleşimine götür.', { p1: q.item, p2: ctx.g.settlements[q.from].name }), 'good'); }
}

export function questsDaily(ctx) {
  const g = ctx.g;
  for (const q of g.player.quests) {
    // Explicit outcomes (including keeping the debt on day zero) already
    // settled in finish(). Only playerDaily's fresh expiry incurs a penalty.
    if (q.status !== 'failed' || q.ended != null) continue;
    const expiry = q.deadline + 1;
    // Old saves dropped _handled. Backfill the end date, never replay a
    // penalty from an earlier day or unlink a party reassigned since then.
    q.ended = Number.isFinite(expiry) ? Math.min(expiry,g.day) : g.day;
    releaseParties(g,q);
    if (g.day === expiry && !q._handled && q.kind === 'retrieve_debt' && q.carry) addTrait(g, 'honor', -6);
  }
  // keep log short
  const old = g.player.quests.filter(q => q.status !== 'active');
  if (old.length > 40) g.player.quests = g.player.quests.filter(q => q.status === 'active' || old.slice(-40).includes(q));
}

function questProgress(g, q) {
  const to = q.to && g.settlements[q.to], from = g.settlements[q.from];
  switch (q.kind) {
    case 'deliver_goods': return Tt('{p1} yük {p2} → {p3}. Elinde: {p4}', { p1: q.count, p2: tx(GOODS[q.good]?.name), p3: to?.name, p4: Math.floor(g.player.inventory.goods[q.good] || 0) });
    case 'deliver_message': return Tt('Mektubu {p1} şehrine götür.', { p1: to?.name });
    case 'smuggle': return Tt('Sandığı {p1} şehrine sok.', { p1: to?.name });
    case 'caravan_guard': return Tt('{p1} develik kervanı {p2} şehrine sağ salim ulaştır. Kervanla yol daha yavaş.', { p1: q.camels, p2: to?.name });
    case 'hunt_bandits': case 'protect_village': return q.stage === 'return' ? Tt('Ödül için {p1} yerleşimine dön.', { p1: from?.name }) : Tt('{p1} çevresindeki haydutlar: {p2}/{p3}', { p1: from?.name, p2: q.done || 0, p3: q.need });
    case 'find_person': return q.stage === 'return' ? Tt('{p1} ile {p2} yerleşimine dön.', { p1: q.person, p2: from?.name }) : Tt('{p1} kişisini {p2} şehrinde bul.', { p1: q.person, p2: to?.name });
    case 'retrieve_debt': return q.stage === 'return' ? Tt('{p1} altını {p2} yerleşimine götür.', { p1: fmt(q.carry), p2: from?.name }) : Tt('{p1} kişisinden borcu {p2} yerleşiminde tahsil et.', { p1: q.person, p2: to?.name });
    case 'relic_retrieval': return q.stage === 'return' ? Tt('{p1} eşyasını {p2} yerleşimine götür.', { p1: q.item, p2: from?.name }) : Tt('{p1} sığınağını temizle.', { p1: to?.name });
    case 'train_militia': case 'recruit_troops': {
      const { tier, ready } = handover(playerParty(g), q);
      return LANG === 'en'
        ? `Bring ${q.count} fit soldiers of tier ${tier} or higher to ${from?.name}. Ready ${ready}/${q.count}.`
        : `${from?.name} yerleşimine ${tier}. kademe veya üstü ${q.count} sağlam asker getir. Hazır ${ready}/${q.count}.`;
    }
    case 'rival_dispute': return Tt('{p1} ile {p2} şehrinde hesaplaş.', { p1: q.person, p2: from?.name });
  }
  return '';
}
function questTarget(g, q) {
  const id = q.stage === 'return' || ['train_militia', 'recruit_troops', 'rival_dispute'].includes(q.kind) ? q.from : (q.to || q.from);
  if ((q.kind === 'hunt_bandits' || q.kind === 'protect_village') && q.stage !== 'return') { const bp = (q.parties || []).map(pid => g.parties[pid]).find(Boolean); if (bp) return bp; }
  return g.settlements[id];
}

export function openQuests(ctx, guide = false) {
  const g = ctx.g;
  const count = active(g).length;
  const pn = panel('Görev Defteri', { wide: true, cls: 'sk-quests', sub: count === 1 && LANG === 'en' ? '1 active quest' : Tt('{p1} etkin görev', { p1: count }) });
  const draw = (which) => {
    const list = which === 'active' ? active(g) : g.player.quests.filter(q => q.status !== 'active').reverse();
    const box = el('div.sk-qlist');
    const travelBlock = mapBlock(ctx,true), viewBlock = mapBlock(ctx);
    if (which === 'active' && list.length && travelBlock) box.append(el('p.muted',{},travelBlock));
    if (!list.length) box.append(el('p.muted', {}, which === 'active' ? 'Şu an üstlendiğin bir görev yok. Şehirlerin ileri gelenleri ve lordlar iş verebilir.' : 'Henüz biten görev yok.'));
    for (const q of list) {
      const left = q.deadline - g.day;
      const tgt = questTarget(g, q);
      const plan = q.status === 'active' && q.kind === 'deliver_goods' ? forecast(ctx,q) : null;
      const market = plan?.source?.s;
      const local = market && ctx.inTown?.s?.id === market.id;
      box.append(el('div.sk-card.sk-qcard', { class: q.status },
        el('div.sk-qcard__head', {}, el('b', {}, q.title), el('span.sk-chip', { class: left <= 2 && q.status === 'active' ? 'red' : '' }, questTime(q,left))),
        el('div.muted', {}, Tt('{p1} · {p2} · Ödül {p3} altın', { p1: q.giverName, p2: g.settlements[q.from]?.name || '', p3: fmt(questReward(q)) }),
          q.status === 'active' ? L(' · Son gün ', ' · Due ') + dueDate(g,q) : null),
        el('p', {}, el('i', {}, `“${questDescription(q)}”`)),
        q.status === 'active' ? el('div.sk-qcard__prog', {}, '➤ ', questProgress(g, q)) : null,
        plan ? el('p.muted', {}, routeNotes(g,plan,q).map(line => el('span', { style: { display:'block' } }, line))) : null,
        market && local && ctx.openTrade ? el('button.sk-btn.small.primary', { onclick: () => { pn.close(); ctx.openTrade(market); } }, L('Pazarı aç','Open market')) : null,
        !travelBlock && market && !local && market !== tgt ? el('button.sk-btn.small.primary', { onclick: () => setOut(ctx, market) }, L('Pazara git','Go to market')) : null,
        !viewBlock && q.status === 'active' && tgt ? el('button.sk-btn.small', { onclick: () => showOnMap(ctx, tgt.x, tgt.y) }, 'Haritada göster') : null,
        !travelBlock && q.status === 'active' && tgt ? el('button.sk-btn.small' + (market && market !== tgt ? '' : '.primary'), { onclick: () => setOut(ctx, tgt) }, market ? L('Teslim yerine git','Go to delivery') : 'Oraya git') : null,
      ));
    }
    return box;
  };
  const t = tabs([{ label: 'Etkin', render: () => draw('active') }, { label: 'Destanlar', render: () => sagaJournal(ctx) }, { label: 'Geçmiş', render: () => draw('old') },
    { label: L('Yol rehberi','Field guide'), render: () => fieldGuide(ctx, notable => !!questFor(g,{ type:'notable', notable },true)) }], guide ? 3 : 0);
  pn.body.append(t.el);
}

// the caravan was lost: you were beaten, or paid the road's toll out of its bales
export function caravanLost(ctx, how = 'beaten') {
  const g = ctx.g; const q = active(g).find(x => x.id === g.player.escort); if (!q) return;
  if (how === 'toll') { q.gold = Math.round(q.gold * 0.5); toast(Tt('{p1}: haydutlar denklerin bir kısmını aldı. Ödülün yarıya indi.', { p1: q.title }), 'war'); return; }
  finish(ctx, q, false);
  g.notify(Tt('{p1}: kervan yağmalandı.', { p1: q.title }), 'war');
}
