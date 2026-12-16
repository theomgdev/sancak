import { showOnMap, setOut, mapBlock } from './navigation.js';
// Sancak — Kodeks: the illuminated encyclopedia of everything currently known in the world.
// Left: a leather-bound index (search, categories, sub-filters). Right: a vellum page per entity
// with history (back / forward). Every name on every page is a link that turns the page.
//
// ui.js touches `addEventListener` at import time, so it is loaded lazily here: this module (and
// realm.js, which builds on the helpers exported below) imports cleanly under Node.
import { quirkOf } from '../sim/quirks.js';
import { t as Tt, LANG as TLANG } from '../i18n/index.js';
const PL = (tr, en) => (TLANG === 'en' ? en : tr);
import { locale, dsep, tx as TX, cultTx as CX, sentTx as SX } from '../i18n/index.js';
import { CULTURES, CULTURE_IDS } from '../data/cultures.js';
import { TROOPS, TROOP_IDS, troopTree, CLASS_NAMES, UPGRADE_SOURCES, troopPower, BANDIT_TYPES } from '../data/troops.js';
import { ITEMS, ITEM_IDS, ITEM_TYPES, itemPower } from '../data/items.js';
import { GOODS, GOOD_IDS, VILLAGE_TYPE_INDEX, WORKSHOP_INDEX } from '../data/goods.js';
import { memoriesOf, memoryLine } from '../sim/memory.js';
import { relationBand, RELATION_BANDS, describeSettlement, prosperityBand, NOTABLE_TYPES } from '../data/flavor.js';
import { SKILL_INDEX, ATTRIBUTES } from '../data/skills.js';
import { BIOMES } from '../world/worldgen.js';
import { renderPortrait } from '../gfx/portrait.js';
import { renderShield, renderBanner, bannerColors, BANNER_OPTIONS } from '../gfx/heraldry.js';
import { TIER_RENOWN } from '../sim/player.js';
import { partyPower, troopCount, DAYS_PER_YEAR, DAYS_PER_SEASON, START_YEAR } from '../sim/game.js';

// ------------------------------------------------------------------------------------------------
// lazy ui.js
let UI = null;
export function codexUI() { return UI; }
/** Runs fn(ui) once ui.js is loaded. Synchronous (returns fn's value) when already loaded, else a Promise. */
export function ensureUI(fn = x => x) {
  if (UI) return fn(UI);
  return import('./ui.js').then(m => { UI = m; return fn(m); });
}
if (typeof document !== 'undefined') ensureUI().catch(() => {});

export function ensureCodexCss() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.querySelector('link[data-sk="panels-codex"]')) return;
  const l = document.createElement('link');
  l.setAttribute('rel', 'stylesheet'); l.setAttribute('href', 'css/panels-codex.css'); l.setAttribute('data-sk', 'panels-codex');
  document.head.append(l);
}

const E = (...a) => UI.el(...a);
const fmt = n => (isFinite(n) ? Math.round(n) : 0).toLocaleString(locale());
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Keep the spelling on the card, accept a plain keyboard or a decomposed dotted I.
export const searchKey = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ı','i');
const dpr = () => Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
const refKey = r => r ? r.type + ':' + (r.id ?? '') : '';
const vals = o => Object.values(o || {});
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

