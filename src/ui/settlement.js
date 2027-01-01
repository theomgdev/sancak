import { passage, HOURS, costTime, clock } from './rest.js';
import { calendarDay, daylightAt } from '../sim/calendar.js';
import { breachAgainst } from '../sim/pacts.js';
// Settlement screen: a living diorama per venue (market, tavern, hall, arena, keep, dungeon, village square)
// with a venue rail on the left, the scene in the middle and a ledger of the place on the right.
import { openSarraf, collectorAtGate } from './lender.js';
import { sarrafOf } from '../sim/lender.js';
import { LANG, t as Tt, tx } from '../i18n/index.js';
import { t as T } from '../i18n/index.js';
import { plagued } from '../sim/plague.js';
import { featuresNear } from '../world/features.js';
import { pickRumor, heardRumor } from '../sim/rumors.js';
import { HOLDINGS, holdingAt, canHold, buyHolding, sellHolding, repairHolding, repairCost, holdingYield, maxHoldings, holdings, SELL_BACK } from '../sim/homestead.js';
import { spawnColumn } from '../sim/refugees.js';
import { el, choice, toast, fmt, clear, tip, bar } from './ui.js';
import { roomConditions, ambientExpression } from '../scenes/roomMood.js';
import { openInterior } from '../scenes/interior.js';
import { remember } from '../sim/memory.js';
import { chiefParty, bounty, chiefRumors } from '../sim/chiefs.js';
import { songworthyDeed } from '../sim/tavern.js';
import { attireSneak, gateLine, DISGUISES, DISGUISE_COST, wearDisguise, attireOf } from '../sim/attire.js';
import { playerHero, playerParty, playerClan, rememberPrices, wanderersIn, hireCompanion, sellPrisoners, ransomValue, changeRelation, giveSkillXp, addTrait, addRenown, marketPrice, partyLimit, perkEffects } from '../sim/player.js';
import { troopCount, healthyCount, partyPower, addTroops } from '../sim/game.js';
import { renderPortrait } from '../gfx/portrait.js';
import { renderShield } from '../gfx/heraldry.js';
import { CULTURES } from '../data/cultures.js';
import { RUMORS, pickLine, describeSettlement, NOTABLE_TYPES, NOTABLE_PERSONALITIES, BARD_SONGS, fill } from '../data/flavor.js';
import { NOTABLE_LINES } from '../data/notableLines.js';
import { GOODS } from '../data/goods.js';
import { TROOPS, BANDIT_TYPES } from '../data/troops.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import { openLordTalk, ransomFor } from './talk.js';
import { offerQuest, questFor, questActionsAt, questsOnHideoutCleared } from './quests.js';
import { taleActionsAt, talesOnHideout } from './tales.js';
import { sagaOfferAt, sagaActionAt, sagaOnHideout } from './sagas.js';
import { fight, declareHostile, chiefDown } from './encounter.js';
import { warNote } from '../sim/warzone.js';
import { greetingHere } from '../sim/address.js';
import { bountyOf, payBounty } from '../sim/bounty.js';
import { repairOffer, repairBridge } from '../sim/bridges.js';
import { hasDog, adoptDog, DOG_PRICE } from '../sim/hunt.js';
import { breadMoney, maybeStreetAmbush, companionsJudge } from './livelihood.js';
import { addCrime } from '../sim/livelihood.js';
import { innkeeperTalk, bardTalk, visitorPeople, visitorTalk } from './tavern.js';
import { hostessOf, highRoller } from '../sim/loft.js';
import { hostessTalk, hostessPortrait, highTable, thinWall } from './loft.js';
import { faithOf, loreKeeping, festivalAt, isMarketDay, joinedFeast, priestOf } from '../sim/faith.js';
import { bathName, bathKeeper, benchMate, isClean } from '../sim/bath.js';
import { priestTalk, priestPortrait, altar, infirmary, almsBox, library, feast, feastCalendar, soak, barberChair, bathBench } from './temple.js';
import { bribeCost, bribeOdds, desertOdds, guardTroop, canTryGuard, tryBribe, tryDesert } from '../sim/guard.js';
import { canTakeSettlers, familiesFrom, takeFamilies } from '../sim/founding.js';

const NOTABLE_NAME = Object.fromEntries(NOTABLE_TYPES.map(t => [t.id, t.name]));
const SEASON_KEY = ['spring', 'summer', 'autumn', 'winter'];

export function bridgeWorkHours(g) {
  // Matches repairBridge's overnight contract. Use the first full minute
  // of daylight so a fractional starting time never leaves the player in darkness.
  const tomorrow = g.hour >= 2 ? 1 : 0;
  const {rise} = daylightAt(calendarDay(g) + tomorrow);
  return tomorrow * 24 + Math.ceil(rise * 60) / 60 - g.hour;
}

export function notablePortrait(g, n, size = 96) {
  try {
    const s = g.settlements?.[n.settlement];
    const face = ambientExpression(n, s ? roomConditions(s, g.day).spirit : 0);
    const mood = { warm:'happy', stern:'angry', weary:'sad', calm:'neutral' }[face];
    const c = renderPortrait(n.genes, { age: n.age, female: n.female, culture: n.culture, size, mood, attire: { tier: n.type === 'landowner' ? 3 : 2, colors: CULTURES[n.culture]?.colors }, frame: true });
    const out = document.createElement('canvas'); out.width = size; out.height = size; out.getContext('2d').drawImage(c, 0, 0, size, size); return out;
  } catch (e) { return null; }
}

function isTournament(g, s) { return s.kind === 'town' && ((g.day + (s.tournamentDay || 0)) % 21) < 4; }
function lordsIn(g, s) {
  const out = [];
  for (const p of Object.values(g.parties)) if (p.inSettlement === s.id && p.leader && p.kind === 'lord') { const h = g.heroes[p.leader]; if (h && h.alive) out.push({ h, p }); }
  // owner family members at home
  const c = g.clans[s.owner];
  if (c && s.kind !== 'village') for (const mid of c.members) { const h = g.heroes[mid]; if (h && h.alive && !h.party && !h.prisonerOf && !h.companionOf && g.age(h) >= 16 && !out.find(o => o.h === h)) { if ((hashStr(h.id) + g.day) % 3 === 0 || c.fiefs[0] === s.id) out.push({ h, p: null }); } }
  return out.slice(0, 9);
}
function venueList(g, s) {
  if (s.kind === 'town') return [
    { id: 'market', label: isMarketDay(g, s) ? Tt('Çarşı · Pazar günü') : 'Çarşı', icon: '⚖', hot: isMarketDay(g, s) }, { id: 'tavern', label: 'Meyhane', icon: '⚱' }, { id: 'hall', label: 'Saray', icon: '♛' },
    { id: 'arena', label: isTournament(g, s) ? 'Er Meydanı · Turnuva!' : 'Er Meydanı', icon: '⚔', hot: isTournament(g, s) },
    { id: 'temple', label: festivalAt(g, s) ? Tt('{p1} · Bayram!', { p1: Tt(faithOf(s.culture).temple) }) : Tt(faithOf(s.culture).temple), icon: '✧', hot: !!festivalAt(g, s) },
    { id: 'bath', label: Tt(bathName(s)), icon: '♨' },
    { id: 'smithy', label: 'Demirhane', icon: '⚒' }, { id: 'dungeon', label: 'Zindan', icon: '⛓' },
  ];
  if (s.kind === 'castle') return [{ id: 'keep', label: 'Kale Burcu', icon: '♜' }, { id: 'court', label: 'Avlu', icon: '⚑' }, { id: 'dungeon', label: 'Zindan', icon: '⛓' }];
  if (s.kind === 'village') return [{ id: 'village', label: 'Köy Meydanı', icon: '⚘' }];
  return [];
}

// --------------------------------------------------------------------------------------------
export function openSettlement(ctx, s) {
  const g = ctx.g;
  const p = playerParty(g), me = playerHero(g);
  if (s.kind === 'hideout') return hideout(ctx, s);
  return gate(ctx, s).then(async ok => ok && (s.kind !== 'town' || await maybeStreetAmbush(ctx, s)) && (s.kind !== 'town' || await collectorAtGate(ctx, s)) ? inside(ctx, s) : null);
}

async function gate(ctx, s) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g);
  const k = g.kingdomOfSettlement(s);
  const pk = g.playerKingdomId();
  const ownMine = s.owner === g.player.clan;
  const war = k && pk && g.atWar(pk, k.id);
  const crime = (g.player.crimes || {})[k?.id] || 0;
  if (plagued(s) && s.plague.quarantine && !ownMine) {
    await choice(s.name, `<p>Kapılar zincirli. Surların üstünden bir nöbetçi sesleniyor: <i>“Salgın var! Kimse girmez, kimse çıkmaz. Bey buyruğu.”</i></p><p class="muted">Kapıların önünde yakılmış eşyaların dumanı tütüyor. Pazar kapalı; kervanlar geri dönüyor.</p>`, [{ label: 'Uzaklaş', primary: true }], { cls: 'sk-enc' });
    return false;
  }
  if (s.siege && !ownMine) {
    const by = g.parties[s.siege.by];
    if (by && by.kind !== 'player') {
      const enemyOfBesiegers = g.hostile(p, by);
      const v = await choice(s.name, Tt('<p>{p1} kuşatma altında. {p2} surların önünde konaklamış.</p>', { p1: s.name, p2: by.leader ? g.heroes[by.leader]?.name : 'Bir ordu' }), [
        enemyOfBesiegers ? { label: 'Kuşatanlara saldır!', value: 'attack', primary: true } : null,
        !enemyOfBesiegers ? { label: 'Kuşatmaya katıl', value: 'join', primary: true } : null,
        { label: 'Uzaklaş', value: 'leave' }].filter(Boolean));
      if (v === 'attack') { await fight(ctx, by, 'player'); return false; }
      if (v === 'join') { breachAgainst(g,g.kingdomOfSettlement(s)?.id); p.besieging = s.id; toast('Kuşatma kampına katıldın. Saldırı başlarsa yanlarında olacaksın; ayrılmak için haritada başka bir yere tıkla.'); return false; }
      return false;
    }
  }
  if (s.kind === 'village') {
    if (war && !ownMine) {
      const v = await choice(s.name, Tt('<p>{p1} düşman topraklarında. Köylüler tırpanlarına sarılıp sana bakıyor.</p>', { p1: s.name }), [{ label: Tt('Köyü yağmala')+costTime(HOURS.raid), value: 'raid', danger: true }, { label: 'Barışçıl gir (mal al, asker topla)', value: 'enter', disabled: crime > 30 }, { label: 'Uzaklaş', value: 'leave' }]);
      if (v === 'raid') { await raidVillage(ctx, s); return false; }
      return v === 'enter';
    }
    if (crime > 50 && !ownMine) { toast('Köylüler seni tanıdı; tırpanlarla yolunu kesip seni köyden kovdular.', 'war'); return false; }
    return true;
  }
  if ((war || crime > 40) && !ownMine) {
    const rog = me.skills.roguery || 0;
    const dressed = attireSneak(g, me);
    // one try at a gate a day: the guards remember a face they turned away, and a way in that worked still works
    const gate = (g.player.gateTry ||= {}), tried = gate[s.id]?.day === g.day ? gate[s.id] : null;
    if (tried?.ok) { toast(Tt('Sabah girdiğin yoldan yine {p1} içine süzüldün.', { p1: s.name })); return true; }
    const seen = tried ? Tt('Muhafızlar bugün yüzünü gördü. Yarın yeniden dene.') : '';
    const opts = [{ label: Tt('Gizlice sız (Hilekârlık {p1})', { p1: rog }), value: 'sneak', disabled: !!tried, tip: seen || Tt('Kılığın şansını {p1}{p2} etkiliyor.{p3}', { p1: dressed >= 0 ? '+' : '', p2: dressed, p3: dressed < 0 ? ' Bu giysilerle kalabalığa karışmak zor.' : '' }) }];
    if (!(g.player.disguisedUntil > g.day * 24 + g.hour)) for (const d of DISGUISES) opts.push({ label: Tt('{p1} giy ve kapıdan geç ({p2} altın)', { p1: d.name, p2: DISGUISE_COST }), value: 'disguise:' + d.id, disabled: !!tried || g.player.gold < DISGUISE_COST, tip: seen || Tt('{p1} Bir gün boyunca kimse sana dönüp bakmaz; pazarda da ucuza bakarlar. Bölüğün dışarıda bekler.', { p1: d.line }) });
    if (war && healthyCount(p) >= 10) opts.unshift({ label: Tt('{p1} kuşatmasını başlat', { p1: s.name }), value: 'siege', primary: true });
    opts.push({ label: 'Uzaklaş', value: 'leave' });
    const v = await choice(s.name, Tt('<p>{p1} kapıları sana kapalı. Burçlardaki okçular yayını gerdi{p2}.</p>', { p1: s.name, p2: war ? '; bu topraklarla savaştasın' : '; adın burada suçlu olarak biliniyor' }), opts, { portrait: shield(g, s.owner, 120) });
    if (v === 'siege') { const { beginPlayerSiege } = await import('./siege.js'); await beginPlayerSiege(ctx, s); return false; }
    if (typeof v === 'string' && v.startsWith('disguise:')) {
      const d = DISGUISES.find(x => 'disguise:' + x.id === v); wearDisguise(g);
      const r = new RNG(hash(g.day, hashStr(s.id), 7)); giveSkillXp(g, 'roguery', 30);
      const ok = r.int(0, 100) < 60 + rog * 0.3; gate[s.id] = { day: g.day, ok };
      if (ok) { toast(Tt('{p1} içinde başını önüne eğip kapıdan geçtin. Kimse ikinci kez bakmadı.', { p1: d.name })); return true; }
      toast('Muhafız cüppenin altındaki kılıcı gördü! Kaçmak zorunda kaldın.', 'war'); me.hp = Math.max(10, me.hp - 15); return false;
    }
    if (v === 'sneak') { const r = new RNG(hash(g.day, hashStr(s.id))); giveSkillXp(g, 'roguery', 40); const ok = r.int(0, 100) < 30 + rog * 0.5 + dressed; gate[s.id] = { day: g.day, ok }; if (ok) { toast('Kalabalığa karışıp içeri süzüldün. Dikkatli ol.'); return true; } toast('Muhafızlar seni fark etti! Kaçmak zorunda kaldın.', 'war'); me.hp = Math.max(10, me.hp - 15); return false; }
    return false;
  }
  return true;
}

