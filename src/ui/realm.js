import { calendarDay, civilDate, historyDay, monthName } from '../sim/calendar.js';
import { present } from '../sim/presence.js';
import { followNotice, noticeAction, showOnMap } from './navigation.js';
import { earlierFamily } from './household.js';
// Sancak — realm panels: the player's clan (members, fiefs, treasury ledger, arms), the kingdom
// council (or, for the unsworn, the political map of every known realm) and the chronicle.
// Like encyclopedia.js, ui.js is loaded lazily so this module imports cleanly under Node.
// Each open* returns the panel api — or a Promise of it the very first time ui.js loads.
import { t as Tt } from '../i18n/index.js';
import { locale, tx as TXr, cultTx as CXr, sentTx as SXr, LANG as LANGr } from '../i18n/index.js';
import {
  ensureUI, ensureCodexCss, codexLink, linkify, heroPortrait, shieldIcon, bannerArt, ornamentRule, kindIcon, relChip,
  fmtDate, dateParts, SEASON_NAMES, kingdomPower, clanStrength, heroAge, heroTitle, blazon, openEncyclopedia, KIND_NAMES, realmNoun,
  travelBtn, mapBtn, searchKey,
} from './encyclopedia.js';
import { taxIncome, BUILDINGS as FIEF_B } from '../sim/fief.js';
import * as CN from '../sim/council.js';
const { LAWS, lawsOf } = CN;
import { revoltOptions, intervene } from '../sim/unrest.js';
import { SCHOOLS, canStudy, teach, eligibleMatch, suitors, arrange, designate } from '../sim/dynasty.js';
import { heirsOf, TIER_RENOWN, incomeBreakdown, wageBreakdown, partyLimit } from '../sim/player.js';
import { SKILL_INDEX } from '../data/skills.js';
import { lineageTree } from './lineage.js';
import { TROOPS } from '../data/troops.js';
import { CULTURES } from '../data/cultures.js';
import { troopCount } from '../sim/game.js';
import { renderShield, renderPennant } from '../gfx/heraldry.js';
import { playerRulesKingdom, foundRequirements, canFound, suggestKingdomName, foundKingdom, neighbours, warCheck, playerDeclareWar, peaceTerms, playerMakePeace, defectionOffer, WAR_INFLUENCE, PEACE_INFLUENCE } from '../sim/sovereign.js';

let UI = null;
const E = (...a) => UI.el(...a);
const fmt = n => (isFinite(n) ? Math.round(n) : 0).toLocaleString(locale());
const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const vals = o => Object.values(o || {});
const dpr = () => Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
const withUI = fn => ensureUI(m => { UI = m; ensureCodexCss(); return fn(); });

function sec(title, ...kids) { return E('section.rl-sec', {}, E('h3.sk-section', {}, title), ...kids); }
function empty(text) { return E('p.rl-empty', {}, text); }
function stars(n, max = 6) { return E('span.cx-stars', {}, '◆'.repeat(clamp(n | 0, 0, max)), E('i', {}, '◇'.repeat(Math.max(0, max - (n | 0))))); }
function stat(label, value, cls = '', tip = null) { return E('div.rl-stat' + (cls ? '.' + cls : ''), { tip }, E('b', {}, value), E('span', {}, label)); }
const link = (ctx, ref, text) => codexLink(ctx, ref, text);
function noPlayerPanel(title, text) {
  const p = UI.panel(title, { cls: 'rl' });
  p.body.append(E('div.rl-none', {}, ornamentRule(), E('p', {}, text)));
  return p;
}

// ================================================================================================
// CLAN
const TIER_UNLOCKS = [
  '',
  'Adın meyhanelerde anılmaya başlar; beyler seni huzurlarına kabul eder.',
  'Soylular seninle aynı masaya oturur; hükümdarlar vasallığını tartmaya başlar.',
  'Ozanlar senin için türkü yakar; köklü hanedanlar çocuklarını sana layık görür.',
  'Adın sınırların ötesine ulaşır; düşmanların seni anarken sesini alçaltır.',
  'Taht kavgalarında sözün ağırlık taşır; bir tacı taşıyabilecek kadar köklüsün.',
  'Efsaneler arasındasın: torunların bu adı yüz yıl boyunca gururla taşıyacak.',
];
const currency = () => LANGr === 'en' ? ' gold' : ' altın';
const ROLE_NAMES = { quartermaster: 'Levazımcı', scout: 'İzci', surgeon: 'Cerrah', engineer: 'Mühendis' };

export function fiefIncome(s, g = globalThis.window?.__sancak?.g) {
  if (!s) return 0;
  if ((s.kind === 'town' || s.kind === 'castle') && g) return taxIncome(g, s).total;
  if (s.kind === 'town') return s.prosperity * 0.04 * (0.5 + (s.loyalty || 0) / 100);
  if (s.kind === 'castle') return 40;
  if (s.kind === 'village') return (s.hearth || 0) * 0.05;
  return 0;
}
export function fiefUpkeep(s) {
  let v = 0; for (const t of s?.garrison || []) v += t.count * (TROOPS[t.id]?.wage || 1) * 0.5; return v;
}

export function openClan(ctx) { return withUI(() => clanNow(ctx)); }
function clanNow(ctx, initial = 0) {
  const g = ctx.g;
  if (!g.player || !g.clans[g.player.clan]) return noPlayerPanel('Hanedan', 'Henüz bir hanedanın yok. Adını tarihe yazdırmak için önce bir yol seç.');
  const c = g.clans[g.player.clan];
  const h = g.heroes[g.player.heroId];
  const k = g.kingdoms[c.kingdom];
  const p = UI.panel(c.name, { wide: true, cls: 'rl rl-clan', sub: `${c.tier || 0}. katman hanedan · ${g.dateText ? g.dateText() : ''}` });
  const tier = c.tier || 0, next = TIER_RENOWN[tier + 1], prev = TIER_RENOWN[tier] || 0;
  let lim = null; try { lim = partyLimit(g, ctx.sim); } catch (e) { lim = null; }
  const members = (c.members || []).map(id => g.heroes[id]).filter(Boolean);
  const fiefs = (c.fiefs || []).map(id => g.settlements[id]).filter(Boolean);
  const top = E('div.rl-top', {},
    E('div.rl-top__art', {}, bannerArt(c.banner, 92, 144)),
    E('div.rl-top__mid', {},
      E('div.rl-tier', {}, stars(tier), E('b', {}, `${tier}. katman`), k ? E('span.muted', {}, ' · ', link(ctx, { type: 'kingdom', id: k.id }), g.player.mercenaryOf ? ' paralı askeri' : ' vasalı') : E('span.muted', {}, ' · bağımsız')),
      E('div.rl-renown', { tip: next ? Tt('Ün: <b>{p1}</b> · {p2}. katman için <b>{p3}</b>', { p1: fmt(c.renown), p2: tier + 1, p3: fmt(next) }) : Tt('Ün: <b>{p1}</b>', { p1: fmt(c.renown) }) }, UI.bar((c.renown || 0) - prev, next ? next - prev : 1), E('div.rl-renown__l', {}, E('span', {}, Tt('Ün {p1}', { p1: fmt(c.renown) })), E('span', {}, next ? Tt('{p1} ün sonra {p2}. katman', { p1: fmt(next - c.renown), p2: tier + 1 }) : 'En yüksek katmana ulaştın'))),
      next ? E('div.rl-unlock', {}, E('span.rl-unlock__k', {}, `${tier + 1}. katmanda`), E('span', {}, E('b', {}, 'Bölük sınırı +15 asker'), ' · ', TIER_UNLOCKS[tier + 1] || '')) : E('div.rl-unlock', {}, E('span', {}, TIER_UNLOCKS[6])),
      !k ? E('div.rl-found', {}, E('button.sk-btn' + (canFound(g) ? '.primary' : ''), { onclick: () => openFoundKingdom(ctx, p) }, '♛ Kendi tacını ilan et'), E('span.muted', {}, canFound(g) ? ' Bütün şartlar hazır.' : (' ' + Tt('{p1}/4 şart hazır.', { p1: foundRequirements(g).filter(r => r.ok).length })))) : null),
    E('div.rl-top__stats', {},
      stat('Hazine', fmt(g.player.gold) + currency(), 'gold'),
      stat('Nüfuz', fmt(c.influence || 0)),
      stat('Üye', fmt(members.filter(x => x.alive).length)),
      stat('Topraklar', fmt(fiefs.length)),
      lim ? stat('Bölük sınırı', fmt(lim.total), '', UI.breakdown('Bölük sınırı', lim.rows, lim.total)) : null));
  const t = UI.tabs([
    { label: 'Üyeler', render: () => clanMembers(ctx, c, members) },
    { label: `Topraklar (${fiefs.length})`, render: () => clanFiefs(ctx, c, fiefs) },
    { label: 'Hazine', render: () => clanFinance(ctx, c) },
    { label: 'Hane ve veraset', render: () => household(ctx, c, p) },
    { label: 'Soyağacı', render: () => E('div.rl-pane', {}, lineageTree(ctx, c, UI)) },
    { label: 'Ayaklanmalar', render: () => unrest(ctx) },
    { label: 'Hanedan arması', render: () => clanArms(ctx, c, h) },
  ], initial);
  p.body.append(top, t.el);
  return p;
}

