// Sancak — party roster (troops, upgrades, prisoners, companions & roles) and recruitment from notables.
// Pure helpers are exported for tests; the DOM is touched only inside open*().
import { t as Tt } from '../i18n/index.js';
import { t as T, tx as TXp, locale } from '../i18n/index.js';
import { TROOPS, TROOP_CLASSES, CLASS_NAMES } from '../data/troops.js';
import { SKILL_INDEX } from '../data/skills.js';
import { NOTABLE_TYPES, RELATION_BANDS, relationBand } from '../data/flavor.js';
import { renderPortrait } from '../gfx/portrait.js';
import { renderShield } from '../gfx/heraldry.js';
import { corpsBanner } from '../sim/corps.js';
import { troopCount } from '../sim/game.js';
import { honorSlot, femaleNotableSlot } from '../sim/standing.js';
import { exchangeList, ransomFor, freeCaptive } from '../sim/captives.js';
import { hasDog } from '../sim/hunt.js';
import { taleLine, openTale } from './tales.js';
import { veteransOf, syncVeterans, veteranTitle, veteranTip, SCARS } from '../sim/veterans.js';
import audio from '../audio/audio.js';
import {
  playerHero, playerParty, playerClan, roleHolder, perkEffects, openSlots, playerRecruitCost, partyLimit, recruit, upgradeTroops, upgradeable, dismiss,
  ransomValue, sellPrisoners, wageBreakdown, incomeBreakdown, moraleBreakdown, foodDays, foodDaysText,
} from '../sim/player.js';
import { ensureTradeCss, troopBadge, glyphURL } from './trade.js';

const HAS_DOM = () => typeof document !== 'undefined' && typeof window !== 'undefined';
const U = HAS_DOM() ? await import('./ui.js') : {};
const { el, panel, breakdown, toast, choice, bar, canvasCopy, clear, hideTip, stars } = U;
const fmt = U.fmt || (n => String(Math.round(n)));
const sign = U.sign || (n => (n >= 0 ? '+' : '−') + fmt(Math.abs(n)));
const sfx = n => { try { audio.sfx(n); } catch (e) { /* optional */ } };

