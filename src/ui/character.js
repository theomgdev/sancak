// Sancak — character sheet: attributes & skills, perk trees, equipment, personality & family.
// openCharacter(ctx, heroId) works for the player, companions and (read-only) any other hero.
import { t as Tt } from '../i18n/index.js';
import { present } from '../sim/presence.js';
import { clamp } from '../core/rng.js';
import { CULTURES } from '../data/cultures.js';
import { ATTRIBUTES, ATTRIBUTE_INDEX, SKILLS, SKILL_INDEX, PERK_INDEX, MAX_ATTR, MAX_FOCUS, MAX_SKILL, describeEffect, learningLimit, learningRate, xpForLevel, characterLevelXp } from '../data/skills.js';
import { ITEMS, itemPower } from '../data/items.js';
import { SLOTS, SLOT_NAMES, slotAccepts, equipItem, unequip, heroArmor, recomputePower, perkEffects, heroExperience } from '../sim/player.js';
import { renderPortrait } from '../gfx/portrait.js';
import { ATTIRE, attireOf } from '../sim/attire.js';
import { renderBanner, renderShield, bannerColors } from '../gfx/heraldry.js';
import { t as T, tx, locale, cultTx as CXc } from '../i18n/index.js';

const HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined';
const UI = HAS_DOM ? await import('./ui.js') : null;

// =============================================================================================
// PURE HELPERS (node-safe)
// =============================================================================================
export const TRAIT_INFO = {
  honor: { name: 'Onur', neg: 'Hilekâr', pos: 'Sözüne Sadık', hint: 'Lordlar ve köy ileri gelenleri sözüne ne kadar güvenir.' },
  mercy: { name: 'Merhamet', neg: 'Acımasız', pos: 'Merhametli', hint: 'Esirlere, köylülere ve yenik düşmana nasıl davrandığın.' },
  valor: { name: 'Yiğitlik', neg: 'Temkinli', pos: 'Yiğit', hint: 'Savaşta önde mi durursun, arkada mı? Adamların bunu unutmaz.' },
  generosity: { name: 'Cömertlik', neg: 'Cimri', pos: 'Cömert', hint: 'Ganimeti, ziyafeti ve keseni ne kadar paylaştığın.' },
  calculating: { name: 'Hesap', neg: 'Fevri', pos: 'Hesapçı', hint: 'Öfkenle mi, aklınla mı karar verirsin?' },
};
export const TRAIT_IDS = Object.keys(TRAIT_INFO);
export function traitLabel(t, v) {
  const info = TRAIT_INFO[t]; if (!info) return '';
  if (!v) return 'Ne o, ne bu';
  const pole = v > 0 ? info.pos : info.neg;
  return Math.abs(v) >= 2 ? T('Çok {p}', { p: tx(pole).toLocaleLowerCase(locale()) }) : pole;
}
export function epithet(h) {
  let best = null, bv = 0;
  for (const t of TRAIT_IDS) { const v = h?.traits?.[t] || 0; if (Math.abs(v) > Math.abs(bv)) { bv = v; best = t; } }
  if (!best) return 'Adı henüz türkülere girmemiş';
  return T(Math.abs(bv) >= 2 ? '{p} diye anılır' : '{p} bilinir', { p: tx(bv > 0 ? TRAIT_INFO[best].pos : TRAIT_INFO[best].neg) });
}