// ------------------------------------------------------------------------------------------------
// vocabulary
export const SEASON_NAMES = ['İlkbahar', 'Yaz', 'Sonbahar', 'Kış'];
export function dateParts(day) {
  const d = Math.floor(day || 0);
  const inYear = ((d % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;
  return { season: Math.floor(inYear / DAYS_PER_SEASON), year: START_YEAR + Math.floor(d / DAYS_PER_YEAR), dos: (inYear % DAYS_PER_SEASON) + 1 };
}
export function fmtDate(day, short = false) {
  const p = dateParts(day);
  return short ? `${TX(SEASON_NAMES[p.season])} ${p.year}` : Tt('{p1}. gün, {p2} {p3}', { p1: p.dos, p2: TX(SEASON_NAMES[p.season]), p3: p.year });
}
export const KIND_NAMES = { town: 'Şehir', castle: 'Kale', village: 'Köy', hideout: 'Sığınak' };
const KIND_PLURAL = { town: 'Şehirler', castle: 'Kaleler', village: 'Köyler', hideout: 'Sığınaklar' };
const TYPE_NAMES = { '1h': 'Tek Elli Silahlar', '2h': 'İki Elli Silahlar', polearm: 'Mızrak ve Kargılar', bow: 'Yaylar', xbow: 'Arbaletler', throw: 'Atma Silahları', ammo: 'Mühimmat', shield: 'Kalkanlar', head: 'Başlıklar', body: 'Gövde Zırhları', hands: 'Eldivenler', legs: 'Çizme ve Dizlikler', cape: 'Pelerinler', horse: 'Binekler', harness: 'Koşumlar' };
const TYPE_ONE = { '1h': 'Tek elli silah', '2h': 'İki elli silah', polearm: 'Uzun saplı silah', bow: 'Yay', xbow: 'Arbalet', throw: 'Atma silahı', ammo: 'Mühimmat', shield: 'Kalkan', head: 'Başlık', body: 'Gövde zırhı', hands: 'Eldiven', legs: 'Bacak zırhı', cape: 'Pelerin', horse: 'Binek', harness: 'Koşum' };
const STAT_NAMES = { swing: 'Savurma', thrust: 'Saplama', dmg: 'Hasar', speed: 'Hız', reach: 'Erim', armor: 'Zırh', hp: 'Dayanıklılık', block: 'Savuşturma', count: 'Adet', horseSpeed: 'Sürat', charge: 'Hücum' };
const FACTION_NAMES = { mercenary: 'Paralı Askerler', bandit: 'Haydutlar', militia: 'Milisler', caravan: 'Kervan Muhafızları', peasant: 'Halk' };
const ROOF_NAMES = { felt: 'keçe otağlar', turf: 'çim damlı uzun evler', slate: 'arduvaz çatılar', flat: 'düz damlı avlulu evler', tile: 'kiremit çatılar', thatch: 'saz damlar' };
const MUSIC_NAMES = { hijaz: 'Hicaz', dorian: 'Dorya', mixolydian: 'Miksolidya', phrygian: 'Frigya', aeolian: 'Eolya', pentatonic: 'Beşli dizi' };
// 'Hanlığı' -> 'Hanlık', 'Emirliği' -> 'Emirlik'
export const realmNoun = w => String(w || '').replace(/[ıiuü]$/, '').replace(/ğ$/, 'k');
const NOTABLE_INDEX = Object.fromEntries(NOTABLE_TYPES.map(n => [n.id, n]));
const REL_NAMES = Object.fromEntries(RELATION_BANDS.map(b => [b.id, b.name]));

const CULTURE_LORE = {
  steppe: 'Ufkun düz bir çizgi olduğu otlaklarda, at ile insanın aynı sofradan yediği halk. Bozkırlılar bir yere değil bir yola aittir: kışlak ile yaylak arasında göçer, kervan yollarını tutar, şehirlerini çoğu zaman keçe otağlarla çevrelerler. Bir beyin gücü sürüsünün büyüklüğüyle, bir hanın gücü ardından gelen beylerin sayısıyla ölçülür. Atlı okçularının geri dönerek attığı oklar, çok sur yıkmıştır.',
  north: 'Fiyortların sisli ağzında, tuz ve katran kokan kıyılarda yaşayan denizciler. Kuzeyliler kışı uzun salonlarda destan dinleyerek, yazı ise kürek çekerek geçirir. Yarllar ün ister, ün de ganimetle, ganimet de cesaretle kazanılır. Kalkan duvarları dağılmadıkça kimse onları denizden geri sürememiştir.',
  west: 'Taş şatoların, çan kulelerinin ve loncaların diyarı. Batılılar toprağa bağlıdır: her tarlanın bir ağası, her ağanın bir kontu, her kontun bir kralı vardır. Yemin zinciri ne kadar sağlamsa krallık o kadar ayaktadır. Ağır zırhlı süvarilerinin hücumu, savaş meydanında yalnızca bir kez görülür; ikincisine pek kimse kalmaz.',
  desert: 'Kumun ortasında suyun bulunduğu her yerde kurulmuş emirlikler. Çöllüler kervanın, kuyunun ve sözün değerini bilir; misafiri kapıdan çevirmek en büyük ayıptır. Avlulu evlerinde çeşmeler, çarşılarında dünyanın baharatı bulunur. Develi süvarileri ve hafif atlıları, kum fırtınası gibi gelir ve gider.',
  empire: 'Bir zamanlar bütün denizleri ve ovaları yöneten imparatorluğun mirasçıları. Mozaikli meydanlar, su kemerleri ve kubbeler hâlâ ayakta; ama tahtı paylaşanlar çoktan birbirine düşmüştür. Arkhonlar soy kütüklerini ezbere bilir, katafrakt süvarileri eski düzenin demirden hatırasıdır.',
  forest: 'Sık ormanların, ağır kışların ve kütük surların halkı. Ormanlılar bal, kürk ve balmumu ile zenginleşir; knezleri halkın meclisinde konuşur, büyük knez ise hepsinin üstündedir. Sabırla bekler, ağaçların arasından saldırır, kışı da kendi askerleri sayarlar.',
  highland: 'Sisli vadilere ve kayalık geçitlere tutunmuş klanlar. Yaylalılar için akrabalık her şeydir: bir klanın sığırına dokunan bütün vadinin öfkesini üstüne çeker. Gayda sesiyle savaşa girer, yamaçlardan yıldırım gibi iner, sonra yine kendi ocaklarına dönerler.',
};

const TRAIT_WORDS = {
  honor: { name: 'Onur', p: ['Onurlu', 'Sözünden Dönmez'], n: ['Güvenilmez', 'Hain Ruhlu'], pp: ['sözüne sadık', 'yeminini kanı pahasına tutan'], np: ['sözüne pek güvenilmeyen', 'yeminlerini rüzgâra yazan'] },
  mercy: { name: 'Merhamet', p: ['Merhametli', 'Merhamet Abidesi'], n: ['Acımasız', 'Kana Susamış'], pp: ['merhametli', 'düşmanına bile ekmek veren'], np: ['acımasız', 'esirlerini zincirden çözmeyen'] },
  valor: { name: 'Yiğitlik', p: ['Yiğit', 'Gözü Kara'], n: ['Temkinli', 'Ürkek'], pp: ['yiğit', 'hücumda en öne atılan'], np: ['temkinli', 'kılıcını çekmeden önce üç kez düşünen'] },
  calculating: { name: 'Hesap', p: ['Hesaplı', 'Kurnaz Stratejist'], n: ['Düşüncesiz', 'Fevri'], pp: ['hesaplı', 'her hamlesini önceden tartan'], np: ['düşüncesiz', 'aklından geçeni o an yapan'] },
  generosity: { name: 'Cömertlik', p: ['Cömert', 'Eli Açık'], n: ['Cimri', 'Pinti'], pp: ['cömert', 'sofrasını herkese açan'], np: ['cimri', 'kesesinin ağzını sıkı tutan'] },
};
const TRAIT_ORDER = ['honor', 'mercy', 'valor', 'calculating', 'generosity'];
export function traitDescriptors(h) {
  const out = [];
  for (const t of TRAIT_ORDER) {
    const v = Math.round(h?.traits?.[t] || 0); if (!v) continue;
    const W = TRAIT_WORDS[t]; const i = Math.abs(v) >= 2 ? 1 : 0;
    out.push({ id: t, value: v, label: v > 0 ? W.p[i] : W.n[i], phrase: v > 0 ? W.pp[i] : W.np[i], trait: W.name });
  }
  return out;
}
function traitSketch(h) {
  const d = traitDescriptors(h);
  const first = String(h.name || '').split(' ')[0];
  if (!d.length) return Tt('{p1} için halk ne övgü ne yergi söyler; adı henüz bir hikâyeye karışmamış.', { p1: first });
  const ph = d.map(x => x.phrase);
  const list = ph.length === 1 ? ph[0] : ph.slice(0, -1).join(', ') + ' ve ' + ph[ph.length - 1];
  return Tt('Halk arasında {p1}, {p2} biri olarak anılır.', { p1: first, p2: list });
}

// ------------------------------------------------------------------------------------------------
// world queries
export function heroAge(g, h) {
  if (!h) return 0;
  if (typeof h.birthDay !== 'number') return h.age || 0;
  const end = h.alive === false && typeof h.deathDay === 'number' ? h.deathDay : g.day;
  return Math.max(0, (end - h.birthDay) / DAYS_PER_YEAR);
}
export function kingdomPower(ctx, k) {
  try { if (ctx?.sim?.kingdomPower) return ctx.sim.kingdomPower(k); } catch (e) { /* fall through */ }
  let v = 200; for (const p of vals(ctx.g.parties)) if (p.kingdom === k.id && p.kind === 'lord') v += partyPower(p, ctx.g);
  return v;
}
export function clanStrength(g, c) {
  let v = 0;
  for (const p of vals(g.parties)) if (p.clan === c.id && (p.kind === 'lord' || p.kind === 'player')) v += partyPower(p, g);
  for (const sid of c.fiefs || []) { const s = g.settlements[sid]; if (s?.garrison) for (const t of s.garrison) { const tr = TROOPS[t.id]; if (tr) v += t.count * Math.pow(2 + tr.tier, 1.5) * 0.25; } }
  return Math.round(v + (c.tier || 0) * 40);
}
function isRulerHero(g, h) { const c = g.clans[h?.clan]; const k = c && g.kingdoms[c.kingdom]; return !!(k && k.ruler === c.id && c.leader === h.id); }
export function heroTitle(g, h) {
  if (!h) return '';
  const C = CULTURES[h.culture] || CULTURES.west;
  const c = g.clans[h.clan]; const k = c && g.kingdoms[c.kingdom];
  if (h.isPlayer) return 'Hanedan reisi';
  if (k && k.ruler === c.id && c.leader === h.id) return CX(C.rulerTitle);
  if (h.companionOf) return h.title || 'Yoldaş';
  if (h.wanderer) return h.title || 'Gezgin';
  if (c && c.leader === h.id) return CX(h.female ? C.ladyTitle : C.lordTitle);
  if (c && heroAge(g, h) < 16) return h.female ? 'Genç hanım' : 'Genç bey';
  if (c) return CX(h.female ? C.ladyTitle : C.lordTitle);
  return '';
}
function clanRole(g, h) {
  const c = g.clans[h.clan]; if (!c) return h.wanderer ? 'Gezgin' : '';
  if (h.companionOf) return 'Yoldaş';
  if (c.leader === h.id) return 'Hanedan reisi';
  const L = g.heroes[c.leader];
  if (L) {
    if (L.spouse === h.id) return 'Reisin eşi';
    if (h.father === L.id || h.mother === L.id) return h.female ? 'Reisin kızı' : 'Reisin oğlu';
    if ((L.father && L.father === h.father) || (L.mother && L.mother === h.mother)) return 'Reisin kardeşi';
    if (L.father === h.id || L.mother === h.id) return h.female ? 'Reisin annesi' : 'Reisin babası';
  }
  return 'Hanedan üyesi';
}
let _notIdx = null, _notKey = '';
export function notableIndex(g) {
  const now = Date.now();
  if (_notIdx && _notIdx.g === g && now - _notIdx.t < 400) return _notIdx.map;
  const key = Object.keys(g.settlements).length + ':' + g.day;
  if (_notIdx && _notKey === key && _notIdx.g === g) { _notIdx.t = now; return _notIdx.map; }
  const map = new Map();
  for (const s of vals(g.settlements)) for (const n of s.notables || []) map.set(n.id, { n, s });
  _notIdx = { g, map, t: now }; _notKey = key; return map;
}
export function resolve(g, ref) {
  if (!ref) return null;
  switch (ref.type) {
    case 'kingdom': return g.kingdoms[ref.id];
    case 'clan': return g.clans[ref.id];
    case 'hero': return g.heroes[ref.id];
    case 'settlement': return g.settlements[ref.id];
    case 'troop': return TROOPS[ref.id];
    case 'item': return ITEMS[ref.id];
    case 'culture': return CULTURES[ref.id];
    case 'notable': return notableIndex(g).get(ref.id)?.n;
    case 'home': return { name: 'Bilinen Dünya' };
  }
  return null;
}
export function refName(g, ref) {
  const e = resolve(g, ref); if (!e) return '—';
  if (ref.type === 'culture') return e.name;
  return e.name || '—';
}

// ----- name index for auto-linking free text (chronicle lines, notices, stories) ---------------
let _nameIdx = null;
function nameIndexKey(g) { return [g.day, Object.keys(g.heroes).length, Object.keys(g.settlements).length, Object.keys(g.clans).length, Object.keys(g.kingdoms).length].join(':'); }
function nameIndex(g) {
  const now = Date.now();
  if (_nameIdx && _nameIdx.g === g && now - _nameIdx.t < 400) return _nameIdx;
  const key = nameIndexKey(g);
  if (_nameIdx && _nameIdx.g === g && _nameIdx.key === key) { _nameIdx.t = now; return _nameIdx; }
  const map = new Map();
  const add = (name, ref) => { if (name && name.length >= 3 && !map.has(name)) map.set(name, ref); };
  for (const k of vals(g.kingdoms)) add(k.name, { type: 'kingdom', id: k.id });
  for (const s of vals(g.settlements)) if (s.kind === 'town' || s.kind === 'castle') add(s.name, { type: 'settlement', id: s.id });
  for (const c of vals(g.clans)) add(c.name, { type: 'clan', id: c.id });
  for (const k of vals(g.kingdoms)) add(k.short, { type: 'kingdom', id: k.id });
  for (const k of vals(g.kingdoms)) add(TX(k.name), { type: 'kingdom', id: k.id }); // English forms, for translated chronicle lines
  for (const c of vals(g.clans)) add(TX(c.name), { type: 'clan', id: c.id });
  const hs = vals(g.heroes).sort((a, b) => (b.alive - a.alive) || ((b.isLord ? 1 : 0) - (a.isLord ? 1 : 0)));
  for (const h of hs) add(h.name, { type: 'hero', id: h.id });
  for (const s of vals(g.settlements)) if (s.kind === 'village' || (s.kind === 'hideout' && !s.hidden)) add(s.name, { type: 'settlement', id: s.id });
  const names = [...map.keys()].sort((a, b) => b.length - a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let re = null;
  try { re = names.length ? new RegExp('(?<![\\p{L}\\p{N}])(' + names.map(esc).join('|') + ')', 'gu') : null; } catch (e) { re = null; }
  _nameIdx = { g, key, map, re, t: now };
  return _nameIdx;
}
/** Splits text into strings and codex links for every known name in it. */
export function linkify(ctx, text, onNav = null) {
  const s = TLANG === 'en' ? SX(String(text ?? '')) : String(text ?? ''); // old saves keep Turkish lines; rebuild them in English
  const { map, re } = nameIndex(ctx.g);
  if (!re) return [s];
  const out = []; let last = 0; re.lastIndex = 0; let m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push(codexLink(ctx, map.get(m[1]), m[1], onNav));
    last = m.index + m[1].length;
    if (re.lastIndex === m.index) re.lastIndex++;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

// ------------------------------------------------------------------------------------------------
// shared visual helpers (also used by realm.js)
export function heroPortrait(g, h, size = 96, opts = {}) {
  const R = Math.round(clamp(size * dpr(), 16, 1024));
  try {
    const c = g.clans[h.clan];
    const C = CULTURES[h.culture] || CULTURES.west;
    const bc = c?.banner ? bannerColors(c.banner) : null;
    const colors = bc ? [bc.primary, bc.secondary, C.colors[2], C.colors[3]] : C.colors.slice();
    const tier = c ? clamp(c.tier || 0, 0, 6) : (h.companionOf ? 2 : 1);
    const src = renderPortrait(h.genes, { age: heroAge(g, h), female: !!h.female, culture: h.culture, size: R, attire: { tier, colors, ruler: isRulerHero(g, h) }, dead: h.alive === false, frame: opts.frame || 'none', mood: opts.mood || 'neutral' });
    const cv = UI.canvasCopy(src, src.width, src.height, 'cx-pt');
    cv.style.width = size + 'px'; cv.style.height = size + 'px';
    return cv;
  } catch (e) { return E('span.cx-pt.cx-pt--none', { style: { width: size + 'px', height: size + 'px' } }); }
}
function notablePortrait(n, size = 64) {
  const R = Math.round(clamp(size * dpr(), 16, 1024));
  try {
    const tier = { merchant: 2, landowner: 2, artisan: 1, gang: 1, headman: 0 }[n.type] ?? 1;
    const src = renderPortrait(n.genes, { age: n.age || 40, female: !!n.female, culture: n.culture, size: R, attire: { tier } });
    const cv = UI.canvasCopy(src, src.width, src.height, 'cx-pt'); cv.style.width = size + 'px'; cv.style.height = size + 'px'; return cv;
  } catch (e) { return E('span.cx-pt.cx-pt--none', { style: { width: size + 'px', height: size + 'px' } }); }
}
export function shieldIcon(spec, w = 20, cls = 'cx-sh') {
  try {
    const src = renderShield(spec, Math.round(clamp(w * dpr(), 12, 1024)));
    const cv = UI.canvasCopy(src, src.width, src.height, cls);
    cv.style.width = w + 'px'; cv.style.height = Math.round(w * 1.18) + 'px';
    return cv;
  } catch (e) { return E('span.' + cls); }
}
export function bannerArt(spec, w = 110, h = 170, cls = 'cx-banner') {
  try {
    const src = renderBanner(spec, Math.round(w * dpr()), Math.round(h * dpr()));
    const cv = UI.canvasCopy(src, src.width, src.height, cls);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    return cv;
  } catch (e) { return E('span.' + cls); }
}
export function ornamentRule(cls = '') {
  return E('div.cx-orn' + (cls ? '.' + cls : ''), { 'aria-hidden': 'true' }, E('i'),
    E('span', { html: '<svg viewBox="0 0 72 14" width="72" height="14"><path d="M2 7h16M54 7h16" stroke="currentColor" stroke-width=".8"/><circle cx="22" cy="7" r="1.3" fill="currentColor"/><circle cx="50" cy="7" r="1.3" fill="currentColor"/><path d="M36 1.5l5.5 5.5-5.5 5.5-5.5-5.5z" fill="none" stroke="currentColor" stroke-width="1"/><path d="M28 7l3-2.2v4.4zM44 7l-3-2.2v4.4z" fill="currentColor"/><circle cx="36" cy="7" r="1.7" fill="#a33a2a"/></svg>' }), E('i'));
}
/** Illuminated page header: kicker, title with drop-cap initial, subtitle, ornament rule, optional art. */
export function pageHead(title, { kicker = '', sub = null, art = null, cls = '' } = {}) {
  const chars = Array.from(String(TX(title) || '—'));
  return E('header.cx-h' + (cls ? '.' + cls : ''), {},
    E('div.cx-h__t', {},
      kicker ? E('div.cx-kicker', {}, kicker) : null,
      E('h1.cx-title', {}, E('span.cx-dc', {}, chars[0]), chars.slice(1).join('')),
      sub ? E('div.cx-h__sub', {}, sub) : null,
      ornamentRule()),
    art ? E('div.cx-h__art', {}, art) : null);
}
const KIND_SVG = {
  town: '<path d="M2 15V7.5l2-2 2 2V9h4V7.5l2-2 2 2V15zM7 15v-3h2v3" />',
  castle: '<path d="M2.5 15V5h2v2h2V5h3v2h2V5h2v10zM7 15v-3.5h2V15" />',
  village: '<path d="M1.5 8.5L8 3l6.5 5.5M3.5 7.2V15h9V7.2M7 15v-4h2v4" />',
  hideout: '<path d="M1 15C2 8.5 5 4.5 8 4.5s6 4 7 10.5zM6 15c0-3 1-5 2-5s2 2 2 5" />',
  kingdom: '<path d="M2 12l1-7 3 3 2-5 2 5 3-3 1 7zM2 14h12" />',
  clan: '<path d="M3 2.5h10v5c0 3.5-2.5 5.5-5 6.5-2.5-1-5-3-5-6.5zM8 4v9M4 7h8" />',
  hero: '<path d="M8 2.5a2.6 2.6 0 110 5.2 2.6 2.6 0 010-5.2zM3 15c.3-3.6 2.4-5.6 5-5.6s4.7 2 5 5.6" />',
  troop: '<path d="M3 9c0-4 2.2-6.5 5-6.5S13 5 13 9v2H3zM5 11v3.5M11 11v3.5M8 2.5v4" />',
  item: '<path d="M12.5 1.5l2 2-8 8-2-2zM4 9.5l2.5 2.5M2 14l2.5-2.5M3.2 10.8l2 2" />',
  culture: '<path d="M3 2.5h8.5a1.5 1.5 0 011.5 1.5v10H4.5A1.5 1.5 0 013 12.5zM3 12.5a1.5 1.5 0 011.5-1.5H13M5.5 5h5M5.5 7.5h5" />',
};
export function kindIcon(kind, cls = 'cx-ico') {
  return E('span.' + cls, { 'aria-hidden': 'true', html: `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">${KIND_SVG[kind] || KIND_SVG.item}</svg>` });
}
export function relChip(rel) {
  const b = relationBand(rel || 0);
  return E('span.cx-rel.cx-rel--' + b, { tip: Tt('İlişki: <b>{p1}</b> ({p2})', { p1: Math.round(rel || 0), p2: REL_NAMES[b] }) }, REL_NAMES[b]);
}
function relMeter(rel) {
  const v = clamp(rel || 0, -100, 100); const b = relationBand(v);
  return E('div.cx-relm', {},
    E('div.cx-relm__track', {}, E('i.cx-relm__fill.cx-rel--' + b, { style: v >= 0 ? { left: '50%', width: (v / 2) + '%' } : { right: '50%', width: (-v / 2) + '%' } }), E('b.cx-relm__mid')),
    E('div.cx-relm__lbl', {}, E('span', {}, 'Düşman'), E('strong', {}, `${v > 0 ? '+' : ''}${Math.round(v)} · ${REL_NAMES[b]}`), E('span', {}, 'Yakın')));
}
function meter(label, value, max, cls = '', text = null, tipText = null) {
  return E('div.cx-meter', { tip: tipText }, E('span.cx-meter__l', {}, label), UI.bar(value, max, cls), E('span.cx-meter__v', {}, text ?? fmt(value)));
}
function facts(rows) {
  return E('dl.cx-facts', {}, rows.filter(r => r && r[1] != null && r[1] !== '').map(([k, v, t]) => E('div.cx-fact', { tip: t || null }, E('dt', {}, k), E('dd', {}, v))));
}
function sec(title, ...kids) { return E('section.cx-sec', {}, E('h3.cx-sec__t', {}, title), ...kids); }
function empty(text) { return E('p.cx-empty', {}, text); }
function stars(n, max = 6) { return E('span.cx-stars', { tip: `Katman ${n}` }, '◆'.repeat(clamp(n | 0, 0, max)), E('i', {}, '◇'.repeat(Math.max(0, max - (n | 0))))); }
export function mapBtn(ctx, x, y, label = 'Haritada göster') {
  if (!ctx.focusMap || !isFinite(x) || !isFinite(y)) return null;
  return E('button.sk-btn.small.cx-mapbtn', { onclick: e => { e.stopPropagation(); showOnMap(ctx, x, y); } }, kindIcon('village', 'cx-ico cx-ico--pin'), label);
}
// set off for a place from the book itself: closes the windows and marches
export function travelBtn(ctx, s) {
  if (!ctx.goTo || !s) return null;
  const why = mapBlock(ctx, true);
  return E('button.sk-btn.small.cx-mapbtn', {
    title: why || 'Bölüğün oraya yola çıkar', disabled: !!why,
    onclick: e => { e.stopPropagation(); setOut(ctx, s); }
  }, why || '➜ Yola çık');

}

// ----- links ------------------------------------------------------------------------------------
let CUR = null; // live codex instance
/** A clickable name. Inside the codex it turns the page; elsewhere it opens the codex at ref. */
export function codexLink(ctx, ref, text = null, onNav = null) {
  const g = ctx.g;
  const label = text ?? refName(g, ref);
  if (!ref || !resolve(g, ref)) return E('span.cx-dead', {}, label);
  const e = E('a.cx-link.cx-link--' + ref.type, { href: '#', tabindex: '0' }, label);
  e.addEventListener('click', ev => {
    ev.preventDefault && ev.preventDefault(); ev.stopPropagation && ev.stopPropagation();
    if (onNav) onNav(ref); else openEncyclopedia(ctx, ref);
  });
  UI.tip(e, () => linkTip(ctx, ref));
  return e;
}
function linkTip(ctx, ref) {
  const g = ctx.g, x = resolve(g, ref); if (!x) return '';
  const row = (...k) => E('div.cx-tt', {}, ...k);
  switch (ref.type) {
    case 'hero': {
      const c = g.clans[x.clan];
      return row(heroPortrait(g, x, 54), E('div', {}, E('h4', {}, x.name), E('div', {}, [heroTitle(g, x), c?.name].filter(Boolean).join(' · ')),
        E('div.muted', {}, x.alive === false ? `† ${fmtDate(x.deathDay, true)} · ${x.deathCause || 'bilinmeyen sebep'}` : Tt('{p1} yaşında', { p1: Math.floor(heroAge(g, x)) }))));
    }
    case 'notable': {
      const s = notableIndex(g).get(x.id)?.s;
      return row(notablePortrait(x, 54), E('div', {}, E('h4', {}, x.name), E('div', {}, `${NOTABLE_INDEX[x.type]?.name || 'İleri gelen'} · ${s?.name || ''}`), E('div.muted', {}, Tt('Nüfuz {p1}', { p1: fmt(x.power) }))));
    }
    case 'clan': {
      const k = g.kingdoms[x.kingdom];
      return row(shieldIcon(x.banner, 38), E('div', {}, E('h4', {}, x.name), E('div', {}, Tt('{p1}. katman · {p2} kişi', { p1: x.tier, p2: (x.members || []).filter(id => g.heroes[id]?.alive).length })), E('div.muted', {}, k ? k.name : 'Bağımsız')));
    }
    case 'kingdom':
      return row(shieldIcon(x.banner, 38), E('div', {}, E('h4', {}, x.name), E('div', {}, `${x.clans.length} hanedan · ${x.wars.length ? x.wars.length + ' savaş' : 'barışta'}`), E('div.muted', {}, x.alive ? (CULTURES[x.culture]?.people || '') : 'Yıkılmış')));
    case 'settlement': {
      const c = g.clans[x.owner]; const k = g.kingdomOfSettlement ? g.kingdomOfSettlement(x) : null;
      return row(kindIcon(x.kind, 'cx-ico cx-ico--big'), E('div', {}, E('h4', {}, x.name), E('div', {}, `${KIND_NAMES[x.kind] || ''}${c ? ' · ' + c.name : ''}`), E('div.muted', {}, k ? k.name : '')));
    }
    case 'troop':
      return E('div', {}, E('h4', {}, x.name), E('div', {}, `${ROMAN[x.tier]}. kademe ${CLASS_NAMES[x.cls] || ''}`), E('div.muted', {}, Tt('Can {p1} · Saldırı {p2} · Savunma {p3}{p4}', { p1: x.hp, p2: x.atk, p3: x.def, p4: x.rng ? ' · Menzil ' + x.rng : '' })));
    case 'item':
      return E('div', {}, E('h4', {}, x.name), E('div', {}, `${TYPE_ONE[x.type] || ''} · ${Tt('{p1} altın', {p1:fmt(x.price)})}`), x.desc ? E('div.muted', {}, x.desc) : null);
    case 'culture':
      return E('div', {}, E('h4', {}, x.name), E('div', {}, x.people), E('div.muted', {}, `${CX(x.rulerTitle)} · ${CX(x.lordTitle)}`));
  }
  return '';
}

// ------------------------------------------------------------------------------------------------
// index (left column)
const CATS = [
  { id: 'kingdom', label: 'Krallıklar', icon: 'kingdom' },
  { id: 'clan', label: 'Hanedanlar', icon: 'clan' },
  { id: 'hero', label: 'Kişiler', icon: 'hero' },
  { id: 'settlement', label: 'Yerleşimler', icon: 'town' },
  { id: 'troop', label: 'Birlikler', icon: 'troop' },
  { id: 'item', label: 'Eşyalar', icon: 'item' },
  { id: 'culture', label: 'Kültürler', icon: 'culture' },
];
const SUBS = {
  hero: [['lords', 'Soylular'], ['wanderers', 'Gezginler'], ['notables', 'Eşraf'], ['dead', 'Ölüler'], ['all', 'Hepsi']],
  settlement: [['all', 'Hepsi'], ['town', 'Şehir'], ['castle', 'Kale'], ['village', 'Köy'], ['hideout', 'Sığınak']],
  troop: [['all', 'Hepsi'], ['culture', 'Kültür'], ['other', 'Diğer']],
};
const collator = typeof Intl !== 'undefined' ? new Intl.Collator('tr') : null;
const byName = (a, b) => collator ? collator.compare(a.name, b.name) : (a.name < b.name ? -1 : 1);

function entriesFor(ctx, cat, sub) {
  const g = ctx.g; const out = [];
  if (cat === 'kingdom') {
    for (const k of vals(g.kingdoms)) out.push({ ref: { type: 'kingdom', id: k.id }, name: k.name, sub: k.alive ? `${CULTURES[k.culture]?.name || ''} · ${k.clans.length} hanedan` : 'Yıkılmış', icon: () => shieldIcon(k.banner, 16), dim: !k.alive, order: k.alive ? 0 : 1 });
    out.sort((a, b) => a.order - b.order || byName(a, b));
  } else if (cat === 'clan') {
    for (const c of vals(g.clans)) {
      const k = g.kingdoms[c.kingdom];
      out.push({ ref: { type: 'clan', id: c.id }, name: c.name, sub: `${'◆'.repeat(clamp(c.tier | 0, 0, 6))} ${k ? k.short || k.name : 'Bağımsız'}`, icon: () => shieldIcon(c.banner, 16), group: c.isPlayer ? '★ Senin hanedanın' : (k ? k.name : 'Bağımsız hanedanlar'), tier: c.tier || 0, player: c.isPlayer ? 0 : 1, dim: !(c.members || []).some(id => g.heroes[id]?.alive) });
    }
    out.sort((a, b) => a.player - b.player || (collator ? collator.compare(a.group, b.group) : 0) || b.tier - a.tier || byName(a, b));
  } else if (cat === 'hero') {
    if (sub !== 'notables') for (const h of vals(g.heroes)) {
      const isW = !!(h.wanderer || h.companionOf);
      if (sub === 'lords' && (!h.alive || isW || !h.clan)) continue;
      if (sub === 'wanderers' && (!isW || !h.alive)) continue;
      if (sub === 'dead' && h.alive) continue;
      const c = g.clans[h.clan];
      out.push({ ref: { type: 'hero', id: h.id }, name: h.name, sub: (h.alive ? '' : '† ') + (c ? c.name : (h.title || 'Gezgin')), swatch: c?.color || '#6f6550', dim: h.alive === false, icon: null });
    }
    if (sub === 'notables' || sub === 'all') for (const [, { n, s }] of notableIndex(g)) out.push({ ref: { type: 'notable', id: n.id }, name: n.name, sub: `${NOTABLE_INDEX[n.type]?.name || ''} · ${s.name}`, swatch: '#3f6f63', icon: null });
    out.sort(byName);
  } else if (cat === 'settlement') {
    const order = { town: 0, castle: 1, village: 2, hideout: 3 };
    for (const s of vals(g.settlements)) {
      if (s.kind === 'hideout' && s.hidden && !s.cleared) continue;
      if (sub && sub !== 'all' && s.kind !== sub) continue;
      const c = g.clans[s.owner];
      out.push({ ref: { type: 'settlement', id: s.id }, name: s.name, sub: s.kind === 'hideout' ? (s.cleared ? 'Temizlendi' : 'Haydut yuvası') : (c ? c.name : ''), kind: s.kind, icon: () => kindIcon(s.kind), group: KIND_PLURAL[s.kind], o: order[s.kind] ?? 9, dim: s.kind === 'hideout' && s.cleared });
    }
    out.sort((a, b) => a.o - b.o || byName(a, b));
  } else if (cat === 'troop') {
    for (const id of TROOP_IDS) {
      const t = TROOPS[id];
      const isC = t.faction === 'culture';
      if (sub === 'culture' && !isC) continue;
      if (sub === 'other' && isC) continue;
      out.push({ ref: { type: 'troop', id }, name: t.name, sub: `${ROMAN[t.tier]} · ${CLASS_NAMES[t.cls] || ''}${t.noble ? ' · soylu' : ''}`, group: isC ? (CULTURES[t.culture]?.name || t.culture) : (FACTION_NAMES[t.faction] || 'Diğer'), go: isC ? CULTURE_IDS.indexOf(t.culture) : 10 + Object.keys(FACTION_NAMES).indexOf(t.faction), line: t.noble ? 1 : 0, tier: t.tier, icon: () => kindIcon('troop') });
    }
    out.sort((a, b) => a.go - b.go || a.line - b.line || a.tier - b.tier || byName(a, b));
  } else if (cat === 'item') {
    for (const id of ITEM_IDS) {
      const it = ITEMS[id];
      out.push({ ref: { type: 'item', id }, name: it.name, sub: `${'◆'.repeat(clamp(it.tier | 0, 0, 6)) || '◇'} · ${Tt('{p1} altın', {p1:fmt(it.price)})}`, group: TYPE_NAMES[it.type] || it.type, go: ITEM_TYPES.indexOf(it.type), tier: it.tier, icon: () => kindIcon('item') });
    }
    out.sort((a, b) => a.go - b.go || a.tier - b.tier || byName(a, b));
  } else if (cat === 'culture') {
    for (const id of CULTURE_IDS) { const c = CULTURES[id]; out.push({ ref: { type: 'culture', id }, name: c.name, sub: c.people, swatch: c.colors[0], icon: null }); }
  }
  return out;
}
const CAT_OF = { kingdom: 'kingdom', clan: 'clan', hero: 'hero', notable: 'hero', settlement: 'settlement', troop: 'troop', item: 'item', culture: 'culture' };

// ------------------------------------------------------------------------------------------------
// public entry
/**
 * Opens (or turns) the codex. ref: {type:'kingdom'|'clan'|'hero'|'settlement'|'troop'|'item'|'culture'|'notable', id}.
 * Returns the codex api {go, back, forward, close, root} — or a Promise of it the very first time ui.js loads.
 */
export function openEncyclopedia(ctx, ref = null) {
  return ensureUI(() => openNow(ctx, ref));
}

function openNow(ctx, ref) {
  ensureCodexCss();
  if (CUR && CUR.p.root.isConnected) {
    if (UI.topPanel() === CUR.p) { if (ref) CUR.api.go(ref); return CUR.api; }
    const carried = { hist: CUR.hist.slice(0, CUR.hi + 1), cat: CUR.cat };
    CUR.p.close();
    return build(ctx, ref, carried);
  }
  return build(ctx, ref, null);
}

function build(ctx, ref, carried) {
  const g = ctx.g;
  const st = { ctx, hist: carried?.hist || [], hi: (carried?.hist?.length || 0) - 1, cat: carried?.cat || 'kingdom', sub: { hero: 'lords', settlement: 'all', troop: 'all' }, q: '', limit: 160, p: null, api: null };
  let keyFn = null, qTimer = 0;
  const views = new WeakMap();
  const p = UI.panel('Kodeks', { wide: true, cls: 'cx', sub: 'Bilinen dünyanın resimli defteri · ' + (g.dateText ? g.dateText() : ''), onClose: () => { clearTimeout(qTimer); if (keyFn) removeEventListener('keydown', keyFn, true); if (CUR === st) CUR = null; } });
  st.p = p;

  // ----- index column
  const search = E('input.cx-search__in', { type: 'search', placeholder: 'Ara: ad, hanedan, şehir…', spellcheck: 'false', 'aria-label': 'Kodekste ara' });
  const searchCount = E('span.cx-search__n', { role:'status' });
  const catBar = E('nav.cx-cats', { 'aria-label': PL('Bölümler','Sections') });
  const subBar = E('div.cx-subs');
  const list = E('div.cx-list', { role: 'listbox', 'aria-label': PL('Kayıtlar','Entries') });
  const idx = E('aside.cx-idx', {}, E('div.cx-search', {}, kindIcon('item', 'cx-ico cx-ico--glass'), search, searchCount), catBar, subBar, list);

  // ----- page column
  const backB = E('button.cx-nav', { title: 'Geri (Alt+←)', 'aria-label': 'Geri', onclick: () => api.back() }, '‹');
  const fwdB = E('button.cx-nav', { title: 'İleri (Alt+→)', 'aria-label': 'İleri', onclick: () => api.forward() }, '›');
  const homeB = E('button.cx-nav.cx-nav--home', { title: 'Önsöz', 'aria-label': 'Önsöz', onclick: () => api.go({ type: 'home' }) }, kindIcon('culture'));
  const crumbs = E('div.cx-crumbs');
  const page = E('article.cx-page', { tabindex:-1 });
  const main = E('section.cx-main', {}, E('div.cx-bar', {}, backB, fwdB, homeB, crumbs), E('div.cx-sheet', {}, page));
  p.body.classList.add('cx-body');
  p.body.append(E('div.cx-wrap', {}, idx, main));

  const nav = r => api.go(r);
  const L = (r, t) => codexLink(ctx, r, t, nav);
  const memo = new Map();
  // The campaign is paused while reading. Index translations once per section,
  // not for every keystroke, and keep only the current query's hit lists.
  function ents(cat, sub) {
    const key = cat + '|' + sub;
    if (!memo.has(key)) memo.set(key, entriesFor(ctx, cat, sub));
    return memo.get(key);
  }
  const results = new Map();
  function hits(cat) {
    const q = searchKey(st.q);
    if (results.get(cat)?.q !== q) {
      const items = ents(cat, 'all').filter(x => {
        x.keys ??= [...new Set([searchKey(x.name), searchKey(TX(x.name))])];
        return x.keys.some(k => k.includes(q));
      });
      results.set(cat, { q, items });
    }
    return results.get(cat).items;
  }

  function catCounts() {
    const q = searchKey(st.q);
    for (const b of catBar.children) {
      const cid = b.dataset.cat;
      const n = q ? hits(cid).length : ents(cid, st.sub[cid]).length;
      const c = b.querySelector('.cx-cat__n'); if (c) c.textContent = fmt(n);
      b.classList.toggle('on', cid === st.cat);
      b.setAttribute('aria-pressed', String(cid === st.cat));
      if (cid === st.cat && catBar.scrollWidth > catBar.clientWidth)
        b.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }
  function renderCats() {
    UI.clear(catBar);
    for (const c of CATS) catBar.append(E('button.cx-cat', { dataset: { cat: c.id }, title: c.label, onclick: () => { st.cat = c.id; st.limit = 160; renderSubs(); renderList(true); catCounts(); } }, kindIcon(c.icon), E('span.cx-cat__l', {}, c.label), E('span.cx-cat__n')));
  }
  function renderSubs() {
    UI.clear(subBar);
    const defs = SUBS[st.cat]; subBar.classList.toggle('hidden', !defs || !!st.q);
    if (!defs) return;
    for (const [id, label] of defs) subBar.append(E('button.cx-subb' + (st.sub[st.cat] === id ? '.on' : ''), {
      'aria-pressed': String(st.sub[st.cat] === id),
      onclick: e => {
        st.sub[st.cat] = id; st.limit = 160;
        for (const b of subBar.children) {
          b.classList.toggle('on', b === e.currentTarget);
          b.setAttribute('aria-pressed', String(b === e.currentTarget));
        }
        renderList(true); catCounts();
      }
    }, label));
  }
  function currentEntries() {
    const q = searchKey(st.q);
    if (!q) return ents(st.cat, st.sub[st.cat]);
    const rank = x => x.keys.some(k => k === q) ? 0 : x.keys.some(k => k.startsWith(q)) ? 1 : 2;
    return hits(st.cat).slice().sort((a,b) => rank(a) - rank(b) || byName(a,b));
  }
  const hitsIn = cat => hits(cat).length;
  function pickCatWithHits() {
    if (!st.q || hitsIn(st.cat)) return;
    const c = CATS.find(c => hitsIn(c.id));
    if (c) st.cat = c.id;
  }
  function totalHits() { return CATS.reduce((n, c) => n + hitsIn(c.id), 0); }
  function focusEntry(node) {
    if (!node) return;
    const old = list.querySelector('.cx-it[tabindex="0"]');
    if (old) old.tabIndex = -1;
    node.tabIndex = 0;
    node.focus({preventScroll:true});
    node.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  list.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
    const items = Array.from(list.querySelectorAll('.cx-it')), i = items.indexOf(e.target);
    if (i < 0) return;
    const to = {Home:0, End:items.length-1, ArrowDown:i+1, ArrowUp:i-1}[e.key];
    if (Number.isInteger(to)) {
      e.preventDefault();
      if (to === items.length && list.querySelector('.cx-more')) list.querySelector('.cx-more').click();
      else focusEntry(items[to]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) e.target.click();
    }
  });
  function renderList(reset = false, more = -1) {
    UI.clear(list);
    const items = currentEntries();
    const curK = refKey(st.hist[st.hi]);
    const ai = items.findIndex(x => refKey(x.ref) === curK);
    if (ai >= st.limit) st.limit = Math.ceil((ai + 1) / 160) * 160;
    searchCount.textContent = st.q ? fmt(totalHits()) : '';
    let grp = null, active = null;
    const n = Math.min(items.length, st.limit);
    for (let i = 0; i < n; i++) {
      const x = items[i];
      if (!st.q && x.group && x.group !== grp) { grp = x.group; list.append(E('div.cx-grp', {}, grp)); }
      const on = refKey(x.ref) === curK;
      const it = E('div.cx-it' + (on ? '.on' : '') + (x.dim ? '.dim' : ''), {
        role:'option', 'aria-selected': String(on), tabindex:i === Math.max(0, ai) ? 0 : -1,
        'aria-posinset': i + 1, 'aria-setsize': items.length,
        onclick: () => nav(x.ref)
      },
        x.icon ? E('span.cx-it__i', {}, x.icon()) : E('span.cx-it__i', {}, E('i.cx-sw', { style: { background: x.swatch || '#6f6550' } })),
        E('span.cx-it__t', {}, E('b', {}, x.name), x.sub ? E('small', {}, x.sub) : null));
      if (on) active = it;
      list.append(it);
    }
    if (!items.length) list.append(E('p.cx-list__none', {}, st.q ? Tt('“{p1}” için kayıt bulunamadı.', { p1: st.q }) : 'Bu bölümde henüz kayıt yok.'));
    if (items.length > n) list.append(E('button.sk-btn.small.block.cx-more', { onclick: () => { st.limit += 240; renderList(false, n); } }, Tt('Daha fazla göster ({p1})', { p1: fmt(items.length - n) })));
    if (more >= 0) focusEntry(list.querySelectorAll('.cx-it')[more]);
    else if (reset) list.scrollTop = 0;
    else active?.scrollIntoView?.({ block:'nearest' });
  }
  function query() {
    st.q = search.value.trim();
    st.limit = 160;
    pickCatWithHits();
    renderSubs(); renderList(true); catCounts();
  }
  search.addEventListener('input', () => {
    clearTimeout(qTimer);
    if (!search.value) query();
    else qTimer = setTimeout(query, 90);
  });
  search.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      clearTimeout(qTimer);
      query();
      const first = list.querySelector('.cx-it');
      if (e.key === 'ArrowDown') focusEntry(first);
      else first?.click();
    }
  });

  function renderCrumbs() {
    UI.clear(crumbs);
    const from = Math.max(0, st.hi - 3);
    for (let i = from; i <= st.hi; i++) {
      const r = st.hist[i]; if (!r) continue;
      if (i > from) crumbs.append(E('span.cx-crumbs__sep', {}, '›'));
      const name = r.type === 'home' ? 'Önsöz' : refName(g, r);
      crumbs.append(i === st.hi ? E('b', {}, name) : E('a.cx-crumbs__a', { href: '#', onclick: e => { e.preventDefault(); restore(i); } }, name));
    }
    backB.disabled = st.hi <= 0; fwdB.disabled = st.hi >= st.hist.length - 1;
  }
  function remember() {
    const current = st.hist[st.hi];
    if (current) views.set(current, {
      q:st.q, cat:st.cat, sub:{...st.sub}, limit:st.limit,
      index:list.scrollTop, sheet:page.parentNode.scrollTop
    });
  }
  function restore(i) {
    remember();
    st.hi = i;
    show(views.get(st.hist[i]));
  }
  function show(view) {
    clearTimeout(qTimer);
    const restoreList = list.contains(document.activeElement);
    const restorePage = page.contains(document.activeElement) || crumbs.contains(document.activeElement);
    UI.hideTip();
    const r = st.hist[st.hi] || { type: 'home' };
    const cat = CAT_OF[r.type];
    if (view) {
      st.cat = view.cat; st.q = view.q; st.limit = view.limit; st.sub = {...view.sub};
    } else if (cat) {
      st.cat = cat;
      if (st.q && !hits(cat).some(x => refKey(x.ref) === refKey(r))) {
        st.q = ''; st.limit = 160;
      }
      if (!st.q && cat === 'troop' && !ents(cat, st.sub.troop).some(x => x.ref.id === r.id))
        st.sub.troop = 'all';
    }
    search.value = st.q;
    renderSubs();
    if (!view && (r.type === 'hero' || r.type === 'notable')) {
      const h = resolve(g, r); const sub = st.sub.hero;
      const fits = r.type === 'notable' ? (sub === 'notables' || sub === 'all') : sub === 'all' || (sub === 'dead' ? h && !h.alive : sub === 'wanderers' ? h && h.alive && (h.wanderer || h.companionOf) : sub === 'lords' ? h && h.alive && h.clan && !(h.wanderer || h.companionOf) : false);
      if (!fits && !st.q) { st.sub.hero = r.type === 'notable' ? 'notables' : h && !h.alive ? 'dead' : (h && (h.wanderer || h.companionOf)) ? 'wanderers' : 'all'; renderSubs(); }
    }
    if (!view && r.type === 'settlement') { const s = resolve(g, r); if (s && st.sub.settlement !== 'all' && st.sub.settlement !== s.kind) { st.sub.settlement = 'all'; renderSubs(); } }
    UI.clear(page);
    let content;
    try { content = (PAGES[r.type] || pageMissing)(ctx, r, L, nav); }
    catch (e) { if (typeof console !== 'undefined') console.error(e); content = pageMissing(ctx, r, L, nav, 'Bu sayfanın mürekkebi dağılmış: kayıt okunamadı.'); }
    page.append(content);
    page.scrollTop = 0; if (page.parentNode) page.parentNode.scrollTop = 0;
    renderCrumbs(); renderList(); catCounts();
    if (view) {
      list.scrollTop = view.index;
      page.parentNode.scrollTop = view.sheet;
    }
    if (restoreList) focusEntry(list.querySelector('.cx-it.on'));
    else if (restorePage) page.focus({preventScroll:true});
  }
  const api = {
    root: p.root,
    go(r) {
      if (!r) return;
      if (refKey(r) === refKey(st.hist[st.hi])) { show(); return; }
      remember();
      st.hist = st.hist.slice(0, st.hi + 1); st.hist.push({ type: r.type, id: r.id }); if (st.hist.length > 120) st.hist.shift();
      st.hi = st.hist.length - 1; show();
    },
    back() { if (st.hi > 0) restore(st.hi - 1); },
    forward() { if (st.hi < st.hist.length - 1) restore(st.hi + 1); },
    close() { p.close(); },
    get current() { return st.hist[st.hi] || null; },
  };
  st.api = api;
  keyFn = e => {
    if (UI.topPanel() !== p || e.isComposing || e.ctrlKey || e.metaKey) return;
    if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); api.back(); }
    else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); api.forward(); }
    else if (e.key === '/' && document.activeElement !== search) { e.preventDefault(); search.focus(); }
  };
  addEventListener('keydown', keyFn, true);
  CUR = st;
  renderCats(); renderSubs();
  const start = ref || st.hist[st.hi] || { type: 'home' };
  if (ref || !st.hist.length) api.go(start); else show();
  return api;
}