function shield(g, clanId, size = 64) {
  const c = g.clans[clanId]; if (!c?.banner) return null;
  try { const src = renderShield(c.banner, size); const out = document.createElement('canvas'); out.width = size; out.height = size; out.getContext('2d').drawImage(src, 0, 0, size, size); return out; } catch (e) { return null; }
}

// --------------------------------------------------------------------------------------------
function inside(ctx, s) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g);
  return new Promise(resolve => {
    p.inSettlement = s.id;
    rememberPrices(g, ctx.sim, s);
    if (s.kind === 'town') g.deliverNews(n => n.at <= g.day || Math.hypot(n.x - s.x, n.y - s.y) < 700); // inns carry fresher word than the road
    if (plagued(s)) toast(Tt('{p1} sokaklarında salgın var. Burada oyalanan bölüğe bulaşabilir; iyi bir cerrah riski azaltır.', { p1: s.name }), 'war');
    { const gl = s.kind !== 'village' ? gateLine(g, me, new RNG(hash(g.day, hashStr(s.id), 31)).next(), s.owner === g.player.clan) : null; const gr = gl ? null : greetingHere(g, s); if (gl || gr) toast(gl || gr); }
    const culture = s.culture || me.culture;
    const root = el('div.sk-town', { dataset: { kind: s.kind, culture } });
    const rail = el('nav.sk-town__rail');
    const stageHost = el('div.sk-town__stage');
    const side = el('aside.sk-town__side');
    const head = el('header.sk-town__head');
    root.append(head, el('div.sk-town__body', {}, rail, stageHost, side));
    document.body.append(root);
    let scene = null, venue = null, sceneDay, sceneHour, sceneSeason, sceneTournament;
    const arrivalTimers = [];
    ctx.inTown = { s, root, syncClock, refreshTime() {
      if (closed) return;
      syncClock(); drawHead(); drawSide(); drawRail(); refreshPeople();
    } };
    const localWeather = () => g.weatherAt(s.x, s.y);
    function syncClock() {
      if (!scene || (sceneHour === g.hour && sceneDay === g.day)) return;
      if (sceneSeason !== g.season || (venue === 'arena' && sceneTournament !== isTournament(g, s))) { go(venue); return; }
      sceneDay = g.day; sceneHour = g.hour;
      scene.setTime(g.hour, localWeather(), g.daylight);
    }
    const musicFor = v => v === 'tavern' || v === 'loft' ? 'tavern' : (v === 'hall' || v === 'keep' || v === 'court' || v === 'dungeon' || v === 'temple') ? 'castle' : 'town';
    let closed = false, resting = false;
    function close() {
      if (closed) return; closed = true;
      for (const timer of arrivalTimers) clearTimeout(timer);
      removeEventListener('keydown', onKey);
      if (scene) scene.close(); scene = null;
      root.classList.add('closing'); setTimeout(() => root.remove(), 220);
      p.inSettlement = null; ctx.inTown = null;
      ctx.audio.music('map', me.culture); ctx.audio.ambience('map');
      g.player.safeUntil = Math.max(g.player.safeUntil||0, g.day * 24 + g.hour + 1);
      ctx.refresh(); resolve();
    }
    // Keep the scene and its people mounted when switching to the ledger.
    // In a dialogue, tournament or battle Escape belongs to the topmost screen.
    function view(mode) {
      root.dataset.view = root.dataset.view === mode ? '' : mode;
      for (const btn of head.querySelectorAll('[data-view]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.view === root.dataset.view));
      }
    }
    const onKey = e => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.sk-panel,.tourney-root,.battle-root,.sk-choice')) return;
      e.preventDefault();
      if (root.dataset.view) view(root.dataset.view); else close();
    };
    addEventListener('keydown', onKey);
    function drawHead() {
      clear(head);
      const k = g.kingdomOfSettlement(s); const owner = g.clans[s.owner];
      const sh = shield(g, s.owner, 54);
      const facts = [];
      if (s.kind === 'town' || s.kind === 'castle') {
        facts.push(['Refah', fmt(s.prosperity), 'Şehrin zenginliği. Vergileri, pazar stokunu ve asker kalitesini belirler.']);
        facts.push(['Sadakat', fmt(Math.round(s.loyalty ?? 60)), 'Halkın sahibine bağlılığı. Düşükse isyan çıkabilir.']);
        facts.push(['Güvenlik', fmt(Math.round(s.security ?? 50)), 'Yollardaki haydut tehdidi ve suç oranı.']);
        facts.push(['Garnizon', fmt(s.garrison.reduce((a, t) => a + t.count, 0)), 'Surları koruyan askerler.']);
        facts.push(['Erzak', fmt(Math.round(s.foodStock ?? 0)), 'Kuşatmaya dayanma süresi.']);
        facts.push(['Sur', '◆'.repeat(s.wallLevel || 1), 'Surların seviyesi.']);
        { const wn = warNote(g, s); facts.push(wn ? ['Savaş', '⚔', wn] : ['Barış', '✦', 'Diyar barışta: refah yavaş yavaş artıyor, yollar daha güvenli.']); }
      } else if (s.kind === 'village') {
        facts.push(['Hane', fmt(s.hearth), 'Köyün nüfusu. Üretim ve asker havuzu buna bağlı.']);
        facts.push(['Üretim', (s.produces || []).map(pr => GOODS[pr.good || pr]?.name).filter(Boolean).join(', ') || '—', 'Köyün başlıca ürünleri.']);
      }
      { const ro = repairOffer(g, s); if (ro) facts.push(['Köprü', Tt('yıkık'), Tt('Sel köprüyü götürdü. Nehri sığlıktan ya da yüzerek geçmek gerek. Şehir {p1} gün içinde onarır.', { p1: ro.days })]); }
      { const kb = g.kingdomOfSettlement(s), bg = kb ? bountyOf(g, kb.id) : 0; if (bg) facts.push(['Başında ödül', fmt(bg) + ' altın', Tt('{p1} seni arıyor. Atlı ödül avcıları izinde; diyarın bir şehrinde kadıya ödeyip kaydını sildirebilirsin.', { p1: kb.name })]); }
      head.append(
        el('div.sk-town__crest', {}, sh),
        el('div.sk-town__titles', {}, el('h1', {}, s.name), el('div.sk-town__sub', {}, `${T({ town: 'Şehir', castle: 'Kale', village: 'Köy' }[s.kind])} · ${T(CULTURES[culture]?.name || '')}${owner ? ` · ${owner.name}` : ''}${k ? ` · ${k.name}` : ''}`)),
        el('div.sk-town__facts', {}, facts.map(([a, b, t]) => el('div.sk-town__fact', { tip: t }, el('span', {}, a), el('b', {}, b)))),
        el('div.sk-town__clock', {}, g.dateText ? g.dateText() + ' · ' + clock(g.hour) : ''),
        ...[['ledger', 'Şehir defteri'], ['wide', 'Seyret']].map(([mode, label]) =>
          el('button.sk-btn.sk-town__view', { dataset: { view: mode }, 'aria-pressed': String(root.dataset.view === mode),
            onclick: () => view(mode), tip: mode === 'wide' ? 'Sahneyi genişlet veya menülere dön' : 'İleri gelenler ve pazar fiyatları' }, label)),
        el('button.sk-btn.sk-town__leave', { onclick: close, tip: 'Esc' }, 'Ayrıl ⟶'),
      );
    }
    function drawRail() {
      const scrollX = rail.scrollLeft, scrollY = rail.scrollTop;
      const focused = rail.contains(document.activeElement);
      clear(rail);
      for (const v of venueList(g, s)) rail.append(el('button.sk-town__venue', { 'aria-pressed': String(venue === v.id || (venue === 'loft' && v.id === 'tavern')), class: (venue === v.id || (venue === 'loft' && v.id === 'tavern') ? 'on' : '') + (v.hot ? ' hot' : ''), onclick: () => go(v.id) }, el('span.ico', {}, v.icon), el('span', {}, v.label)));
      rail.append(el('div.sk-town__sep'));
      const act = (label, fn, o = {}) => rail.append(el('button.sk-town__act', { onclick: fn, tip: o.tip || null, disabled: o.disabled ? true : null }, label));
      if (s.kind !== 'castle' || s.market) act('Pazar', () => ctx.openTrade(s), { tip: 'Mal, silah, zırh ve at alım satımı' });
      act('Asker topla', () => ctx.openRecruit(s), { tip: 'İleri gelenlerden gönüllü topla' });
      act('Bölüğü yönet', () => ctx.openParty());
      if (ctx.openDefter) act('Defter', () => ctx.openDefter(s.kind==='town'?'guild':'annals'));
      if (ctx.openDefter && s.harbour) act('Limanlar',()=>ctx.openDefter('maritime'));
      act('Envanter', () => ctx.openInventory && ctx.openInventory(), { tip: 'Taşıdığın mallar, heybedeki eşyalar ve kuşamın' });
      if (s.kind !== 'castle') act('Ekmek parası', async () => { const r = await breadMoney(ctx, s, { wait, redraw: () => { drawSide(); drawHead(); } }); if (r === 'leave') close(); }, { tip: 'Tarlada çalışmak, dilenmek ya da gecenin karanlığında daha hızlı yollar' });
      if (s.kind === 'village' && s.owner !== g.player.clan) act('Köyü yağmala', async () => {
        const k = g.kingdomOfSettlement(s), pk = g.playerKingdomId(), war = k && pk && g.atWar(pk, k.id);
        const ok = await choice('Köyü yağmala', war ? '<p>Bu köy düşman topraklarında. Ambarlar dolu, ahırlar kalabalık.</p>' : '<p>Bu diyarla savaşta değilsin. Barış zamanında köy yağmalamak haydutluktur: diyarın şehirleri kapılarını sana kapatır, köyün efendisi adını unutmaz.</p>', [{ label: 'Yağmala', value: 1, danger: true }, { label: 'Vazgeç', value: 0, primary: true }]);
        if (!ok) return;
        if (!war) { addCrime(g, s, 45); addTrait(g, 'honor', -8); }
        close(); await raidVillage(ctx, s);
      }, { tip: 'Ambarları boşalt, ahırları sür. Köy uzun süre toparlanamaz.' });
      if (s.kind === 'village' && s.owner === g.player.clan && canTakeSettlers(g)) {
        const n = familiesFrom(g, s), cool = s.familiesDay != null ? Math.max(0, 60 - (g.day - s.familiesDay)) : 0;
        act('Göçmen aile iste', async () => {
          const ok = await choice('Göçmen aile iste', Tt('<p>Köy meydanında kâhyan kalabalığa sesleniyor: yeni bir yerde toprak, ilk kışın ekmeği, efendisinin koruması. {p1} kişi el kaldırıyor.</p><p class="muted">Köy {p2} hane kaybeder ve halk biraz kırılır. Göçmenler seninle yürür, ekmeğinden yer ve yürüyüşü yavaşlatır.</p>', { p1: n, p2: n * 3 }),
            [{ label: Tt('{p1} kişiyi yanına al', { p1: n }), value: 1, primary: true }, { label: 'Vazgeç', value: 0 }], { cls: 'sk-enc' });
          if (!ok) return;
          const k = takeFamilies(g, s); if (!k) return;
          toast(Tt('{p1} göçmen bohçalarını sırtlayıp sana katıldı.', { p1: k }), 'good');
          drawRail(); drawHead(); ctx.refresh?.();
        }, { disabled: !n, tip: n ? 'Yeni bir köy kurmak için bu köyden gönüllü aileler al.' : (s.hearth || 0) < 300 ? 'Köy 300 haneye ulaşmadan aile veremez.' : Tt('Köy yakın zamanda aile verdi; {p1} gün sonra yine sorabilirsin.', { p1: cool }) });
      }
      if (s.kind === 'village') { const hh = holdingAt(g, s); act(hh ? HOLDINGS[hh.kind].name : 'Toprak edin', async () => { await holdingCard(g, s); drawRail(); drawHead(); }, { tip: hh ? 'Buradaki mülkün: getirisi, onarımı, satışı' : 'Küçük bir çiftlik, değirmen ya da arı kovanı: az ama düzenli gelir' }); }
      if (s.kind === 'village' && !hasDog(g)) act('Köpek edin', async () => {
        const ok = await choice('Çoban köpeği', Tt('<p>Köyün sürülerini bekleyen köpeklerin yavrusu büyümüş; çoban, {p1} altına birini vermeye razı. Gece yabancıyı nöbetçiden önce duyar, avda izi bulur, ateşin başında ayak ucunda yatar.</p><p class="muted">Bölüğün morali biraz artar, gece biraz daha uzağı sezersin, haydutlar köpekli ordugâha daha zor yanaşır. Kaybedilen bir savaşta geri dönmeyebilir.</p>', { p1: DOG_PRICE }), [{ label: Tt('Köpeği al ({p1} altın)', { p1: DOG_PRICE }), value: 1, primary: true, disabled: g.player.gold < DOG_PRICE }, { label: 'Vazgeç', value: 0 }]);
        if (!ok) return;
        const d = adoptDog(g, s); if (!d) return;
        await choice(d.name, Tt('<p>Çobanın verdiği {p1}. Adını {p2} koyuyorsun; daha ilk akşam atların arasında kendine yer buldu.</p>', { p1: d.look, p2: d.name }), [{ label: 'Gel bakalım', primary: true }]);
        drawRail(); drawHead();
      }, { tip: 'Bir çoban köpeği: gece nöbeti, av yardımı ve biraz moral' });
      { const kb = g.kingdomOfSettlement(s), bg = kb && s.kind === 'town' ? bountyOf(g, kb.id) : 0;
        if (bg) act(Tt('Başındaki ödülü öde ({p1})', { p1: fmt(bg) }), async () => {
          const ok = await choice('Kadı', Tt('<p>Kadı defteri açıyor: {p1} başına <b>{p2}</b> altın ödül koymuş. Öderseniz kayıt silinir, peşinizdeki avcılar geri çağrılır.</p>', { p1: kb.name, p2: fmt(bg) }), [{ label: Tt('Öde ({p1} altın)', { p1: fmt(bg) }), value: 1, primary: true, disabled: g.player.gold < bg }, { label: 'Vazgeç', value: 0 }]);
          if (ok && payBounty(g, kb.id)) { toast('Kayıt silindi. Bu diyarda artık aranmıyorsun.', 'good'); drawRail(); drawHead(); ctx.refresh(); }
        }, { tip: 'Bu diyarda aranıyorsun. Öde, kaydın silinsin, avcılar geri dönsün.' }); }
      { const ro = repairOffer(g, s);
        if (ro) act(Tt('Köprüyü onart ({p1})', { p1: fmt(ro.cost) }), async () => {
          const crew = { stone: 'Taş ustaları kireç ocağını yakacak, yıkılan kemeri kalıba alıp taş taş yeniden örecek.', pointed: 'Ustalar sivri kemeri yeniden kuracak; kerpiç ve taşı nehrin iki yakasından taşıyacaklar.', timber: 'Dülgerler ormandan meşe kazık indirecek, yeni ayaklar çakıp kalasları döşeyecek.', boats: 'Kayıkçılar yeni tekneleri yan yana bağlayıp üstüne tahta döşeyecek.' }[ro.br.style] || 'Ustalar köprüyü yeniden kuracak.';
          const untilDawn = bridgeWorkHours(g);
          const ok = await choice(Tt('{p1} Köprüsü', { p1: s.name }),
            Tt('<p>Sel köprünün ortasını alıp götürmüş. {p1}</p><p>Şehir kendi parasıyla ancak <b>{p2} gün</b> sonra bitirebilir. Masrafı sen karşılarsan ustalar bu gece işe koyulur ve köprü yarın sabah açılır.</p><p class="muted">Bekçi bundan sonra senden köprü parası almaz; şehrin ileri gelenleri ve bey bu iyiliği unutmaz.</p>', { p1: Tt(crew), p2: ro.days }),
            [{ label: Tt('Masrafı öde ({p1} altın)', { p1: fmt(ro.cost) })+costTime(untilDawn), value: 1, primary: true, disabled: !ro.canPay }, { label: 'Şehir kendisi yapsın', value: 0 }]);
          if (ok && repairBridge(g, s, true)) {
            await passage(ctx,'bridge',untilDawn,{paid:ro.cost});
            ctx.audio?.sfx?.('coins');
            await choice(Tt('{p1} Köprüsü', { p1: s.name }), Tt('<p>Sabaha karşı son kalas da yerine oturuyor. Köprünün başına küçük bir kitabe konmuş: <b>{p1}</b> adına, yolcular hayır dua etsin diye.</p>', { p1: g.heroes[g.player.heroId]?.name || '' }), [{ label: 'Güzel', primary: true }]);
            toast(Tt('{p1} köprüsü yeniden açıldı.', { p1: s.name }), 'good'); drawRail(); drawHead(); ctx.refresh?.();
          }
        }, { tip: Tt('Sel köprüyü yıktı. Şehir {p1} gün içinde onarır; parasını verirsen yarın açılır.', { p1: ro.days }) }); }
      { const fest = festivalAt(g, s);
        if (fest) act('✦ ' + Tt(fest.name), async () => { await feast(ctx, s, fest); drawRail(); drawHead(); drawSide(); refreshPeople(); }, { tip: Tt(fest.line), disabled: joinedFeast(g, s, fest) }); }
      act('Bayram takvimi', () => feastCalendar(ctx, s), { tip: 'Yakın diyarların bayramları ve şehirlerin pazar günleri' });
      act('Bir gün dinlen', () => wait(HOURS.rest), { tip: 'Yaralılar daha hızlı iyileşir. Zaman akar.' });
      act('Yaralılar iyileşene dek kal', () => waitHeal(), { tip: 'Çok yaralı varsa birkaç gün sürebilir.' });
      if (s.kind === 'town') {
        act('Atölyeler', async () => { const m = await import('./commerce.js'); m.openWorkshops({ ...ctx, closeTown: close }, s, () => { drawSide(); drawHead(); }); }, { tip: 'Atölye satın al, büyüt, dönüştür' });
        act('Sarraf', () => openSarraf(ctx, s, () => { drawSide(); drawHead(); }), { tip: 'Borç al, emanet bırak, defterine bak' });
        act('Kervansaray', async () => { const m = await import('./commerce.js'); m.openCaravanserai({ ...ctx, closeTown: close }, s, () => { drawSide(); drawHead(); }); }, { tip: 'Kendi kervanını donat ve yola çıkar' });
      }
      if (s.kind !== 'village' && s.owner === g.player.clan) {
        act('Beylere ziyafet', async () => { const m = await import('./hall.js'); await m.lordFeast(ctx, s); drawSide(); drawHead(); }, { tip: 'Yakındaki beyleri salonuna davet et. Mevsimde bir.' });
        act(Tt('Divan kur')+costTime(HOURS.council), async () => { const m = await import('./hall.js'); await m.divan(ctx, s); drawSide(); drawHead(); }, { tip: 'Halkın dertlerini dinle ve hüküm ver. Haftada bir.' });
      }
      if (s.owner === g.player.clan) act(s.kind === 'village' ? 'Köyü yönet' : '♜ Tımar divanı', async () => { if (s.kind === 'village') return manageFief(ctx, s, drawSide); const m = await import('./fief.js'); m.openFief(ctx, s, () => { drawSide(); drawHead(); }); }, { tip: 'Binalar, garnizon, vali ve vergiler' });
      for (const a of questActionsAt(ctx, s)) act('✦ ' + a.label, async () => { await a.run(); drawRail(); drawSide(); });
      for (const a of taleActionsAt(ctx, s)) act('✧ ' + a.label, async () => { await a.run(); drawRail(); drawSide(); drawHead(); }, { tip: a.tip, disabled: a.disabled });
      for (const a of [sagaActionAt(ctx, s), sagaOfferAt(ctx, s)]) if (a) act('❖ ' + a.label, async () => { await a.run(); drawRail(); drawSide(); drawHead(); }, { tip: a.tip });
      rail.scrollLeft = scrollX; rail.scrollTop = scrollY;
      if (focused) rail.querySelector('.sk-town__venue.on')?.focus({ preventScroll: true });
    }
    function drawSide() {
      clear(side);
      // description
      const desc = describeSettlement(s.kind, culture, s.kind === 'village' ? s.hearth : s.prosperity, { name: s.name });
      side.append(el('p.sk-town__desc', {}, desc));
      { const near = featuresNear(g.world, s.x, s.y, 450).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
        if (near) side.append(el('p.sk-town__desc.muted', { tip: near.legend }, Tt('{p1} {p2}, buranın insanlarının dilinden düşmez.', { p1: Tt(({ river: 'Kıyısından geçen', mountain: 'Arkasında yükselen', forest: 'Kenarındaki', marsh: 'Yanı başındaki', desert: 'Kapısına dayanan' })[near.kind]), p2: near.name }))); }
      // notables
      if (s.notables?.length) {
        side.append(el('div.sk-section', {}, 'İleri gelenler'));
        for (const n of s.notables) side.append(el('button.sk-town__who', { onclick: () => person('n:' + n.id) }, notablePortrait(g, n, 40), el('div', {}, el('b', {}, n.name), el('div.muted', {}, Tt('{p1} · güç {p2} · ilişki {p3}', { p1: NOTABLE_NAME[n.type] || n.type, p2: n.power, p3: n.relation })))));
      }
      const lords = lordsIn(g, s);
      if (lords.length && s.kind !== 'village') {
        side.append(el('div.sk-section', {}, 'Konuktaki soylular'));
        for (const { h } of lords) side.append(el('button.sk-town__who', { onclick: () => openLordTalk(ctx, h).then(() => { drawSide(); drawHead(); }) }, ctx.heroPortrait(h, 40), el('div', {}, el('b', {}, h.name), el('div.muted', {}, Tt('{p1} · ilişki {p2}', { p1: g.clans[h.clan]?.name || '', p2: h.relation || 0 })))));
      }
      // local prices teaser
      if (s.kind === 'town') {
        const rows = Object.keys(GOODS).map(id => [id, marketPrice(g, ctx.sim, s, id, true)]).filter(r => r[1] > 0);
        const cheap = rows.map(([id, pr]) => [id, pr / GOODS[id].basePrice]).sort((a, b) => a[1] - b[1]).slice(0, 3);
        const dear = rows.map(([id, pr]) => [id, pr / GOODS[id].basePrice]).sort((a, b) => b[1] - a[1]).slice(0, 3);
        side.append(el('div.sk-section', {}, 'Pazarın nabzı'),
          el('div.sk-town__px', {}, el('span.muted', {}, 'Ucuz: '), cheap.map(([id]) => el('span.sk-chip.green', {}, GOODS[id].name))),
          el('div.sk-town__px', {}, el('span.muted', {}, 'Pahalı: '), dear.map(([id]) => el('span.sk-chip.red', {}, GOODS[id].name))));
      }
      if (s.kind === 'village' && s.store) {
        const st = Object.entries(s.store).filter(([, n]) => n > 0).slice(0, 6);
        if (st.length) side.append(el('div.sk-section', {}, 'Ambar'), el('div', {}, st.map(([id, n]) => el('span.sk-chip', {}, `${GOODS[id]?.name} ×${Math.floor(n)}`))));
      }
    }
    function personList(v) {
      const people = [];
      const add = (id, name, title, role, portrait, extra = {}) => people.push({
        id, name, title, role, portrait, identity: s.id + '/' + id, ...extra,
      });
      // Keep the same face when a lord, traveller or notable changes room or role.
      const likeness = (person, age = person.age) => ({
        identity: person.id, genes: person.genes, age, female: person.female, relation: person.relation,
      });
      const notables = s.notables || [];
      if (v === 'market' || v === 'village') {
        for (const n of notables) add('n:' + n.id, n.name, NOTABLE_NAME[n.type], 'notable', notablePortrait(g, n, 96), { ...likeness(n), highlight: hasQuest(g, n) });
        add('x:merchant', 'Pazarcı', 'Satıcı', 'merchant', null);
        if (s.kind === 'town') { const sr = sarrafOf(g, s); add('x:sarraf', sr.name, 'Sarraf', 'merchant', null, { female: sr.female, highlight: (g.player.loans || []).some(l => l.town === s.id && l.next - g.day <= 2) }); }
      } else if (v === 'tavern') {
        add('x:innkeeper', 'Hancı', 'Meyhane sahibi', 'innkeeper', null);
        for (const w of wanderersIn(g, s)) add('w:' + w.id, w.name, w.title || 'Gezgin', 'wanderer', ctx.heroPortrait(w, 96), { ...likeness(w, g.age(w)), highlight: true });
        const gang = notables.find(n => n.type === 'gang'); if (gang) add('n:' + gang.id, gang.name, NOTABLE_NAME.gang, 'notable', notablePortrait(g, gang, 96), likeness(gang));
        add('x:bard', 'Ozan', 'Saz şairi', 'bard', null);
        add('x:gambler', 'Zarcı', 'Kumarbaz', 'gambler', null);
        for (const vi of visitorPeople(g, s)) add('v:' + vi.v.id, vi.name, vi.title, vi.v.id === 'physician' ? 'merchant' : 'wanderer', null, { highlight: vi.v.id === 'sorcerer' });
        if (p.prisoners.length || g.player.prisonerHeroes.length) add('x:broker', 'Fidye Simsarı', 'Esir alır, fidye toplar', 'merchant', null, { highlight: true });
      } else if (v === 'loft') {
        const hs = hostessOf(g, s);
        if (hs) add('x:hostess', hs.name, 'Evin hanımı', 'lady', hostessPortrait(g, s, 96), { female: true });
        const hr = highRoller(g, s); add('x:highroller', hr.name, Tt('Yüksek masada bir {p1}', { p1: Tt(hr.kind) }), 'merchant', null);
      } else if (v === 'hall' || v === 'keep' || v === 'court') {
        for (const { h } of lordsIn(g, s)) add('h:' + h.id, h.name, g.clans[h.clan]?.name || '', g.kingdomOfClan(h.clan)?.ruler === h.clan && g.clans[h.clan]?.leader === h.id ? 'ruler' : (h.female ? 'lady' : 'lord'), ctx.heroPortrait(h, 96), likeness(h, g.age(h)));
        const lo = notables.find(n => n.type === 'landowner'); if (lo) add('n:' + lo.id, lo.name, NOTABLE_NAME.landowner, 'notable', notablePortrait(g, lo, 96), likeness(lo));
        add('x:guard', 'Muhafız', 'Kapı nöbetçisi', 'guard', null);
      } else if (v === 'dungeon') {
        for (const pid of (s.prisonerHeroes || [])) { const h = g.heroes[pid]; if (h) add('p:' + h.id, h.name, 'Esir', 'prisoner', ctx.heroPortrait(h, 96), likeness(h, g.age(h))); }
        add('x:guard', 'Zindancı', 'Gardiyan', 'guard', null);
      } else if (v === 'smithy') {
        add('x:smith', 'Demirci Usta', 'Ocak başı', 'smith', null);
        const art = notables.find(n => n.type === 'artisan'); if (art) add('n:' + art.id, art.name, NOTABLE_NAME.artisan, 'notable', notablePortrait(g, art, 96), likeness(art));
      } else if (v === 'temple') {
        const pr = priestOf(g, s), fest = festivalAt(g, s);
        add('x:priest', pr.name, Tt(pr.title), 'priest', priestPortrait(g, s, 96), { female: pr.female, highlight: !!fest && !joinedFeast(g, s, fest) });
        const pi = notables.filter(n => n.type !== 'gang'); if (pi.length) { const n = pi[(g.day + hashStr(s.id)) % pi.length]; add('n:' + n.id, n.name, NOTABLE_NAME[n.type], 'notable', notablePortrait(g, n, 96), likeness(n)); }
      } else if (v === 'bath') {
        { const [kn, kt] = bathKeeper(s); add('x:attendant', kn, kt, 'commoner', null); }
        add('x:barber', 'Berber', 'Usturası keskin', 'commoner', null);
        const bm = benchMate(g, s); if (bm) add('n:' + bm.notable.id, bm.notable.name, NOTABLE_NAME[bm.notable.type], 'notable', notablePortrait(g, bm.notable, 96), likeness(bm.notable));
      } else if (v === 'arena') {
        add('x:herald', 'Münadi', isTournament(g, s) ? 'Turnuva kayıtları açık' : 'Er meydanı bekçisi', 'commoner', null, { highlight: isTournament(g, s) });
      }
      return people;
    }
    function hotspots(v) {
      const H = (id, kind, label) => {
        const cost=({rest:HOURS.room,bench:HOURS.bench,shave:HOURS.barber,soak:HOURS.bath,heal:HOURS.heal,wall:HOURS.wall,hightable:HOURS.highTable,gamble:HOURS.dice})[id];
        return {id,kind,label:cost?Tt(label)+costTime(cost):label};
      };
      const list = [];
      if (v === 'market') list.push(H('trade', 'trade', 'Tezgâhlar'), H('recruit', 'recruit', 'Gönüllüler'), H('notice', 'notice', 'İlan tahtası'));
      if (v === 'village') list.push(H('trade', 'trade', 'Ambar'), H('recruit', 'recruit', 'Köy gençleri'), H('notice', 'notice', 'Muhtarın kapısı'), H('rest', 'rest', 'Dinlen'));
      if (v === 'tavern') list.push(H('listen', 'listen', Tt('Kulak misafiri ol') + (LANG === 'en' ? ' · up to 2 gold' : ' · en çok 2 altın')), H('gamble', 'gamble', 'Zar masası'), H('upstairs', 'rest', 'Merdivenden üst kata çık'), H('recruit', 'recruit', 'Paralı askerler'));
      if (v === 'loft') list.push(H('rest', 'rest', 'Odada uyu (20 altın)'), H('hightable', 'gamble', 'Yüksek masa'), H('wall', 'listen', 'İnce duvar'));
      if (v === 'hall' || v === 'keep') list.push(H('throne', 'throne', 'Taht'), H('notice', 'notice', 'Divan'));
      if (v === 'court') list.push(H('recruit', 'recruit', 'Kışla'), H('storage', 'storage', 'Cephanelik'));
      if (v === 'dungeon') list.push(H('prison', 'prison', 'Hücreler'));
      if (v === 'smithy') list.push(H('forge', 'forge', 'Örs'), H('trade', 'trade', 'Silah rafları'));
      if (v === 'temple') list.push(H('altar', 'throne', 'Sunak'), H('library', 'notice', loreKeeping(culture).spot), H('heal', 'rest', 'Şifahane'), H('alms', 'storage', 'Sadaka sandığı'));
      if (v === 'bath') list.push(H('soak', 'rest', 'Yıkan'), H('bench', 'listen', 'Sıcak taş'), H('shave', 'trade', 'Berber koltuğu'));
      if (v === 'arena') list.push(H('arena', 'arena', isTournament(g, s) ? 'Turnuvaya katıl' : 'İdman dövüşü'));
      list.push(v === 'loft' ? H('downstairs', 'exit', 'Merdivenden in') : H('exit', 'exit', 'Dışarı çık'));
      return list;
    }
    function refreshPeople() { if (scene && scene.setPeople) scene.setPeople(personList(venue), roomConditions(s, g.day).spirit); }
    function go(v) {
      if (root.dataset.view === 'ledger') view('ledger');
      venue = v;
      if (scene) scene.close();
      clear(stageHost);
      sceneDay = g.day; sceneHour = g.hour; sceneSeason = g.season; sceneTournament = isTournament(g, s);
      const weather = localWeather();
      scene = openInterior(stageHost, {
        kind: v, culture, ...roomConditions(s, g.day), timeOfDay: g.hour, daylight:g.daylight,
        season: g.season || 'summer', weather, settlementName: s.name, seed: hash(hashStr(s.id), v.length),
        kindLabel: v === 'temple' ? Tt(faithOf(culture).temple) : v === 'bath' ? Tt(bathName(s)) : '',
        people: personList(v), hotspots: hotspots(v), audio: ctx.audio,
        onPerson: id => person(id), onHotspot: id => hotspot(id),
      });
      ctx.audio.music(musicFor(v), culture);
      drawRail();
    }
    async function person(id) {
      const [t, rid] = [id.slice(0, 1), id.slice(2)];
      if (t === 'n') { const n = s.notables.find(x => x.id === rid); if (n) await notableTalk(ctx, s, n); }
      else if (t === 'h' || t === 'p') { const h = g.heroes[rid]; if (h) await openLordTalk(ctx, h); }
      else if (t === 'w') { const h = g.heroes[rid]; if (h) await wandererTalk(ctx, s, h); }
      else if (t === 'v') { const vi = visitorPeople(g, s).find(x => x.v.id === rid); if (vi) await visitorTalk(ctx, s, vi.v); }
      else if (rid === 'innkeeper') await innkeeperTalk(ctx, s, { rumor: () => rumor(ctx, s), rest: () => hotspot('rest'), upstairs: () => go('loft') });
      else if (rid === 'hostess') await hostessTalk(ctx, s);
      else if (rid === 'highroller') await highTable(ctx, s);
      else if (rid === 'bard') await bardTalk(ctx, s, { oldBard: () => bard(ctx, s) });
      else if (rid === 'gambler') await gamble(ctx, s);
      else if (rid === 'broker') await broker(ctx, s);
      else if (rid === 'sarraf') { openSarraf(ctx, s, () => { drawSide(); drawHead(); }); return; }
      else if (rid === 'merchant') ctx.openTrade(s);
      else if (rid === 'smith') { const m = await import('./smithy.js').catch(() => null); if (m?.openSmithy) m.openSmithy(ctx, s); else ctx.openTrade(s); }
      else if (rid === 'herald') await arena(ctx, s);
      else if (rid === 'priest') await priestTalk(ctx, s, () => { drawHead(); drawSide(); drawRail(); });
      else if (rid === 'attendant') await soak(ctx, s, () => { drawHead(); drawSide(); });
      else if (rid === 'barber') await barberChair(ctx, s, () => { drawHead(); drawSide(); });
      else if (rid === 'guard') { if (await guardTalk(ctx, s, venue) === 'out') { toast('Muhafızlar seni kapı dışarı etti.', 'war'); return go(venueList(g, s).find(x => x.id === 'market' || x.id === 'village')?.id || venueList(g, s)[0].id); } }
      drawRail(); drawSide(); drawHead(); refreshPeople(); ctx.refresh();
    }
    async function hotspot(id) {
      if (id === 'exit') return close();
      if (id === 'upstairs') return go('loft');
      if (id === 'downstairs') return go('tavern');
      if (id === 'hightable') return highTable(ctx, s).then(() => { drawHead(); drawSide(); });
      if (id === 'wall') return thinWall(ctx, s).then(() => { drawHead(); drawSide(); });
      if (id === 'trade') return ctx.openTrade(s);
      if (id === 'recruit') return ctx.openRecruit(s);
      if (id === 'listen') return rumor(ctx, s);
      if (id === 'gamble') return gamble(ctx, s);
      if (id === 'rest') { if (resting || closed) return; if (venue === 'tavern' || venue === 'loft') { if (g.player.gold < 20) return toast('Oda için 20 altın gerek.', 'war'); g.player.gold -= 20; } return wait(HOURS.room,false,venue==='village'?'rest':'room'); }
      if (id === 'notice') return noticeBoard(ctx, s).then(() => { drawSide(); drawRail(); refreshPeople(); });
      if (id === 'throne') { const owner = g.heroes[g.clans[s.owner]?.leader]; if (owner && lordsIn(g, s).some(o => o.h === owner)) return openLordTalk(ctx, owner); return choice('Taht', '<p>Taht boş. Efendisi seferde.</p>', [{ label: 'Tamam', primary: true }]); }
      if (id === 'prison') return dungeonView(ctx, s);
      if (id === 'forge') { const m = await import('./smithy.js').catch(() => null); if (m?.openSmithy) return m.openSmithy(ctx, s); return ctx.openTrade(s); }
      if (id === 'arena') return arena(ctx, s);
      const rd = () => { drawHead(); drawSide(); drawRail(); refreshPeople(); };
      if (id === 'altar') return altar(ctx, s, rd);
      if (id === 'library') return library(ctx, s).then(() => { syncClock(); rd(); });
      if (id === 'heal') return infirmary(ctx, s).then(rd);
      if (id === 'alms') return almsBox(ctx, s, rd);
      if (id === 'soak') return soak(ctx, s, () => { syncClock(); rd(); });
      if (id === 'shave') return barberChair(ctx, s, rd);
      if (id === 'bench') return bathBench(ctx, s, { rumor: () => rumor(ctx, s), redraw: rd });
      if (id === 'storage') return toast('Cephanelik şimdilik kilitli.');
    }
    async function wait(requested, heal = false, kind = 'rest') {
      if (resting || closed) return;
      resting = true;
      try {
        const receipt=await passage(ctx,kind,requested,{heal,handle:true,paid:kind==='room'?20:0});
        if (!receipt || closed || !me.alive) return;
        if (receipt.interrupt) { close(); ctx.handleInterrupt?.(receipt.interrupt); return; }
        if (heal && g.player.familyMoments?.length && p.troops.some(t => t.wounded > 0)) {
          return toast(LANG === 'en' ? 'Recovery paused for a family event.' : 'Bir aile olayı nedeniyle nekahete ara verildi.');
        }
        if (!receipt.hours) return toast('Yaralın yok.');
        if (heal && p.troops.some(t=>t.wounded>0)) toast(Tt('Yaralı: {p1}',{p1:p.troops.reduce((a,t)=>a+t.wounded,0)}));
      } finally { resting = false; }
    }
    function waitHeal() { return wait(HOURS.recovery, true, 'recovery'); }
    drawHead(); drawSide();
    go(venueList(g, s)[0]?.id || 'market');
    // Toast actions can outlive the visit, and the calendar may have changed while resting.
    const announceVisit = (delay, valid, text, run) => {
      const current = () => !closed && p.inSettlement === s.id && valid();
      arrivalTimers.push(setTimeout(() => {
        if (current()) toast(text, run ? 'good' : 'info', run && (() => current() && run()));
      }, delay));
    };
    const fest = festivalAt(g, s);
    if (fest && !joinedFeast(g, s, fest)) {
      announceVisit(900, () => {
        const current = festivalAt(g, s);
        return current?.id === fest.id && current.year === fest.year && !joinedFeast(g, s, fest);
      }, Tt('{p1}: {p2}', { p1: Tt(fest.name), p2: Tt(fest.line) }), async () => {
        await feast(ctx, s, fest);
        drawRail(); drawHead(); drawSide();
      });
    } else if (isMarketDay(g, s)) {
      announceVisit(900, () => isMarketDay(g, s), Tt('Bugün {p1} pazar günü: tezgâhlar dolu, alıcı çok.', { p1: s.name }));
    }
    if (isTournament(g, s)) {
      announceVisit(600, () => isTournament(g, s), Tt('{p1} meydanında turnuva var!', { p1: s.name }), () => go('arena'));
    }
  });
}
function hasQuest(g, n) { return !!questFor(g, { type: 'notable', notable: n }, true); }