export function skillView(h, sid) {
  const sk = SKILL_INDEX[sid]; if (!sk || !h) return null;
  const level = Math.floor(h.skills?.[sid] || 0), attr = h.attrs?.[sk.attr] || 0, focus = h.focus?.[sid] || 0;
  const limit = learningLimit(attr, focus), rate = learningRate(attr, focus, level);
  const lo = xpForLevel(level), hi = xpForLevel(level + 1);
  const xp = Math.max(lo, h.skillXp?.[sid] || 0);
  const pct = hi > lo ? clamp((xp - lo) / (hi - lo), 0, 1) : 1;
  const nextPerk = sk.perks.find(p => p.level > level)?.level ?? null;
  const openPerks = sk.perks.filter(p => level >= p.level && !(h.perks || []).includes(p.a.id) && !(h.perks || []).includes(p.b.id)).length;
  return { id: sid, name: sk.name, attrId: sk.attr, level, attr, focus, limit, rate, xp, lo, hi, pct, nextPerk, openPerks, capped: level >= MAX_SKILL, nearLimit: level < MAX_SKILL && level >= limit - 10 };
}
// Row states for a perk tree: chosen | barred | avail | locked
export function perkTreeState(h, sid) {
  const sk = SKILL_INDEX[sid]; if (!sk) return [];
  const level = h?.skills?.[sid] || 0, chosen = new Set(h?.perks || []);
  return sk.perks.map(p => {
    const ca = chosen.has(p.a.id), cb = chosen.has(p.b.id), reached = level >= p.level;
    const st = (mine, other) => mine ? 'chosen' : other ? 'barred' : reached ? 'avail' : 'locked';
    return { level: p.level, reached, a: { ...p.a, state: st(ca, cb) }, b: { ...p.b, state: st(cb, ca) } };
  });
}
// perkEffects() keys → describable effects
export function effectsList(table) {
  return Object.entries(table || {}).filter(([, v]) => v).map(([k, value]) => {
    const [key, cls] = k.split(':');
    return { key, cls, value, text: describeEffect(cls ? { key, cls, value } : { key, value }) };
  });
}
export function isPlayerSide(g, h) {
  if (!g?.player || !h) return false;
  return h.id === g.player.heroId || (h.clan === g.player.clan && (h.isPlayer || h.companionOf === g.player.clan || (g.player.companions || []).includes(h.id)));
}
export function familyOf(g, h) {
  const H = id => (id && g.heroes[id]) || null;
  const parents = [H(h.father), H(h.mother)].filter(Boolean);
  const spouse = H(h.spouse);
  const children = (h.children || []).map(H).filter(Boolean);
  const siblings = [];
  if (h.father || h.mother) for (const o of Object.values(g.heroes)) if (o.id !== h.id && ((h.father && o.father === h.father) || (h.mother && o.mother === h.mother))) siblings.push(o);
  return { parents, spouse, children, siblings };
}
const STAT_LABEL = { swing: 'Savuruş', thrust: 'Saplama', dmg: 'Hasar', speed: 'Hız', reach: 'Erişim', count: 'Adet', hp: 'Dayanıklılık', block: 'Savunma', armor: 'Zırh', horseSpeed: 'Koşu hızı', charge: 'Hücum' };
export const TYPE_LABEL = { '1h': 'Tek el silah', '2h': 'Çift el silah', polearm: 'Mızrak', bow: 'Yay', xbow: 'Arbalet', throw: 'Fırlatma silahı', ammo: 'Mühimmat', shield: 'Kalkan', head: 'Başlık', body: 'Gövde zırhı', hands: 'Eldiven', legs: 'Çizme', cape: 'Omuzluk', horse: 'At', harness: 'Koşum' };
export function keyStat(it) {
  if (!it) return '';
  const s = it.stats || {};
  if (['1h', '2h', 'polearm'].includes(it.type)) return `${s.dmg || Math.max(s.swing || 0, s.thrust || 0)} hasar`;
  if (['bow', 'xbow', 'throw', 'ammo'].includes(it.type)) return `${s.dmg || 0} hasar`;
  if (it.type === 'shield') return Tt('{p1} dayanıklılık', { p1: s.hp || 0 });
  if (it.type === 'horse') return Tt('{p1} hız', { p1: s.horseSpeed || s.speed || 0 });
  return Tt('{p1} zırh', { p1: s.armor || 0 });
}
// slot a carried item should go to: preferred if it fits, else an empty compatible slot, else the first compatible
export function slotFor(h, it, preferred = null) {
  if (!it) return null;
  if (preferred && slotAccepts(preferred, it)) return preferred;
  const ok = SLOTS.filter(s => slotAccepts(s, it));
  return ok.find(s => !h.equip?.[s]) || ok[0] || null;
}