// ------------------------------------------------------------------------------------------------
// shared page parts
function chronicleFor(ctx, names, nav, limit = 10) {
  const g = ctx.g;
  const ns = [...new Set(names.filter(n => n && n.length >= 3))];
  const hits = []; for (let i = g.log.length - 1; i >= 0; i--) { const e = g.log[i]; if (ns.some(n => e.text.includes(n))) hits.push(e); }
  if (!hits.length) return null;
  const box = E('ol.cx-chron');
  const draw = n => {
    UI.clear(box);
    for (const e of hits.slice(0, n)) box.append(E('li', {}, E('span.cx-chron__d', {}, fmtDate(e.day, true)), E('span.cx-chron__t', {}, linkify(ctx, e.text, nav))));
    if (hits.length > n) box.append(E('li.cx-chron__more', {}, E('button.cx-textbtn', { onclick: () => draw(hits.length) }, Tt('Bütün kayıtlar ({p1})', { p1: hits.length }))));
  };
  draw(limit);
  return sec('Vakayinamede', box);
}
function pageMissing(ctx, r, L, nav, msg = null) {
  return E('div.cx-missing', {}, pageHead('Silinmiş Sayfa', { kicker: 'Kodeks' }), E('p', {}, msg || 'Bu kayıt artık defterde bulunmuyor. Belki bir savaşın ateşinde, belki bir katibin ihmalinde kayboldu.'));
}