function household(ctx, c, panel) {
  const { g } = ctx, root = E('div.rl-pane');
  const heirList = heirsOf(g);
  const redraw = () => {
    ctx.refresh?.();
    panel.close();
    clanNow(ctx, 3);
  };
  const skill = s => TXr(SKILL_INDEX[s].name);
  const course = x => TXr(x.name) + ' · ' + x.skills.map(skill).join(' / ');
  async function train(h) {
    const id = await UI.choice(h.name, 'Bir yıllık tahsil 120 altın. Her mevsim iki hüner de üçer puan artar. Ustanın öğreteceği 90 puanla sınırlı.',
      [...Object.entries(SCHOOLS).map(([value, x]) => ({ label: course(x), value, disabled: g.player.gold < 120, tip: '120 altın gerekir.' })),
       { label: 'Vazgeç', value: null }], { portrait: heroPortrait(g, h) });
    if (id && teach(g, h, id)) redraw();
  }
  async function propose(h) {
    const list = suitors(g, h);
    const target = await UI.choice(h.name, list.length ? 'İki hane de razı. Nikâhtan sonra eş senin hanene katılır.' : 'Şimdilik uygun bir kısmet yok. Hanedanın itibarı ve dostları arttıkça yeniden sor.',
      [...list.map(({ h: b, terms: t }) => ({ label: Tt('{name} ({age}) · {clan} · Başlık {fee} / Çeyiz {dowry}', { name: b.name, age: Math.floor(g.age(b)), clan: t.c.name, fee: t.fee, dowry: t.dowry }),
        value: b, disabled: g.player.gold < t.fee, tip: 'Önce başlığın tamamı gerekir.' })), { label: 'Vazgeç', value: null }]);
    if (!target) return;
    const { terms } = list.find(x => x.h === target);
    const ok = await UI.choice(target.name, E('p', {}, Tt('{a} ile {b} evlensin mi? Kesenden çeyizle birlikte net {net} altın eksilecek.', { a: h.name, b: target.name, net: terms.fee - terms.dowry }) + earlierFamily(target)),
      [{ label: 'Nikâh kıyılsın', value: true, primary: true }, { label: 'Vazgeç', value: false }], { portrait: heroPortrait(g, target, 120) });
    if (ok && arrange(g, h, target)) redraw();
  }
  root.append(E('p.rl-note', {}, 'On altı yaşını dolduran hür aile üyeleri sancağı devralabilir. Veliaht ilk sıraya geçer. Son söz yine senindir.'));
  const members = [g.heroes[g.player.heroId], ...heirList.map(x => x.h)];
  for (const id of c.members) {
    const h = g.heroes[id];
    if (h?.alive && !members.includes(h) && !h.companionOf) members.push(h);
  }
  for (const h of members) {
    const heir = heirList.find(x => x.h === h), ed = h.education;
    const status = h.isPlayer ? 'Hanedan reisi' : h.prisonerOf ? 'Esir düştü' : h.id === g.player.successor ? 'Veliaht' : heir?.word || 'Hanedanından';
    root.append(E('div.rl-kin', {}, heroPortrait(g, h, 64),
      E('div', {}, E('b', {}, h.name + ' · ' + Math.floor(g.age(h))), E('div.gold', {}, status),
        h.pregnancyStage && h.pregnantUntil > g.day ? E('small', {}, (LANGr === 'en' ? 'Expected in ' : 'Doğuma ') + (h.pregnantUntil - g.day) + (LANGr === 'en' ? ' days' : ' gün')) : null,
        ed ? E('small', {}, course(SCHOOLS[ed.school]) + ' · ' + Tt('{n} mevsim kaldı', { n: ed.left })) : null),
      E('div.rl-kin__actions', {},
        heir && h.id !== g.player.successor ? E('button.sk-btn.small', { onclick: () => { if (designate(g, h)) redraw(); } }, 'Veliaht ilan et') : null,
        canStudy(g, h) ? E('button.sk-btn.small', { onclick: () => train(h) }, 'Usta tut') : null,
        eligibleMatch(g, h) ? E('button.sk-btn.small', { onclick: () => propose(h) }, 'Görücü gönder') : null)));
  }
  return root;
}

function unrest(ctx) {
  const { g } = ctx, root = E('div.rl-pane');
  function draw() {
    UI.clear(root);
    root.append(E('p.rl-note', {}, 'Yakında sadakati 50’nin altındaki yabancı şehir ve kalelerde bir haneyi destekleyebilirsin. İsyancılar kendi beylerini seçer. Senin toprağında sadakat 16’nın altına düşerse beş günün var. Sadakati 35’e çıkar ya da müdahale et.'));
    const pp = g.parties[g.player.partyId];
    const rows = vals(g.settlements).filter(s => ['town','castle'].includes(s.kind) &&
      (s.revolt || s.owner === g.player.clan || (pp && Math.hypot(s.x - pp.x, s.y - pp.y) <= 120)));
    if (!rows.length) root.append(empty('Çevrede şehir ya da kale yok.'));
    for (const s of rows.sort((a,b) => Number(!!b.revolt) - Number(!!a.revolt) || a.loyalty - b.loyalty)) {
      const r = s.revolt;
      root.append(E('div.rl-kin', {}, E('div', {}, E('b', {}, s.name), E('span.muted', {}, ' · ' + TXr('Sadakat') + ' ' + Math.floor(s.loyalty ?? 50)),
        r ? E('div.neg', {}, Tt('{name} · {days} gün', { name: g.clans[r.claimant]?.name, days: Math.max(0, r.until - g.day) })) : null),
        E('div.rl-kin__actions', {}, ...revoltOptions(g, s).map(opt => E('button.sk-btn.small', {
          tip: opt.effect, disabled: g.player.gold < opt.price ? true : null,
          onclick: async () => {
            const ok = await UI.choice(s.name, E('p', {}, TXr(opt.effect)), [
              { label: TXr(opt.name) + ' · ' + opt.price, value: true }, { label: 'Vazgeç', value: false }]);
            if (ok && intervene(g, s, opt.id)) { ctx.refresh?.(); draw(); }
          }
        }, TXr(opt.name) + ' · ' + opt.price)), mapBtn(ctx, s.x, s.y))));
    }
  }
  draw();
  return root;
}

function memberCard(ctx, h) {
  const g = ctx.g;
  const inParty = g.player && h.party && h.party === g.player.partyId;
  const roles = Object.entries(g.player.roles || {}).filter(([, id]) => id === h.id).map(([r]) => ROLE_NAMES[r] || r);
  const sk = Object.entries(h.skills || {}).sort((a, b) => b[1] - a[1]).slice(0, 2);
  let status;
  if (!h.alive) status = E('span.neg', {}, `† ${fmtDate(calendarDay(g,h.deathDay), true)} · ${h.deathCause || ''}`);
  else if (h.prisonerOf) status = E('span.neg', {}, 'Esir düştü');
  else if (h.isPlayer) status = E('span.gold', {}, 'Sen');
  else if (inParty) status = E('span.pos', {}, 'Bölükte');
  else if (h.party && g.parties[h.party]) status = E('span', {}, Tt('Kendi birliğinde · {p1} asker', { p1: fmt(troopCount(g.parties[h.party])) }));
  else status = E('span.muted', {}, heroAge(g, h) < 16 ? 'Konakta büyüyor' : 'Konakta');
  const open = () => { if (h.alive && ctx.openCharacter) ctx.openCharacter(h.id); else openEncyclopedia(ctx, { type: 'hero', id: h.id }); };
  return E('div.rl-mem' + (h.alive ? '' : '.dead') + (h.isPlayer ? '.me' : ''), { onclick: open, tip: h.alive && ctx.openCharacter ? 'Karakter sayfasını aç' : null },
    heroPortrait(g, h, 84),
    E('div.rl-mem__b', {},
      E('button.rl-mem__n', { onclick: e => { e.stopPropagation(); open(); } }, h.name),
      E('div.rl-mem__t', {}, [heroTitle(g, h), h.alive ? Tt('{p1} yaşında', { p1: Math.floor(heroAge(g, h)) }) : null].filter(Boolean).join(' · ')),
      E('div.rl-mem__s', {}, status),
      h.alive ? E('div.rl-mem__hp', { tip: Tt('Sağlık {p1}/100', { p1: Math.round(h.hp ?? 100) }) }, UI.bar(h.hp ?? 100, 100, (h.hp ?? 100) < 40 ? 'red' : 'green')) : null,
      sk.length ? E('div.rl-mem__sk', {}, sk.map(([id, v]) => E('span.sk-chip', {}, `${SKILL_INDEX[id]?.name || id} ${v}`))) : null,
      roles.length ? E('div.rl-mem__sk', {}, roles.map(r => E('span.sk-chip.green', {}, r))) : null,
      !h.isPlayer && h.alive ? relChip(h.relation) : null,
      familyAction(ctx, h)),
    E('button.rl-mem__cx', { title: 'Kodekste aç', onclick: e => { e.stopPropagation(); openEncyclopedia(ctx, { type: 'hero', id: h.id }); } }, kindIcon('culture')));
}
// kin at home can ride with you; kin in the party can be sent home
function familyAction(ctx, h) {
  const g = ctx.g;
  if (!h.alive || h.isPlayer || h.companionOf || !present(g, h)) return null;
  if (heroAge(g, h) < 16) return null;
  const inParty = (g.player.companions || []).includes(h.id);
  const go = e => {
    e.stopPropagation();
    if (!present(g, h) || inParty !== g.player.companions.includes(h.id)) return;
    if (inParty) { g.player.companions = g.player.companions.filter(x => x !== h.id); h.party = null; for (const r of Object.keys(g.player.roles || {})) if (g.player.roles[r] === h.id) g.player.roles[r] = null; UI.toast(Tt('{p1} konağa döndü.', { p1: h.name })); }
    else { g.player.companions.push(h.id); h.party = g.player.partyId; h.isLord = true; UI.toast(Tt('{p1} bölüğüne katıldı.', { p1: h.name }), 'good'); }
    ctx.refresh?.(); ctx.checkpoint?.();
    const p = e.target.closest('.sk-panel'); const reopen = () => { p?.querySelector('button.sk-x')?.click(); openClan(ctx); };
    reopen();
  };
  return E('button.sk-btn.small', { onclick: go, tip: inParty ? 'Konağa gönder: bölükten ayrılır, evde bekler.' : 'Bölüğe al: seninle yola çıkar, görev verebilirsin.' }, inParty ? 'Konağa gönder' : 'Bölüğe al');
}
function clanMembers(ctx, c, members) {
  const alive = members.filter(h => h.alive), dead = members.filter(h => !h.alive);
  const fam = alive.filter(h => !h.companionOf).sort((a, b) => (b.isPlayer ? 1 : 0) - (a.isPlayer ? 1 : 0) || heroAge(ctx.g, b) - heroAge(ctx.g, a));
  const comp = alive.filter(h => h.companionOf);
  return E('div.rl-pane', {},
    sec(`Aile (${fam.length})`, fam.length ? E('div.rl-memgrid', {}, fam.map(h => memberCard(ctx, h))) : empty('Ailende senden başka kimse yok. Bir evlilik, bir hanedanın ilk taşıdır.')),
    sec(Tt('Yoldaşlar ({p1})', { p1: comp.length }), comp.length ? E('div.rl-memgrid', {}, comp.map(h => memberCard(ctx, h))) : empty('Henüz yoldaşın yok. Şehir hanlarında efendi arayan gezginlere kulak ver.')),
    dead.length ? sec(Tt('Kayıplar ({p1})', { p1: dead.length }), E('div.rl-memgrid.small', {}, dead.map(h => memberCard(ctx, h)))) : null);
}