// =====================================================================================
// Pure helpers
// =====================================================================================
export const ROLES = [
  { id: 'quartermaster', name: 'Levazımcı', skill: 'steward', desc: 'Kilerin ve ücret defterinin düzeni.' },
  { id: 'scout', name: 'İzci', skill: 'scouting', desc: 'Yol bulmak, iz sürmek, ufku okumak.' },
  { id: 'surgeon', name: 'Cerrah', skill: 'medicine', desc: 'Yaralıların iyileşmesini o yönetir.' },
  { id: 'engineer', name: 'Mühendis', skill: 'engineering', desc: 'Kuşatma aletleri ve ordugâh işleri.' },
];
export function roleOf(g, heroId) { const r = g.player.roles || {}; return Object.keys(r).find(k => r[k] === heroId) || null; }
// Assign `role` to heroId (null role clears). One hero per role and one role per hero.
export function assignRole(g, heroId, role) {
  const r = (g.player.roles ||= { quartermaster: null, scout: null, surgeon: null, engineer: null });
  for (const k of Object.keys(r)) if (r[k] === heroId) r[k] = null;
  if (role) r[role] = heroId;
  return r;
}
export { roleHolder };
// Mirrors player.js upgradeTroops' price so the button never lies.
export function upgradeCostOf(fromId, toId, g) {
  const base = TROOPS[fromId]?.upgradeCost || 10;
  return g ? Math.max(1, Math.round(base * Math.max(0.5, 1 + (perkEffects(g).upgradeCost || 0)))) : base;
}
export function groupByClass(stacks) {
  const out = [];
  for (const cls of TROOP_CLASSES) {
    const list = stacks.filter(s => (TROOPS[s.id]?.cls || 'inf') === cls).sort((a, b) => (TROOPS[b.id]?.tier || 0) - (TROOPS[a.id]?.tier || 0) || b.count - a.count);
    if (list.length) out.push({ cls, name: CLASS_NAMES[cls] || cls, list, count: list.reduce((a, s) => a + s.count, 0) });
  }
  const unknown = stacks.filter(s => !TROOP_CLASSES.includes(TROOPS[s.id]?.cls));
  if (unknown.length) out.push({ cls: 'other', name: 'Diğer', list: unknown, count: unknown.reduce((a, s) => a + s.count, 0) });
  return out;
}
// Upgrade every stack that has a single upgrade path. Returns {n, spent}.
export function upgradeAllSingle(g) {
  const p = playerParty(g); let n = 0, spent = 0;
  for (const st of p.troops.slice()) {
    const tr = TROOPS[st.id]; if (!tr || tr.upgrades.length !== 1) continue;
    const ready = upgradeable(p, st); if (!ready) continue;
    const before = g.player.gold; const k = upgradeTroops(g, st.id, tr.upgrades[0], ready);
    n += k; spent += before - g.player.gold;
  }
  return { n, spent };
}
// Slot gating: how many slots are open and what each locked slot needs.
export function slotFactors(g, n) {
  const rel = n.relation || 0;
  const s = g.settlements[n.settlement];
  const sameRealm = g.playerKingdomId() && s && g.kingdomOfSettlement(s)?.id === g.playerKingdomId() ? 1 : 0;
  const lead = Math.floor((playerHero(g)?.skills?.leadership || 0) / 75);
  return [['Taban', 1], ['İlişki (her 20 puanda +1)', Math.floor(rel / 20)], ['Aynı krallık', sameRealm], ['Önderlik (her 75 puanda +1)', lead],
    ['Nüfuzlu eşraf (200+)', n.power > 200 ? 1 : 0], ['Paralı askerlik', g.player.mercenaryOf ? 1 : 0],
    ['Adın (onur)', honorSlot(g)], ['Kadın eşrafla güven', femaleNotableSlot(g, n)]];
}
export function slotRequirement(g, n, i) {
  const open = openSlots(g, n);
  if (i < open) return { open: true };
  // The clamped zero-relation count loses bonuses above six and penalties below zero.
  // The simulation only changes its relation contribution at multiples of twenty.
  let need = -100;
  while (need <= 100 && openSlots(g, { ...n, relation: need }) <= i) need += 20;
  if (need > 100) return { open: false, need, text: 'İlişki tek başına yetmez: önderliğini geliştir ya da bu yerin krallığına bağlan.' };
  return { open: false, need, text: Tt('Bu sırayı açmak için ilişkiniz en az {p1} olmalı (şimdi {p2}).', { p1: need, p2: n.relation || 0 }) };
}
// Recruit every available, affordable volunteer; stops at the party limit.
export function recruitAll(g, sim, notables, { respectLimit = true } = {}) {
  let n = 0, spent = 0;
  const lim = partyLimit(g, sim).total, p = playerParty(g);
  for (const nb of notables) {
    const open = openSlots(g, nb);
    for (let i = 0; i < Math.min(open, nb.slots.length); i++) {
      const id = nb.slots[i]; if (!id) continue;
      if (respectLimit && troopCount(p) >= lim) return { n, spent, full: true };
      const c = playerRecruitCost(g, id);
      if (g.player.gold < c) continue;
      if (recruit(g, nb, i)) { n++; spent += c; }
    }
  }
  return { n, spent, full: false };
}
// A recruit may raise leadership, changing later prices and open slots. Run the
// same transaction on copies of just the state modified by recruit().
function previewRecruitment(g, sim, notables) {
  const h = playerHero(g), p = playerParty(g);
  const preview = Object.assign(Object.create(g), {
    player: { ...g.player },
    heroes: { ...g.heroes, [h.id]: { ...h, skills: { ...h.skills }, skillXp: { ...h.skillXp } } },
    parties: { [p.id]: { ...p, troops: p.troops.map(t => ({ ...t })) } },
    notify() {},
  });
  return recruitAll(preview, sim, notables.map(nb => ({ ...nb, slots: nb.slots.slice() })));
}

export function notableTypeName(t) { return NOTABLE_TYPES.find(x => x.id === t)?.name || 'Eşraf'; }
export function relationName(rel) { const id = relationBand(rel || 0); return RELATION_BANDS.find(b => b.id === id)?.name || ''; }
function partyStats(g, sim) {
  const p = playerParty(g);
  const lim = partyLimit(g, sim);
  const wages = wageBreakdown(g), income = incomeBreakdown(g, sim);
  const net = wages.reduce((a, r) => a + r[1], 0) + income.reduce((a, r) => a + r[1], 0);
  const mor = moraleBreakdown(g, sim);
  return {
    men: troopCount(p), wounded: p.troops.reduce((a, t) => a + t.wounded, 0), limit: lim, wages, income, net, morale: Math.round(p.morale), moraleTarget: mor,
    food: foodDays(g), speed: sim.partySpeed(p), prisoners: p.prisoners.reduce((a, t) => a + t.count, 0) + (g.player.prisonerHeroes || []).filter(id => g.heroes[id]).length,
  };
}