// ------------------------------------------------------------------------------------------------
// pages
const PAGES = {};

PAGES.home = (ctx, r, L, nav) => {
  const g = ctx.g;
  const ks = vals(g.kingdoms);
  const alive = ks.filter(k => k.alive);
  const heroes = vals(g.heroes);
  const sets = vals(g.settlements).filter(s => !(s.kind === 'hideout' && s.hidden && !s.cleared));
  const nTown = sets.filter(s => s.kind === 'town').length, nCastle = sets.filter(s => s.kind === 'castle').length, nVil = sets.filter(s => s.kind === 'village').length;
  const big = (n, l, t) => E('div.cx-big', { tip: t || null }, E('b', {}, fmt(n)), E('span', {}, l));
  const powers = alive.map(k => [k, kingdomPower(ctx, k)]).sort((a, b) => b[1] - a[1]);
  const maxP = powers[0]?.[1] || 1;
  const wars = []; const seen = new Set();
  for (const k of alive) for (const oid of k.wars) { const key = [k.id, oid].sort().join('|'); if (seen.has(key)) continue; seen.add(key); const o = g.kingdoms[oid]; if (o) wars.push([k, o]); }
  const ph = g.player ? g.heroes[g.player.heroId] : null; const pc = g.player ? g.clans[g.player.clan] : null;
  return E('div.cx-home', {},
    pageHead('Bilinen Dünya', { kicker: 'Önsöz', sub: Tt('Bu defter, {p1} itibarıyla katiplerin kayda geçirdiği her krallığı, hanedanı ve yerleşimi içerir. Dünya sonsuzdur; defter yalnızca bilineni yazar.', { p1: fmtDate(g.day) }) }),
    E('div.cx-bigs', {}, big(alive.length, PL('Krallık', 'Kingdoms'), ks.length > alive.length ? Tt('{p1} krallık yıkıldı', { p1: ks.length - alive.length }) : null), big(vals(g.clans).length, PL('Hanedan', 'Clans')), big(heroes.filter(h => h.alive).length, 'Yaşayan kişi', Tt('{p1} kişi toprağa verildi', { p1: heroes.filter(h => !h.alive).length })), big(nTown + nCastle, 'Şehir ve kale'), big(nVil, PL('Köy', 'Villages'))),
    ph ? sec('Senin Sayfan', E('div.cx-cards', {}, E('div.cx-card.cx-card--row', {}, heroPortrait(g, ph, 64), E('div', {}, L({ type: 'hero', id: ph.id }), E('div.muted', {}, pc ? L({ type: 'clan', id: pc.id }) : null), pc && g.kingdoms[pc.kingdom] ? E('div.muted', {}, L({ type: 'kingdom', id: pc.kingdom })) : E('div.muted', {}, 'Henüz kimseye biat etmedin.'))))) : null,
    sec('Güç Dengesi', powers.length ? E('div.cx-powers', {}, powers.slice(0, 12).map(([k, v]) => E('div.cx-power', {}, shieldIcon(k.banner, 18), L({ type: 'kingdom', id: k.id }, k.short || k.name), UI.bar(v, maxP, k.wars.length ? 'red' : ''), E('span.cx-power__v', {}, fmt(v))))) : empty('Henüz bilinen bir krallık yok.')),
    sec('Süregiden Savaşlar', wars.length ? E('ul.cx-wars', {}, wars.map(([a, b]) => E('li', {}, shieldIcon(a.banner, 16), L({ type: 'kingdom', id: a.id }, a.short || a.name), E('span.cx-vs', {}, 'karşı'), shieldIcon(b.banner, 16), L({ type: 'kingdom', id: b.id }, b.short || b.name)))) : empty('Bilinen dünyada şimdilik kılıçlar kınında.')),
    g.log.length ? sec('Son Kayıtlar', E('ol.cx-chron', {}, g.log.slice(-8).reverse().map(e => E('li', {}, E('span.cx-chron__d', {}, fmtDate(e.day, true)), E('span.cx-chron__t', {}, linkify(ctx, e.text, nav)))))) : null,
    E('p.cx-colophon', {}, 'İpucu: soldaki dizinde arama kutusuna yazıp Enter’a bas; Alt+← ve Alt+→ ile sayfalar arasında gezin.'));
};