function clanFiefs(ctx, c, fiefs) {
  const g = ctx.g;
  if (!fiefs.length) return E('div.rl-pane', {}, E('div.rl-none', {}, ornamentRule(), E('p', {}, 'Henüz bir toprağın yok.'), E('p.muted', {}, 'Bir kaleyi ya da şehri fethet, ya da bir hükümdara hizmet ederek tımar kazan. Her toprak vergi getirir ama garnizonunun ekmeğini de ister.')));
  const order = { town: 0, castle: 1, village: 2 };
  const rows = fiefs.slice().sort((a, b) => (order[a.kind] ?? 3) - (order[b.kind] ?? 3) || fiefIncome(b) - fiefIncome(a));
  let tin = 0, tup = 0;
  const tr = rows.map(s => {
    const inc = fiefIncome(s), up = fiefUpkeep(s); tin += inc; tup += up;
    const gar = (s.garrison || []).reduce((a, t) => a + t.count, 0);
    return E('tr', {},
      E('td', {}, E('span.rl-fief', {}, kindIcon(s.kind), link(ctx, { type: 'settlement', id: s.id })), s.siege ? E('span.sk-chip.red', {}, 'kuşatmada') : null, s.raidedUntil > g.day ? E('span.sk-chip.red', {}, 'yağmalı') : null),
      E('td', {}, KIND_NAMES[s.kind] || ''),
      E('td.r', {}, s.kind === 'village' ? `${fmt(s.hearth)} hane` : fmt(s.prosperity)),
      E('td', {}, E('div.rl-mini', { tip: `Sadakat ${Math.round(s.loyalty)}` }, UI.bar(s.loyalty, 100, s.loyalty < 35 ? 'red' : ''))),
      E('td', {}, E('div.rl-mini', { tip: Tt('Güvenlik {p1}', { p1: Math.round(s.security) }) }, UI.bar(s.security, 100, s.security < 35 ? 'red' : ''))),
      E('td.r', {}, s.kind === 'village' ? '—' : fmt(gar)),
      E('td.r.pos', {}, sgn(inc)),
      E('td.r.neg', {}, up ? sgn(-up) : '—'),
      E('td.r', {}, s.kind !== 'village' ? E('button.sk-btn.small', { onclick: async () => { const m = await import('./fief.js'); m.openFief(ctx, s); }, tip: s.build?.queue?.length ? Tt('İnşaatta: {p1}', { p1: (s.build.queue.map(id => FIEF_B[id]?.name)).join(', ') }) : 'Binalar, garnizon, vali, vergi' }, '♜ Divan') : null, ' ', mapBtn(ctx, s.x, s.y, 'Göster'), ' ', travelBtn(ctx, s)));
  });
  return E('div.rl-pane', {},
    E('div.rl-stats', {}, stat('Günlük vergi', sgn(tin) + currency(), 'pos'), stat('Garnizon gideri', sgn(-tup) + currency(), 'neg'), stat('Net', sgn(tin - tup) + currency(), tin - tup >= 0 ? 'pos' : 'neg'), stat('Toprak', fmt(fiefs.length))),
    E('table.sk-table.rl-table', {}, E('thead', {}, E('tr', {}, ['Toprak', 'Tür', 'Refah', 'Sadakat', 'Güvenlik', 'Garnizon', 'Gelir/gün', 'Gider/gün', ''].map((x, i) => E('th' + (i >= 5 && i < 8 ? '.r' : ''), {}, x)))), E('tbody', {}, tr),
      E('tfoot', {}, E('tr.rl-tot', {}, E('td', { colspan: '6' }, 'Toplam'), E('td.r.pos', {}, sgn(tin)), E('td.r.neg', {}, sgn(-tup)), E('td')))),
    E('p.rl-note', {}, 'Tahminler bugünkü refaha ve sadakate göredir; sadakat düştükçe şehirlerin vergisi azalır.'));
}

// ----- treasury ---------------------------------------------------------------------------------
function clanFinance(ctx, c) {
  const g = ctx.g;
  let inc = [], wag = [];
  try { inc = incomeBreakdown(g, ctx.sim); } catch (e) { inc = []; }
  try { wag = wageBreakdown(g); } catch (e) { wag = []; }
  const tIn = inc.reduce((a, r) => a + r[1], 0), tOut = wag.reduce((a, r) => a + r[1], 0); // tOut <= 0
  const net = tIn + tOut;
  const ledger = (g.player.ledger || []).slice(-30);
  // Thirty old ledger entries can straddle several months after migration.
  const gaps = ledger.length > 1 && historyDay(g,ledger.at(-1).day) - historyDay(g,ledger[0].day) !== ledger.length - 1;
  const entries = LANGr === 'en' ? 'Last ' + ledger.length + ' entries' : 'Son ' + ledger.length + ' kayıt';
  const sumIn = ledger.reduce((a, l) => a + (l.income || 0), 0), sumOut = ledger.reduce((a, l) => a + (l.wages || 0), 0);
  const days = net < 0 ? Math.floor(g.player.gold / -net) : null;
  const table = (title, rows, cls) => E('div.rl-ledger', {}, E('h4', {}, title),
    rows.length ? E('table.rl-bd', {}, E('tbody', {}, rows.map(([l, v]) => E('tr', {}, E('td', {}, l), E('td.r.' + (v < 0 ? 'neg' : 'pos'), {}, sgn(v)))))) : empty(cls === 'pos' ? 'Düzenli bir gelirin yok.' : 'Gider yok.'),
    E('div.rl-bd__tot', {}, E('span', {}, 'Toplam'), E('b.' + cls, {}, sgn(rows.reduce((a, r) => a + r[1], 0)) + currency())));
  const chart = ledgerChart(ledger,g);
  return E('div.rl-pane', {},
    E('div.rl-stats', {},
      stat('Hazine', fmt(g.player.gold) + currency(), 'gold'),
      stat('Günlük gelir', sgn(tIn) + currency(), 'pos'),
      stat('Günlük gider', sgn(tOut) + currency(), 'neg'),
      stat('Net', sgn(net) + currency(), net >= 0 ? 'pos' : 'neg'),
      days != null ? stat('Hazine yeter', Tt('{p1} gün', { p1: fmt(days) }), days < 10 ? 'neg' : '', 'Bugünkü gelir ve giderle, hazinen boşalana kadar geçecek gün') : stat(gaps ? entries : Tt('Son {p1} gün', { p1: ledger.length || 0 }), sgn(sumIn - sumOut) + currency(), sumIn - sumOut >= 0 ? 'pos' : 'neg')),
    sec(gaps ? (LANGr === 'en' ? 'Ledger · ' : 'Defter · ') + entries : 'Son 30 Günün Defteri', chart),
    E('div.sk-grid2', {}, table('Gelirler', inc, 'pos'), table('Giderler', wag, 'neg')),
    g.player.workshopIncome ? E('p.rl-note', {}, (LANGr === 'en' ? 'Workshop income to date · ' : 'Bugüne dek atölye geliri · ') + sgn(g.player.workshopIncome) + currency()) : null);
}