// =====================================================================================
// DOM bits
// =====================================================================================
function portraitOf(g, h, size = 64) {
  try {
    const src = renderPortrait(h.genes, { size: size * 2, culture: h.culture, female: h.female, age: h.birthDay != null ? g.age(h) : (h.age || 30), attire: { tier: Math.min(6, 1 + Math.floor((h.level || 1) / 6)) } });
    const c = canvasCopy(src, size * 2, size * 2, 'pt-portrait');
    c.style.width = c.style.height = size + 'px';
    return c;
  } catch (e) { return el('div.pt-portrait.blank', { style: { width: size + 'px', height: size + 'px' } }); }
}
function lockIcon(size = 18) {
  return el('img.pt-lock', { width: size, height: size, alt: '', draggable: 'false', src: glyphURL('lock', size, c => {
    c.beginPath(); c.arc(16, 13, 6.5, Math.PI, 0); c.strokeStyle = '#15130f'; c.lineWidth = 4.6; c.stroke(); c.strokeStyle = '#8a8f90'; c.lineWidth = 2.6; c.stroke();
    c.beginPath(); c.rect(7, 13, 18, 15); c.fillStyle = '#b8903e'; c.fill(); c.strokeStyle = '#15130f'; c.lineWidth = 1.3; c.stroke();
    c.beginPath(); c.arc(16, 19.5, 2.2, 0, 7); c.fillStyle = '#15130f'; c.fill(); c.fillRect(15.2, 20, 1.6, 4.5);
  }) });
}
function troopTip(id, extra = null) {
  const t = TROOPS[id]; if (!t) return el('div', {}, '?');
  return el('div.pt-ttip', {},
    el('div.pt-ttip__h', {}, troopBadge(t, 36), el('div', {}, el('h4', {}, t.name), el('div.muted', {}, `${CLASS_NAMES[t.cls] || ''} · ${t.tier}. kademe`, t.noble ? ' · soylu' : ''))),
    el('div.pt-ttip__stats', {}, [['Can', t.hp], ['Saldırı', t.atk], ['Savunma', t.def], ['Menzil', t.rng || '—'], ['Ücret', t.wage + '/gün']].map(([l, v]) => el('span', {}, el('i', {}, l), el('b', {}, String(v))))),
    t.desc ? el('p.pt-ttip__d', {}, t.desc) : null,
    extra);
}
// A little tree: the stack's troop, its upgrade targets and their descendants.
function treeTip(fromId, highlight) {
  const lines = [];
  const walk = (id, depth, seen) => {
    const t = TROOPS[id]; if (!t || seen.has(id) || depth > 5) return; seen.add(id);
    lines.push(el('div.pt-tree__n' + (id === highlight ? '.hi' : '') + (id === fromId ? '.from' : ''), { style: { paddingLeft: depth * 14 + 'px' } },
      depth ? el('span.pt-tree__br', {}, '└') : null, troopBadge(t, 18), el('span', {}, t.name), stars(t.tier, 6), el('span.muted', {}, CLASS_NAMES[t.cls] || '')));
    for (const u of t.upgrades || []) walk(u, depth + 1, seen);
  };
  walk(fromId, 0, new Set());
  const to = TROOPS[highlight];
  return el('div.pt-tree', {}, el('div.pt-tree__t', {}, 'Terfi ağacı'), lines,
    to ? el('div.pt-tree__f', {}, Tt('{p1}: can {p2}, saldırı {p3}, savunma {p4}{p5}, ücret {p6}/gün.', { p1: to.name, p2: to.hp, p3: to.atk, p4: to.def, p5: to.rng ? ', menzil ' + to.rng : '', p6: to.wage })) : null);
}
function nOf(ev, max) { return ev.ctrlKey || ev.metaKey ? max : ev.shiftKey ? Math.min(5, max) : Math.min(1, max); }
function statCell(label, value, tipContent, cls = '') {
  return el('div.pt-stat' + (cls ? '.' + cls : ''), { tip: tipContent }, el('span.pt-stat__l', {}, label), el('span.pt-stat__v', {}, value));
}