PAGES.kingdom = (ctx, r, L, nav) => {
  const g = ctx.g, k = g.kingdoms[r.id];
  if (!k) return pageMissing(ctx, r, L, nav);
  const C = CULTURES[k.culture] || CULTURES.west;
  const ruler = g.clans[k.ruler]; const rh = ruler && g.heroes[ruler.leader];
  const marshal = g.heroes[k.marshal];
  const clans = k.clans.map(id => g.clans[id]).filter(Boolean).sort((a, b) => (b.id === k.ruler) - (a.id === k.ruler) || b.tier - a.tier || b.renown - a.renown);
  const fiefs = vals(g.settlements).filter(s => s.kind !== 'hideout' && s.owner && g.clans[s.owner]?.kingdom === k.id);
  const towns = fiefs.filter(s => s.kind === 'town'), castles = fiefs.filter(s => s.kind === 'castle'), vills = fiefs.filter(s => s.kind === 'village');
  const pw = kingdomPower(ctx, k);
  const allP = vals(g.kingdoms).filter(x => x.alive).map(x => kingdomPower(ctx, x));
  const maxP = Math.max(pw, ...allP, 1);
  const rank = allP.filter(v => v > pw).length + 1;
  const lords = vals(g.parties).filter(p => p.kind === 'lord' && p.kingdom === k.id);
  const men = lords.reduce((a, p) => a + troopCount(p), 0);
  const garrison = fiefs.reduce((a, s) => a + (s.garrison || []).reduce((b, t) => b + t.count, 0), 0);
  const founded = typeof k.founded === 'number' ? dateParts(k.founded).year : null;
  const head = pageHead(k.name, {
    kicker: k.alive ? `${CX(C.people)} · ${CX(realmNoun(C.realmWord))}` : 'Yıkılmış krallık',
    sub: E('span', {}, rh ? [CX(C.rulerTitle) + ' ', L({ type: 'hero', id: rh.id })] : 'Tahtı boş', founded ? (' ' + Tt('· kuruluşu {p1}', { p1: founded })) : ''),
    art: E('div.cx-art', {}, bannerArt(k.banner, 96, 150), k.alive ? null : E('div.cx-stamp', {}, 'Yıkıldı')),
  });
  const wars = k.wars.map(id => g.kingdoms[id]).filter(Boolean);
  const truces = Object.entries(k.truces || {}).filter(([, until]) => until > g.day).map(([id, until]) => [g.kingdoms[id], until]).filter(x => x[0]);
  const playerK = g.player ? g.playerKingdomId?.() : null;
  return E('div', {}, head,
    E('p.cx-lead', {}, k.alive
      ? Tt('{p1}, {p2} arasında {p3} hanedanın biat ettiği bir {p4}. {p5} şehir, {p6} kale ve {p7} köyden vergi toplar; sahada {p8} soylu birliği ve {p9} asker dolaşır.{p10}', { p1: TX(k.name), p2: CX(C.people).toLocaleLowerCase(locale()), p3: clans.length, p4: CX(realmNoun(C.realmWord)).toLocaleLowerCase(locale()), p5: towns.length, p6: castles.length, p7: vills.length, p8: lords.length, p9: fmt(men), p10: wars.length ? (' ' + Tt('Şu sıralar {p1} cephede savaşmaktadır.', { p1: wars.length })) : (' ' + Tt('Şimdilik sınırlarında barış hüküm sürüyor.')) })
      : Tt('{p1} artık yalnızca vakayinamelerde yaşıyor. Topraklarını kaybetmiş, hanedanları dağılmıştır.', { p1: k.name })),
    E('div.cx-cols', {},
      facts([
        ['Hükümdar', rh ? E('span', {}, CX(C.rulerTitle) + ' ', L({ type: 'hero', id: rh.id })) : '—'],
        ['Hükümdar hanedanı', ruler ? L({ type: 'clan', id: ruler.id }) : '—'],
        ['Mareşal', marshal ? L({ type: 'hero', id: marshal.id }) : 'Atanmamış'],
        ['Kültür', L({ type: 'culture', id: k.culture })],
        [PL('Hanedan', 'Clans'), fmt(clans.length)],
        ['Topraklar', Tt('{p1} şehir · {p2} kale · {p3} köy', { p1: towns.length, p2: castles.length, p3: vills.length })],
        ['Sahadaki ordu', Tt('{p1} birlik · {p2} asker', { p1: lords.length, p2: fmt(men) })],
        ['Garnizonlar', Tt('{p1} asker', { p1: fmt(garrison) })],
        playerK && playerK === k.id ? ['Senin durumun', 'Bu krallığa biat ettin'] : playerK && k.wars.includes(playerK) ? ['Senin durumun', E('span.cx-bad', {}, 'Sana karşı savaşta')] : null,
      ]),
      E('div.cx-card.cx-card--power', {}, E('div.cx-card__t', {}, 'Askerî güç'), E('div.cx-power__big', {}, fmt(pw)), UI.bar(pw, maxP, k.wars.length ? 'red' : ''), E('div.muted', {}, Tt('Bilinen krallıklar arasında {p1}. sırada', { p1: rank })),
        wars.length ? E('div.cx-vsbars', {}, wars.map(o => { const op = kingdomPower(ctx, o); const tot = pw + op || 1; return E('div.cx-vsbar', { tip: `${k.short}: ${fmt(pw)} — ${o.short}: ${fmt(op)}` }, E('span', {}, k.short || k.name), E('div.cx-vsbar__t', {}, E('i', { style: { width: (pw / tot * 100) + '%' } })), E('span', {}, o.short || o.name)); })) : null)),
    sec('Diplomasi', E('div.cx-dip', {},
      E('div', {}, E('h4.cx-h4', {}, 'Savaşta'), wars.length ? E('ul.cx-list2', {}, wars.map(o => E('li', {}, shieldIcon(o.banner, 16), L({ type: 'kingdom', id: o.id }),
        E('div.cx-exh', { tip: Tt('Savaş yorgunluğu — {p1}: {p2}, {p3}: {p4}. 30\'u aşınca barış olasılığı doğar.', { p1: k.short, p2: Math.round(k.exhaustion?.[o.id] || 0), p3: o.short, p4: Math.round(k.exhaustion?.[k.id] || 0) }) }, UI.bar(k.exhaustion?.[o.id] || 0, 40, 'red'), E('small', {}, Tt('yorgunluk {p1}', { p1: Math.round(k.exhaustion?.[o.id] || 0) })))))) : empty('Kimseyle savaşta değil.')),
      E('div', {}, E('h4.cx-h4', {}, 'Ateşkes'), truces.length ? E('ul.cx-list2', {}, truces.map(([o, until]) => E('li', {}, shieldIcon(o.banner, 16), L({ type: 'kingdom', id: o.id }), E('small.muted', {}, (' ' + Tt('{p1} gün daha', { p1: Math.ceil(until - g.day) })))))) : empty('Yürürlükte ateşkes yok.')))),
    sec(Tt('Hanedanlar ({p1})', { p1: clans.length }), E('div.cx-clangrid', {}, clans.map(c => {
      const L0 = g.heroes[c.leader];
      return E('div.cx-clan' + (c.id === k.ruler ? '.ruler' : ''), { onclick: () => nav({ type: 'clan', id: c.id }) }, shieldIcon(c.banner, 34), E('div', {}, L({ type: 'clan', id: c.id }), E('div', {}, stars(c.tier)), E('small.muted', {}, [L0 ? L0.name : null, Tt('{p1} kale/şehir', { p1: (c.fiefs || []).filter(id => g.settlements[id]?.kind !== 'village').length })].filter(Boolean).join(' · '))));
    }))),
    fiefs.length ? sec('Topraklar', E('div.cx-fiefs', {}, [...towns, ...castles].map(s => E('div.cx-fief', {}, kindIcon(s.kind), L({ type: 'settlement', id: s.id }), E('small.muted', {}, g.clans[s.owner]?.name || ''), s.siege ? E('span.cx-chip.cx-chip--bad', {}, 'kuşatmada') : null)),
      vills.length ? E('p.cx-small', {}, (Tt('{p1} köy:', { p1: vills.length }) + ' '), ...vills.slice(0, 40).flatMap((v, i) => [i ? ', ' : '', L({ type: 'settlement', id: v.id })]), vills.length > 40 ? (' ' + Tt('ve {p1} köy daha', { p1: vills.length - 40 })) : '') : null)) : null,
    chronicleFor(ctx, [k.name, k.short], nav));
};

PAGES.clan = (ctx, r, L, nav) => {
  const g = ctx.g, c = g.clans[r.id];
  if (!c) return pageMissing(ctx, r, L, nav);
  const k = g.kingdoms[c.kingdom];
  const C = CULTURES[c.culture] || CULTURES.west;
  const leader = g.heroes[c.leader];
  const members = (c.members || []).map(id => g.heroes[id]).filter(Boolean);
  const aliveM = members.filter(h => h.alive), deadM = members.filter(h => !h.alive);
  const roleOrder = h => h.id === c.leader ? 0 : h.companionOf ? 3 : (leader && leader.spouse === h.id) ? 1 : 2;
  aliveM.sort((a, b) => roleOrder(a) - roleOrder(b) || heroAge(g, b) - heroAge(g, a));
  const next = TIER_RENOWN[(c.tier || 0) + 1];
  const prev = TIER_RENOWN[c.tier || 0] || 0;
  const fiefs = (c.fiefs || []).map(id => g.settlements[id]).filter(Boolean);
  const big = fiefs.filter(s => s.kind !== 'village'), vills = fiefs.filter(s => s.kind === 'village');
  const parties = vals(g.parties).filter(p => p.clan === c.id && (p.kind === 'lord' || p.kind === 'player'));
  const isRuler = k && k.ruler === c.id;
  const head = pageHead(c.name, {
    kicker: Tt('{p1} hanedanı{p2}', { p1: CX(C.name), p2: isRuler ? (' · ' + Tt('hükümdar soyu')) : '' }),
    sub: E('span', {}, k ? [L({ type: 'kingdom', id: k.id }), ' · ', Tt(isRuler ? 'tahtının sahibi' : 'vasalı')] : Tt('Hiçbir taca bağlı değil')),
    art: E('div.cx-art', {}, bannerArt(c.banner, 96, 150)),
  });
  const memberCard = h => {
    const age = Math.floor(heroAge(g, h));
    return E('div.cx-mem' + (h.alive ? '' : '.dead') + (h.id === c.leader ? '.lead' : ''), { onclick: () => nav({ type: 'hero', id: h.id }) },
      heroPortrait(g, h, 72), E('div.cx-mem__n', {}, L({ type: 'hero', id: h.id })),
      E('div.cx-mem__r', {}, clanRole(g, h)),
      E('div.cx-mem__a', {}, h.alive ? Tt('{p1} yaşında', { p1: age }) : `† ${dateParts(h.deathDay).year}`),
      h.alive && g.player && !h.isPlayer ? relChip(h.relation) : null);
  };
  return E('div', {}, head,
    E('div.cx-cols', {},
      E('div.cx-card.cx-card--tier', {}, E('div.cx-card__t', {}, 'Katman ve ün'), E('div.cx-tier', {}, stars(c.tier), E('b', {}, Tt('{p1}. katman', { p1: c.tier || 0 }))),
        UI.bar((c.renown || 0) - prev, next ? next - prev : 1, ''), E('div.muted', {}, next ? Tt('Ün {p1} / {p2} — sonraki katmana {p3}', { p1: fmt(c.renown), p2: fmt(next), p3: fmt(next - c.renown) }) : Tt('Ün {p1} — en yüksek katman', { p1: fmt(c.renown) }))),
      facts([
        ['Reis', leader ? L({ type: 'hero', id: leader.id }) : '—'],
        ['Krallık', k ? L({ type: 'kingdom', id: k.id }) : 'Bağımsız'],
        ['Kültür', L({ type: 'culture', id: c.culture })],
        ['Hazine', Tt('{p1} altın', { p1: fmt(c.isPlayer && g.player ? g.player.gold : c.gold) })],
        ['Nüfuz', fmt(c.influence)],
        ['Güç', fmt(clanStrength(g, c)), 'Sahadaki birliklerin ve garnizonların toplam gücü'],
        ['Yaşayan üye', `${aliveM.length}${deadM.length ? (' ' + Tt('({p1} ölü)', { p1: deadM.length })) : ''}`],
      ])),
    sec('Hanedan Üyeleri', aliveM.length ? E('div.cx-memgrid', {}, aliveM.map(memberCard)) : empty('Bu hanedandan yaşayan kimse kalmadı.'),
      deadM.length ? E('details.cx-details', {}, E('summary', {}, Tt('Atalar ve kayıplar ({p1})', { p1: deadM.length })), E('div.cx-memgrid', {}, deadM.map(memberCard))) : null),
    sec('Topraklar', fiefs.length ? E('div', {},
      E('div.cx-fiefs', {}, big.map(s => E('div.cx-fief', {}, kindIcon(s.kind), L({ type: 'settlement', id: s.id }), E('small.muted', {}, s.kind === 'town' ? Tt('refah {p1}', { p1: fmt(s.prosperity) }) : Tt('{p1} asker', { p1: (s.garrison || []).reduce((a, t) => a + t.count, 0) }))))),
      vills.length ? E('p.cx-small', {}, Tt('Köyler: '), ...vills.flatMap((v, i) => [i ? ', ' : '', L({ type: 'settlement', id: v.id })])) : null) : empty('Toprağı yok; kılıcıyla ve itibarıyla geçinir.')),
    parties.length ? sec('Sahadaki Birlikler', E('ul.cx-list2', {}, parties.map(p => { const h = g.heroes[p.leader]; return E('li', {}, kindIcon('troop'), h ? L({ type: 'hero', id: h.id }) : 'Birlik', E('small.muted', {}, ' ' + Tt('{p1} asker', { p1: fmt(troopCount(p)) }) + (p.besieging ? (' · ' + Tt('kuşatmada')) : '')), mapBtn(ctx, p.x, p.y)); }))) : null,
    chronicleFor(ctx, [c.name], nav));
};