// Make the slot label a real control alongside the independent remove button.
export function slotLabel(slot, item, active) {
  const text = item ? item.name : SLOT_NAMES[slot];
  return UI.el('button.skch-slot__lab', {
    dataset: { slot }, 'aria-pressed': String(active), 'aria-label': item ? tx(SLOT_NAMES[slot]) + ' · ' + tx(text) : text,
    style: { background: 'none', border: 'none', padding: '0', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' },
  }, text);
}

// little engraved icons per item type / slot (24×24, stroke only)
const ICONS = {
  '1h': '<path d="M8 16L19 5v2.5L10 16.5M6 14l4 4M8 16l-3 3"/><circle cx="4.5" cy="19.5" r="1"/>',
  '2h': '<path d="M5 21L16 7"/><path d="M13.5 4.5c3.5-1.5 7 .5 7.5 5l-4.5-1-1.5 1.8z"/>',
  polearm: '<path d="M3 21L17 7"/><path d="M17 7l1-4 3-0-1 4z"/><path d="M14 8l2 2"/>',
  bow: '<path d="M7 3c11 3 11 15 0 18"/><path d="M7 3v18M3 12h15M16 10l2 2-2 2"/>',
  xbow: '<path d="M12 5v16M4 10c4-5 12-5 16 0M4 10l8 4 8-4"/><path d="M10 21h4"/>',
  throw: '<path d="M3 20L18 5M18 5l3-2-1 4zM6 21L19 8"/>',
  ammo: '<path d="M8 9h8l-1.5 12h-5z"/><path d="M10 9L8.5 3M12 9V2M14 9l1.5-6"/>',
  shield: '<path d="M12 3l8 3c0 8-3 12-8 15-5-3-8-7-8-15z"/><path d="M12 3v18M4.6 10h14.8"/>',
  head: '<path d="M5 15c0-7 3-10 7-10s7 3 7 10z"/><path d="M12 9v8M4 15h16"/>',
  body: '<path d="M8.5 4L4 7l2 4 2-1v10h8V10l2 1 2-4-4.5-3c-1 2-6 2-7 0z"/>',
  hands: '<path d="M8 21v-9L6.5 7c.5-1 1.7-1 2.2 0L10 11V4.5c.4-1 1.6-1 2 0V11l1-6c.5-.9 1.6-.8 1.9.1L14.6 12l1.6-3c.8-.6 1.8 0 1.6 1L15.5 17v4z"/>',
  legs: '<path d="M8 3h5v11.5l6 2.2V21H8z"/><path d="M8 17h11"/>',
  cape: '<path d="M7 4c3 2 7 2 10 0l3 16c-5 2-11 2-16 0z"/><circle cx="12" cy="5" r="1.2"/>',
  horse: '<path d="M8 21l1.5-7.5C6 12 6 8 7.5 6L11 3l1 2c4 0 7 2 8 6l-2 1.5-3.5-2L15 21"/><circle cx="12.5" cy="8" r=".6"/>',
  harness: '<path d="M4 11c3 4 6 3 8 2s5-2 8 0l-1 3c-5 2-9 2-14 0z"/><path d="M8 14v5h2.5"/>',
};
const SLOT_ICON = { w0: '1h', w1: 'shield', w2: 'bow', w3: 'ammo', head: 'head', body: 'body', hands: 'hands', legs: 'legs', cape: 'cape', horse: 'horse', harness: 'harness' };
export function iconSvg(type) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[type] || ICONS.body}</svg>`; }

// =============================================================================================
// PANEL
// =============================================================================================
function ensureCss() {
  if (!HAS_DOM || document.querySelector('link[data-sk="panels-character"]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/panels-character.css'; l.dataset.sk = 'panels-character';
  document.head.append(l);
}

export function openCharacter(ctx, heroId = null) {
  if (!HAS_DOM || !UI) throw new Error('openCharacter needs a DOM');
  ensureCss();
  const { el, clear, fmt, sign, panel, tabs, tip, breakdown, toast, choice, bar, canvasCopy, hideTip } = UI;
  const g = ctx?.g; if (!g) return null;
  let h = g.heroes[heroId || g.player?.heroId]; if (!h) return null;
  const subtitle = () => h.id === g.player?.heroId ? 'Aynada gördüğün yüz, yolda kazandığın ad' : 'Yüzü, yolu ve hüneri';
  const p = panel(h.name, { wide: true, cls: 'skch', sub: subtitle() });
  let curTab = 0, selSkill = null, selSlot = null, invFilter = 'all', famInfo = null;

  const editable = () => isPlayerSide(g, h) && h.alive !== false;
  const age = x => Math.floor(typeof g.age === 'function' ? g.age(x) : 30);
  const clanOf = x => g.clans?.[x.clan] || null;
  const changed = () => { try { ctx.refresh && ctx.refresh(); } catch (e) { console.error(e); } rerender(); };
  function portraitAttire(x) {
    const c = clanOf(x), C = CULTURES[x.culture] || CULTURES.west;
    const bc = c?.banner ? bannerColors(c.banner) : null;
    const k = c && g.kingdoms?.[c.kingdom];
    return { tier: clamp(c ? (c.tier || 0) + (c.leader === x.id ? 1 : 0) : 1, 0, 6), colors: [bc?.primary || C.colors[0], bc?.secondary || C.colors[1], C.colors[2], C.colors[3]], ruler: !!(k && k.ruler === c.id && c.leader === x.id) };
  }
  function portraitOf(x, size, cls = '') {
    try {
      const src = renderPortrait(x.genes, { age: age(x), female: x.female, culture: x.culture, size, attire: portraitAttire(x), dead: x.alive === false, mood: x.alive !== false && (x.hp ?? 100) < 30 ? 'sad' : 'neutral' });
      return canvasCopy(src, size, size, cls);
    } catch (e) { return el('canvas' + (cls ? '.' + cls : ''), { width: size, height: size }); }
  }

  // ------------------------------------------------------------------------------------------
  function rerender() {
    hideTip();
    const host = p.body.querySelector('.sk-tabhost'); const sc = host ? host.scrollTop : 0;
    build();
    const nh = p.body.querySelector('.sk-tabhost'); if (nh) nh.scrollTop = sc;
  }
  function build() {
    clear(p.body);
    p.setTitle(h.name);
    p.root.querySelector('.sk-panel__sub').textContent = tx(subtitle());
    const tb = tabs([
      { label: 'Nitelikler', render: renderAttrs },
      { label: 'Yetenekler', render: renderPerks },
      { label: 'Kuşam', render: renderGear },
      { label: 'Kişilik', render: renderPersona },
    ], curTab, i => { curTab = i; });
    // badges on tabs
    const btns = tb.el.querySelectorAll('.sk-tab');
    if (editable()) {
      const pts = (h.unspentAttr || 0) + (h.unspentFocus || 0);
      if (pts && btns[0]) btns[0].append(el('span.skch-badge', {}, String(pts)));
      const perks = SKILLS.reduce((a, s) => a + (skillView(h, s.id)?.openPerks || 0), 0);
      if (perks && btns[1]) btns[1].append(el('span.skch-badge', {}, String(perks)));
    }
    p.body.append(el('div.skch-wrap', {}, renderSide(), el('div.skch-main', {}, tb.el)));
  }

  // ------------------------------------------------------------------ side / header
  function renderSide() {
    const c = clanOf(h), C = CULTURES[h.culture] || CULTURES.west, k = c && g.kingdoms?.[c.kingdom];
    const lvl = h.level || 1;
    const lo = characterLevelXp(lvl), hi = characterLevelXp(lvl + 1), xp = heroExperience(h);
    const xpPct = hi > lo ? clamp((xp - lo) / (hi - lo), 0, 1) : 1;
    const hp = clamp(h.hp ?? 100, 0, 100);
    let ban = null;
    if (c?.banner) { try { ban = canvasCopy(renderBanner(c.banner, 72, 108), 72, 108, 'skch-side__banner'); } catch (e) { ban = null; } }
    const title = h.isPlayer ? 'Hanedan reisi' : c?.leader === h.id ? CXc(h.female ? C.ladyTitle : C.lordTitle) : h.title || (h.companionOf ? 'Yoldaş' : h.isLord ? CXc(h.female ? C.ladyTitle : C.lordTitle) : 'Gezgin');
    const facts = [
      ['Güç', fmt(h.power || 0), 'Savaştaki tek başına ağırlığın: beceri, silah ve zırhın toplamı.'],
      ['Zırh', fmt(h.equip ? heroArmor(h) : 0), 'Baş, gövde, eller, bacaklar ve omuz zırhlarının toplamı.'],
      ['Seviye', String(lvl), 'Her beceri tecrübesi karakter seviyeni de besler.'],
      ['Yaş', String(age(h)), null],
    ];
    const side = el('aside.skch-side', {},
      el('div.skch-side__portrait', {}, portraitOf(h, 236, 'skch-side__face'), ban, h.alive === false ? el('div.skch-side__dead', {}, 'Rahmetli') : null),
      el('div.skch-side__name', {}, el('h3', {}, h.name), el('div.skch-side__title', {}, title), el('div.skch-side__epi', {}, epithet(h))),
      el('div.skch-side__meta', {},
        el('span', {}, CXc(C.people)),
        c ? el('span', {}, c.name) : null,
        k ? el('span', {}, k.name) : null),
      el('div.skch-meter', { tip: 'Yaraların. Dinlenince ve bir hekim yanındayken iyileşir.' }, el('span', {}, 'Can'), bar(hp, 100, 'red'), el('b', {}, Math.round(hp))),
      el('div.skch-meter', { tip: breakdown('Karakter seviyesi', [['Şimdiki tecrübe', Math.round(xp)], [Tt('{p1}. seviye için', { p1: lvl + 1 }), Math.round(hi)]], null) }, el('span', {}, 'Tecrübe'), bar(xpPct, 1), el('b', {}, Math.round(xpPct * 100) + '%')),
      el('div.skch-facts', {}, facts.map(([l, v, t]) => el('div', { tip: t }, el('b', {}, v), el('span', {}, l)))),
      editable() && (h.unspentAttr || h.unspentFocus) ? el('div.skch-points', { onclick: () => { curTab = 0; rerender(); } },
        h.unspentAttr ? el('span', {}, el('b', {}, h.unspentAttr), ' nitelik puanı') : null,
        h.unspentFocus ? el('span', {}, el('b', {}, h.unspentFocus), ' odak puanı') : null) : null,
      renderRoster());
    return side;
  }
  function renderRoster() {
    if (!g.player || !isPlayerSide(g, h)) return null;
    const ids = [g.player.heroId, ...(g.player.companions || [])].filter((id, i, a) => g.heroes[id] && a.indexOf(id) === i);
    if (ids.length < 2) return null;
    return el('div.skch-roster', {}, el('div.skch-mini', {}, 'Bölükteki kahramanlar'), el('div.skch-roster__row', {}, ids.map(id => {
      const x = g.heroes[id];
      return el('button.skch-roster__b' + (x.id === h.id ? '.on' : ''), { 'aria-label': x.name, 'aria-pressed': String(x.id === h.id), tip: x.name, onclick: () => { if (x.id === h.id) return; h = x; selSkill = null; selSlot = null; famInfo = null; build(); } }, portraitOf(x, 48));
    })));
  }

  // ------------------------------------------------------------------ tab: attributes & skills
  function renderAttrs() {
    const ed = editable();
    const wrap = el('div.skch-attrs');
    if (ed && (h.unspentAttr || h.unspentFocus)) wrap.append(el('div.skch-notice', {}, '✦ ', [
      h.unspentAttr ? T('{n} nitelik puanın', { n: h.unspentAttr }) : null, h.unspentFocus ? T('{n} odak puanın', { n: h.unspentFocus }) : null,
    ].filter(Boolean).join(' ' + T('ve') + ' '), ' ' + T('harcanmayı bekliyor. Odak, bir becerinin öğrenme hızını ve sınırını yükseltir.')));
    const grid = el('div.skch-agrid');
    for (const a of ATTRIBUTES) {
      const v = h.attrs?.[a.id] || 0;
      const canA = ed && (h.unspentAttr || 0) > 0 && v < MAX_ATTR;
      const card = el('section.skch-acard', {},
        el('header.skch-acard__h', { tip: el('div', {}, el('h4', {}, a.name), a.desc, el('div.muted', { style: { marginTop: '.3rem' } }, 'Bağlı becerilerin öğrenme hızını ve sınırını belirler.')) },
          el('div.skch-acard__code', {}, a.short),
          el('div.skch-acard__t', {}, el('b', {}, a.name), el('div.skch-pips10', {}, Array.from({ length: MAX_ATTR }, (_, i) => el('i' + (i < v ? '.on' : ''))))),
          el('div.skch-acard__v', {}, v),
          canA ? el('button.skch-plus', { title: 'Nitelik puanı harca', onclick: () => { h.attrs[a.id] = v + 1; h.unspentAttr--; toast(T('{a} {n} oldu.', { a: tx(a.name), n: v + 1 }), 'good'); changed(); } }, '+') : null),
        el('p.skch-acard__d', {}, a.desc),
        SKILLS.filter(s => s.attr === a.id).map(s => skillRow(s, ed)));
      grid.append(card);
    }
    wrap.append(grid);
    return wrap;
  }
  function skillRow(s, ed) {
    const v = skillView(h, s.id);
    const canF = ed && !v.capped && (h.unspentFocus || 0) > 0 && v.focus < MAX_FOCUS && h.focus;
    const tipFn = () => el('div.skch-tip', {},
      el('h4', {}, `${s.name} · ${v.level}`), el('div', {}, s.desc),
      el('div.sk-bd', { style: { marginTop: '.45rem' } },
        el('div.sk-bd__r', {}, el('span', {}, 'Bağlı nitelik'), el('b', {}, `${tx(ATTRIBUTE_INDEX[s.attr].name)} ${v.attr}`)),
        el('div.sk-bd__r', {}, el('span', {}, 'Odak'), el('b', {}, `${v.focus} / ${MAX_FOCUS}`)),
        el('div.sk-bd__r', {}, el('span', {}, 'Öğrenme hızı'), el('b', { class: v.rate < 0.3 ? 'neg' : 'pos' }, '×' + v.rate.toFixed(2))),
        el('div.sk-bd__r', {}, el('span', {}, 'Öğrenme sınırı'), el('b', {}, v.limit)),
        el('div.sk-bd__r', {}, el('span', {}, 'Tecrübe'), el('b', {}, v.capped ? (locale().startsWith('en') ? 'Maximum level' : 'Son seviye') : `${fmt(v.xp - v.lo)} / ${fmt(v.hi - v.lo)}`)),
        v.nextPerk ? el('div.sk-bd__r', {}, el('span', {}, 'Sonraki yetenek'), el('b', {}, v.nextPerk)) : null),
      v.nearLimit ? el('div.neg', { style: { marginTop: '.35rem' } }, 'Sınıra yaklaştın: bu beceri artık çok yavaş gelişir. Odak ya da nitelik puanı sınırı yükseltir.') : null);
    return el('div.skch-skill' + (v.nearLimit ? '.near' : '') + (v.openPerks ? '.perk' : ''), { tip: tipFn },
      el('div.skch-skill__top', {},
        el('span.skch-skill__n', { onclick: () => { selSkill = s.id; curTab = 1; rerender(); } }, s.name),
        v.openPerks ? el('span.skch-skill__perk', { tip: 'Seçilmeyi bekleyen yetenek var' }, '✦') : null,
        el('span.skch-skill__lv', {}, v.level)),
      el('div.skch-skill__mid', {},
        el('span.skch-focus', {}, Array.from({ length: MAX_FOCUS }, (_, i) => el('i' + (i < v.focus ? '.on' : '')))),
        canF ? el('button.skch-plus.small', { title: 'Odak puanı harca', onclick: e => { e.stopPropagation(); h.focus[s.id] = v.focus + 1; h.unspentFocus--; changed(); } }, '+') : null,
        el('span.skch-skill__lim', {}, T('sınır {n}', { n: v.limit }))),
      el('div.skch-xp', {}, el('i', { style: { width: (v.pct * 100).toFixed(1) + '%' } })));
  }

  // ------------------------------------------------------------------ tab: perks
  function renderPerks() {
    const ed = editable();
    if (!selSkill) { // first skill with an open pick, else the highest
      const views = SKILLS.map(s => skillView(h, s.id));
      selSkill = (views.find(v => v.openPerks) || views.slice().sort((a, b) => b.level - a.level)[0]).id;
    }
    h.perks ||= [];
    const list = el('nav.skch-plist', {}, ATTRIBUTES.map(a => el('div.skch-plist__g', {},
      el('div.skch-mini', {}, a.name),
      SKILLS.filter(s => s.attr === a.id).map(s => {
        const v = skillView(h, s.id); const n = s.perks.filter(pk => h.perks.includes(pk.a.id) || h.perks.includes(pk.b.id)).length;
        return el('button.skch-plist__b' + (s.id === selSkill ? '.on' : ''), { onclick: () => { selSkill = s.id; rerender(); } },
          el('span', {}, s.name), el('small', {}, `${n}/${s.perks.length}`), v.openPerks && ed ? el('span.skch-badge', {}, v.openPerks) : null, el('b', {}, v.level));
      }))));
    const sk = SKILL_INDEX[selSkill], v = skillView(h, selSkill), rows = perkTreeState(h, selSkill);
    const maxL = sk.perks[sk.perks.length - 1].level;
    const tree = el('div.skch-tree', { style: { '--fill': clamp(v.level / maxL, 0, 1) } });
    rows.forEach((r, i) => {
      tree.append(el('div.skch-tree__row' + (r.reached ? '.reached' : ''), { style: { animationDelay: (i * 35) + 'ms' } },
        el('div.skch-tree__lvl', {}, el('span', {}, r.level)),
        perkCard(r.a, ed), el('div.skch-tree__or', {}, 'ya da'), perkCard(r.b, ed)));
    });
    const mineAcc = {};
    for (const x of rows.flatMap(r => [r.a, r.b]).filter(x => x.state === 'chosen')) {
      const k = x.effect.cls ? `${x.effect.key}:${x.effect.cls}` : x.effect.key;
      mineAcc[k] = (mineAcc[k] || 0) + x.effect.value;
    }
    const mine = effectsList(mineAcc);
    const all = effectsList(perkEffects(g, h.id));
    const detail = el('div.skch-pdetail', {},
      el('header.skch-pdetail__h', {},
        el('div', {}, el('h3', {}, sk.name), el('p', {}, sk.desc)),
        el('div.skch-pdetail__lv', {}, el('b', {}, v.level), el('span', {}, Tt('{p1} {p2} · odak {p3}', { p1: ATTRIBUTE_INDEX[sk.attr].name, p2: v.attr, p3: v.focus })))),
      el('div.skch-pdetail__hint.muted', {}, 'Her basamakta iki yoldan yalnızca birini seçebilirsin; seçim kalıcıdır.'),
      tree,
      el('div.skch-effects', {},
        el('div', {}, el('div.skch-mini', {}, Tt('{p1} yeteneklerinin etkisi', { p1: sk.name })), mine.length ? mine.map(e => el('div.skch-eff', {}, e.text)) : el('div.muted', {}, 'Henüz seçilmiş bir yetenek yok.')),
        el('div', {}, el('div.skch-mini', {}, 'Tüm yeteneklerinin toplamı'), all.length ? all.map(e => el('div.skch-eff', {}, e.text)) : el('div.muted', {}, '—'))));
    return el('div.skch-perks', {}, list, detail);
  }
  function perkCard(pk, ed) {
    const st = pk.state;
    const label = { chosen: 'Seçildi', barred: 'Kapandı', avail: ed ? 'Seç' : 'Açık', locked: Tt('{p1} gerekir', { p1: PERK_INDEX[pk.id]?.level ?? '' }) }[st];
    return el('button.skch-perk.' + st, {
      disabled: st === 'avail' && ed ? null : true,
      onclick: async () => {
        const other = PERK_INDEX[PERK_INDEX[pk.id].other];
        const ok = await choice('Yetenek seç', Tt('<p><em>{p1}</em> — {p2}</p><p>Bu seçim kalıcıdır. <em>{p3}</em> yolu bu basamakta kapanacak.</p>', { p1: pk.name, p2: pk.desc, p3: other?.name || '' }),
          [{ label: Tt('{p1} yeteneğini al', { p1: pk.name }), value: true, primary: true }, { label: 'Vazgeç', value: false }], { cls: 'skch-confirm' });
        if (!ok) return;
        h.perks ||= [];
        if (!h.perks.includes(pk.id) && !h.perks.includes(PERK_INDEX[pk.id].other)) { h.perks.push(pk.id); toast(`Yeni yetenek: ${pk.name}`, 'good'); }
        changed();
      },
    }, el('span.skch-perk__n', {}, pk.name), el('span.skch-perk__d', {}, pk.desc), el('span.skch-perk__s', {}, label));
  }

  // ------------------------------------------------------------------ tab: equipment
  function itemTip(it, compareTo = null) {
    if (!it) return '';
    const s = it.stats || {};
    const rows = Object.entries(s).filter(([k, v]) => STAT_LABEL[k] && v).map(([k, v]) => {
      const o = compareTo?.stats?.[k]; const d = compareTo && o != null ? v - o : null;
      return el('div.sk-bd__r', {}, el('span', {}, STAT_LABEL[k]), el('b', {}, String(v), d ? el('span.' + (d > 0 ? 'pos' : 'neg'), {}, ` (${sign(d)})`) : null));
    });
    const pw = itemPower(it), pd = compareTo ? +(pw - itemPower(compareTo)).toFixed(1) : null;
    return el('div.skch-itip', {},
      el('h4', {}, it.name), el('div.muted', {}, `${TYPE_LABEL[it.type] || it.type}${it.culture ? ' · ' + (CULTURES[it.culture]?.name || '') : ''} · ${'◆'.repeat(it.tier)}${'◇'.repeat(Math.max(0, 6 - it.tier))}`),
      el('div.sk-bd', { style: { margin: '.4rem 0' } }, rows,
        el('div.sk-bd__r', {}, el('span', {}, 'Değer'), el('b', {}, String(pw), pd ? el('span.' + (pd > 0 ? 'pos' : 'neg'), {}, ` (${pd > 0 ? '+' : '−'}${Math.abs(pd)})`) : null)),
        el('div.sk-bd__r', {}, el('span', {}, 'Ağırlık'), el('b', {}, `${it.weight} kg`)),
        el('div.sk-bd__r', {}, el('span', {}, 'Fiyat'), el('b', {}, Tt('{p1} altın', { p1: fmt(it.price) })))),
      it.desc ? el('i.muted', {}, it.desc) : null,
      compareTo ? el('div.muted', { style: { marginTop: '.3rem' } }, Tt('Karşılaştırma: {p1}', { p1: compareTo.name })) : null);
  }
  function renderGear() {
    const ed = editable() && (h.id === g.player.heroId || present(g, h));
    if (ed) h.equip ||= {};
    const eq = h.equip || {};
    const slotBox = (s) => {
      const it = ITEMS[eq[s]];
      return el('div.skch-slot' + (it ? '.full' : '') + (selSlot === s ? '.on' : '') + ('.t' + Math.min(6, it?.tier ?? 0)), {
        tip: it ? () => itemTip(it) : SLOT_NAMES[s],
        onclick: ed ? () => {
          selSlot = selSlot === s ? null : s; rerender();
          p.body.querySelector(`[data-slot="${s}"]`)?.focus({ preventScroll: true });
        } : null,
        oncontextmenu: (e) => { e.preventDefault(); if (ed && it && unequip(g, h.id, s)) changed(); },
      },
        el('div.skch-slot__ic', { html: iconSvg(it ? it.type : SLOT_ICON[s]) }),
        ed ? slotLabel(s, it, selSlot === s) : el('div.skch-slot__lab', {}, it ? it.name : SLOT_NAMES[s]),
        it ? el('div.skch-slot__st', {}, keyStat(it)) : null,
        ed && it ? el('button.skch-slot__x', { title: 'Çıkar', onclick: e => { e.stopPropagation(); if (unequip(g, h.id, s)) changed(); } }, '×') : null);
    };
    const weight = SLOTS.reduce((a, s) => a + (ITEMS[eq[s]]?.weight || 0), 0);
    const doll = el('div.skch-doll', {},
      el('div.skch-doll__col', {}, el('div.skch-mini', {}, 'Silahlar'), ['w0', 'w1', 'w2', 'w3'].map(slotBox)),
      el('div.skch-doll__mid', {},
        el('div.skch-doll__fig', {}, portraitOf(h, 200, 'skch-doll__face')),
        el('div.skch-doll__stats', {},
          el('div', { tip: 'Zırh toplamı' }, el('b', {}, fmt(heroArmor(h))), el('span', {}, 'Zırh')),
          el('div', { tip: 'Savaş gücü' }, el('b', {}, fmt(h.power || 0)), el('span', {}, 'Güç')),
          el('div', { tip: 'Kuşanılan eşyaların ağırlığı' }, el('b', {}, weight.toFixed(1)), el('span', {}, 'kg'))),
        el('div.skch-doll__mount', {}, ['horse', 'harness'].map(slotBox))),
      el('div.skch-doll__col', {}, el('div.skch-mini', {}, 'Zırh'), ['head', 'body', 'hands', 'legs', 'cape'].map(slotBox)));
    const inv = el('div.skch-inv');
    if (ed && g.player && h.id === g.player.heroId) { const a = ATTIRE[attireOf(g, h)]; inv.append(el('div.skinv-seen', { tip: 'Kılığın kapıda, pazarda ve gizlice sızarken fark yaratır.' }, el('i', {}, 'Seni nasıl görüyorlar: '), el('b', {}, a.name), ' · ', a.seen)); }
    if (!ed) inv.append(el('div.muted.skch-inv__empty', {}, 'Bu kişinin kuşamına karışamazsın.'));
    else {
      const FILTERS = [['all', 'Tümü', () => true], ['weapon', 'Silah', it => ['1h', '2h', 'polearm', 'bow', 'xbow', 'throw', 'ammo', 'shield'].includes(it.type)], ['armor', 'Zırh', it => ['head', 'body', 'hands', 'legs', 'cape'].includes(it.type)], ['mount', 'Binek', it => ['horse', 'harness'].includes(it.type)]];
      const items = (g.player.inventory?.items || []).map(e => ({ e, it: ITEMS[e.id] })).filter(x => x.it && SLOTS.some(s => slotAccepts(s, x.it)));
      const fdef = FILTERS.find(f => f[0] === invFilter) || FILTERS[0];
      const shown = items.filter(x => selSlot ? slotAccepts(selSlot, x.it) : fdef[2](x.it)).sort((a, b) => itemPower(b.it) - itemPower(a.it));
      inv.append(el('div.skch-inv__head', {},
        selSlot ? el('div.skch-inv__slot', {}, el('span', {}, Tt('{p1} yuvasına uygun', { p1: SLOT_NAMES[selSlot] })), el('button.sk-btn.small', { onclick: () => { selSlot = null; invFilter = 'all'; rerender(); } }, 'Tümünü göster'))
          : el('div.skch-seg', {}, FILTERS.map(([id, lab]) => el('button' + (invFilter === id ? '.on' : ''), { onclick: () => { invFilter = id; rerender(); } }, lab)))));
      if (!shown.length) inv.append(el('div.muted.skch-inv__empty', {}, items.length ? 'Bu yuvaya uyan eşya yok.' : 'Heybende kuşanılacak eşya yok. Kentlerdeki demircilere uğra.'));
      for (const { e, it } of shown) {
        const target = slotFor(h, it, selSlot);
        const cur = target ? ITEMS[eq[target]] : null;
        const delta = cur ? +(itemPower(it) - itemPower(cur)).toFixed(1) : itemPower(it);
        inv.append(el('div.skch-irow.t' + Math.min(6, it.tier), { tip: () => itemTip(it, cur) },
          el('div.skch-irow__ic', { html: iconSvg(it.type) }),
          el('div.skch-irow__n', {}, el('b', {}, it.name, e.count > 1 ? el('small', {}, ` ×${e.count}`) : null), el('span', {}, `${TYPE_LABEL[it.type]} · ${keyStat(it)}`)),
          el('div.skch-irow__d' + (delta > 0 ? '.pos' : delta < 0 ? '.neg' : ''), {}, delta ? (delta > 0 ? '▲ ' : '▼ ') + Math.abs(delta) : '='),
          el('button.sk-btn.small', { disabled: target ? null : true, onclick: () => { if (target && equipItem(g, h.id, target, it.id)) { recomputePower(g, h); changed(); } } }, cur ? 'Değiştir' : 'Kuşan')));
      }
      inv.append(el('div.skch-inv__foot.muted', {}, 'Bir yuvaya tıkla: yalnızca ona uyanlar listelenir. Sağ tık kuşanılanı çıkarır.'));
    }
    return el('div.skch-gear', {}, doll, inv);
  }

  // ------------------------------------------------------------------ tab: personality & family
  function renderPersona() {
    const traits = el('div.skch-traits', {}, TRAIT_IDS.map(t => {
      const T = TRAIT_INFO[t], v = clamp(h.traits?.[t] || 0, -2, 2);
      const xp = h.traitXp?.[t] || 0;
      return el('div.skch-trait', { tip: el('div', {}, el('h4', {}, T.name), T.hint, h.traitXp ? el('div.muted', { style: { marginTop: '.3rem' } }, Tt('Birikmiş ün: {p1}', { p1: sign(Math.round(xp)) })) : null) },
        el('div.skch-trait__name', {}, T.name),
        el('div.skch-trait__scale', {},
          el('span.skch-trait__pole.neg', {}, T.neg),
          el('div.skch-trait__cells', {}, [-2, -1, 0, 1, 2].map(i => el('i' + (i === v ? '.on' : '') + (i < 0 ? '.n' : i > 0 ? '.p' : '.z'))),
            el('b.skch-trait__mark', { style: { left: ((v + 2) / 4 * 100) + '%' } })),
          el('span.skch-trait__pole.pos', {}, T.pos)),
        el('div.skch-trait__val', {}, traitLabel(t, v)));
    }));
    const fam = familyOf(g, h);
    const famCard = (x, rel) => {
      const inClan = g.player && x.clan === g.player.clan;
      const c = clanOf(x);
      return el('button.skch-kin' + (x.alive === false ? '.dead' : '') + (famInfo === x.id ? '.on' : ''), {
        tip: Tt('{p1}, {p2} yaşında{p3}{p4}', { p1: x.name, p2: age(x), p3: c ? ' · ' + c.name : '', p4: x.alive === false ? ' · rahmetli' : '' }),
        onclick: () => { if (inClan) openCharacter(ctx, x.id); else { famInfo = famInfo === x.id ? null : x.id; rerender(); } },
      }, portraitOf(x, 76), el('b', {}, x.name), el('span', {}, `${rel} · ${age(x)}`));
    };
    const rel = (x, m, f) => (x.female ? f : m);
    const groups = [
      ['Ebeveynler', fam.parents.map(x => famCard(x, rel(x, 'Babası', 'Annesi')))],
      ['Eşi', fam.spouse ? [famCard(fam.spouse, rel(fam.spouse, 'Kocası', 'Karısı'))] : []],
      ['Çocukları', fam.children.map(x => famCard(x, rel(x, 'Oğlu', 'Kızı')))],
      ['Kardeşleri', fam.siblings.map(x => famCard(x, rel(x, 'Erkek kardeşi', 'Kız kardeşi')))],
    ].filter(([, l]) => l.length);
    const family = el('div.skch-family', {}, groups.length ? groups.map(([lab, list]) => el('div.skch-family__g', {}, el('div.skch-mini', {}, lab), el('div.skch-family__row', {}, list)))
      : el('div.muted', {}, 'Kayıtlı bir ailesi yok. Belki bir gün bir ocak kurar.'));
    let info = null;
    if (famInfo && g.heroes[famInfo]) {
      const x = g.heroes[famInfo], c = clanOf(x), k = c && g.kingdoms?.[c.kingdom];
      info = el('div.skch-kininfo.sk-card', {}, portraitOf(x, 96),
        el('div', {}, el('h4', {}, x.name), el('div.muted', {}, [CULTURES[x.culture]?.people, c?.name, k?.name].filter(Boolean).join(' · ')),
          el('div', {}, Tt('{p1} yaşında{p2}', { p1: age(x), p2: x.alive === false ? ', rahmetli' : '' })), el('div', {}, epithet(x)),
          x.relation ? el('div', {}, 'Sana karşı tutumu: ', el('b', { class: x.relation >= 0 ? 'pos' : 'neg' }, sign(x.relation))) : null));
    }
    const story = h.story ? el('div.skch-story', {}, el('div.skch-mini', {}, 'Hikâyesi'), el('p', {}, h.story)) : null;
    return el('div.skch-persona', {},
      el('div', {}, el('div.skch-mini', {}, 'Mizacı'), el('p.skch-persona__lead', {}, epithet(h) + '.'), traits, story),
      el('div', {}, el('div.skch-mini', {}, 'Ailesi'), family, info));
  }

  build();
  return p;
}