/** Canvas chart of the treasury ledger [{day,wages,income,gold}]: income bars up, wages down, gold line. */
export function ledgerChart(ledger,g={}) {
  const wrap = E('div.rl-chart');
  if (!ledger.length) { wrap.append(empty('Defter henüz boş; ilk günün sonunda kâtibin ilk satırı düşecek.')); return wrap; }
  const W = 860, H = 250, M = { l: 50, r: 62, t: 18, b: 30 };
  const cv = E('canvas.rl-chart__c', { width: Math.round(W * dpr()), height: Math.round(H * dpr()) });
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const read = E('div.rl-chart__read');
  const legend = E('div.rl-chart__leg', {}, E('span.inc', {}, 'Bütün gelirler'), E('span.out', {}, 'Ücretler ve harcamalar'), E('span.gold', {}, 'Hazine'));
  wrap.append(cv, read, legend);
  const n = ledger.length;
  // Some entries in a converted campaign can precede the calendar cutover.
  // Project each date once; a mouse hover redraws this chart frequently.
  const dates = ledger.map(l => {
    const day = historyDay(g, l.day);
    const { dom, month, year } = dateParts(day);
    const name = monthName(month, LANGr === 'en');
    return { month, year, name, full: fmtDate(day), mark: dom + ' ' + name.slice(0, 3) };
  });
  const nice = v => { if (v <= 0) return 10; const p = Math.pow(10, Math.floor(Math.log10(v))); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
  const maxIn = nice(Math.max(1, ...ledger.map(l => l.income || 0)));
  const maxOut = nice(Math.max(1, ...ledger.map(l => l.wages || 0)));
  const gs = ledger.map(l => l.gold || 0);
  let gMin = Math.min(...gs), gMax = Math.max(...gs); if (gMax - gMin < 10) { gMax += 10; gMin = Math.max(0, gMin - 10); }
  const gPad = (gMax - gMin) * 0.12; gMin = Math.max(0, gMin - gPad); gMax += gPad;
  const pw = W - M.l - M.r, ph = H - M.t - M.b;
  const y0 = M.t + ph * (maxIn / (maxIn + maxOut));
  const slot = pw / Math.max(n, 1);
  const xOf = i => M.l + slot * (i + 0.5);
  const yFlow = v => v >= 0 ? y0 - (v / maxIn) * (y0 - M.t) : y0 + (-v / maxOut) * (M.t + ph - y0);
  const yGold = v => M.t + ph - ((v - gMin) / (gMax - gMin || 1)) * ph;
  let hover = -1;
  const draw = () => {
    let c2; try { c2 = cv.getContext('2d'); } catch (e) { return; } if (!c2) return;
    c2.setTransform(dpr(), 0, 0, dpr(), 0, 0);
    c2.clearRect(0, 0, W, H);
    c2.font = '11px "Sancak Text", "EB Garamond", Georgia, serif';
    // grid
    c2.strokeStyle = 'rgba(184,144,62,.12)'; c2.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const y = M.t + ph * i / 4; c2.beginPath(); c2.moveTo(M.l, Math.round(y) + .5); c2.lineTo(M.l + pw, Math.round(y) + .5); c2.stroke(); }
    for (let i = 1; i < n; i++) {
      const d = dates[i];
      if (d.month === dates[i - 1].month && d.year === dates[i - 1].year) continue;
      const x = M.l + slot * i, right = x + 100 > W - M.r;
      c2.strokeStyle = 'rgba(224,189,106,.28)'; c2.setLineDash([3, 4]);
      c2.beginPath(); c2.moveTo(x, M.t); c2.lineTo(x, M.t + ph); c2.stroke(); c2.setLineDash([]);
      c2.fillStyle = 'rgba(224,189,106,.85)'; c2.textAlign = right ? 'right' : 'left';
      c2.fillText(d.name + ' ' + d.year, x + (right ? -4 : 4), M.t - 5);
    }
    if (hover >= 0) { c2.fillStyle = 'rgba(224,189,106,.09)'; c2.fillRect(M.l + slot * hover, M.t, slot, ph); }
    // bars
    const bw = Math.max(2, slot * 0.56);
    for (let i = 0; i < n; i++) {
      const l = ledger[i], x = xOf(i) - bw / 2;
      if (l.income > 0) { const y = yFlow(l.income); c2.fillStyle = i === hover ? '#8fc2a4' : '#5f9a86'; c2.fillRect(x, y, bw, y0 - y); }
      if (l.wages > 0) { const y = yFlow(-l.wages); c2.fillStyle = i === hover ? '#d06a52' : '#a33a2a'; c2.fillRect(x, y0, bw, y - y0); }
    }
    c2.strokeStyle = 'rgba(233,223,198,.55)'; c2.lineWidth = 1; c2.beginPath(); c2.moveTo(M.l, Math.round(y0) + .5); c2.lineTo(M.l + pw, Math.round(y0) + .5); c2.stroke();
    // gold area + line
    c2.beginPath(); for (let i = 0; i < n; i++) { const x = xOf(i), y = yGold(gs[i]); if (i) c2.lineTo(x, y); else c2.moveTo(x, y); }
    const lastX = xOf(n - 1), firstX = xOf(0);
    c2.save(); c2.lineTo(lastX, M.t + ph); c2.lineTo(firstX, M.t + ph); c2.closePath();
    const gr = c2.createLinearGradient(0, M.t, 0, M.t + ph); gr.addColorStop(0, 'rgba(224,189,106,.16)'); gr.addColorStop(1, 'rgba(224,189,106,0)'); c2.fillStyle = gr; c2.fill(); c2.restore();
    c2.beginPath(); for (let i = 0; i < n; i++) { const x = xOf(i), y = yGold(gs[i]); if (i) c2.lineTo(x, y); else c2.moveTo(x, y); }
    c2.strokeStyle = '#e0bd6a'; c2.lineWidth = 2; c2.lineJoin = 'round'; c2.stroke();
    for (let i = 0; i < n; i++) { if (n > 18 && i !== hover && i !== n - 1) continue; c2.beginPath(); c2.arc(xOf(i), yGold(gs[i]), i === hover ? 4 : 2.6, 0, Math.PI * 2); c2.fillStyle = '#15130f'; c2.fill(); c2.strokeStyle = '#e0bd6a'; c2.lineWidth = 1.5; c2.stroke(); }
    // axes labels
    c2.fillStyle = 'rgba(168,154,122,.95)'; c2.textAlign = 'right';
    c2.fillText('+' + fmt(maxIn), M.l - 6, M.t + 8); c2.fillText('0', M.l - 6, y0 + 4); c2.fillText('−' + fmt(maxOut), M.l - 6, M.t + ph);
    c2.textAlign = 'left'; c2.fillStyle = 'rgba(224,189,106,.9)';
    c2.fillText(fmt(gMax), M.l + pw + 6, M.t + 8); c2.fillText(fmt((gMax + gMin) / 2), M.l + pw + 6, M.t + ph / 2 + 4); c2.fillText(fmt(gMin), M.l + pw + 6, M.t + ph);
    c2.textAlign = 'center'; c2.fillStyle = 'rgba(168,154,122,.9)';
    c2.font = '14px "EB Garamond", Georgia, serif';
    const count = Math.min(n, 10);
    for (let tick = 0; tick < count; tick++) {
      const i = Math.round(tick * (n - 1) / Math.max(1, count - 1));
      c2.fillText(dates[i].mark, xOf(i), H - 10);
    }
  };
  const setRead = i => {
    UI.clear(read);
    const index = i >= 0 ? i : n - 1;
    const l = ledger[index]; if (!l) return;
    const net = (l.income || 0) - (l.wages || 0);
    const o = l.other || 0;
    read.append(E('b', {}, dates[index].full), E('span.pos', {}, (LANGr === 'en' ? 'Income ' : 'Gelir ') + sgn(l.income || 0)), E('span.neg', {}, (LANGr === 'en' ? 'Expenses ' : 'Gider ') + sgn(-(l.wages || 0))), E('span.' + (net >= 0 ? 'pos' : 'neg'), {}, `Net ${sgn(net)}`), E('span.gold', {}, TXr('Hazine') + ' ' + fmt(l.gold) + currency()),
      o ? E('span.muted', {}, o > 0 ? Tt('içinde ticaret, ganimet ve kazançlar {p1}', { p1: sgn(o) }) : Tt('içinde alışveriş ve harcamalar {p1}', { p1: sgn(o) })) : '');
  };
  // Keep a chosen day on touch and keyboard. A mouse hover only previews it.
  const day = E('input.rl-chart__day', { type:'range', min:0, max:n-1, value:n-1,
    'aria-label': LANGr === 'en' ? 'Treasury day' : 'Hazine defterinde gün' });
  if (n > 1) wrap.insertBefore(day, read);
  const select = i => {
    hover = i;
    draw(); setRead(i);
    day.setAttribute('aria-valuetext', Array.from(read.children, label => label.textContent).join(', '));
  };
  day.addEventListener('input', () => select(+day.value));
  const at = e => {
    const r = cv.getBoundingClientRect();
    const sx = (e.clientX - r.left) * (W / (r.width || W));
    return clamp(Math.floor((sx - M.l) / slot), 0, n - 1);
  };
  cv.addEventListener('click', e => {
    day.value = String(at(e)); select(+day.value);
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const i = at(e);
    if (i !== hover) { hover = i; draw(); setRead(i); }
  });
  cv.addEventListener('pointerleave', () => select(+day.value));
  select(n - 1);
  return wrap;
}

function clanArms(ctx, c, h) {
  const g = ctx.g;
  let shield = null, pennant = null;
  try { const s = renderShield(c.banner, Math.round(200 * dpr())); shield = UI.canvasCopy(s, s.width, s.height, 'rl-arms__sh'); shield.style.width = '200px'; shield.style.height = '236px'; } catch (e) { shield = null; }
  try { const s = renderPennant(c.banner, Math.round(300 * dpr()), Math.round(64 * dpr())); pennant = UI.canvasCopy(s, s.width, s.height, 'rl-arms__pn'); pennant.style.width = '300px'; pennant.style.height = '64px'; } catch (e) { pennant = null; }
  const C = CULTURES[c.culture] || CULTURES.west;
  const founded = fmtDate(historyDay(g,g.player?.startDay ?? 0), true);
  return E('div.rl-pane.rl-arms', {},
    E('div.rl-arms__stage', {}, shield, E('div.rl-arms__flags', {}, bannerArt(c.banner, 340, 212, 'rl-arms__bn'), pennant)),
    E('div.rl-arms__text', {},
      E('h3.rl-arms__name', {}, c.name),
      ornamentRule(),
      E('p.rl-arms__blazon', {}, blazon(c.banner)),
      E('p.muted', {}, Tt('{p1} geleneğinde dokunmuş bu sancak, {p2}hanedanının adını savaş meydanında taşır. Bölüğün nereye giderse, bu renkler de oraya gider; köylüler onu uzaktan tanır, düşmanlar ise ezberler.', { p1: C.people, p2: h ? h.name + ' ' : '' })),
      founded ? E('p.rl-note', {}, Tt('Hanedanın kuruluşu: {p1}', { p1: founded })) : null));
}

// ================================================================================================
// KINGDOM
export function openKingdom(ctx) { return withUI(() => kingdomNow(ctx)); }
function kingdomNow(ctx) {
  const g = ctx.g;
  const pk = g.player && g.playerKingdomId ? g.playerKingdomId() : null;
  const k = pk && g.kingdoms[pk];
  if (k) {
    const C = CULTURES[k.culture] || CULTURES.west;
    const p = UI.panel(k.name, { wide: true, cls: 'rl rl-king', sub: `${Tt('{p1} meclisi', { p1: CXr(realmNoun(C.realmWord)) })} · ${g.dateText ? g.dateText() : ''}` });
    const rules = playerRulesKingdom(g) === k;
    const t = UI.tabs([
      { label: 'Genel', render: () => kingdomOverview(ctx, k) },
      rules ? { label: '♛ Taht', render: () => throneTab(ctx, k, p) } : null,
      { label: k.pending ? '⚖ Divan •' : '⚖ Divan', render: () => councilTab(ctx, k, p) },
      { label: `Hanedanlar (${k.clans.length})`, render: () => kingdomClans(ctx, k) },
      { label: Tt('Savaşlar ({p1})', { p1: k.wars.length }), render: () => kingdomWars(ctx, k) },
      { label: 'Topraklar', render: () => kingdomFiefs(ctx, k) },
      { label: 'Diplomasi', render: () => E('div.rl-pane', {}, sec('Savaş ve Barış Çizelgesi', relationMatrix(ctx, k.id)), sec('Güç Dengesi', powerBars(ctx, k.id))) },
    ].filter(Boolean), ctx._councilFirst ? (rules ? 2 : 1) : rules && ctx._throneFirst ? 1 : 0);
    ctx._throneFirst = false; ctx._councilFirst = false;
    p.body.append(t.el);
    return p;
  }
  const p = UI.panel('Krallıklar', { wide: true, cls: 'rl rl-king', sub: Tt('Bilinen dünyanın siyasî haritası · {p1}', { p1: g.dateText ? g.dateText() : '' }) });
  const t = UI.tabs([
    { label: 'Güç Dengesi', render: () => E('div.rl-pane', {}, E('p.rl-note', {}, g.player ? 'Henüz hiçbir taca biat etmedin. Bir hükümdara kılıcını sunabilir, ya da kendi tacını dövebilirsin.' : 'Bilinen krallıklar, sahadaki ordularının gücüne göre sıralanmıştır.'), powerBars(ctx, null)) },
    { label: 'Savaş ve Barış', render: () => E('div.rl-pane', {}, relationMatrix(ctx, null)) },
    { label: 'Harita', render: () => E('div.rl-pane', {}, realmMap(ctx, null)) },
  ]);
  p.body.append(t.el);
  return p;
}