// --------------------------------------------------------------------------------------------
async function notableTalk(ctx, s, n) {
  const g = ctx.g;
  ctx.notablePortrait = (nn, size) => notablePortrait(g, nn, size);
  const type = NOTABLE_NAME[n.type] || n.type, per = notablePersonality(n);
  let first = n.lastGreet !== g.day; n.lastGreet = g.day;
  while (true) {
    const greet = first ? `<p><i>“${pickLine(new RNG(hash(hashStr(n.id), g.day)), per.greetings, { player: playerHero(g).name, settlement: s.name })}”</i></p>` : '';
    first = false;
    const v = await choice(`${n.name} · ${type}`, greet + Tt('<p>{p1}</p><p class="muted">Güç {p2} · İlişki {p3} · {p4}</p>', { p1: notableLine(g, n), p2: n.power, p3: n.relation, p4: `${tx(per.name)}: ${tx(per.desc)}` }), [
      per.id === 'gossip' && n.lastGossip !== g.day ? { label: 'Ne var ne yok?', value: 'gossip', tip: 'Kasabada kim ne diyor, bir bir anlatır.' } : null,
      { label: 'Senin için bir iş var mı?', value: 'quest', primary: hasQuest(g, n) },
      { label: 'Adamlarından gönüllü var mı?', value: 'recruit' },
      n.relation < 30 ? { label: 'Hediye ver (100 altın)', value: 'gift', disabled: g.player.gold < 100, tip: Tt('İlişki +{n}', { n: Math.max(2, Math.round(4 * giftMul(per))) + (isClean(g) ? 1 : 0) }) + (isClean(g) ? ' ' + Tt('(temiz ve tıraşlı gelişin hoşuna gidiyor)') : '') } : null,
      { label: 'Hoşça kal', value: 'bye' }].filter(Boolean), { portrait: notablePortrait(g, n, 140) });
    if (v === 'quest') { const q = await offerQuest(ctx, { type: 'notable', notable: n }); if (q == null) await choice(n.name, '<p><i>“Şimdilik sana verecek bir işim yok. Haftaya uğra.”</i></p>', [{ label: 'Peki', primary: true }], { portrait: notablePortrait(g, n, 140) }); }
    else if (v === 'recruit') { ctx.openRecruit(s); return; }
    else if (v === 'gift') { g.player.gold -= 100; changeRelation(g, n, Math.max(2, Math.round(4 * giftMul(per))) + (isClean(g) ? 1 : 0)); addTrait(g, 'generosity', 2); toast(Tt('{p1} hediyeni memnuniyetle kabul etti.', { p1: n.name }), 'good'); }
    else if (v === 'gossip') { n.lastGossip = g.day; const gold = g.player.gold; g.player.gold += 2; await rumor(ctx, s); g.player.gold = gold; }
    else return;
  }
}
// Each notable's manner, worked out from their id (no save change): greetings and how much a gift moves them.
export function notablePersonality(n) { return NOTABLE_PERSONALITIES[hashStr(n.id + ':p') % NOTABLE_PERSONALITIES.length]; }
const giftMul = per => per.giftMul ?? ({ greedy: 1.5, proud: 0.75, stern: 0.75 }[per.id] || 1);
function notableLine(g, n) {
  const r = n.relation || 0;
  const L = {
    merchant: ['Mal getirirsen alırım, getirmezsen sohbet ederiz. Ama sohbetin bedeli yok.', 'Yollar güvenli olsa işler daha iyi giderdi. Sen ne dersin, yolcu?'],
    artisan: ['Loncanın ocağı hiç sönmez. Çırak da lazım, sipariş de.', 'İyi demir, iyi kömür, iyi fiyat. Üçü bir araya gelmez.'],
    gang: ['Bu sokakların kuralı basit: benim izin verdiğim yerde yürürsün.', 'Bir iş var, kimse görmezse iyi para eder.'],
    headman: ['Hasat iyi, ama vergi tahsildarı daha iyi. Hep bizden önce gelir.', 'Köyümüzün gençleri yiğittir. İyi bir efendiye hizmet etmek isterler.'],
    landowner: ['Bu topraklar dedemden kaldı, dedeme de onun dedesinden.', 'Askere mi ihtiyacın var? Benim yanaşmalarım kılıç tutmayı bilir.'],
  }[n.type] || ['Selam sana, yolcu.'];
  L.push(...(NOTABLE_LINES[n.type] || []));
  return (r > 20 ? 'Ah, dostum! ' : r < -10 ? 'Yine mi sen? ' : '') + L[(hashStr(n.id) + g.day) % L.length];
}