function famNode(ctx, h, label, L, self = false) {
  const g = ctx.g;
  if (!h) return E('div.cx-fam__n.unknown', {}, E('span.cx-pt.cx-pt--none', { style: { width: '46px', height: '46px' } }), E('b', {}, 'Bilinmiyor'), E('small', {}, label));
  return E('div.cx-fam__n' + (self ? '.self' : '') + (h.alive ? '' : '.dead'), {}, heroPortrait(g, h, 46), self ? E('b', {}, h.name) : L({ type: 'hero', id: h.id }), E('small', {}, label + (h.alive ? ` · ${Math.floor(heroAge(g, h))}` : ' · †')));
}
PAGES.hero = (ctx, r, L, nav) => {
  const g = ctx.g, h = g.heroes[r.id];
  if (!h) return pageMissing(ctx, r, L, nav);
  const c = g.clans[h.clan]; const k = c && g.kingdoms[c.kingdom];
  const age = heroAge(g, h);
  const title = heroTitle(g, h);
  const party = h.party && g.parties[h.party];
  const father = g.heroes[h.father], mother = g.heroes[h.mother], spouse = g.heroes[h.spouse];
  const children = (h.children || []).map(id => g.heroes[id]).filter(Boolean).sort((a, b) => a.birthDay - b.birthDay);
  const sibs = (h.father || h.mother) ? vals(g.heroes).filter(o => o.id !== h.id && ((h.father && o.father === h.father) || (h.mother && o.mother === h.mother))).sort((a, b) => a.birthDay - b.birthDay) : [];
  // status
  let status;
  if (h.alive === false) status = E('div.cx-status.dead', {}, E('b', {}, '†'), (' ' + Tt('{p1} tarihinde, {p2} yaşında öldü. Sebep: {p3}.', { p1: fmtDate(h.deathDay), p2: Math.floor(age), p3: h.deathCause || 'bilinmiyor' })));
  else if (h.prisonerOf) {
    const cap = h.prisonerOf === 'player' ? null : g.parties[h.prisonerOf];
    const ch = cap && g.heroes[cap.leader];
    status = E('div.cx-status.bad', {}, E('b', {}, Tt('Esir.') + ' '), h.prisonerOf === 'player' ? Tt('Senin zindanında, fidye ya da af bekliyor.') : ch ? E('span', {}, L({ type: 'hero', id: ch.id }), ' ', Tt('tarafından tutuluyor.')) : Tt('Yeri bilinmeyen bir zindanda.'), cap ? mapBtn(ctx, cap.x, cap.y) : null);
  } else if (party) {
    const where = party.inSettlement && g.settlements[party.inSettlement];
    const sieging = party.besieging && g.settlements[party.besieging];
    const own = party.kind === 'player';
    status = E('div.cx-status.ok', {}, E('b', {}, own ? (h.isPlayer ? Tt('Bölüğünün başında.') + ' ' : Tt('Bölüğünde seninle.') + ' ') : Tt('Sahada.') + ' '), Tt('{p1} kişilik birlik', { p1: fmt(troopCount(party)) }),
      where ? E('span', {}, ', ', L({ type: 'settlement', id: where.id })) : null,
      sieging ? E('span', {}, ' · ', Tt('kuşatmada:'), ' ', L({ type: 'settlement', id: sieging.id })) : null, '.', mapBtn(ctx, party.x, party.y));
  } else if (h.location && g.settlements[h.location]) status = E('div.cx-status', {}, L({ type: 'settlement', id: h.location }), ' · ', Tt(h.wanderer ? 'hanında bir efendi arıyor.' : 'yerleşimde kalıyor.'));
  else status = E('div.cx-status', {}, Tt(age < 16 ? 'Ailesinin yanında büyüyor.' : 'Hanedanının konağında.'));

  const traits = traitDescriptors(h);
  const skills = Object.entries(h.skills || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const portrait = heroPortrait(g, h, 168, { frame: 'none' });
  const head = pageHead(h.name, {
    kicker: [title, c ? c.name : null].filter(Boolean).join(' · ') || 'Kişi',
    sub: E('span', {}, h.alive === false ? `${dateParts(h.birthDay).year} – ${dateParts(h.deathDay).year}` : Tt('{p1} yaşında · doğumu {p2}', { p1: Math.floor(age), p2: fmtDate(h.birthDay, true) })),
  });
  const tree = E('div.cx-fam', {},
    E('div.cx-fam__row', {}, famNode(ctx, father, 'Baba', L), famNode(ctx, mother, 'Anne', L)),
    E('div.cx-fam__link'),
    E('div.cx-fam__row.mid', {}, sibs.map(s => famNode(ctx, s, s.female ? 'Kız kardeş' : 'Erkek kardeş', L)), famNode(ctx, h, 'Kendisi', L, true), spouse ? [E('span.cx-fam__ring', { tip: 'Evli' }, '⚭'), famNode(ctx, spouse, 'Eşi', L)] : null),
    children.length ? [E('div.cx-fam__link'), E('div.cx-fam__row', {}, children.map(ch => famNode(ctx, ch, ch.female ? 'Kızı' : 'Oğlu', L)))] : null);
  const isMine = g.player && h.clan === g.player.clan;
  return E('div.cx-hero', {}, head,
    E('div.cx-hero__top', {},
      E('figure.cx-hero__pt' + (h.alive === false ? '.dead' : ''), {}, portrait, E('figcaption', {}, c ? shieldIcon(c.banner, 22) : null, E('span', {}, title || (h.wanderer ? 'Gezgin' : '')))),
      E('div.cx-hero__info', {},
        status,
        facts([
          ['Hanedan', c ? L({ type: 'clan', id: c.id }) : (h.wanderer ? 'Hanedansız gezgin' : '—')],
          ['Krallık', k ? L({ type: 'kingdom', id: k.id }) : '—'],
          ['Kültür', L({ type: 'culture', id: h.culture })],
          ['Hanedandaki yeri', c ? clanRole(g, h) : null],
          ['Seviye', h.level != null ? fmt(h.level) : null],
          ['Savaş gücü', h.power != null ? fmt(h.power) : null],
        ]),
        g.player && !h.isPlayer ? E('div.cx-relbox', {}, E('div.cx-card__t', {}, 'Sana karşı tavrı'), relMeter(h.relation), memList(g, h)) : null,
        isMine && ctx.openCharacter ? E('button.sk-btn.small.primary', { onclick: () => ctx.openCharacter(h.id) }, 'Karakter sayfasını aç') : null)),
    sec('Huyu', traits.length ? E('div.cx-traits', {}, traits.map(t => E('span.cx-trait.' + (t.value > 0 ? 'pos' : 'neg'), { tip: `${t.trait}: ${t.value > 0 ? '+' : ''}${t.value}` }, E('i', {}, (t.value > 0 ? '▲' : '▼').repeat(Math.abs(t.value))), t.label))) : null, E('p.cx-sketch', {}, traitSketch(h))),
    quirkOf(h) ? sec('Merakı', E('p.cx-sketch', {}, E('b', {}, quirkOf(h).name), ' · ', quirkOf(h).desc)) : null,
    h.story ? sec('Hikâyesi', E('p.cx-story', {}, linkify(ctx, h.story, nav))) : null,
    sec('Becerileri', E('div.cx-skills', {}, skills.map(([id, v]) => E('div.cx-skill', { tip: SKILL_INDEX[id]?.desc || null }, E('span', {}, SKILL_INDEX[id]?.name || id), UI.bar(v, 300, v >= 150 ? 'green' : ''), E('b', {}, fmt(v))))),
      h.attrs ? E('div.cx-attrs', {}, ATTRIBUTES.map(a => E('span.cx-attr', { tip: a.desc }, E('small', {}, a.short), E('b', {}, h.attrs[a.id] ?? '—')))) : null),
    sec('Soy Ağacı', tree),
    chronicleFor(ctx, [h.name], nav));
};

PAGES.notable = (ctx, r, L, nav) => {
  const g = ctx.g; const rec = notableIndex(g).get(r.id);
  if (!rec) return pageMissing(ctx, r, L, nav);
  const { n, s } = rec; const T = NOTABLE_INDEX[n.type];
  const trait = TRAIT_WORDS[n.trait];
  const slots = (n.slots || []).filter(Boolean);
  return E('div.cx-hero', {}, pageHead(n.name, { kicker: `${T?.name || 'İleri gelen'} · ${s.name}`, sub: Tt('{p1} yaşında · {p2}', { p1: n.age, p2: CULTURES[n.culture]?.people || '' }) }),
    E('div.cx-hero__top', {},
      E('figure.cx-hero__pt', {}, notablePortrait(n, 150), E('figcaption', {}, E('span', {}, T?.name || ''))),
      E('div.cx-hero__info', {},
        E('p.cx-lead', {}, T?.desc || ''),
        facts([
          ['Yerleşim', L({ type: 'settlement', id: s.id })],
          ['Mizaç', trait ? trait.p[0] : null],
          ['Nüfuz', E('span', {}, fmt(n.power), ' ', UI.bar(n.power, 400, 'green'))],
        ]),
        g.player ? E('div.cx-relbox', {}, E('div.cx-card__t', {}, 'Sana karşı tavrı'), relMeter(n.relation)) : null)),
    sec('Asker Verebilecekleri', slots.length ? E('ul.cx-list2', {}, slots.map(id => E('li', {}, kindIcon('troop'), L({ type: 'troop', id }), E('small.muted', {}, ' ' + Tt('{p1}. kademe', { p1: ROMAN[TROOPS[id]?.tier] || '' }))))) : empty('Şu an gönüllü bekleyen kimse yok.')));
};

const KIND_LEAD = {
  castle: (s, C, b) => Tt('{p1}, {p2} üzerinde yükselen, {p3} surlarla çevrili bir {p4} kalesi. Ambarlarında aşağı yukarı {p5} ölçek erzak saklanır; kuşatmaya ne kadar dayanacağını o belirler.', { p1: s.name, p2: b, p3: Tt(['', 'tek kat ahşap', 'taş', 'çifte taş'][s.wallLevel || 1] || 'taş'), p4: CX(C.people).toLocaleLowerCase(locale()), p5: fmt(s.foodStock || 0) }),
};
PAGES.settlement = (ctx, r, L, nav) => {
  const g = ctx.g, s = g.settlements[r.id];
  if (!s) return pageMissing(ctx, r, L, nav);
  const C = CULTURES[s.culture] || CULTURES.west;
  const c = g.clans[s.owner]; const k = g.kingdomOfSettlement ? g.kingdomOfSettlement(s) : g.kingdoms[c?.kingdom];
  const origin = g.kingdoms[s.realmOrigin];
  const biome = BIOMES[s.biome]?.name || '';
  let lead = '';
  try {
    if (s.kind === 'town') lead = describeSettlement('town', s.culture, s.prosperity, { name: s.name });
    else if (s.kind === 'village') lead = describeSettlement('village', s.culture, s.hearth, { name: s.name });
    else if (s.kind === 'castle') lead = KIND_LEAD.castle(s, C, biome ? Tt(biome).toLocaleLowerCase(locale()) : Tt('bir tepe'));
    else if (s.kind === 'hideout') { const bt = BANDIT_TYPES.find(b => b.id === s.banditType); lead = Tt('{p1} burayı yuva edinmiş. {p2}{p3}', { p1: Tt(bt?.name || 'Haydutlar'), p2: Tt(bt?.desc || ''), p3: s.cleared ? (' ' + Tt('Yuva dağıtıldı; şimdilik sessiz.')) : '' }); }
  } catch (e) { lead = ''; }
  const head = pageHead(s.name, {
    kicker: `${Tt(KIND_NAMES[s.kind] || 'Yerleşim')} · ${CX(C.name)}${biome ? ' · ' + Tt(biome) : ''}`,
    sub: E('span', {}, c ? [L({ type: 'clan', id: c.id }), ' · ', Tt('hanedanının elinde')] : s.kind === 'hideout' ? Tt('Kanunun ulaşmadığı yer') : Tt('Sahipsiz'), k ? [', ', L({ type: 'kingdom', id: k.id })] : null),
    art: c ? E('div.cx-art', {}, shieldIcon(c.banner, 74, 'cx-sh cx-sh--big')) : null,
  });
  const gar = (s.garrison || []).filter(t => t.count > 0).slice().sort((a, b) => (TROOPS[b.id]?.tier || 0) - (TROOPS[a.id]?.tier || 0) || b.count - a.count);
  const garTotal = gar.reduce((a, t) => a + t.count, 0);
  const now = g.day * 24 + (g.hour || 0);
  let siege = null;
  if (s.siege) {
    const sp = g.parties[s.siege.by]; const sh = sp && g.heroes[sp.leader]; const sk = g.kingdoms[s.siege.kingdom];
    const days = Math.max(0, (now - (s.siege.start || now)) / 24);
    const eta = s.siege.assaultAt != null ? Math.max(0, (s.siege.assaultAt - now) / 24) : null;
    siege = E('div.cx-siege', {}, E('b', {}, Tt('Kuşatma altında!') + ' '), sk ? L({ type: 'kingdom', id: sk.id }) : Tt('Düşman'), ' ', Tt('ordusu'), sh ? [', ', L({ type: 'hero', id: sh.id }), ' ', Tt('komutasında')] : '', Tt(', {p1} surların önünde.', { p1: days < 1 ? Tt('bugün') : Tt('{p1} gündür', { p1: Math.floor(days) }) }),
      eta != null ? E('div.muted', {}, eta < 0.5 ? 'Hücum her an başlayabilir.' : Tt('Hücum beklentisi: yaklaşık {p1} gün.', { p1: Math.ceil(eta) })) : null, sp ? mapBtn(ctx, sp.x, sp.y, 'Kuşatanı göster') : null);
  }
  const raided = s.raidedUntil > g.day;
  const bars = [];
  if (s.kind === 'town') bars.push(meter('Refah', s.prosperity, 10000, 'green', fmt(s.prosperity), (() => { const b = prosperityBand(s.prosperity, 'town'); return { poor: 'Yoksul bir şehir', modest: 'Orta hâlli bir şehir', rich: 'Zengin bir şehir' }[b]; })()));
  if (s.kind === 'castle') bars.push(meter('Refah', s.prosperity, 2500, 'green'));
  if (s.kind === 'village') bars.push(meter('Hane', s.hearth, 900, 'green', fmt(s.hearth), 'Köydeki ocak sayısı; üretimi belirler.'));
  if (s.kind !== 'hideout') { bars.push(meter('Sadakat', s.loyalty, 100, s.loyalty < 35 ? 'red' : '')); bars.push(meter('Güvenlik', s.security, 100, s.security < 35 ? 'red' : '')); }
  const bound = s.kind === 'village' ? g.settlements[s.boundTo] : null;
  const vills = (s.villages || []).map(id => g.settlements[id]).filter(Boolean);
  const vt = s.kind === 'village' ? VILLAGE_TYPE_INDEX[s.vtype] : null;
  // market
  let market = null;
  if (s.kind === 'town' && s.market && ctx.sim?.price) {
    const rows = [];
    for (const gid of GOOD_IDS) { let pr = 0; try { pr = ctx.sim.price(s, gid); } catch (e) { continue; } rows.push({ gid, pr, ratio: pr / (GOODS[gid].basePrice || 1), stock: s.market[gid] || 0 }); }
    rows.sort((a, b) => a.ratio - b.ratio);
    const gl = x => E('li', { tip: GOODS[x.gid].desc }, E('span', {}, GOODS[x.gid].name), E('small.muted', {}, ' ' + Tt('{p1} adet', { p1: fmt(x.stock) })), E('b.' + (x.ratio < 0.9 ? 'pos' : x.ratio > 1.15 ? 'neg' : ''), {}, Tt('{p1} altın', {p1:fmt(x.pr)})));
    market = sec('Pazar', E('div.cx-dip', {}, E('div', {}, E('h4.cx-h4', {}, 'Ucuz olanlar'), E('ul.cx-goods', {}, rows.slice(0, 6).map(gl))), E('div', {}, E('h4.cx-h4', {}, 'Pahalı olanlar'), E('ul.cx-goods', {}, rows.slice(-6).reverse().map(gl)))),
      s.visited || (g.player?.priceMemory?.[s.id]) ? null : E('p.cx-small.muted', {}, 'Fiyatlar tüccarların ağzından derlenmiştir; yerinde görmeden emin olma.'));
  }
  const notables = (s.notables || []);
  return E('div', {}, head,
    lead ? E('p.cx-lead', {}, lead) : null,
    siege, raided ? E('div.cx-siege.raided', {}, E('b', {}, 'Yağmalandı. '), Tt('Tarlalar yanmış, ambarlar boş; toparlanması {p1} gün sürecek.', { p1: Math.ceil(s.raidedUntil - g.day) })) : null,
    E('div.cx-cols', {},
      facts([
        ['Sahip', c ? L({ type: 'clan', id: c.id }) : '—'],
        ['Krallık', k ? L({ type: 'kingdom', id: k.id }) : '—'],
        origin && k && origin.id !== k.id ? ['Kuran krallık', L({ type: 'kingdom', id: origin.id }), 'Bu yer sonradan el değiştirdi.'] : null,
        ['Kültür', L({ type: 'culture', id: s.culture })],
        s.wallLevel ? ['Surlar', Tt('{p1}. seviye', { p1: s.wallLevel })] : null,
        s.kind === 'village' && bound ? ['Bağlı olduğu yer', L({ type: 'settlement', id: bound.id })] : null,
        s.kind !== 'village' && s.kind !== 'hideout' ? ['Milis', fmt(s.militia || 0)] : null,
        s.kind === 'village' && vt ? ['Uğraşı', vt.name] : null,
      ]),
      bars.length ? E('div.cx-card', {}, E('div.cx-card__t', {}, 'Durum'), bars, E('div.cx-mapline', {}, mapBtn(ctx, s.x, s.y), ' ', travelBtn(ctx, s))) : E('div.cx-mapline', {}, mapBtn(ctx, s.x, s.y), ' ', travelBtn(ctx, s))),
    s.kind === 'village' && s.produces?.length ? sec('Ürettikleri', E('div.cx-prod', {}, s.produces.map(pr => { const gd = GOODS[pr.good]; const amt = pr.rate * Math.pow((s.hearth || 300) / 300, 0.85); return E('div.cx-prodi', { tip: gd?.desc || null }, E('b', {}, gd?.name || pr.good), E('small', {}, Tt('günde ~{p1}', { p1: amt < 1 ? dsep(amt.toFixed(1)) : fmt(amt) }))); }))) : null,
    vills.length ? sec(Tt('Bağlı Köyler ({p1})', { p1: vills.length }), E('div.cx-fiefs', {}, vills.map(v => E('div.cx-fief', {}, kindIcon('village'), L({ type: 'settlement', id: v.id }), E('small.muted', {}, VILLAGE_TYPE_INDEX[v.vtype]?.name || ''), v.raidedUntil > g.day ? E('span.cx-chip.cx-chip--bad', {}, 'yağmalı') : null)))) : null,
    s.kind === 'town' || s.kind === 'castle' ? sec(Tt('Garnizon ({p1})', { p1: fmt(garTotal) }), gar.length ? E('table.sk-table.cx-table', {}, E('thead', {}, E('tr', {}, E('th', {}, 'Birlik'), E('th', {}, 'Kademe'), E('th', {}, 'Sınıf'), E('th.r', {}, 'Sayı'))),
      E('tbody', {}, gar.map(t => { const tr = TROOPS[t.id]; return E('tr', {}, E('td', {}, L({ type: 'troop', id: t.id })), E('td', {}, ROMAN[tr?.tier] || '—'), E('td', {}, CLASS_NAMES[tr?.cls] || ''), E('td.r', {}, fmt(t.count), t.wounded ? E('small.neg', {}, (' ' + Tt('({p1} yaralı)', { p1: t.wounded }))) : null)); }))) : empty('Surlarda nöbet tutan kimse yok.')) : null,
    notables.length ? sec('İleri Gelenler', E('div.cx-notgrid', {}, notables.map(n => E('div.cx-not', { onclick: () => nav({ type: 'notable', id: n.id }) }, notablePortrait(n, 58), E('div', {}, L({ type: 'notable', id: n.id }), E('div.muted', {}, NOTABLE_INDEX[n.type]?.name || ''), E('div', {}, E('small', {}, Tt('nüfuz {p1}', { p1: fmt(n.power) })), g.player ? [' ', relChip(n.relation)] : null)))))) : null,
    s.kind === 'town' ? sec('Atölyeler', s.workshops?.length ? E('ul.cx-list2', {}, s.workshops.map(w => { const d = WORKSHOP_INDEX[w.type]; return E('li', { tip: d?.desc || null }, E('b', {}, d?.name || w.type), E('small.muted', {}, ' ' + Tt('{p1}. seviye', { p1: w.level || 1 }) + ' · ' + Tt(w.owner === 'player' ? 'senin' : 'yerel ustaların') + (w.lastProfit != null ? (' ' + Tt('· son gün {p1}{p2} d', { p1: w.lastProfit >= 0 ? '+' : '', p2: fmt(w.lastProfit) })) : ''))); })) : empty('Çarşıda kayda değer bir atölye yok.')) : null,
    market,
    chronicleFor(ctx, [s.name], nav));
};

// ----- troop upgrade graph (canvas edges + HTML nodes) --------------------------------------------
function troopComponent(id) {
  const t = TROOPS[id]; if (!t) return [];
  if (t.faction === 'culture') return troopTree(t.culture).ids;
  const seen = new Set([id]); const q = [id];
  while (q.length) { const x = q.pop(); for (const y of [...(TROOPS[x]?.upgrades || []), ...(UPGRADE_SOURCES[x] || [])]) if (TROOPS[y] && !seen.has(y)) { seen.add(y); q.push(y); } }
  return [...seen];
}
export function troopGraph(ids, focusId = null, onPick = null) {
  const set = new Set(ids.filter(id => TROOPS[id]));
  const list = [...set];
  if (!list.length) return E('div');
  const minT = Math.min(...list.map(id => TROOPS[id].tier)), maxT = Math.max(...list.map(id => TROOPS[id].tier));
  const kids = id => (TROOPS[id].upgrades || []).filter(u => set.has(u));
  const roots = list.filter(id => !(UPGRADE_SOURCES[id] || []).some(s => set.has(s))).sort((a, b) => (TROOPS[a].noble - TROOPS[b].noble) || TROOPS[a].tier - TROOPS[b].tier);
  const pos = {}; let row = 0;
  const place = id => {
    if (pos[id]) return pos[id].y;
    pos[id] = { y: 0 };
    const ks = kids(id).filter(k => !pos[k]);
    if (!ks.length) { pos[id].y = row++; return pos[id].y; }
    const ys = ks.map(place); pos[id].y = (Math.min(...ys) + Math.max(...ys)) / 2; return pos[id].y;
  };
  for (const r0 of roots) { if (row > 0) row += 0.5; place(r0); }
  for (const id of list) if (!pos[id]) { row += 0.5; place(id); }
  // highlight path
  const hot = new Set();
  if (focusId && set.has(focusId)) {
    hot.add(focusId);
    const up = [focusId]; while (up.length) { const x = up.pop(); for (const s of UPGRADE_SOURCES[x] || []) if (set.has(s) && !hot.has(s)) { hot.add(s); up.push(s); } }
    const dn = [focusId]; while (dn.length) { const x = dn.pop(); for (const u of kids(x)) if (!hot.has(u)) { hot.add(u); dn.push(u); } }
  }
  const CW = 150, RH = 34, NW = 134, NH = 26, PADX = 6, PADY = 26;
  const W = (maxT - minT + 1) * CW + PADX, H = Math.ceil(row) * RH + PADY + 6;
  const xy = id => ({ x: PADX + (TROOPS[id].tier - minT) * CW, y: PADY + pos[id].y * RH });
  const host = E('div.cx-tg', { style: { width: W + 'px', height: H + 'px' } });
  const cv = E('canvas.cx-tg__c', { width: Math.round(W * dpr()), height: Math.round(H * dpr()) });
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  host.append(cv);
  for (let t = minT; t <= maxT; t++) host.append(E('div.cx-tg__col', { style: { left: (PADX + (t - minT) * CW) + 'px', width: NW + 'px' } }, Tt('{p1}. kademe', { p1: ROMAN[t] })));
  try {
    const c2 = cv.getContext('2d'); const k = dpr();
    c2.scale(k, k); c2.lineCap = 'round';
    for (const id of list) for (const u of kids(id)) {
      const a = xy(id), b = xy(u);
      const x0 = a.x + NW, y0 = a.y + NH / 2, x1 = b.x, y1 = b.y + NH / 2, mx = (x0 + x1) / 2;
      const on = hot.has(id) && hot.has(u);
      c2.beginPath(); c2.moveTo(x0, y0); c2.bezierCurveTo(mx, y0, mx, y1, x1, y1);
      c2.strokeStyle = on ? 'rgba(150,40,26,.9)' : 'rgba(70,52,30,.38)'; c2.lineWidth = on ? 2.2 : 1.2; c2.stroke();
      c2.beginPath(); c2.moveTo(x1, y1); c2.lineTo(x1 - 6, y1 - 3.2); c2.lineTo(x1 - 6, y1 + 3.2); c2.closePath(); c2.fillStyle = on ? 'rgba(150,40,26,.9)' : 'rgba(70,52,30,.5)'; c2.fill();
    }
  } catch (e) { /* canvas optional */ }
  const fam = t => t.mounted ? 'mount' : ['arc', 'xbow', 'skirm'].includes(t.cls) ? 'rng' : 'foot';
  for (const id of list) {
    const t = TROOPS[id]; const p = xy(id);
    const n = E((onPick ? 'button' : 'div') + '.cx-tg__n.' + fam(t) + (t.noble ? '.noble' : '') + (id === focusId ? '.focus' : '') + (focusId && !hot.has(id) ? '.cold' : ''), {
      style: { left: p.x + 'px', top: p.y + 'px', width: NW + 'px', height: NH + 'px' },
      tip: () => E('div', {}, E('h4', {}, t.name), E('div', {}, `${Tt('{p1}. kademe', { p1: ROMAN[t.tier] })} ${Tt(CLASS_NAMES[t.cls] || '')}${t.noble ? ' · ' + Tt('soylu hat') : ''}`), E('div.muted', {}, Tt('Can {p1} · Saldırı {p2} · Savunma {p3}{p4} · Ücret {p5}', { p1: t.hp, p2: t.atk, p3: t.def, p4: t.rng ? ' · ' + Tt('Menzil {p1}', { p1: t.rng }) : '', p5: t.wage }))),
      onclick: () => onPick && onPick({ type: 'troop', id }),
    }, E('span.cx-tg__p', {}, '◆'.repeat(t.tier)), E('span.cx-tg__t', {}, t.name));
    host.append(n);
  }
  return E('div.cx-tgwrap', {}, host, E('div.cx-tg__legend', {}, E('span.foot', {}, 'Piyade'), E('span.rng', {}, 'Menzilli'), E('span.mount', {}, 'Atlı'), E('span.noble', {}, 'Soylu hat')));
}
let _troopMax = null;
function troopMax() {
  if (_troopMax) return _troopMax;
  const m = { hp: 1, atk: 1, def: 1, rng: 1, spd: 1, power: 1 };
  for (const t of vals(TROOPS)) { m.hp = Math.max(m.hp, t.hp); m.atk = Math.max(m.atk, t.atk); m.def = Math.max(m.def, t.def); m.rng = Math.max(m.rng, t.rng); m.spd = Math.max(m.spd, t.spd); m.power = Math.max(m.power, troopPower(t)); }
  return (_troopMax = m);
}
PAGES.troop = (ctx, r, L, nav) => {
  const g = ctx.g, t = TROOPS[r.id];
  if (!t) return pageMissing(ctx, r, L, nav);
  const M = troopMax();
  const isC = t.faction === 'culture';
  // census of the known world
  let total = 0; const where = new Map();
  for (const p of vals(g.parties)) for (const st of p.troops || []) if (st.id === t.id) total += st.count;
  for (const s of vals(g.settlements)) for (const st of s.garrison || []) if (st.id === t.id) { total += st.count; where.set(s.id, (where.get(s.id) || 0) + st.count); }
  const topWhere = [...where.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const sources = (UPGRADE_SOURCES[t.id] || []).filter(id => TROOPS[id]);
  const gear = (t.gear || []).filter(id => ITEMS[id]);
  return E('div', {},
    pageHead(t.name, { kicker: `${Tt('{p1}. kademe', { p1: ROMAN[t.tier] })} · ${Tt(CLASS_NAMES[t.cls] || '')}${t.noble ? ' · ' + Tt('soylu hat') : ''}`, sub: E('span', {}, isC ? [L({ type: 'culture', id: t.culture }), ' · ', Tt('ordusundan')] : (FACTION_NAMES[t.faction] || '')) }),
    t.desc ? E('p.cx-lead.cx-quote', {}, t.desc) : null,
    E('div.cx-cols', {},
      E('div.cx-card', {}, E('div.cx-card__t', {}, 'Savaş değerleri'),
        meter('Can', t.hp, M.hp), meter('Saldırı', t.atk, M.atk, 'red'), meter('Savunma', t.def, M.def), t.rng ? meter('Menzil', t.rng, M.rng, 'green') : null, meter('Hız', t.spd, M.spd, '', dsep(t.spd)), meter('Toplam güç', troopPower(t), M.power, 'red')),
      facts([
        ['Sınıf', CLASS_NAMES[t.cls] || t.cls],
        ['Günlük ücret', Tt('{p1} altın', { p1: fmt(t.wage) })],
        t.upgrades?.length ? ['Terfi', Tt('{p1} deneyim · {p2} altın', { p1: fmt(t.xpToUpgrade), p2: fmt(t.upgradeCost) })] : ['Terfi', 'Yolun sonu'],
        t.requiresHorse ? ['Gereksinim', 'Terfi için bir binek gerekir'] : null,
        sources.length ? ['Yetiştiği birlik', E('span', {}, sources.flatMap((id, i) => [i ? ', ' : '', L({ type: 'troop', id })]))] : null,
        t.upgrades?.length ? ['Yükselebileceği', E('span', {}, t.upgrades.filter(id => TROOPS[id]).flatMap((id, i) => [i ? ', ' : '', L({ type: 'troop', id })]))] : null,
        ['Bilinen dünyada', Tt('{p1} asker', { p1: fmt(total) }), 'Sahadaki birlikler ve garnizonlardaki toplam'],
      ])),
    sec(isC ? Tt('{p1} Terfi Ağacı', { p1: CX(CULTURES[t.culture]?.name || '') }) : 'Terfi Yolu', E('div.cx-tgscroll', {}, troopGraph(troopComponent(t.id), t.id, nav))),
    gear.length ? sec('Teçhizatı', E('div.cx-gear', {}, gear.map(id => { const it = ITEMS[id]; return E('div.cx-geari', {}, E('small', {}, TYPE_ONE[it.type] || ''), L({ type: 'item', id })); }))) : null,
    topWhere.length ? sec('En Kalabalık Garnizonlar', E('ul.cx-list2', {}, topWhere.map(([sid, n]) => E('li', {}, kindIcon(g.settlements[sid]?.kind || 'town'), L({ type: 'settlement', id: sid }), E('small.muted', {}, ' ' + Tt('{p1} asker', { p1: fmt(n) })))))) : null);
};

let _itemMax = null;
function itemMax(type) {
  _itemMax ||= {};
  if (_itemMax[type]) return _itemMax[type];
  const m = {}; for (const it of vals(ITEMS)) if (it.type === type) for (const [k, v] of Object.entries(it.stats || {})) if (typeof v === 'number') m[k] = Math.max(m[k] || 1, v);
  m.__power = Math.max(1, ...vals(ITEMS).filter(it => it.type === type).map(itemPower));
  return (_itemMax[type] = m);
}
PAGES.item = (ctx, r, L, nav) => {
  const it = ITEMS[r.id];
  if (!it) return pageMissing(ctx, r, L, nav);
  const M = itemMax(it.type);
  const users = TROOP_IDS.filter(id => (TROOPS[id].gear || []).includes(it.id));
  const stats = Object.entries(it.stats || {}).filter(([, v]) => typeof v === 'number' && v);
  const pw = itemPower(it);
  return E('div', {},
    pageHead(it.name, { kicker: `${Tt(TYPE_ONE[it.type] || it.type)}${it.kind && it.kind !== it.type ? ' · ' + it.kind : ''}`, sub: E('span', {}, it.culture ? [L({ type: 'culture', id: it.culture }), ' ', Tt('işi')] : Tt('Her diyarın demircisi bilir'), ' · ', Tt('{p1}. kalite', { p1: it.tier || 0 })) }),
    it.desc ? E('p.cx-lead.cx-quote', {}, it.desc) : null,
    E('div.cx-cols', {},
      E('div.cx-card', {}, E('div.cx-card__t', {}, 'Nitelikler'), stats.map(([k, v]) => meter(STAT_NAMES[k] || k, v, M[k] || v, k === 'armor' ? '' : k === 'speed' || k === 'horseSpeed' ? 'green' : 'red')), meter('Güç değeri', pw, M.__power, 'red', dsep(pw))),
      facts([
        ['Tür', TYPE_ONE[it.type] || it.type],
        ['Kalite', E('span', {}, stars(it.tier || 0))],
        ['Fiyat', Tt('{p1} altın', { p1: fmt(it.price) }), 'Ortalama pazar fiyatı; şehrin refahına göre değişir.'],
        ['Ağırlık', `${dsep(it.weight)} kg`],
        ['Kültür', it.culture ? L({ type: 'culture', id: it.culture }) : 'Ortak'],
      ])),
    sec(Tt('Kullanan Birlikler ({p1})', { p1: users.length }), users.length ? E('div.cx-gear', {}, users.map(id => E('div.cx-geari', {}, E('small', {}, Tt('{p1}. kademe', { p1: ROMAN[TROOPS[id].tier] })), L({ type: 'troop', id })))) : empty('Hiçbir birliğin standart teçhizatında yok; ancak usta işi ya da ganimet olarak bulunur.')));
};

PAGES.culture = (ctx, r, L, nav) => {
  const g = ctx.g, C = CULTURES[r.id];
  if (!C) return pageMissing(ctx, r, L, nav);
  const ks = vals(g.kingdoms).filter(k => k.culture === C.id);
  const names = [...new Set(vals(g.heroes).filter(h => h.culture === C.id && h.clan && !h.isPlayer).map(h => h.name))];
  const males = [...new Set(vals(g.heroes).filter(h => h.culture === C.id && !h.female && !h.isPlayer).map(h => h.name))].slice(0, 8);
  const females = [...new Set(vals(g.heroes).filter(h => h.culture === C.id && h.female && !h.isPlayer).map(h => h.name))].slice(0, 8);
  const tree = troopTree(C.id);
  const items = ITEM_IDS.filter(id => ITEMS[id].culture === C.id);
  return E('div', {},
    pageHead(C.name, { kicker: 'Kültür', sub: Tt('{p1} · {p2} ve {p3}lerin diyarı', { p1: CX(C.people), p2: CX(C.rulerTitle), p3: CX(C.lordTitle).toLocaleLowerCase(locale()) }), art: E('div.cx-swatches', {}, C.colors.map(col => E('i', { style: { background: col }, tip: col }))) }),
    E('p.cx-lead.cx-initial', {}, CULTURE_LORE[C.id] || ''),
    E('div.cx-cols', {},
      facts([
        ['Halk', CX(C.people)],
        ['Hükümdar unvanı', CX(C.rulerTitle)],
        ['Soylu unvanı', `${CX(C.lordTitle)} / ${CX(C.ladyTitle)}`],
        ['Devlet adı', `… ${C.realmWord}`],
        ['Yurdu', (C.biome || []).map(b => Tt(BIOMES[b]?.name || (b === 'coast' ? 'Kıyılar' : b))).join(', ')],
        ['Yapıları', ROOF_NAMES[C.roofs] || C.roofs],
        ['Müziği', Tt('{p1} makamı', { p1: Tt(MUSIC_NAMES[C.music] || C.music) })],
      ]),
      E('div.cx-card', {}, E('div.cx-card__t', {}, 'Tipik adlar'), males.length ? E('p.cx-small', {}, E('b', {}, 'Erkek: '), males.join(', ')) : null, females.length ? E('p.cx-small', {}, E('b', {}, 'Kadın: '), females.join(', ')) : null, !males.length && !females.length ? empty('Bu halktan henüz kimseyle tanışmadın.') : null)),
    sec(Tt('Bilinen Devletleri ({p1})', { p1: ks.length }), ks.length ? E('ul.cx-list2', {}, ks.map(k => E('li', {}, shieldIcon(k.banner, 16), L({ type: 'kingdom', id: k.id }), E('small.muted', {}, ' ' + (k.alive ? Tt('{p1} hanedan', { p1: k.clans.length }) : Tt('yıkıldı')))))) : empty('Bu halkın bilinen bir devleti yok; belki ufkun ötesinde.')),
    sec('Ordusu', E('div.cx-tgscroll', {}, troopGraph(tree.ids, null, nav))),
    items.length ? sec('Kendine Özgü Eşyaları', E('div.cx-gear', {}, items.map(id => E('div.cx-geari', {}, E('small', {}, TYPE_ONE[ITEMS[id].type] || ''), L({ type: 'item', id }))))) : null,
    names.length ? E('p.cx-colophon', {}, Tt('Defterde bu kültürden {p1} soylu kayıtlı.', { p1: names.length })) : null);
};

// ------------------------------------------------------------------------------------------------
// banner blazon (Turkish heraldic description), shared with realm.js
export function blazon(spec) {
  if (!spec) return '';
  const T = Object.fromEntries(BANNER_OPTIONS.tinctures.map(t => [t.id, t.name]));
  const D = Object.fromEntries(BANNER_OPTIONS.divisions.map(t => [t.id, t.name]));
  const O = Object.fromEntries(BANNER_OPTIONS.ordinaries.map(t => [t.id, t.name]));
  const CH = Object.fromEntries(BANNER_OPTIONS.charges.map(t => [t.id, t.name]));
  const A = Object.fromEntries(BANNER_OPTIONS.arrangements.map(t => [t.id, t]));
  const tn = t => T[t] || (typeof t === 'string' && t.startsWith('#') ? 'özel renk' : 'gümüş');
  const parts = [];
  if (!spec.division || spec.division === 'plain') parts.push(`Zemin ${tn(spec.field)}`);
  else parts.push(`${D[spec.division] || spec.division}: ${tn(spec.field)} ve ${tn(spec.field2)}`);
  if (spec.ordinary && spec.ordinary !== 'none') parts.push(Tt('üzerinde {p1} bir {p2}', { p1: tn(spec.ordinaryT), p2: (O[spec.ordinary] || '').toLocaleLowerCase('tr') }));
  if (spec.charge && spec.charge !== 'none') {
    const a = A[spec.arrange || 'single'];
    const cnt = a?.count || 1;
    const nm = (CH[spec.charge] || spec.charge).toLocaleLowerCase('tr');
    parts.push(`${cnt > 1 ? `${['', 'bir', 'iki', 'üç', 'dört'][cnt]} ${tn(spec.chargeT)} ${nm} (${(a.name || '').toLocaleLowerCase('tr')})` : `${tn(spec.chargeT)} bir ${nm}`}${spec.counter ? ', renkleri karşıt' : ''}`);
  }
  let s = parts.join('; ') + '.';
  if (spec.swallow) s += ' Sancağın ucu kırlangıç kuyruğu gibi çatallıdır.';
  return s;
}

// what this lord remembers of you, strongest first; old memories fade
function memList(g, h) {
  const ms = memoriesOf(g, h); if (!ms.length) return null;
  return E('div.cx-mem', {}, E('div.cx-card__t', {}, 'Unutmadıkları'), ms.map(m => E('div.cx-mem__l', { class: m.w > 0 ? 'pos' : 'neg' }, (m.w > 0 ? '♦ ' : '✕ ') + memoryLine({ ...m, ago: g.day - m.day }))));
}