function kingdomOverview(ctx, k) {
  const g = ctx.g;
  const C = CULTURES[k.culture] || CULTURES.west;
  const ruler = g.clans[k.ruler], rh = ruler && g.heroes[ruler.leader], marshal = g.heroes[k.marshal];
  const clans = k.clans.map(id => g.clans[id]).filter(Boolean);
  const strengths = clans.map(c => [c, clanStrength(g, c)]).sort((a, b) => b[1] - a[1]);
  const myRank = strengths.findIndex(([c]) => c.id === g.player?.clan) + 1;
  const fiefs = vals(g.settlements).filter(s => s.kind !== 'hideout' && g.clans[s.owner]?.kingdom === k.id);
  const pw = kingdomPower(ctx, k);
  const lords = vals(g.parties).filter(p => p.kingdom === k.id && p.kind === 'lord');
  const men = lords.reduce((a, p) => a + troopCount(p), 0);
  const mine = g.clans[g.player.clan];
  return E('div.rl-pane', {},
    E('div.rl-top', {},
      E('div.rl-top__art', {}, bannerArt(k.banner, 92, 144)),
      E('div.rl-top__mid', {},
        E('div.rl-lines', {},
          E('div', {}, E('span.muted', {}, `${CXr(C.rulerTitle)}: `), rh ? codexLink(ctx, { type: 'hero', id: rh.id }) : '—', ruler ? E('span.muted', {}, ' · ', codexLink(ctx, { type: 'clan', id: ruler.id })) : null),
          E('div', {}, E('span.muted', {}, 'Mareşal: '), marshal ? codexLink(ctx, { type: 'hero', id: marshal.id }) : 'atanmamış'),
          E('div', {}, E('span.muted', {}, 'Senin yerin: '), g.player.mercenaryOf ? 'Paralı asker' : (k.ruler === mine?.id ? 'Hükümdar' : 'Vasal'), myRank ? (' ' + Tt('· hanedanlar arasında {p1}. sırada', { p1: myRank })) : ''),
          E('div', {}, E('span.muted', {}, 'Kültür: '), codexLink(ctx, { type: 'culture', id: k.culture }))),
        k.wars.length ? E('div.rl-warn', {}, (Tt('{p1} cephede savaştayız:', { p1: k.wars.length }) + ' '), ...k.wars.flatMap((id, i) => [i ? ', ' : '', codexLink(ctx, { type: 'kingdom', id })])) : E('div.rl-peace', {}, 'Sınırlarımızda barış var.')),
      E('div.rl-top__stats', {}, stat('Askerî güç', fmt(pw), 'gold'), stat('Sahadaki asker', fmt(men)), stat('Hanedan', fmt(clans.length)), stat('Şehir/Kale', fmt(fiefs.filter(s => s.kind !== 'village').length)), stat('Köy', fmt(fiefs.filter(s => s.kind === 'village').length)))),
    lawsOf(k).length ? sec('Yürürlükteki Kanunlar', E('div', {}, lawsOf(k).map(id => E('span.sk-chip', { tip: LAWS[id].desc }, LAWS[id].name)))) : null,
    sec('Krallığın Gücü Komşularına Karşı', powerBars(ctx, k.id, true)),
    E('div', {}, E('button.sk-btn.small', { onclick: () => openEncyclopedia(ctx, { type: 'kingdom', id: k.id }) }, kindIcon('culture'), 'Kodekste aç')));
}

function kingdomClans(ctx, k) {
  const g = ctx.g;
  const rows = k.clans.map(id => g.clans[id]).filter(Boolean).map(c => [c, clanStrength(g, c)]).sort((a, b) => b[1] - a[1]);
  const max = rows[0]?.[1] || 1;
  return E('div.rl-pane', {}, E('table.sk-table.rl-table', {},
    E('thead', {}, E('tr', {}, ['', 'Hanedan', 'Katman', 'Reis', 'Üye', 'Toprak', 'Güç', ''].map((x, i) => E('th' + (i === 4 || i === 5 ? '.r' : ''), {}, x)))),
    E('tbody', {}, rows.map(([c, s], i) => {
      const L = g.heroes[c.leader];
      const big = (c.fiefs || []).filter(id => g.settlements[id] && g.settlements[id].kind !== 'village').length;
      return E('tr' + (c.id === g.player?.clan ? '.rl-me' : '') + (c.id === k.ruler ? '.rl-ruler' : ''), {},
        E('td.rl-rank', {}, `${i + 1}.`),
        E('td', {}, E('span.rl-fief', {}, shieldIcon(c.banner, 20), codexLink(ctx, { type: 'clan', id: c.id })), c.id === k.ruler ? E('span.sk-chip', {}, 'hükümdar') : null),
        E('td', {}, stars(c.tier)),
        E('td', {}, L ? codexLink(ctx, { type: 'hero', id: L.id }) : '—', L && !L.isPlayer ? [' ', relChip(L.relation)] : null),
        E('td.r', {}, fmt((c.members || []).filter(id => g.heroes[id]?.alive).length)),
        E('td.r', {}, `${big}${(c.fiefs || []).length - big ? (' ' + Tt('+{p1} köy', { p1: (c.fiefs || []).length - big })) : ''}`),
        E('td', {}, E('div.rl-strength', {}, UI.bar(s, max, c.id === g.player?.clan ? 'green' : ''), E('span', {}, fmt(s)))),
        E('td'));
    }))));
}

function kingdomWars(ctx, k) {
  const g = ctx.g;
  const wars = k.wars.map(id => g.kingdoms[id]).filter(Boolean);
  if (!wars.length) {
    const truces = CN.activeTruces(g,k);
    return E('div.rl-pane', {}, E('div.rl-none', {}, ornamentRule(), E('p', {}, 'Kılıçlar kınında. Krallık şu an kimseyle savaşta değil.'),
      truces.length ? E('p.muted', {}, 'Yürürlükteki ateşkesler: ', ...truces.flatMap(([o, days], i) => [i ? ', ' : '', codexLink(ctx, { type: 'kingdom', id: o.id }), (' ' + Tt('({p1} gün)', { p1: days }))])) : null));
  }
  const pw = kingdomPower(ctx, k);
  return E('div.rl-pane', {}, wars.map(o => {
    const op = kingdomPower(ctx, o);
    const tot = pw + op || 1;
    const ex1 = k.exhaustion?.[o.id] || 0, ex2 = o.exhaustion?.[k.id] || 0;
    const sieges = vals(g.settlements).filter(s => s.siege && ((s.siege.kingdom === k.id && g.kingdomOfSettlement(s)?.id === o.id) || (s.siege.kingdom === o.id && g.kingdomOfSettlement(s)?.id === k.id)));
    const lines = g.log.filter(e => e.text.includes(o.name) && e.text.includes(k.name)).slice(-3).reverse();
    const exBar = (v, label) => E('div.rl-exh', { tip: Tt('Savaş yorgunluğu: <b>{p1}</b>. 30\'u aşınca barış masası kurulabilir.', { p1: Math.round(v) }) }, E('span', {}, label), E('div.rl-exh__t', {}, E('i', { style: { width: clamp(v / 40 * 100, 0, 100) + '%' } }), E('b.rl-exh__mark', { style: { left: (30 / 40 * 100) + '%' } })), E('small', {}, Math.round(v)));
    return E('div.rl-war', {},
      E('div.rl-war__head', {}, shieldIcon(k.banner, 34), E('div.rl-war__names', {}, E('b', {}, k.short || k.name), E('span.rl-war__vs', {}, 'karşı'), codexLink(ctx, { type: 'kingdom', id: o.id }, o.short || o.name)), shieldIcon(o.banner, 34)),
      E('div.rl-split', { tip: `${k.short}: ${fmt(pw)} · ${o.short}: ${fmt(op)}` }, E('i.us', { style: { width: (pw / tot * 100) + '%' } }, fmt(pw)), E('i.them', { style: { width: (op / tot * 100) + '%' } }, fmt(op))),
      E('div.sk-grid2', {}, exBar(ex1, 'Bizim yorgunluğumuz'), exBar(ex2, 'Onların yorgunluğu')),
      sieges.length ? E('div.rl-fronts', {}, E('span.muted', {}, 'Kuşatmalar: '), ...sieges.flatMap((s, i) => [i ? ', ' : '', codexLink(ctx, { type: 'settlement', id: s.id }), s.siege.kingdom === k.id ? ' (biz kuşatıyoruz)' : ' (kuşatılıyor)'])) : null,
      lines.length ? E('ul.rl-warlog', {}, lines.map(e => E('li', {}, E('small.muted', {}, fmtDate(historyDay(g,e.day), true) + ' — '), linkify(ctx, e.text)))) : null);
  }));
}

function kingdomFiefs(ctx, k) {
  const g = ctx.g;
  const clans = k.clans.map(id => g.clans[id]).filter(Boolean);
  const groups = clans.map(c => [c, (c.fiefs || []).map(id => g.settlements[id]).filter(s => s && s.kind !== 'village')]).filter(([, f]) => f.length).sort((a, b) => b[1].length - a[1].length);
  return E('div.rl-pane', {},
    realmMap(ctx, k.id),
    E('div.rl-fiefcols', {}, groups.map(([c, fs]) => E('div.rl-fiefgrp', {},
      E('h4', {}, shieldIcon(c.banner, 18), codexLink(ctx, { type: 'clan', id: c.id })),
      E('ul', {}, fs.map(s => E('li', {}, kindIcon(s.kind), codexLink(ctx, { type: 'settlement', id: s.id }), s.siege ? E('span.sk-chip.red', {}, 'kuşatmada') : null, mapBtn(ctx, s.x, s.y, 'Göster'))))))));
}

function powerBars(ctx, highlightId = null, neighbours = false) {
  const g = ctx.g;
  let ks = vals(g.kingdoms).filter(k => k.alive);
  const hk = highlightId && g.kingdoms[highlightId];
  if (neighbours && hk) ks = ks.filter(k => k.id === hk.id || hk.wars.includes(k.id) || Math.hypot(k.x - hk.x, k.y - hk.y) < 1800);
  const rows = ks.map(k => [k, kingdomPower(ctx, k)]).sort((a, b) => b[1] - a[1]);
  const max = rows[0]?.[1] || 1;
  if (!rows.length) return empty('Bilinen bir krallık yok.');
  const pk = g.player && g.playerKingdomId ? g.playerKingdomId() : null;
  return E('div.rl-powers', {}, rows.map(([k, v], i) => E('div.rl-power' + (k.id === highlightId ? '.me' : ''), {},
    E('span.rl-rank', {}, `${i + 1}.`), shieldIcon(k.banner, 20), E('span.rl-power__n', {}, codexLink(ctx, { type: 'kingdom', id: k.id })),
    E('div.rl-power__b', {}, UI.bar(v, max, k.id === highlightId ? 'green' : k.wars.includes(pk) || (hk && hk.wars.includes(k.id)) ? 'red' : '')),
    E('span.rl-power__v', {}, fmt(v)),
    E('span.rl-power__w', {}, k.wars.length ? Tt('{p1} savaş', { p1: k.wars.length }) : 'barışta', E('small.muted', {}, ` · ${k.clans.length} hanedan`)))));
}