async function wandererTalk(ctx, s, h) {
  const g = ctx.g;
  const sk = Object.entries(h.skills).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${skillTR(k)} ${v}`).join(', ');
  const v = await choice(h.name, Tt('<p><i>“{p1}”</i></p><p class="muted">Öne çıkan yetenekler: {p2}</p>', { p1: h.story || 'Yollar beni buraya getirdi. Bir efendiye, bir sancağa ihtiyacım var.', p2: sk }), [
    { label: Tt('Bana katıl ({p1} altın)', { p1: fmt(h.hireCost) }), value: 'hire', primary: true, disabled: g.player.gold < h.hireCost },
    { label: 'Bir kadeh ısmarla ve hikâyesini dinle', value: 'story' }, { label: 'Hoşça kal', value: 'bye' }], { portrait: ctx.heroPortrait(h, 140) });
  if (v === 'hire') { if (hireCompanion(g, h)) { toast(Tt('{p1} bölüğüne katıldı!', { p1: h.name }), 'good'); g.chronicle(`${h.name}, ${playerHero(g).name} hizmetine girdi.`); } }
  else if (v === 'story') { if (g.player.gold >= 5) g.player.gold -= 5; await choice(h.name, `<p>${h.backstory || h.story || 'Uzun bir gece. Hikâye acı, şarap tatlı.'}</p>`, [{ label: 'Sağlığına', primary: true }], { portrait: ctx.heroPortrait(h, 140) }); }
}
const SK_TR = { oneHanded: 'Tek El', twoHanded: 'İki El', polearm: 'Mızrak', bow: 'Yay', crossbow: 'Arbalet', throwing: 'Fırlatma', riding: 'Binicilik', athletics: 'Atletizm', smithing: 'Demircilik', scouting: 'İzcilik', tactics: 'Taktik', roguery: 'Hilekârlık', charm: 'Hitabet', leadership: 'Liderlik', trade: 'Ticaret', steward: 'Kâhyalık', medicine: 'Hekimlik', engineering: 'Mühendislik' };
const skillTR = k => SK_TR[k] || k;

// a gate guard in a lord's hall: small talk, and two long shots for the bold
async function guardTalk(ctx, s, venue) {
  const g = ctx.g, p = playerParty(g);
  const calm = Tt('<p><i>“{p1} sakin. {p2}”</i></p>', { p1: s.name, p2: s.siege ? Tt('Ama surların önünde düşman var!') : Tt('Şimdilik.') });
  const mine = s.owner === g.player.clan;
  if (venue === 'dungeon' || mine) return choice(venue === 'dungeon' ? 'Zindancı' : 'Muhafız', mine ? '<p><i>“Emrin olur, efendim. Kapılar tutuluyor.”</i></p>' : calm, [{ label: 'Tamam', primary: true }]);
  const cost = bribeCost(g, s), informant = (g.player.informants || {})[s.id] >= g.day;
  const tried = !canTryGuard(g, s), st = guardTroop(s);
  const opts = [];
  if (!informant) opts.push({ label: Tt('Kesesine {p1} altın sıkıştır, gözün kulağın olsun', { p1: fmt(cost) }), value: 'bribe', disabled: tried || g.player.gold < cost, tip: tried ? 'Bugün yeterince dikkat çektin.' : 'Kabul edip sözünü tutarsa yirmi gün boyunca buradan haber yollar. Para gidebilir, beyine de yetiştirebilir.' });
  if (st) opts.push({ label: 'Efendisini bırakıp seninle gelmeye ikna et', value: 'desert', disabled: tried || troopCount(p) >= partyLimit(g).total, tip: tried ? 'Bugün yeterince dikkat çektin.' : 'Zor iş. Cazibe, önderlik ve ünün işe yarar; kasabanın küskünlüğü de. Yakalanırsan kapı dışarı edilirsin.' });
  opts.push({ label: 'Hoşça kal', value: 'bye', primary: true });
  const v = await choice('Muhafız', calm + (informant ? '<p>Göz kırpıyor. Haberlerin yolda.</p>' : ''), opts);
  const owner = g.heroes[g.clans[s.owner]?.leader];
  if (v === 'bribe') {
    g.player.gold -= cost;
    const r = tryBribe(g, s);
    giveSkillXp(g, 'roguery', 30);
    if (r.ok) { s.lastGarrisonSeen = (s.garrison || []).reduce((a, t) => a + t.count, 0); return choice('Muhafız', Tt('<p>Keseyi tartıp kemerine sokuyor. <i>“Kim gelir kim gider, bilirsin. Garnizonda {p1} kişi var. Bir şey olursa sana haber uçururum.”</i></p>', { p1: fmt(s.lastGarrisonSeen) }), [{ label: 'Güzel', primary: true }]); }
    if (r.caught) { if (owner) changeRelation(g, owner, -4); await choice('Muhafız', Tt('<p><i>“Beni satın alabileceğini mi sandın?”</i> Parayı alıyor, sonra arkadaşlarını çağırıyor.{p1}</p>', { p1: owner ? ' ' + Tt('{p1} bunu duyacak.', { p1: owner.name }) : '' }), [{ label: 'Eyvah', primary: true }]); return 'out'; }
    return choice('Muhafız', '<p>Parayı alıyor, başını sallıyor ama gözleri kaçamak. Ondan haber geleceğe benzemiyor.</p>', [{ label: 'Tamam', primary: true }]);
  }
  if (v === 'desert') {
    const r = tryDesert(g, p, s);
    giveSkillXp(g, 'charm', 30);
    if (r.ok) { addTrait(g, 'honor', -2); return choice('Muhafız', Tt('<p>Uzun uzun düşünüyor. <i>“Üç aydır ulufe yok... Peki. Akşam nöbet değişirken arka kapıda ol.”</i></p><p>Bir {p1} saflarına katıldı.</p>', { p1: TROOPS[r.troop]?.name || 'asker' }), [{ label: 'Hoş geldin', primary: true }]); }
    if (r.caught) { if (owner) changeRelation(g, owner, -6); await choice('Muhafız', Tt('<p><i>“Bana ihaneti mi teklif ediyorsun?”</i> Mızrağının dibini yere vuruyor; nöbetçiler koşuyor.{p1}</p>', { p1: owner ? ' ' + Tt('{p1} bunu unutmayacak.', { p1: owner.name }) : '' }), [{ label: 'Kaç', primary: true }]); return 'out'; }
    return choice('Muhafız', '<p><i>“Karnım tok, efendim sağlam. Sen yoluna bak.”</i></p>', [{ label: 'Tamam', primary: true }]);
  }
}

async function rumor(ctx, s) {
  const g = ctx.g;
  const rng = new RNG(hash(g.day, hashStr(s.id), g.hour | 0));
  const towns = g.settlementsNear(s.x, s.y, 400, ['town']).filter(t => t !== s);
  const t = rng.pick(towns) || s;
  // a true trade tip: a good that is cheap here vs dear there
  let tipText = '';
  if (towns.length) {
    let best = null;
    for (const o of towns.slice(0, 8)) for (const id of Object.keys(GOODS)) { const a = marketPrice(g, ctx.sim, s, id, true), b = marketPrice(g, ctx.sim, o, id, false); if (a > 0 && b > 0 && (!best || b - a > best.d)) best = { d: b - a, id, o }; }
    if (best && best.d > 8) tipText = Tt('<p class="sk-tipline">Kulağına fısıldanan: {p1} burada ucuz, {p2} pazarında ise yük başına {p3} altın daha pahalı satılıyor.</p>', { p1: GOODS[best.id].name, p2: best.o.name, p3: fmt(best.d) });
  }
  const k = g.kingdomOfSettlement(s); const enemy = k && g.kingdoms[k.wars[0]];
  const lord = Object.values(g.heroes).find(h => h.alive && h.isLord && g.kingdomOfClan(h.clan) === k);
  const bt = BANDIT_TYPES.find(b => b.biomes.includes(g.world.biome(s.x, s.y))) || BANDIT_TYPES[0];
  const vars = { town: t.name, good: GOODS[rng.pick(Object.keys(GOODS))].name.toLowerCase(), village: g.settlementsNear(s.x, s.y, 200, ['village'])[0]?.name || s.name, realm: k?.name || 'krallık', enemy: enemy?.name || 'komşular', lord: lord?.name || 'Bir bey', rival: 'rakibi', castle: g.settlementsNear(s.x, s.y, 300, ['castle'])[0]?.name || s.name, bandits: bt.name, count: rng.int(12, 40), player: playerHero(g).name, notable: s.notables?.[0]?.name || 'Biri', gold: rng.int(300, 900), name: 'o yabancı' };
  let line = '', note = '';
  // Mostly true news read off the world; now and then a legend or plain tavern talk, as taverns go.
  const roll = rng.next();
  const real = roll < 0.78 ? pickRumor(g, s, rng) : null;
  if (real) {
    line = fill(real.text, real.vars); heardRumor(g, real);
    const mark = real.apply?.(g, ctx);
    if (mark === 'lair') note = Tt('<p class="sk-tipline">Haritana işaretledin.</p>');
    if (mark === 'garrison') note = Tt('<p class="sk-tipline">Garnizon sayısını not ettin.</p>');
  } else {
    const fs = featuresNear(g.world, s.x, s.y, 900);
    if (fs.length && roll < 0.9) { const f = rng.pick(fs); line = Tt('{p1} için anlatılan bir şey var. {p2}', { p1: f.name, p2: f.legend }); }
    else line = pickLine(rng, RUMORS, vars);
  }
  if (g.player.gold >= 2) g.player.gold -= 2;
  await choice('Meyhane dedikodusu', `<p><i>“${line}”</i></p>${note}${tipText}`, [{ label: 'Bir kadeh daha', primary: true }]);
}
// The bard sings what people are talking about: your latest deed, a lord laid in the ground, a chief who
// haunts the roads, a legend of a nearby ruin, or simply the season.
async function bard(ctx, s) {
  const g = ctx.g, rng = new RNG(hash(g.day, hashStr(s.id), 9)), me = playerHero(g);
  const cands = [];
  const deed = songworthyDeed(g);
  if (deed) cands.push({ w: 3, pool: BARD_SONGS.victory, vars: { place: deed.place || s.name, winner: me.name, loser: deed.foe, count: deed.count }, note: Tt('<p class="muted">Bu türkü senin için yakılmış. Kalabalık dönüp sana bakıyor.</p>') });
  const k = g.kingdomOfSettlement(s);
  const dead = Object.values(g.heroes).filter(h => !h.alive && h.isLord && g.day - (h.deathDay ?? -999) < 45 && (!k || g.clans[h.clan]?.kingdom === k.id));
  if (dead.length) { const h = rng.pick(dead); cands.push({ w: 2, pool: BARD_SONGS.death, vars: { name: h.name }, note: Tt('<p class="muted">Ozan sazını bırakıp ekliyor: “Bu {p1} için, Tanrı rahmet eylesin.”</p>', { p1: h.name }) }); }
  const chief = chiefRumors(g, s.x, s.y)[0]?.c;
  if (chief) cands.push({ w: 1.5, pool: BARD_SONGS.chief, vars: { name: chief.name, gold: fmt(bounty(chief)) } });
  const fell = Object.values(g.chiefs || {}).find(c => c.dead && c.byPlayer && g.day - (c.diedDay ?? -999) < 60);
  if (fell) cands.push({ w: 3, pool: BARD_SONGS.fallen_chief, vars: { name: fell.name, winner: me.name }, note: Tt('<p class="muted">Bu türkü senin için yakılmış. Kalabalık dönüp sana bakıyor.</p>') });
  const legend = featuresNear(g.world, s.x, s.y, 700)[0];
  if (legend) cands.push({ w: 0.8, pool: BARD_SONGS.legend, vars: { place: legend.name } });
  if ((g.clans[g.player.clan]?.tier || 0) >= 2) cands.push({ w: 0.8, pool: BARD_SONGS.hero, vars: { player: me.name } });
  cands.push({ w: 1, pool: BARD_SONGS[g.season] || BARD_SONGS.spring, vars: { place: s.name } });
  let roll = rng.next() * cands.reduce((a, c) => a + c.w, 0), pick = cands[cands.length - 1];
  for (const c of cands) { roll -= c.w; if (roll <= 0) { pick = c; break; } }
  const song = rng.pick(pick.pool).map(l => fill(l, pick.vars)).join('<br>');
  if (g.player.gold >= 10) { g.player.gold -= 10; }
  await choice('Ozan', Tt('<p>Ozan sazını akort edip boğuk bir sesle başlıyor:</p><blockquote class="sk-song">{p1}</blockquote>{p2}', { p1: song, p2: pick.note || '' }), [{ label: 'Bir altın da benden (ün +1)', value: 'tip', primary: true, disabled: g.player.gold < 1 }, { label: 'Dinledim', value: 'x' }]).then(v => { if (v === 'tip' && g.player.gold >= 1) { g.player.gold -= 1; addRenown(g, 1); } });
}
// The table a day: a winner the town has had enough of, or a cheat it caught, finds no one to play with until tomorrow.
const DICE_CAP = 250;
function diceDay(g, s) {
  const d = g.player.dice;
  if (d && d.day === g.day && d.at === s.id) return d;
  return (g.player.dice = { day: g.day, at: s.id, net: 0, rolls: 0, banned: false });
}
async function gamble(ctx, s) {
  const g = ctx.g;
  const d = diceDay(g, s);
  if (d.banned) return choice('Zar masası', '<p>Zarcılar seni görünce kesesini koynuna sokuyor. <i>“Senin elin kirli. Bugün buraya oturma.”</i></p>', [{ label: 'Peki', primary: true }]);
  if (d.net >= DICE_CAP) return choice('Zar masası', '<p>Masadakiler seni görünce bakışlarını kaçırıyor. Bugün yeterince kazandın; kimse seninle zar atmak istemiyor.</p>', [{ label: 'Peki', primary: true }]);
  const stakes = [10, 50, 200].filter(x => x <= g.player.gold);
  if (!stakes.length) return choice('Zar masası', '<p><i>“Kesen boşsa masaya oturma, yolcu.”</i></p>', [{ label: 'Peki', primary: true }]);
  const v = await choice('Zar masası', '<p>Kemik zarlar tahta masada takırdıyor. Kural basit: üç zar at, yüksek atan kazanır. Hilekârlığın masanın kaderini değiştirebilir…</p>', [...stakes.map(x => ({ label: Tt('{p1} altınına oyna', { p1: x })+costTime(HOURS.dice), value: x })), { label: 'Kalk', value: 0 }]);
  if (!v) return;
  const me = playerHero(g); const rng = new RNG(hash(g.seed, hashStr(s.id), g.day, d.rolls));
  const roll = () => rng.int(1, 6) + rng.int(1, 6) + rng.int(1, 6);
  let a = roll(), b = roll();
  const rog = me.skills.roguery || 0;
  // a loaded throw: skill makes it likelier, and a sharp-eyed table catches some of them
  let caught = false;
  if (a <= b && rng.int(0, 300) < rog) { if (rng.int(0, 100) < Math.max(4, 30 - rog * 0.2)) caught = true; else a = Math.max(a, b + 1); }
  if (d.rolls++ < 8) giveSkillXp(g, 'roguery', 12);
  if (caught) {
    d.banned = true; g.player.gold -= v; d.net -= v;
    await passage(ctx,'dice');
    return choice('Zar masası', Tt('<p>Zarı avucunda bir an fazla tuttun. Karşındaki bileğini yakalıyor: <i>“Hile!”</i> Masa ayağa kalkıyor; {p1} altın masada kalıyor, sen de kapının önünde.</p><p class="muted">Bugün bu masaya yaklaşamazsın.</p>', { p1: v }), [{ label: 'Lanet olsun', primary: true }]);
  }
  const win = a > b;
  g.player.gold += win ? v : -v; d.net += win ? v : -v;
  const dry = d.net >= DICE_CAP;
  await passage(ctx,'dice');
  await choice('Zar masası', Tt('<p>Sen: <b>{p1}</b> · Rakip: <b>{p2}</b></p><p>{p3}</p>', { p1: a, p2: b, p3: win ? Tt('Masadan {p1} altın topladın. Rakibin bıyığını sıvazlıyor.', { p1: v }) : Tt('{p1} altın gitti. Zarcı dişlerini göstererek sırıtıyor.', { p1: v }) }) + (dry ? Tt('<p class="muted">Masadakiler birer birer kalkıyor. Bugün kimse seninle zar atmak istemiyor.</p>') : ''), dry ? [{ label: 'Kalk', value: 'x', primary: true }] : [{ label: 'Tekrar', value: 'again', primary: true }, { label: 'Yeter', value: 'x' }]).then(r => r === 'again' ? gamble(ctx, s) : null);
}
async function broker(ctx, s) {
  const g = ctx.g, p = playerParty(g);
  const total = p.prisoners.reduce((a, t) => a + ransomValue(t.id) * t.count, 0);
  const nobles = g.player.prisonerHeroes.map(id => g.heroes[id]).filter(Boolean);
  const opts = [];
  if (total) opts.push({ label: Tt('Tüm esir askerleri sat ({p1} altın)', { p1: fmt(total) }), value: 'troops', primary: true });
  for (const h of nobles) opts.push({ label: Tt('{p1} için fidye al ({p2} altın)', { p1: h.name, p2: fmt(ransomFor(g, h)) }), value: 'h:' + h.id });
  opts.push({ label: 'Vazgeç', value: 'x' });
  const v = await choice('Fidye Simsarı', `<p><i>“Esir mi? Ben esir değil, fırsat görürüm. Sağ olsunlar da yeter.”</i></p>`, opts);
  if (v === 'troops') { const r = sellPrisoners(g); toast(Tt('{p1} esir için {p2} altın aldın.', { p1: r.n, p2: fmt(r.total) }), 'good'); }
  else if (typeof v === 'string' && v.startsWith('h:')) { const h = g.heroes[v.slice(2)]; const gold = ransomFor(g, h); g.player.gold += gold; h.prisonerOf = null; g.player.prisonerHeroes = g.player.prisonerHeroes.filter(x => x !== h.id); toast(Tt('{p1} fidye karşılığı serbest bırakıldı: +{p2}', { p1: h.name, p2: fmt(gold) }), 'good'); g.chronicle(Tt('{p1} fidye ödenerek serbest bırakıldı.', { p1: h.name })); }
}
async function noticeBoard(ctx, s) {
  const g = ctx.g;
  const ns = (s.notables || []).filter(n => hasQuest(g, n));
  if (!ns.length) return choice('İlan', '<p>Bugün kimsenin bir işi yok gibi. Haftaya yeniden bak.</p>', [{ label: 'Tamam', primary: true }]);
  const v = await choice('Kimin işi var?', '<p>Kulaktan kulağa yayılan haberlere göre şu kişiler güvenilir birini arıyor:</p>', [...ns.map(n => ({ label: `${n.name} (${NOTABLE_NAME[n.type]})`, value: n.id })), { label: 'Vazgeç', value: 'x' }]);
  const n = ns.find(x => x.id === v); if (n) await offerQuest(ctx, { type: 'notable', notable: n });
}
async function dungeonView(ctx, s) {
  const g = ctx.g;
  const mine = s.owner === g.player.clan;
  const p = playerParty(g);
  const ph = (s.prisonerHeroes || []).map(id => g.heroes[id]).filter(Boolean);
  const count = (s.prisoners || []).reduce((sum, t) => sum + t.count, 0);
  const lines = [];
  if (ph.length) lines.push(Tt('Karanlık hücrelerde soylu esirler var: {p1}', { p1: ph.map(h => h.name).join(', ') }));
  if (count) lines.push(LANG === 'en' ? `Captive soldiers · ${count}` : `Esir askerler · ${count}`);
  if (!lines.length) lines.push(Tt('Hücreler nemli ve boş. Fareler bile gitmiş.'));
  const cells = '<p>' + lines.join('<br>') + '</p>';
  if (mine && p.prisoners.length) {
    const v = await choice('Zindan', Tt('<p>Zindancı anahtarlarını şıngırdatıyor. {p1}</p>', { p1: Tt('Bu senin zindanın.') }) + cells, [{ label: 'Esirleri zindana kapat', value: 'drop', primary: true }, { label: 'Vazgeç', value: 'x' }]);
    if (v === 'drop') { s.prisoners = s.prisoners || []; for (const t of p.prisoners) addTroops({ troops: s.prisoners }, t.id, t.count); p.prisoners = []; toast('Esirler zindana kapatıldı.'); }
    return;
  }
  await choice('Zindan', cells, [{ label: 'Çık', primary: true }]);
}
async function arena(ctx, s) {
  const g = ctx.g;
  if (isTournament(g, s)) {
    if (g.player.lastTournament === s.id + ':' + Math.floor((g.day + (s.tournamentDay || 0)) / 21)) return choice('Münadi', '<p><i>“Bu turnuvada zaten yarıştın, yiğit. Bir dahakine!”</i></p>', [{ label: 'Peki', primary: true }]);
    const m = await import('./tournament.js'); return m.runTournament(ctx, s);
  }
  const me = playerHero(g);
  if (g.player.lastDrill === g.day) return choice('Er Meydanı', '<p>Bugün yeterince ter döktün. Kollar ağırlaştı, acemiler de dağılıyor. Yarın yine gel.</p>', [{ label: 'Peki', primary: true }]);
  if (me.hp < 40) return choice('Er Meydanı', '<p>Yaraların henüz kapanmadı. Usta seni kuma sokmuyor: “Önce iyileş, sonra dövüşürsün.”</p>', [{ label: 'Peki', primary: true }]);
  const v = await choice('Er Meydanı', '<p>Kum serili meydanda birkaç acemi tahta kılıçlarla idman yapıyor. Bir tur dövüşmek ister misin?</p><p class="muted">Günde bir kez.</p>', [{ label: Tt('İdman dövüşü (yetenek kazanırsın)')+costTime(HOURS.drill), value: 'y', primary: true }, { label: 'Hayır', value: 'n' }]);
  if (v !== 'y') return;
  g.player.lastDrill = g.day;
  const wsk = ['oneHanded', 'twoHanded', 'polearm'].sort((a, b) => me.skills[b] - me.skills[a])[0];
  giveSkillXp(g, wsk, 120); giveSkillXp(g, 'athletics', 60); me.hp = Math.max(30, me.hp - 10);
  await passage(ctx,'drill');
  await choice('Er Meydanı', Tt('<p>Ter içinde kaldın, birkaç morluk kazandın. {p1} ve Atletizm yeteneklerin gelişti.</p>', { p1: skillTR(wsk) }), [{ label: 'Tamam', primary: true }]);
}

async function raidVillage(ctx, s) {
  const g = ctx.g, p = playerParty(g);
  declareHostile(ctx, { kind: 'villager', home: s.id, id: 'raid_' + s.id });
  const militia = Math.round(s.militia || s.hearth / 40);
  if (militia > healthyCount(p) * 0.6) {
    const fake = g.makeParty('villager', s.x, s.y, { home: s.id, name: Tt('{p1} köylüleri', { p1: s.name }) });
    for (let i = 0; i < militia; i++) addTroops(fake, i % 4 === 0 ? 'villager' : 'peasant', 1);
    const res = await fight(ctx, fake, 'player', {temporary:true});
    if (g.parties[fake.id]) g.removeParty(fake);
    if (healthyCount(playerParty(g))>0) await passage(ctx,'battle',HOURS.battle,{save:false});
    if (res?.winner !== 'attacker') { ctx.save?.(); return; }
  }
  const raidMul = 1 + Math.max(0, perkEffects(g).raidSpeed || 0);
  const loot = {}; for (const [id, n] of Object.entries(s.store || {})) { const k = Math.min(Math.floor(n), Math.floor(n * Math.min(1, 0.8 * raidMul))); if (k > 0) { loot[id] = k; s.store[id] -= k; g.player.inventory.goods[id] = (g.player.inventory.goods[id] || 0) + k; } }
  const gold = Math.round(s.hearth * 0.6 * raidMul); g.player.gold += gold;
  s.raided = g.day; s.raidedUntil = g.day + 14; s.hearth = Math.max(80, s.hearth - 60); s.loyalty = Math.max(0, (s.loyalty || 50) - 20);
  addTrait(g, 'mercy', -5); await companionsJudge(ctx, 'raid');
  g.chronicle(Tt('{p1}, {p2} köyünü yağmaladı.', { p1: playerHero(g).name, p2: s.name }));
  if (spawnColumn(g, s)) toast(Tt('Yanmış evlerden kalanlar bohçalarını sırtlanıp yola düşüyor.'), 'info');
  const k = g.kingdomOfSettlement(s); if (k) { const r = g.heroes[g.clans[s.owner]?.leader]; if (r) { changeRelation(g, r, -10); remember(g, r, 'raided', s.name); } }
  await passage(ctx,'raid',HOURS.raid,{place:s.name});
  await choice(Tt('{p1} yağmalandı', { p1: s.name }), Tt('<p>Ambarlar boşaltıldı, ahırlar yandı. {p1} altın ve {p2} aldın.</p><p class="muted">Köylülerin lanetleri arkandan geliyor.</p>', { p1: fmt(gold), p2: Object.entries(loot).map(([id, n]) => `${n} ${GOODS[id]?.name}`).join(', ') || Tt('birkaç parça eşya') }), [{ label: 'Devam', primary: true }]);
  ctx.refresh();
}

async function hideout(ctx, s) {
  const g = ctx.g, p = playerParty(g);
  const bt = BANDIT_TYPES.find(b => b.id === s.banditType) || BANDIT_TYPES[0];
  const rng = new RNG(hash(hashStr(s.id), g.day));
  const chief = s.chief && g.chiefs?.[s.chief] && !g.chiefs[s.chief].dead ? g.chiefs[s.chief] : null;
  const home = chief && !chiefParty(g, chief);
  const n = rng.int(bt.size[0] + 6, bt.size[1] + 14) + (home ? Math.round(6 + chief.fame / 8) : 0);
  const who = chief ? (home ? Tt('<p>Burası <b>{p1}</b> yuvası. Reis içeride; başında {p2} altın ödül var.</p>', { p1: chief.name, p2: fmt(bounty(chief)) }) : Tt('<p>Burası <b>{p1}</b> yuvası, ama reis çetesiyle yollarda.</p>', { p1: chief.name })) : '';
  const v = await choice(s.name, Tt('<p>Yarı çökmüş duvarların ardında ateş yanıyor. {p1} burada yuvalanmış; içeride yaklaşık <b>{p2}</b> kişi var gibi. Dar geçitlerden ancak seçme adamlarınla girebilirsin.</p>{p3}', { p1: bt.name, p2: n, p3: who }), [{ label: 'Saldır!', value: 'y', primary: true, disabled: healthyCount(p) < 4 }, { label: 'Geri çekil', value: 'n' }]);
  if (v !== 'y') return;
  const fake = g.makeParty('bandit', s.x, s.y, { home: s.id, name: bt.name, banditType: bt.id });
  for (let i = 0; i < n; i++) addTroops(fake, rng.pick(bt.troops), 1);
  addTroops(fake, bt.boss, home ? 3 : 1); fake.gold = rng.int(300, 900);
  const res = await fight(ctx, fake, 'player', {temporary:true});
  if (g.parties[fake.id]) g.removeParty(fake);
  if (healthyCount(playerParty(g))>0) await passage(ctx,'battle',HOURS.battle,{save:false});
  if (res?.winner === 'attacker') {
    s.cleared = true; s.hidden = false;
    addRenown(g, 8); g.chronicle(Tt('{p1}, {p2} yuvasını dağıttı.', { p1: playerHero(g).name, p2: s.name }));
    for (const v of g.settlementsNear(s.x, s.y, 120, ['village', 'town'])) { v.security = Math.min(100, (v.security || 50) + 15); for (const nn of v.notables || []) changeRelation(g, nn, 3); }
    questsOnHideoutCleared(ctx, s);
    if (home) await chiefDown(ctx, chief, 'lair');
    await talesOnHideout(ctx, s);
    await sagaOnHideout(ctx, s);
    toast(Tt('{p1} temizlendi. Çevre köyler sana minnettar.', { p1: s.name }), 'good');
    ctx.markSettlementsDirty && ctx.markSettlementsDirty();
  }
  ctx.save?.();
}

// Round the cumulative fit headcount so mixed stacks give the advertised half.
function transferHalf(source, target) {
  let fit = 0, moved = 0;
  for (const t of source) {
    fit += t.count - (t.wounded || 0);
    const count = Math.floor(fit / 2) - moved;
    if (!count) continue;
    const xp = Math.round((t.xp || 0) * count / t.count);
    t.count -= count; t.xp = (t.xp || 0) - xp;
    addTroops({ troops: target }, t.id, count, 0, xp);
    moved += count;
  }
  return source.filter(t => t.count > 0);
}

async function manageFief(ctx, s, redraw) {
  const g = ctx.g, p = playerParty(g);
  const garrison = s.garrison.reduce((a, t) => a + t.count, 0);
  const drop = Math.floor(healthyCount(p) / 2);
  const take = Math.floor(s.garrison.reduce((sum, t) => sum + t.count - (t.wounded || 0), 0) / 2);
  const after = troopCount(p) + take, limit = partyLimit(g).total;
  const warning = take && after > limit ? (LANG === 'en'
    ? ' · Over capacity. Speed and morale may drop.'
    : ' · Bölük sınırı aşılacak. Hız ve moral düşebilir.') : '';
  const loyalty = s.loyalty ?? 50;
  const gain = Math.min(10, 100 - loyalty);
  const feastLabel = LANG === 'en'
    ? `Throw a feast for the people (300 gold, loyalty +${Number(gain.toFixed(2))})`
    : `Halka şölen ver (300 altın, sadakat +${Number(gain.toFixed(2)).toLocaleString('tr-TR')})`;
  const v = await choice(Tt('{p1} · Tımar', { p1: s.name }), Tt('<p>Garnizon: {p1} · Sadakat {p2} · Refah {p3}</p>', { p1: garrison, p2: Math.round(loyalty), p3: fmt(s.prosperity) }), [
    { label: Tt('Bölükten garnizona asker bırak (sağlamların yarısı)') + ' · ' + drop, value: 'drop', disabled: !drop },
    { label: Tt('Garnizondan asker al (yarısı)') + ` · +${take} → ${after}/${limit}` + warning, value: 'take', disabled: !take },
    s.kind !== 'village' ? { label: Tt('Surları güçlendir ({p1} altın)', { p1: fmt(2000 * (s.wallLevel || 1)) }), value: 'wall', disabled: (s.wallLevel || 1) >= 3 || g.player.gold < 2000 * (s.wallLevel || 1) } : null,
    { label: feastLabel, value: 'feast', disabled: g.player.gold < 300 },
    { label: 'Kapat', value: 'x' }].filter(Boolean));
  if (v === 'drop') { p.troops = transferHalf(p.troops, s.garrison); toast('Askerler garnizona yerleşti.'); }
  if (v === 'take') { s.garrison = transferHalf(s.garrison, p.troops); toast('Garnizondan asker aldın.'); }
  if (v === 'wall') { g.player.gold -= 2000 * (s.wallLevel || 1); s.wallLevel = (s.wallLevel || 1) + 1; toast('Ustalar surlara yeni taşlar örüyor.', 'good'); }
  if (v === 'feast') { g.player.gold -= 300; s.loyalty = loyalty + gain; addTrait(g, 'generosity', 4); toast('Şölen günlerce konuşuldu.', 'good'); }
  redraw && redraw(); ctx.refresh();
}

// settled life at a village: buy a small holding, see how it does, mend it after a raid, or sell it
async function holdingCard(g, v) {
  const SEASON = { spring: 'ilkbahar', summer: 'yaz', autumn: 'güz', winter: 'kış' };
  const h = holdingAt(g, v);
  if (h) {
    const k = HOLDINGS[h.kind], y = holdingYield(g, h), back = Math.round(k.cost * SELL_BACK * (h.burnt ? 0.4 : 1));
    const state = y.n ? Tt('Bugünlerde günde <b>{p1}</b> altın getiriyor ({p2}).', { p1: fmt(y.n), p2: SEASON[g.season] }) : y.why;
    const v2 = await choice(k.name, Tt('<p>{p1}</p><p>{p2} Aldığından beri getirdiği: {p3} altın.</p><p class="muted">Getiri mevsime ve köyün kalabalığına göre değişir; yağmada yanabilir, düşman diyarındaysa savaş boyunca para gelmez.</p>', { p1: k.desc, p2: state, p3: fmt(Math.round(h.earned || 0)) }), [
      h.burnt ? { label: Tt('Onart ({p1} altın)', { p1: fmt(repairCost(h)) }), value: 'fix', primary: true, disabled: g.player.gold < repairCost(h) } : null,
      { label: Tt('Sat ({p1} altın)', { p1: fmt(back) }), value: 'sell', danger: true },
      { label: 'Kapat', value: 0, primary: !h.burnt },
    ].filter(Boolean), { cls: 'sk-enc' });
    if (v2 === 'fix' && repairHolding(g, h)) toast(Tt('{p1} yeniden ayağa kalktı.', { p1: k.name }), 'good');
    if (v2 === 'sell') { const ok = await choice('Satış', Tt('<p>{p1} köylülerden birine {p2} altına geçecek. Emin misin?</p>', { p1: k.name, p2: fmt(back) }), [{ label: 'Sat', value: 1, danger: true }, { label: 'Vazgeç', value: 0, primary: true }]); if (ok) toast(Tt('{p1} satıldı: {p2} altın.', { p1: k.name, p2: fmt(sellHolding(g, h)) }), 'info'); }
    return;
  }
  const opts = Object.values(HOLDINGS).map(k => { const c = canHold(g, v, k.id); return { label: Tt('{p1} ({p2} altın)', { p1: k.name, p2: fmt(k.cost) }), value: k.id, disabled: !c.ok, tip: c.ok ? Tt('{p1} Ortalama günde {p2} altın; hasat ve mevsimle değişir.', { p1: k.desc, p2: k.daily }) : c.why }; });
  const pick = await choice('Toprak edin', Tt('<p>Köyün ileri gelenleri satılık bir şeyler olduğunu söylüyor. Bey olmadan da toprağa kök salmanın yolu bu: az ama düzenli bir gelir, ortakçılar işi görür, sen yolda olsan da.</p><p class="muted">Mülklerin {p1}/{p2}. Getiri bir atölyeden azdır; köy yağmalanırsa yanabilir, onarılması gerekir.</p>', { p1: holdings(g).length, p2: maxHoldings(g) }), [...opts, { label: 'Vazgeç', value: 0, primary: true }], { cls: 'sk-enc' });
  if (!pick) return;
  const nh = buyHolding(g, v, pick);
  if (nh) toast(Tt('{p1} yakınında artık {p2} var. Gelirini hazine dökümünde görebilirsin.', { p1: v.name, p2: Tt(({ apiary: 'bir sıra arı kovanın', farm: 'küçük bir çiftliğin', mill: 'bir değirmenin' })[pick] || '') || HOLDINGS[pick].name.toLowerCase() }), 'good');
}