// =====================================================================================
// openParty
// =====================================================================================
export function openParty(ctx) {
  if (!HAS_DOM()) return null;
  ensureTradeCss();
  const { g, sim } = ctx;
  const p0 = playerParty(g), clan = playerClan(g);
  const pan = panel('Bölük', { wide: true, cls: 'pt-panel', sub: clan ? T('{c} bayrağı altında', { c: clan.name }) : '', onClose: () => { hideTip(); ctx.refresh && ctx.refresh(); } });
  pan.body.classList.add('pt-body');
  const head = el('div.pt-head'), main = el('div.pt-main'), side = el('div.pt-side');
  const troopsBox = el('div.pt-troops'), compBox = el('div.pt-comps'), prisBox = el('div.pt-pris');
  main.append(troopsBox); side.append(compBox, prisBox);
  pan.body.append(head, el('div.pt-grid', {}, main, side));
  const changed = () => { hideTip(); try { ctx.refresh && ctx.refresh(); } catch (e) { console.error(e); } render(); };
  render(); sfx('open');
  return pan;

  function render() {
    const sc = [troopsBox.scrollTop, side.scrollTop];
    renderHead(); renderTroops(); renderComps(); renderPrisoners();
    troopsBox.scrollTop = sc[0]; side.scrollTop = sc[1];
  }

  function renderHead() {
    const S = partyStats(g, sim);
    const over = S.men > S.limit.total;
    clear(head).append(
      statCell('Asker', el('span', { class: over ? 'neg' : '' }, `${fmt(S.men)} / ${fmt(S.limit.total)}`), () => el('div', {},
        breakdown('Bölük sınırı', S.limit.rows, S.limit.total), over ? el('div.neg', {}, 'Sınırı aştın: kalabalık morali düşürür.') : null), over ? 'warn' : ''),
      statCell('Yaralı', fmt(S.wounded), 'Yaralılar savaşa katılmaz ve terfi edemez. Cerrahın hekimliği iyileşmeyi hızlandırır.'),
      statCell('Günlük', el('span', { class: S.net < 0 ? 'neg' : 'pos' }, sign(S.net)), () => breakdown('Günlük gelir ve gider', [...S.income, ...S.wages], S.net, ' altın')),
      statCell('Moral', el('span', {}, el('b', { class: S.morale < 30 ? 'neg' : S.morale > 70 ? 'pos' : '' }, String(S.morale)), el('span.muted', {}, ` → ${S.moraleTarget.total}`)),
        () => el('div', {}, breakdown('Moral hedefi', S.moraleTarget.rows, S.moraleTarget.total), el('div.muted', {}, 'Moral her gün hedefine doğru en çok 6 puan yaklaşır.'))),
      statCell('Erzak', el('span', { class: S.food < 3 ? 'neg' : '' }, foodDaysText(S.food)), 'Yanındaki yiyeceğin bölüğü ve esirleri kaç gün doyuracağı.'),
      statCell('Hız', S.speed.toFixed(1), 'Bölüğün haritadaki yürüyüş hızı. Atlılar hızlandırır; kalabalık, yaralılar, esirler ve gece yavaşlatır.'),
      statCell('Esir', fmt(S.prisoners), 'Zincirdeki tutsaklar.'),
      statCell('Kese', el('span.tr-gold', {}, el('i.tr-coin'), fmt(g.player.gold)), 'Terfiler ve askerlik ücretleri buradan ödenir.'),
      el('div.pt-head__acts', {}, el('button.sk-btn.small.green', { tip: 'Tek terfi yolu olan bütün hazır askerleri terfi ettir.', onclick: () => {
        const r = upgradeAllSingle(g);
        if (!r.n) { sfx('error'); toast('Terfiye hazır (ya da parası yetecek) asker yok.', 'war'); return; }
        sfx('levelup'); toast(Tt('{p1} asker terfi etti ({p2} altın).', { p1: fmt(r.n), p2: fmt(r.spent) }), 'good'); changed();
      } }, 'Hazırları terfi ettir')));
  }

  function renderTroops() {
    const p = playerParty(g), hero = playerHero(g);
    clear(troopsBox);
    troopsBox.append(el('div.pt-lead', {}, portraitOf(g, hero, 44), el('div', {}, el('b', {}, hero.name), el('div.muted', {}, Tt('Bölük komutanı · {p1}. seviye', { p1: hero.level || 1 }))),
      el('div.pt-hp', { tip: Tt('Sağlık: {p1}/100', { p1: Math.round(hero.hp ?? 100) }) }, bar(hero.hp ?? 100, 100, (hero.hp ?? 100) < 35 ? 'red' : 'green'))));
    const groups = groupByClass(p.troops);
    if (!groups.length) troopsBox.append(el('div.tr-empty', {}, 'Bölüğünde tek asker yok. Köylerden ve şehirlerden gönüllü topla.'));
    for (const gr of groups) {
      troopsBox.append(el('div.pt-cls', {}, el('span', {}, gr.name), el('span.muted', {}, fmt(gr.count))));
      for (const st of gr.list) troopsBox.append(troopRow(p, st));
    }
  }
  function troopRow(p, st) {
    const t = TROOPS[st.id] || { name: st.id, tier: 1, upgrades: [], xpToUpgrade: 0 };
    const ready = upgradeable(p, st);
    const corps = t.corps && t.corps === g.player.corps?.school ? g.player.corps : null;
    const need = t.xpToUpgrade || 0;
    const progress = need ? Math.min(1, (st.xp % need) / need) : 1;
    const ups = (t.upgrades || []).map(to => {
      const T = TROOPS[to]; const cost = upgradeCostOf(st.id, to, g);
      const can = ready > 0 && g.player.gold >= cost;
      return el('button.pt-up' + (can ? '' : '.off'), { 'aria-disabled': can ? null : 'true', tip: () => treeTip(st.id, to), onclick: ev => {
        if (!ready) { sfx('error'); toast(st.wounded >= st.count ? 'Yaralılar terfi edemez.' : 'Henüz yeterli deneyim yok.', 'war'); return; }
        const k = upgradeTroops(g, st.id, to, nOf(ev, ready));
        if (!k) { sfx('error'); toast('Kesen terfi akçesine yetmiyor.', 'war'); return; }
        sfx('levelup'); toast(`${k} ${t.name} → ${T.name}`, 'good'); changed();
      } }, el('span.pt-up__arrow', {}, '➜'), troopBadge(T, 18), el('span.pt-up__n', {}, T?.name || to), el('span.pt-up__c', {}, el('i.tr-coin'), fmt(cost)));
    });
    const healthy = st.count - st.wounded;
    return el('div.pt-row', {},
      el('span.tr-icobox', { tip: () => troopTip(st.id) }, corps ? canvasCopy(renderShield(corpsBanner(corps), 64), 32, 32) : troopBadge(t, 32)),
      el('div.pt-row__name', { tip: () => troopTip(st.id) }, el('b', {}, t.name), corps ? el('small.df-note', { text: corps.name, style: { overflowWrap: 'anywhere' } }) : null, el('span.pt-row__sub', {}, stars(t.tier, 6), t.noble ? el('span.pt-noble', {}, 'soylu') : null)),
      el('div.pt-row__count', {}, el('b', {}, fmt(st.count)), st.wounded ? el('span.neg', { tip: Tt('{p1} yaralı, {p2} sağlam', { p1: st.wounded, p2: healthy }) }, (' ' + Tt('({p1} yaralı)', { p1: st.wounded }))) : null),
      el('div.pt-row__xp', { tip: need ? Tt('Deneyim havuzu: {p1} · her terfi {p2} ister · {p3} asker hazır', { p1: fmt(st.xp), p2: fmt(need), p3: ready }) : 'Bu asker en yüksek kademede.' },
        need ? bar(progress * 100, 100, ready ? 'green' : '') : el('span.muted', {}, 'son kademe'), need && ready ? el('span.pt-ready', {}, Tt('{p1} hazır', { p1: ready })) : null),
      el('div.pt-row__ups', {}, ups),
      el('button.pt-x', { tip: 'Ayır: tık 1 · Shift 5 · Ctrl hepsi', onclick: async ev => {
        const n = nOf(ev, st.count);
        if (n > 5) { const ok = await choice('Askerleri ayır', Tt('<p>{p1} {p2} bölükten ayrılıp evlerine dönecek. Emin misin?</p>', { p1: n, p2: t.name }), [{ label: 'Ayır', danger: true, value: true }, { label: 'Vazgeç', value: false }]); if (!ok) return; }
        dismiss(g, st.id, n); sfx('page'); changed();
      } }, '✕'));
  }

  function renderComps() {
    clear(compBox);
    compBox.append(el('div.sk-section', {}, 'Yoldaşlar ve Görevler'));
    const roles = el('div.pt-roles');
    for (const R of ROLES) {
      const h = roleHolder(g, R.id), assigned = !!g.player.roles?.[R.id] && h && !h.isPlayer;
      const sk = h?.skills?.[R.skill] || 0;
      const deputy = !assigned && g.heroes[g.player.roles?.[R.id]];
      const note = deputy ? (locale().startsWith('en') ? 'Temporarily covering for ' : 'Geçici olarak yerine baktığın kişi · ') + deputy.name : null;
      roles.append(el('div.pt-role' + (assigned ? '.set' : ''), { tip: Tt('{p1} Atanmamışsa bu işi sen üstlenirsin. Beceri: {p2}.', { p1: R.desc, p2: SKILL_INDEX[R.skill]?.name || R.skill }) },
        el('span.pt-role__n', {}, R.name), el('span.pt-role__h', {}, assigned ? h.name : 'Sen'), el('span.pt-role__s', { tip: note }, `${TXp(SKILL_INDEX[R.skill]?.name || '')} ${sk}`, deputy ? ' ⏳' : null)));
    }
    compBox.append(roles);
    syncVeterans(g, playerParty(g));
    const vets = veteransOf(g);
    if (vets.length) {
      compBox.append(el('div.sk-section', {}, 'Adlı kıdemliler'), el('div.pt-vets', {}, vets.map(v => el('div.pt-vet' + (v.scar ? '.scar' : ''), { tip: veteranTip(v) },
        el('b', {}, veteranTitle(v)), el('span.muted', {}, (' ' + Tt('· {p1} · {p2} savaş', { p1: TXp(TROOPS[v.troop]?.name || ''), p2: v.battles }))), v.scar ? el('span.pt-vet__s', {}, ` · ${SCARS[v.scar].name}`) : null))));
    }
    if (ctx.openDefter && (vets.length || g.player.riseHeroes?.length)) {
      compBox.append(el('button.sk-btn.small', { onclick: () => { pan.close(); ctx.openDefter('rise'); } },
        locale().startsWith('en') ? 'Veterans · Oaths and grants' : 'Gaziler · Yemin ve dirlik'));
    }
    if (hasDog(g)) { const d = g.player.dog; compBox.append(el('div.sk-section', {}, 'Köpek'), el('div.pt-vets', {}, el('div.pt-vet', { tip: 'Gece biraz daha uzağı sezersin, avda iz bulur, haydutlar köpekli ordugâha daha zor yanaşır. Bölüğe küçük bir moral.' }, el('b', {}, d.name), el('span.muted', {}, (' ' + Tt('· {p1} · {p2} köyünden', { p1: d.look, p2: d.from })))))); }
    const comps = (g.player.companions || []).map(id => g.heroes[id]).filter(h => h && h.alive !== false);
    if (!comps.length) { compBox.append(el('div.tr-empty', {}, 'Yanında yoldaş yok. Şehir hanlarında iş arayan maceracılar bulunur.')); return; }
    for (const h of comps) {
      const cur = roleOf(g, h.id);
      const sel = el('select.pt-sel', { 'aria-label': h.name + ' · ' + (locale().startsWith('en') ? 'Role' : 'Görev') },
        el('option', { value: '' }, locale().startsWith('en') ? '— no role —' : '— görev yok —'),
        ROLES.map(R => el('option', { value: R.id, selected: cur === R.id ? true : null }, `${TXp(R.name)} (${TXp(SKILL_INDEX[R.skill]?.name || '')} ${h.skills?.[R.skill] || 0})`)));
      sel.addEventListener('change', () => {
        const role = sel.value || null;
        const prev = role && g.player.roles?.[role] && g.heroes[g.player.roles[role]];
        assignRole(g, h.id, role); sfx('seal');
        if (role) toast(Tt('{p1} artık {p2}.{p3}', { p1: h.name, p2: ROLES.find(r => r.id === role).name, p3: prev && prev.id !== h.id ? (' ' + Tt('({p1} görevden alındı)', { p1: prev.name })) : '' }), 'good');
        changed();
      });
      const top = Object.entries(h.skills || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
      compBox.append(el('div.pt-comp', {},
        portraitOf(g, h, 56),
        el('div.pt-comp__m', {},
          el('div.pt-comp__n', {}, el('b', {}, h.name), h.title ? el('span.muted', {}, ' · ' + h.title) : null),
          (() => { const tl = taleLine(g, h); return tl ? el('div.pt-comp__tale' + (h.tale.stage === 'done' ? '.done' : ''), { onclick: h.tale.stage === 'done' ? null : () => openTale(ctx, h.id), tip: h.tale.stage === 'done' ? null : 'Konuşmak için tıkla' }, '✧ ' + tl) : null; })(),
          el('div.pt-comp__s', {}, Tt('{p1}. seviye', { p1: h.level || 1 }) + ' · ', top.map(([k, v]) => el('span.sk-chip', {}, `${SKILL_INDEX[k]?.name || k} ${v}`))),
          el('div.pt-comp__r', {}, el('div.pt-hp', { tip: Tt('Sağlık: {p1}/100', { p1: Math.round(h.hp ?? 100) }) }, bar(h.hp ?? 100, 100, (h.hp ?? 100) < 35 ? 'red' : 'green')), sel))));
    }
  }

  async function decide(h) {
    const candidates = exchangeList(g, h);
    const action = await choice(h.name, 'Esirin akıbetine karar ver.', [
      { label: Tt('Fidye iste · {gold} altın', { gold: ransomFor(g,h) }), value: 'ransom' },
      { label: 'Esir takası', value: 'exchange', disabled: !candidates.length, tip: 'Karşı taraf senin hanenden ya da diyarından kimseyi tutmuyor.' },
      { label: 'Salıver · İlişki +20', value: 'release' },
      { label: 'Vazgeç', value: null },
    ], { portrait: portraitOf(g,h,100) });
    const other = action === 'exchange' ? await choice('Esir takası', 'Kimin dönmesini istersin?',
      [...candidates.map(x => ({ label: x.name + ' · ' + g.clans[x.clan].name, value: x })), { label: 'Vazgeç', value: null }]) : null;
    if (freeCaptive(g,h,action,other)) changed();
  }
  function renderPrisoners() {
    const p = playerParty(g);
    clear(prisBox);
    const base = p.prisoners.reduce((a, t) => a + ransomValue(t.id) * t.count, 0);
    const total = Math.round(base * (1 + Math.max(0, perkEffects(g).ransom || 0)));
    const here = p.inSettlement && g.settlements[p.inSettlement];
    prisBox.append(el('div.sk-section', {}, 'Tutsaklar'));
    const ph = (g.player.prisonerHeroes || []).map(id => g.heroes[id]).filter(Boolean);
    if (ph.length) prisBox.append(el('div.pt-phs', {}, ph.map(h => el('button.sk-btn.pt-ph', { onclick: () => decide(h), tip: Tt('{p1}{p2}. Soylu tutsaklar pazarlıkla ya da fidyeyle serbest kalır.', { p1: h.name, p2: g.clans[h.clan] ? ' · ' + TXp(g.clans[h.clan].name) : '' }) }, portraitOf(g, h, 36), el('span', {}, h.name), ' · ', 'Karar ver'))));
    if (ph.length && !p.prisoners.length) return;
    if (!p.prisoners.length) { prisBox.append(el('div.tr-empty', {}, 'Zincirde kimse yok.')); return; }
    prisBox.append(el('div.pt-pris__sum', {}, el('span', {}, (Tt('{p1} tutsak · fidye değeri', { p1: fmt(p.prisoners.reduce((a, t) => a + t.count, 0)) }) + ' ')), el('span.tr-gold', {}, el('i.tr-coin'), fmt(total)),
      total > base ? el('small.pos', {}, TXp('Yetenekler') + ' +' + fmt(total - base)) : null,
      here?.kind === 'town' ? el('button.sk-btn.small.primary', { tip: Tt('{p1} fidyecilerine bütün tutsakları sat.', { p1: here.name }), onclick: () => {
        const r = sellPrisoners(g); sfx('coins'); toast(Tt('{p1} tutsak fidyecilere satıldı: +{p2} altın.', { p1: fmt(r.n), p2: fmt(r.total) }), 'good'); changed();
      } }, 'Fidyecilere sat') : el('span.muted.pt-pris__hint', {}, 'Bir şehirde fidyecilere satabilirsin.')));
    for (const st of p.prisoners.slice().sort((a, b) => (TROOPS[b.id]?.tier || 0) - (TROOPS[a.id]?.tier || 0))) {
      const t = TROOPS[st.id] || { name: st.id, tier: 1 };
      const rv = ransomValue(st.id);
      prisBox.append(el('div.pt-row.pris', {},
        el('span.tr-icobox', { tip: () => troopTip(st.id) }, troopBadge(t, 28)),
        el('div.pt-row__name', {}, el('b', {}, t.name), el('span.pt-row__sub', {}, stars(t.tier || 1, 6))),
        el('div.pt-row__count', {}, el('b', {}, '×' + fmt(st.count))),
        el('div.pt-row__ransom', { tip: Tt('Kişi başı {p1} altın', { p1: fmt(rv) }) }, el('span.tr-gold', {}, el('i.tr-coin'), fmt(rv * st.count))),
        el('button.sk-btn.small', { tip: 'Serbest bırak: tık 1 · Shift 5 · Ctrl hepsi. Merhamet yolunu seçenler bunu hatırlar.', onclick: ev => {
          dismiss(g, st.id, nOf(ev, st.count), true); sfx('door'); changed();
        } }, 'Salıver')));
    }
  }
}

// =====================================================================================
// openRecruit
// =====================================================================================
export function openRecruit(ctx, settlement) {
  if (!HAS_DOM() || !settlement) return null;
  ensureTradeCss();
  const { g, sim } = ctx;
  const pan = panel('Gönüllüler', { cls: 'rc-panel', sub: Tt('{p1} eşrafı', { p1: settlement.name }), onClose: () => { hideTip(); ctx.refresh && ctx.refresh(); } });
  pan.body.classList.add('rc-body');
  const head = el('div.rc-head'), grid = el('div.rc-grid');
  pan.body.append(head, grid);
  const changed = () => { hideTip(); try { ctx.refresh && ctx.refresh(); } catch (e) { console.error(e); } render(); };
  render(); sfx('open');
  return pan;

  function bulk(notables, cls) {
    const quote = previewRecruitment(g, sim, notables);
    const label = locale().startsWith('en') ? `Recruit ${fmt(quote.n)}` : `${fmt(quote.n)} gönüllü al`;
    const limit = quote.full ? 'Bölük sınırına ulaştın.' : 'Kesen yetmiyor ya da gönüllü kalmadı.';
    return el('button.sk-btn.' + cls, {
      disabled: quote.n ? null : true, tip: quote.n ? null : limit,
      onclick: () => {
        const r = recruitAll(g, sim, notables);
        if (!r.n) { sfx('error'); toast(limit, 'war'); return; }
        sfx('drum'); toast(Tt('{p1} gönüllü sancağına katıldı ({p2} altın).{p3}', { p1: fmt(r.n), p2: fmt(r.spent), p3: r.full ? TXp(' Bölük sınırına ulaştın.') : '' }), 'good'); changed();
      },
    }, quote.n ? label : limit, quote.n ? ' · ' + Tt('{p1} altın', { p1: fmt(quote.spent) }) : null);
  }

  function render() {
    const p = playerParty(g), lim = partyLimit(g, sim).total, men = troopCount(p);
    const notables = settlement.notables || [];
    const avail = notables.reduce((a, n) => a + n.slots.slice(0, openSlots(g, n)).filter(Boolean).length, 0);
    clear(head).append(
      statCell('Asker', el('span', { class: men >= lim ? 'neg' : '' }, `${fmt(men)} / ${fmt(lim)}`), () => breakdown('Bölük sınırı', partyLimit(g, sim).rows, lim), men >= lim ? 'warn' : ''),
      statCell('Kese', el('span.tr-gold', {}, el('i.tr-coin'), fmt(g.player.gold)), 'Her gönüllüye bir defalık bağlanma akçesi ödenir.'),
      statCell('Hazır', fmt(avail), 'Sana açık sıralarda bekleyen gönüllüler. Eşraf her gün yeni gönüllü bulabilir; bekleyenler zamanla tecrübe kazanır.'),
      el('div.pt-head__acts', {}, bulk(notables, 'primary')));
    clear(grid);
    if (!notables.length) { grid.append(el('div.tr-empty', {}, 'Burada sözü geçen kimse yok.')); return; }
    for (const n of notables) grid.append(card(n));
  }

  function card(n) {
    const open = openSlots(g, n), rel = n.relation || 0;
    const relPct = (rel + 100) / 2;
    const slots = el('div.rc-slots');
    for (let i = 0; i < 6; i++) {
      const id = n.slots[i] || null, t = id && TROOPS[id];
      if (i >= open) {
        const req = slotRequirement(g, n, i);
        slots.append(el('div.rc-slot.locked', { tip: () => el('div', {}, el('b', {}, 'Kapalı sıra'), el('div', {}, req.text), breakdown('Açık sıralar', slotFactors(g, n), open)) },
          t ? troopBadge(t, 30) : el('span.rc-slot__void'), lockIcon(16), el('span.rc-slot__n', {}, t ? t.name : '—')));
        continue;
      }
      if (!t) { slots.append(el('div.rc-slot.empty', { tip: 'Bu sırada bekleyen yok. Yarın yeni biri gelebilir.' }, el('span.rc-slot__void'), el('span.rc-slot__n.muted', {}, 'boş'))); continue; }
      const cost = playerRecruitCost(g, id), can = g.player.gold >= cost;
      slots.append(el('button.rc-slot.ready' + (can ? '' : '.poor'), { tip: () => troopTip(id, el('div.pt-ttip__cost', {}, 'Bağlanma akçesi: ', el('span.tr-gold', {}, el('i.tr-coin'), fmt(cost)))), onclick: ev => {
        if (!recruit(g, n, i)) { sfx('error'); toast('Kesende yeterli altın yok.', 'war'); return; }
        sfx('drum');
        const p = playerParty(g), lim = partyLimit(g, sim).total;
        if (troopCount(p) > lim) toast('Bölük sınırını aştın: kalabalık morali düşürür.', 'war');
        changed();
      } }, troopBadge(t, 30), el('span.rc-slot__n', {}, t.name), el('span.rc-slot__t', {}, stars(t.tier, 6)), el('span.rc-slot__c', { class: can ? '' : 'neg' }, el('i.tr-coin'), fmt(cost))));
    }
    const mine = n.slots.slice(0, open).filter(Boolean);
    return el('div.rc-card', {},
      el('div.rc-card__top', {},
        portraitOf(g, n, 72),
        el('div.rc-card__m', {},
          el('h3', {}, n.name),
          el('div.muted', {}, notableTypeName(n.type), (' ' + Tt('· nüfuz {p1}', { p1: fmt(n.power || 0) }))),
          el('div.rc-rel', { tip: () => breakdown('Açık sıralar', slotFactors(g, n), open) },
            el('span', {}, 'İlişki'), el('div.rc-relbar', {}, el('i', { style: { left: relPct + '%' } })), el('b', { class: rel < 0 ? 'neg' : rel >= 10 ? 'pos' : '' }, `${rel > 0 ? '+' : ''}${rel}`), el('span.muted', {}, relationName(rel))),
          el('div.rc-open', {}, Tt('{p1} / 6 sıra açık', { p1: open })))),
      slots,
      mine.length > 1 ? bulk([n], 'small.block') : null);
  }
}