/** War / truce / peace matrix between every known living kingdom. */
function relationMatrix(ctx, highlightId = null) {
  const g = ctx.g;
  const ks = vals(g.kingdoms).filter(k => k.alive).sort((a, b) => (b.id === highlightId) - (a.id === highlightId) || (a.short || a.name).localeCompare(b.short || b.name, 'tr'));
  if (ks.length < 2) return empty('Çizelge için en az iki krallık bilinmeli.');
  const cell = (a, b) => {
    if (a === b) return E('td.rl-mx__self', { 'aria-hidden': 'true' });
    const war = a.wars.includes(b.id);
    const tr = CN.truceDays(g,a,b);
    const ex1 = Math.round(a.exhaustion?.[b.id] || 0), ex2 = Math.round(b.exhaustion?.[a.id] || 0);
    const tipText = war ? Tt('<b>{p1}</b> ile <b>{p2}</b> savaşta.<br>Yorgunluk: {p3} / {p4}', { p1: a.short, p2: b.short, p3: ex1, p4: ex2 }) : tr ? Tt('<b>{p1}</b> ile <b>{p2}</b> arasında ateşkes: {p3} gün kaldı.', { p1: a.short, p2: b.short, p3: tr }) : Tt('<b>{p1}</b> ile <b>{p2}</b> barış içinde.', { p1: a.short, p2: b.short });
    return E('td.rl-mx__c' + (war ? '.war' : tr ? '.truce' : '.peace') + ((a.id === highlightId || b.id === highlightId) ? '.hl' : ''), { tip: tipText }, war ? E('span', {}, '×') : tr ? E('small', {}, tr) : '');
  };
  return E('div.rl-mxwrap', {},
    E('table.rl-mx', {},
      E('thead', {}, E('tr', {}, E('th'), ks.map(k => E('th.rl-mx__h', { tip: k.name }, shieldIcon(k.banner, 22), E('span', {}, k.short || k.name))))),
      E('tbody', {}, ks.map(a => E('tr' + (a.id === highlightId ? '.hl' : ''), {}, E('th.rl-mx__r', {}, shieldIcon(a.banner, 18), codexLink(ctx, { type: 'kingdom', id: a.id }, a.short || a.name)), ks.map(b => cell(a, b)))))),
    E('div.rl-mx__leg', {}, E('span.war', {}, 'Savaş'), E('span.truce', {}, 'Ateşkes (kalan gün)'), E('span.peace', {}, 'Barış')));
}

/** Small political map of known settlements. World x → right, world y → down. */
function realmMap(ctx, highlightId = null) {
  const g = ctx.g;
  const sets = vals(g.settlements).filter(s => s.kind !== 'hideout');
  const wrap = E('div.rl-map');
  if (!sets.length) { wrap.append(empty('Haritaya işlenecek bir yer yok.')); return wrap; }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const s of sets) { if (highlightId && g.kingdomOfSettlement(s)?.id !== highlightId && sets.length > 30) { /* keep bounds global */ } x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); }
  const W = 900, H = 440, pad = 22;
  const sc = Math.min((W - pad * 2) / Math.max(1, x1 - x0), (H - pad * 2) / Math.max(1, y1 - y0));
  const ox = (W - (x1 - x0) * sc) / 2, oy = (H - (y1 - y0) * sc) / 2;
  const P = s => [ox + (s.x - x0) * sc, oy + (s.y - y0) * sc];
  const cv = E('canvas.rl-map__c', { width: Math.round(W * dpr()), height: Math.round(H * dpr()) });
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const read = E('div.rl-map__read', {}, 'Bir yerin üzerine gel; tıklayınca harita oraya döner.');
  wrap.append(cv, read);
  const kOf = s => g.kingdomOfSettlement(s);
  let hover = null;
  const draw = () => {
    let c; try { c = cv.getContext('2d'); } catch (e) { return; } if (!c) return;
    c.setTransform(dpr(), 0, 0, dpr(), 0, 0);
    c.fillStyle = '#d8cba9'; c.fillRect(0, 0, W, H);
    const vg = c.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.62); vg.addColorStop(0, 'rgba(90,60,30,0)'); vg.addColorStop(1, 'rgba(90,60,30,.35)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
    // links village -> fief
    c.lineWidth = 0.6; c.strokeStyle = 'rgba(60,40,20,.25)';
    for (const s of sets) if (s.kind === 'village' && s.boundTo && g.settlements[s.boundTo]) { const a = P(s), b = P(g.settlements[s.boundTo]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    for (const s of sets) {
      const k = kOf(s); const [x, y] = P(s);
      const dim = highlightId && k?.id !== highlightId;
      c.globalAlpha = dim ? 0.35 : 1;
      c.fillStyle = k?.color || '#6f6550'; c.strokeStyle = '#2a2017'; c.lineWidth = 1;
      if (s.kind === 'town') { c.fillRect(x - 4, y - 4, 8, 8); c.strokeRect(x - 4, y - 4, 8, 8); }
      else if (s.kind === 'castle') { c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x + 4.5, y); c.lineTo(x, y + 5); c.lineTo(x - 4.5, y); c.closePath(); c.fill(); c.stroke(); }
      else { c.beginPath(); c.arc(x, y, 1.8, 0, Math.PI * 2); c.fill(); }
      if (s.siege && !dim) { c.strokeStyle = '#a33a2a'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 8, 0, Math.PI * 2); c.stroke(); }
    }
    c.globalAlpha = 1;
    // kingdom names at centroid of their towns/castles
    c.textAlign = 'center'; c.font = '13px "Sancak Display", "IM Fell English SC", Georgia, serif';
    for (const k of vals(g.kingdoms)) {
      if (!k.alive) continue;
      const own = sets.filter(s => s.kind !== 'village' && kOf(s)?.id === k.id); if (!own.length) continue;
      const cx = own.reduce((a, s) => a + P(s)[0], 0) / own.length, cy = own.reduce((a, s) => a + P(s)[1], 0) / own.length;
      c.globalAlpha = highlightId && k.id !== highlightId ? 0.45 : 0.9;
      c.fillStyle = 'rgba(233,223,198,.7)'; c.fillText((k.short || k.name).toLocaleUpperCase(k.culture === 'steppe' ? 'tr' : 'en'), cx + 1, cy - 9);
      c.fillStyle = '#3a2a1a'; c.fillText((k.short || k.name).toLocaleUpperCase(k.culture === 'steppe' ? 'tr' : 'en'), cx, cy - 10);
    }
    c.globalAlpha = 1;
    if (hover) { const [x, y] = P(hover); c.strokeStyle = '#7a1f1f'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 9, 0, Math.PI * 2); c.stroke(); c.font = '12px "Sancak Text", Georgia, serif'; c.fillStyle = '#15130f'; c.textAlign = x > W - 120 ? 'right' : 'left'; c.fillText(hover.name, x + (x > W - 120 ? -12 : 12), y + 4); }
  };
  const pick = e => {
    const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0, width: W, height: H };
    const mx = (e.clientX - r.left) * (W / (r.width || W)), my = (e.clientY - r.top) * (H / (r.height || H));
    let best = null, bd = 12 * 12;
    for (const s of sets) { const [x, y] = P(s); const d = (x - mx) ** 2 + (y - my) ** 2 + (s.kind === 'village' ? 20 : 0); if (d < bd) { bd = d; best = s; } }
    return best;
  };
  cv.addEventListener('pointermove', e => {
    const s = pick(e); if (s === hover) return; hover = s; draw();
    UI.clear(read);
    if (s) { const k = kOf(s), cl = g.clans[s.owner]; read.append(kindIcon(s.kind), E('b', {}, s.name), E('span.muted', {}, ` · ${KIND_NAMES[s.kind]}${cl ? ' · ' + cl.name : ''}${k ? ' · ' + (k.short || k.name) : ''}`)); }
    else read.append('Bir yerin üzerine gel; tıklayınca harita oraya döner.');
  });
  cv.addEventListener('click', e => { const s = pick(e); if (s && ctx.focusMap) showOnMap(ctx, s.x, s.y); });
  cv.addEventListener('dblclick', e => { const s = pick(e); if (s) openEncyclopedia(ctx, { type: 'settlement', id: s.id }); });
  draw();
  return wrap;
}

// ================================================================================================
// CHRONICLE
const CHRON_KINDS = [
  { id: 'death', name: 'Ölüm', re: /öldü|hayatını kaybetti|\bdied\b|was slain/ },
  { id: 'war', name: 'Savaş', re: /savaş ilan|ordu topluyor|esir alındı|declared war|gathering an army|taken prisoner/ },
  { id: 'peace', name: 'Barış', re: /barış|made peace|signed (?:a )?peace/ },
  { id: 'siege', name: 'Kuşatma', re: /kuşat|eline geçti|surları|yağmalandı|siege of|fell to|was raided|was plundered/ },
  { id: 'family', name: 'Aile', re: /evlendi|dünyaya geldi|doğurdu|were (?:married|wed)|(?:is|was) born|gave birth/ },
  { id: 'realm', name: 'Devlet', re: /tarih sahnesine|yıkıldı|katmana|başına .* geçti|stage of history|rose to tier|has fallen|now heads/ },
];
export function chronicleKind(text) { for (const k of CHRON_KINDS) if (k.re.test(text)) return k.id; return 'misc'; }
const SEASON_SVG = [
  '<path d="M8 15V7M8 9C8 6 6 4 3 4c0 3 2 5 5 5zM8 7c0-3 2-5 5-5 0 3-2 5-5 5z"/>',
  '<circle cx="8" cy="8" r="3"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/>',
  '<path d="M3 13C3 7 7 3 13 3c0 6-4 10-10 10zM3 13l6-6"/>',
  '<path d="M8 1.5v13M2.4 4.8l11.2 6.4M2.4 11.2l11.2-6.4M6.5 2.5L8 4l1.5-1.5M6.5 13.5L8 12l1.5 1.5"/>',
];
const seasonIcon = i => E('span.rl-season__i', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${SEASON_SVG[i] || ''}</svg>` });

export function openChronicle(ctx) { return withUI(() => chronicleNow(ctx)); }
function chronicleNow(ctx) {
  const g = ctx.g;
  const p = UI.panel('Vakayiname', { wide: true, cls: 'rl rl-chron', sub: g.dateText ? g.dateText() : '' });
  let journal;
  const t = UI.tabs([
    { label: Tt('Vakayiname') + ' (' + fmt(g.log.length) + ')', render: () => journal ??= chronicleTab(ctx) },
    { label: Tt('Bildirimler ({p1})', { p1: g.notices.length }), render: () => noticesTab(ctx) },
  ]);
  p.body.append(t.el);
  return p;
}
function chronicleTab(ctx) {
  const g = ctx.g;
  const state = { q: '', kind: 'all' };
  const search = E('input.rl-search', { type: 'search', 'aria-label': LANGr === 'en' ? 'Search the chronicle' : 'Vakayinamede ara', placeholder: 'Vakayinamede ara…', spellcheck: 'false' });
  const chips = E('div.rl-chips');
  const book = E('div.rl-book');
  const counts = {}; for (const e of g.log) { const k = chronicleKind(e.text); counts[k] = (counts[k] || 0) + 1; }
  const renderChips = () => {
    UI.clear(chips);
    for (const [id, name] of [['all', 'Hepsi'], ...CHRON_KINDS.map(k => [k.id, k.name])]) {
      const n = id === 'all' ? g.log.length : counts[id] || 0; if (!n && id !== 'all') continue;
      chips.append(E('button.rl-chip.k-' + id + (state.kind === id ? '.on' : ''), {
        'aria-pressed': String(state.kind === id),
        onclick: e => {
          state.kind = id;
          for (const chip of chips.children) {
            const active = chip === e.currentTarget;
            chip.classList.toggle('on', active);
            chip.setAttribute('aria-pressed', String(active));
          }
          renderBook();
        }
      }, E('i'), name, E('small', {}, ` ${n}`)));
    }
  };
  const renderBook = () => {
    UI.clear(book);
    const q = searchKey(state.q);
    // Match either calendar vocabulary, even after changing language.
    const hit = e => {
      if (!q) return true;
      const raw = String(e.text ?? '');
      if (searchKey(raw).includes(q) || (LANGr === 'en' && searchKey(SXr(raw).replace(/<[^>]*>/g, '')).includes(q))) return true;
      const day = historyDay(g, e.day);
      const { season, year } = dateParts(day);
      const name = SEASON_NAMES[season];
      // A search for 1 March should not return 11 March or 21 March.
      return [civilDate(day), civilDate(day, true), name + ' ' + year, TXr(name) + ' ' + year]
        .some(label => searchKey(' ' + label).includes(' ' + q));
    };
    const ents = g.log.filter(e => (state.kind === 'all' || chronicleKind(e.text) === state.kind) && hit(e)).slice().reverse();
    if (!ents.length) { book.append(E('p.rl-empty', {}, g.log.length ? 'Bu süzgeçle eşleşen kayıt yok.' : 'Kâtip henüz kalemini mürekkebe batırmadı.')); return; }
    let year = null, month = null, sbox = null, first = false;
    for (const e of ents) {
      const day = historyDay(g, e.day), d = dateParts(day);
      if (d.year !== year) { year = d.year; month = null; book.append(E('div.rl-year', {}, E('span.rl-year__n', {}, `${year}`), LANGr === 'en' ? '' : E('span.rl-year__w', {}, 'yılı'), ornamentRule('rl-year__orn'))); }
      if (d.month !== month) {
        month = d.month;
        sbox = E('ol.rl-entries');
        book.append(E('div.rl-season.s' + d.season, {}, seasonIcon(d.season),
          E('h4', {}, monthName(month, LANGr === 'en')), E('span.muted', {}, SEASON_NAMES[d.season], ' · ' + year)), sbox);
        first = true;
      }
      const kind = chronicleKind(e.text);
      sbox.append(E('li.rl-ent.k-' + kind + (first ? '.first' : ''), {},
        E('span.rl-ent__d', { tip: fmtDate(day), 'aria-label': fmtDate(day) }, String(d.dom) + (LANGr === 'en' ? '' : '.')),
        E('i.rl-ent__m', { tip: (CHRON_KINDS.find(k => k.id === kind) || { name: 'Kayıt' }).name }), E('span.rl-ent__t', {}, linkify(ctx, e.text))));
      first = false;
    }
  };
  let tm = 0;
  search.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { state.q = search.value.trim(); renderBook(); }, 100); });
  renderChips(); renderBook();
  return E('div.rl-pane.rl-chronpane', {}, E('div.rl-tools', {}, search, chips), E('div.rl-vellum', {}, E('div.rl-vellum__head', {}, E('span.cx-dc', {}, TXr('Vakayiname').slice(0, 1)), E('span', {}, TXr('Vakayiname').slice(1)), E('small', {}, TXr('Kâtiplerin kaleminden, yeniden eskiye'))), book));
}
function noticesTab(ctx) {
  const g = ctx.g;
  const list = E('div.rl-notices');
  const ns = g.notices.slice().reverse();
  if (!ns.length) return E('div.rl-pane', {}, empty('Henüz bir bildirim yok.'));
  let lastBucket = null;
  for (const n of ns) {
    const day = historyDay(g, n.day), ago = calendarDay(g) - day;
    const relative = ago === 0 ? TXr('Bugün') : ago === 1 ? TXr('Dün') : ago > 1 && ago < 7 ? Tt('{p1} gün önce', { p1: ago }) : '';
    const bucket = relative ? relative + ' · ' + fmtDate(day) : fmtDate(day);
    if (bucket !== lastBucket) { lastBucket = bucket; list.append(E('div.rl-nday', {}, bucket)); }
    const r = n.ref;
    const open = noticeAction(ctx, r) ? () => followNotice(ctx, r) : null;
    list.append(E('div.rl-notice.k-' + (n.kind || 'info') + (open ? '.click' : ''), { onclick: open },
      E('i.rl-notice__m'), E('span.rl-notice__h', {}, n.hour != null ? `${String(n.hour).padStart(2, '0')}:00` : ''), E('span.rl-notice__t', {}, linkify(ctx, n.text)), open ? E('button.rl-notice__go', {
        'aria-label': (LANGr === 'en' ? 'Open · ' : 'Aç · ') + n.text,
        onclick: e => { e.stopPropagation(); open(); }
      }, '›') : null));
  }
  return E('div.rl-pane', {}, list);
}


// ---------------------------------------------------------------- sovereignty
async function openFoundKingdom(ctx, clanPanel) {
  const g = ctx.g;
  const reqs = foundRequirements(g);
  const sug = suggestKingdomName(g);
  const C = CULTURES[g.heroes[g.player.heroId].culture] || CULTURES.west;
  const list = reqs.map(r => `<li class="${r.ok ? 'pos' : 'neg'}">${r.ok ? '✔' : '✘'} ${r.text} <span class="muted">(${r.have})</span></li>`).join('');
  if (!canFound(g)) {
    await UI.choice('Kendi tacın', Tt('<p>Bir taç, yalnızca kılıçla değil; toprakla, adla ve arkanda duran adamlarla taşınır.</p><ul class="rl-reqs">{p1}</ul>', { p1: list }), [{ label: 'Anladım', primary: true }]);
    return;
  }
  const input = E('input.sk-input', { value: sug.name, maxlength: 40, style: { width: '100%' } });
  const body = E('div', {},
    E('p', {}, 'Bütün şartlar hazır. Sancağını dikip kendi tacını ilan edebilirsin. Topraklarını elinde tuttuğun eski krallıklar bunu bir savaş sebebi sayacaktır.'),
    E('ul.rl-reqs', { html: list }),
    E('label.muted', {}, 'Krallığının adı'), input,
    E('p.muted', {}, Tt('Hükümdar unvanın: {p1}. Hanedan arman, krallığın sancağı olacak.', { p1: CXr(C.rulerTitle) })));
  const v = await UI.choice('Kendi tacın', body, [{ label: '♛ Tacı ilan et', primary: true, value: 'y' }, { label: 'Henüz değil', value: 'n' }]);
  if (v !== 'y') return;
  const rawName = (input.value || '').replace(/[<>]/g, '').trim();
  const name = (rawName || sug.name).slice(0, 40);
  foundKingdom(g, ctx.sim, name, name.split(' ')[0]);
  ctx.audio?.sfx?.('horn');
  clanPanel?.close?.();
  ctx.refresh?.();
  ctx._throneFirst = true;
  openKingdom(ctx);
}

function throneTab(ctx, k, panelApi) {
  const g = ctx.g, sim = ctx.sim, c = g.clans[g.player.clan];
  const reopen = () => { panelApi.close(); ctx._throneFirst = true; openKingdom(ctx); };
  const ns = neighbours(g, k);
  const rows = ns.map(o => {
    const atWar = k.wars.includes(o.id);
    const truce = CN.truceDays(g,k,o);
    const pw = sim.kingdomPower(k), po = sim.kingdomPower(o);
    let act;
    if (atWar) {
      const t = peaceTerms(g, sim, k, o);
      const can = t.accept && (c.influence || 0) >= PEACE_INFLUENCE && g.player.gold >= t.tribute;
      act = E('button.sk-btn.small', { disabled: can ? null : true, tip: t.accept ? (t.tribute ? Tt('Barış için <b>{p1}</b> altın haraç istiyorlar.', { p1: fmt(t.tribute) }) : 'Yorgunlar; karşılıksız barışa razılar.') + (' ' + Tt('{p1} nüfuz harcanır.', { p1: PEACE_INFLUENCE })) : 'Onlar kazandıklarını düşünüyor; şimdilik barış konuşmazlar.',
        onclick: async () => {
          const r = await UI.choice('Barış', Tt('<p>{p1} elçisi {p2} barışa razı. 30 günlük ateşkes başlar.</p>', { p1: UI.esc(o.name), p2: t.tribute ? Tt('<b>{p1}</b> altın haraç karşılığında', { p1: fmt(t.tribute) }) : TXr('karşılıksız') }), [{ label: 'Barışı imzala', primary: true, value: 'y' },
            ...(t.demand ? [{ label: Tt('Haraç alarak imzala · +{gold}', { gold: fmt(t.demand) }), value: 'collect' }] : []),
            { label: 'Savaşa devam', value: 'n' }]);
          if (r === 'y' || r === 'collect') { playerMakePeace(g, sim, k, o, r === 'collect' ? -t.demand : t.tribute); reopen(); }
        } }, t.accept ? (t.tribute ? Tt('Barış ({p1} d)', { p1: fmt(t.tribute) }) : t.demand ? 'Haraç iste' : 'Barış öner') : 'Barış yok');
    } else {
      const w = warCheck(g, k, o);
      act = E('button.sk-btn.small.danger', { disabled: w.ok ? null : true, tip: w.ok ? Tt('{p1} nüfuz harcanır. {p2} hükümdarıyla ilişkin bozulur.', { p1: WAR_INFLUENCE, p2: UI.esc(o.short || o.name) }) : w.why,
        onclick: async () => {
          const r = await UI.choice('Savaş ilanı', Tt('<p>{p1} üzerine savaş ilan edilecek. Lordların sefere hazırlanacak, sınır köyleri yanacak.</p>', { p1: UI.esc(o.name) }), [{ label: 'Savaş ilan et', danger: true, value: 'y' }, { label: 'Vazgeç', value: 'n' }]);
          if (r === 'y') { playerDeclareWar(g, sim, k, o); reopen(); }
        } }, 'Savaş ilan et');
    }
    return E('tr', {},
      E('td', {}, E('span.rl-fief', {}, shieldIcon(o.banner, 20), codexLink(ctx, { type: 'kingdom', id: o.id }))),
      E('td', {}, atWar ? E('span.sk-chip.red', {}, 'savaşta') : truce ? E('span.sk-chip', {}, Tt('ateşkes {p1} g', { p1: truce })) : E('span.sk-chip', {}, 'barış')),
      E('td.r', {}, fmt(po), E('small.muted', {}, ` (${po > pw ? '▲' : '▼'} ${fmt(Math.abs(po - pw))})`)),
      E('td', {}, act));
  });
  // clans that could be won over
  const lords = vals(g.clans).filter(x => !x.isPlayer && x.kingdom !== k.id && g.heroes[x.leader]?.alive)
    .map(x => [x, defectionOffer(g, sim, g.heroes[x.leader])]).filter(([, o]) => o)
    .sort((a, b) => (b[1].rel - b[1].need) - (a[1].rel - a[1].need)).slice(0, 10);
  return E('div.rl-pane', {},
    E('p.rl-note', {}, Tt('Hazine {p1} altın · Nüfuz {p2}. Savaş ilanı {p3}, barış {p4} nüfuz ister; nüfuz tımarlarından ve zaferlerinden gelir.', { p1: fmt(g.player.gold), p2: fmt(c.influence || 0), p3: WAR_INFLUENCE, p4: PEACE_INFLUENCE })),
    sec('Komşu taçlar', rows.length ? E('table.sk-table.rl-table', {}, E('thead', {}, E('tr', {}, ['Krallık', 'Durum', 'Güç', ''].map(x => E('th', {}, x)))), E('tbody', {}, rows)) : empty('Yakınlarda başka taç yok.')),
    sec('Sancağına çekilebilecek hanedanlar', lords.length ? E('table.sk-table.rl-table', {},
      E('thead', {}, E('tr', {}, ['Hanedan', 'Reis', 'İlişki', 'Bedel', ''].map(x => E('th', {}, x)))),
      E('tbody', {}, lords.map(([x, o]) => E('tr', {},
        E('td', {}, E('span.rl-fief', {}, shieldIcon(x.banner, 20), codexLink(ctx, { type: 'clan', id: x.id })), o.landed ? E('span.sk-chip', { tip: 'Topraklarıyla gelir; eski krallığı sana savaş açar.' }, `${x.fiefs.length} toprak`) : null),
        E('td', {}, codexLink(ctx, { type: 'hero', id: x.leader })),
        E('td', {}, relChip(o.rel), E('small.muted', {}, ` / ${o.need}`)),
        E('td.r', {}, fmt(o.price) + currency()),
        E('td', {}, E('small.muted', {}, o.atWarWithUs ? 'savaştayız' : o.ok ? 'reisiyle konuş' : 'ilişki yetmez')))))) : empty('Şu an kimse kulak vermiyor.'),
      E('p.muted', {}, 'Bir hanedanı kazanmak için reisini haritada bul ve onunla konuş. Topraklı hanedanlar daha pahalıdır ve eski krallıklarını sana düşman eder.')));
}


// ---- Divan: laws, the pending decision, the record of past decisions ----------------------------
const MOD_NAMES = { loyalty: ['Sadakat', '/gün'], prosperity: ['Refah', '/gün'], militia: ['Milis', '/gün'], security: ['Asayiş', '/gün'], tax: ['Vergi', '%'], build: ['İnşaat hızı', '%'], clanInfluence: ['Hanedan nüfuzu', '/gün/tımar'], rulerInfluence: ['Hükümdar nüfuzu', '/gün'], overruleCost: ['Hükümdar iradesinin bedeli', '%'] };
function modText(mods) {
  return Object.entries(mods).map(([k, v]) => { const [n, u] = MOD_NAMES[k] || [k, '']; const nu = u === '%' ? '%' : TXr(u); const val = u === '%' ? `${v > 0 ? '+' : '−'}%${Math.round(Math.abs(v) * 100)}` : `${v > 0 ? '+' : '−'}${Math.abs(v)}${nu}`; return `${TXr(n)} ${val}`; }).join(' · ');
}
function leaning(v) { return TXr(v > 0.5 ? 'çok sever' : v > 0.15 ? 'sever' : v < -0.5 ? 'nefret eder' : v < -0.15 ? 'sevmez' : 'umursamaz'); }
function councilTab(ctx, k, panelApi) {
  const g = ctx.g, sim = ctx.sim;
  const mine = g.clans[g.player.clan];
  const isRuler = k.ruler === mine?.id;
  const root = E('div.rl-pane.cn');
  const redraw = () => { const host = root.parentNode; if (!host) return; const n = councilTab(ctx, k, panelApi); host.replaceChild(n, root); };
  root.append(E('div.rl-stats', {}, stat('Nüfuzun', fmt(mine?.influence || 0), 'gold', 'Divanda oy ağırlığın ve önerilerin nüfuzla ödenir.'), stat('Yürürlükteki kanun', fmt(lawsOf(k).length)), stat('Öneri bedeli', `${CN.PROPOSE_COST}`), stat('Hükümdar iradesi', `${CN.overruleCost(g, k)}`, '', 'Hükümdarın divanın kararını çiğnemesinin nüfuz bedeli.')));
  // pending decision
  const d = k.pending;
  if (d) {
    const t = CN.tally(d), my = d.votes[mine?.id];
    const prop = g.clans[d.proposer];
    const card = E('div.cn-dec.sk-card', {},
      E('div.cn-dec__q', {}, CN.describeDecision(g, d)),
      E('div.muted', {}, Tt('Öneren: {p1} · oylama {p2} gün içinde kapanır', { p1: prop?.name || '?', p2: Math.max(0, d.until - g.day) })),
      (d.type === 'enact' || d.type === 'repeal') ? E('p.cn-law', {}, TXr(LAWS[d.law].desc), E('br'), E('span.gold', {}, modText(LAWS[d.law].mods))) : null,
      E('div.cn-scale', {}, E('div.cn-scale__y', { style: { flex: String(Math.max(0.01, t.yes)) } }, Tt('Evet {p1}', { p1: t.yes.toFixed(1) })), E('div.cn-scale__n', { style: { flex: String(Math.max(0.01, t.no)) } }, Tt('Hayır {p1}', { p1: t.no.toFixed(1) }))),
      E('div.cn-voters', {}, Object.entries(d.votes).map(([cid, v]) => { const c = g.clans[cid]; return c ? E('span.sk-chip' + (v.yes ? '.green' : '.red'), { tip: v.stance != null ? Tt('Eğilim {p1}{p2}', { p1: v.stance > 0 ? '+' : '', p2: v.stance }) : 'Senin oyun' }, `${c.name} ${v.yes ? '✓' : '✗'}${v.w > 2 ? ' ◆' : ''}`) : null; })));
    if (mine && k.clans.includes(mine.id) && !g.player.mercenaryOf && g.day < d.until) {
      const row = E('div.cn-vote');
      for (const yes of [true, false]) for (const L of CN.VOTE_LEVELS) {
        const on = my && my.yes === yes && my.spent === L.cost;
        const yesTxt = TXr(yes ? 'Evet' : 'Hayır');
        row.append(E('button.sk-btn.small' + (on ? '.primary' : yes ? '.green' : '.danger'), { disabled: (mine.influence + (my?.spent || 0)) < L.cost ? true : null, onclick: () => { if (CN.playerVote(g, k, yes, L.id)) { UI.toast(Tt('Oyun: {p1} ({p2}).', { p1: yesTxt, p2: TXr(L.name) })); redraw(); } } }, `${yesTxt} · ${TXr(L.name)}${L.cost ? ` (${L.cost})` : ''}`));
      }
      card.append(E('div.sk-section', {}, my ? 'Oyunu değiştir' : 'Oyunu ver'), row);
    }
    if (isRuler) {
      const oc = CN.overruleCost(g, k);
      const rule = overrule => {
        if (k.pending !== d) return;
        const r = CN.resolve(g, sim, k, overrule);
        if (!r) return;
        if (!r.expired) {
          if (overrule == null) UI.toast(Tt('Divanın kararına uydun: {p1}.', { p1: TXr(r.passes ? 'kabul' : 'ret') }));
          else if (overrule) UI.toast('Fermanın: kabul.', 'good');
          else UI.toast('Fermanın: ret.');
        }
        ctx.refresh?.(); redraw();
      };
      card.append(E('div.sk-section', {}, 'Son söz senin'), E('div.cn-vote', {},
        E('button.sk-btn.small', { onclick: () => rule(null) }, Tt('Divana uy ({p1})', { p1: TXr(t.passes ? 'kabul' : 'ret') })),
        E('button.sk-btn.small.green', { disabled: mine.influence < oc ? true : null, onclick: () => rule(true) }, Tt('Ferman: kabul ({p1})', { p1: oc })),
        E('button.sk-btn.small.danger', { disabled: mine.influence < oc ? true : null, onclick: () => rule(false) }, Tt('Ferman: ret ({p1})', { p1: oc }))));
    }
    root.append(sec('Divanın önündeki mesele', card));
  } else root.append(sec('Divanın önündeki mesele', E('p.muted', {}, 'Şu an oylanan bir mesele yok. Hanedan reisleri nüfuzları yettiğinde kanun, savaş ve barış önerir.')));
  // laws
  const have = lawsOf(k);
  const lawRow = id => {
    const L = LAWS[id], on = have.includes(id);
    const canProp = !k.pending && mine && k.clans.includes(mine.id) && !g.player.mercenaryOf && (mine.influence || 0) >= CN.PROPOSE_COST;
    const conf = CN.conflictsWith(id).filter(x => have.includes(x));
    return E('div.cn-lawrow' + (on ? '.on' : ''), {},
      E('div.cn-lawrow__t', {}, E('b', {}, (on ? '✦ ' : '') + TXr(L.name)), E('div.muted.small', {}, TXr(L.desc)), E('div.gold.small', {}, modText(L.mods)),
        E('div.muted.small', {}, Tt('Hükümdar {p1} · beyler {p2} · halk {p3}{p4}', { p1: leaning(L.ruler), p2: leaning(L.lords), p3: leaning(L.commons), p4: conf.length ? (' ' + Tt('· {p1} kanununu kaldırır', { p1: conf.map(x => TXr(LAWS[x].name)).join(', ') })) : '' }))),
      E('button.sk-btn.small', { disabled: canProp ? null : true, onclick: () => { const dd = CN.propose(g, sim, k, mine, { type: on ? 'repeal' : 'enact', law: id }); if (dd) { UI.toast('Önerin divana sunuldu.'); redraw(); } } }, on ? 'Kaldırılmasını öner' : 'Öner'));
  };
  root.append(sec('Kanunlar', E('div.cn-laws', {}, [...have, ...CN.LAW_IDS.filter(x => !have.includes(x))].map(lawRow))));
  if (k.councilLog?.length) root.append(sec('Divan defteri', E('table.sk-table.rl-table', {}, E('tbody', {}, k.councilLog.slice(0, 12).map(r =>
    E('tr', {}, E('td.muted', {}, fmtDate(historyDay(g, r.day))), E('td', {}, r.text),
      E('td', { class: r.passes ? 'pos' : 'neg' }, r.passes ? 'Kabul' : 'Ret'),
      E('td.muted', {}, `${r.yes} / ${r.no}${r.overruled ? ' · ' + TXr('ferman') : ''}`)))))));
  return root;
}
