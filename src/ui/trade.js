// Sancak — market screen: goods barter, the smith's stall and the horse pen.
// Pure helpers (venue, quotes, price recall, provisioning) work in Node; DOM is only touched inside open*().
import { t as Tt } from '../i18n/index.js';
import { locale } from '../i18n/index.js';
import { GOODS, GOOD_IDS, FOOD_IDS, seasonalNotes } from '../data/goods.js';
import { tx as TXg } from '../i18n/index.js';
import { ITEMS, itemPower, WEAPON_TYPES } from '../data/items.js';
import { CULTURES } from '../data/cultures.js';
import { dist, hashStr } from '../core/rng.js';
import audio from '../audio/audio.js';
import { glyphURL, shade, P, Pl, noShadow } from './glyphKit.js';
import { drawCaravan } from './caravanPrint.js';
import { paintGood } from './goodArt.js';
import { paintItem, paintTroopClass } from './itemArt.js';
import { overloadFactor } from '../sim/load.js';
import {
  marketPrice, buyGood, sellGood, rememberPrices, cargoWeight, carryCapacity, shopFor, itemPrice, buyItem, sellItem,
  foodDays, foodDaysText, playerHero, playerParty, equipItem, SLOTS, slotAccepts,
} from '../sim/player.js';

const HAS_DOM = () => typeof document !== 'undefined' && typeof window !== 'undefined';
// ui.js touches window at import time, so load it only where a DOM exists (Node tests import this file headless).
const U = HAS_DOM() ? await import('./ui.js') : {};
const { el, panel, tabs, toast, choice, bar, clear, hideTip, stars } = U;
const fmt = U.fmt || (n => String(Math.round(n)));
const sign = U.sign || (n => (n >= 0 ? '+' : '−') + fmt(Math.abs(n)));
const sfx = n => { try { audio.sfx(n); } catch (e) { /* audio optional */ } };

export function ensureTradeCss() {
  if (!HAS_DOM()) return;
  if (document.querySelector('link[data-sk="panels-trade"]')) return;
  document.head.append(el('link', { rel: 'stylesheet', href: 'css/panels-trade.css', dataset: { sk: 'panels-trade' } }));
}

// =====================================================================================
// Venue: towns trade against s.market; villages against s.store (their accumulated produce),
// priced with a village-sized demand and capped by what the bound town would pay.
// =====================================================================================
export const CAT_NAMES = { food: 'Erzak', raw: 'Ham Madde', processed: 'İşlenmiş Mal', luxury: 'Lüks Mal', animal: 'Hayvan' };
export const CAT_ORDER = ['food', 'raw', 'processed', 'luxury', 'animal'];

function villageProsperity(s) { return Math.max(500, Math.min(3200, (s.hearth || 300) * 3)); }
function villageMid(sim, vs, town, gid) {
  const own = sim.price(vs, gid);
  if (!town) return own;
  const tp = sim.price(town, gid);
  // A village sells what it makes a touch above the town rate at most, and buys anything else below it.
  return Math.max(1, vs.makes.has(gid) ? Math.min(own, Math.round(tp * 1.05)) : Math.min(own, Math.round(tp * 0.85)));
}
// The market a village looks to: its bound fief if that is a town, else the nearest town.
export function referenceTown(g, s) {
  const b = s.boundTo && g.settlements[s.boundTo];
  if (b && b.kind === 'town' && b.market) return b;
  let best = null, bd = Infinity;
  for (const t of Object.values(g.settlements)) if (t.kind === 'town' && t.market) { const d = dist(t.x, t.y, s.x, s.y); if (d < bd) { bd = d; best = t; } }
  return best;
}
export function tradeVenue(g, sim, s) {
  if (s.kind !== 'village') return { real: s, s, sim, village: false, stock: s.market || (s.market = {}) };
  s.store ||= {};
  const town = referenceTown(g, s);
  const proxy = { id: s.id, name: s.name, kind: 'village', culture: s.culture, seed: s.seed, market: s.store, prosperity: villageProsperity(s), makes: new Set((s.produces || []).map(p => p.good)) };
  const vsim = { price: (vs, gid) => villageMid(sim, vs, town, gid), partySpeed: p => sim.partySpeed(p) };
  return { real: s, s: proxy, sim: vsim, village: true, town, stock: s.store };
}
export const midPrice = (v, gid) => v.sim.price(v.s, gid);
export const priceAt = (g, v, gid, buying) => marketPrice(g, v.sim, v.s, gid, buying);
export const stockOf = (v, gid) => Math.floor(v.stock[gid] || 0);
export function spreadOf(g) { const t = playerHero(g)?.skills?.trade || 0; return 0.1 * (1 - Math.min(0.6, t / 450)); }
export function priceTone(p, gid) {
  const b = GOODS[gid]?.basePrice || p; const r = p / b;
  return r < 0.72 ? 'cheap2' : r < 0.9 ? 'cheap' : r > 1.45 ? 'dear2' : r > 1.12 ? 'dear' : 'fair';
}

// Simulate moving `delta` units (positive = buy) without touching state.
export function quoteGoods(g, v, gid, delta) {
  const stock = { ...v.s.market };
  const fake = { ...v.s, market: stock };
  let gold = g.player.gold, have = availableUnits(g, gid), n = 0, total = 0, limit = null;
  if (delta > 0) {
    for (let i = 0; i < delta; i++) {
      if ((stock[gid] || 0) < 1) { limit = 'stock'; break; }
      const pr = marketPrice(g, v.sim, fake, gid, true);
      if (gold < pr) { limit = 'gold'; break; }
      gold -= pr; total += pr; stock[gid] -= 1; n++;
    }
  } else {
    for (let i = 0; i < -delta; i++) {
      if (have < 1) { limit = 'cargo'; break; }
      const pr = marketPrice(g, v.sim, fake, gid, false);
      total += pr; stock[gid] = (stock[gid] || 0) + 1; have--; n++;
    }
  }
  return { n, total, avg: n ? total / n : 0, limit, buying: delta > 0 };
}
// Execute. Returns {n, total} (total positive = gold spent when buying, earned when selling).
export function tradeGoods(g, v, gid, delta) {
  if (!delta) return { n: 0, total: 0 };
  if (delta > 0) { const r = buyGood(g, v.sim, v.s, gid, delta); return { n: r.got, total: r.spent, buying: true }; }
  const r = sellGood(g, v.sim, v.s, gid, -delta); return { n: r.sold, total: r.earned, buying: false };
}
export function rememberHere(g, v) { rememberPrices(g, v.sim, v.s); }

// What do we remember about this good elsewhere? Rows sorted by best profit per unit.
export function priceRecall(g, sim, v, gid) {
  const sp = spreadOf(g), here = v.real;
  const buyHere = stockOf(v, gid) > 0 ? priceAt(g, v, gid, true) : null;
  const sellHere = priceAt(g, v, gid, false);
  const p = playerParty(g);
  const speed = p ? Math.max(1, sim.partySpeed(p)) : 6;
  const rows = [];
  for (const [sid, mem] of Object.entries(g.player.priceMemory || {})) {
    if (sid === here.id || !mem?.prices || mem.prices[gid] == null) continue;
    const s = g.settlements[sid];
    const mid = mem.prices[gid];
    const sellThere = Math.max(1, Math.round(mid * (1 - sp))), buyThere = Math.max(1, Math.round(mid * (1 + sp)));
    const d = s ? dist(s.x, s.y, here.x, here.y) : null;
    rows.push({ sid, name: mem.name || s?.name || '?', mid, sellThere, buyThere, ago: g.day - mem.day, hours: d == null ? null : d / speed,
      profitBuyHere: buyHere != null ? sellThere - buyHere : null, profitSellHere: sellHere - buyThere, kind: s?.kind || 'town' });
  }
  rows.sort((a, b) => (b.profitBuyHere ?? b.sellThere) - (a.profitBuyHere ?? a.sellThere));
  return { rows, buyHere, sellHere };
}
export function travelText(h) {
  if (h == null) return '—';
  if (h < 20) return `≈${Math.max(1, Math.round(h))} sa`;
  return Tt('≈{p1} gün', { p1: (h / 24).toLocaleString(locale(), { maximumFractionDigits: 1 }) });
}
export function agoText(d) { return d <= 0 ? 'bugün' : d === 1 ? 'dün' : Tt('{p1} gün önce', { p1: d }); }

// Buy food until `days` of rations, favouring variety (morale) and then the cheapest per ration.
export function provision(g, v, days = 10) {
  let spent = 0, got = 0, guard = 0;
  const bought = {};
  while (foodDays(g) < days && guard++ < 600) {
    const inv = g.player.inventory.goods;
    const opts = FOOD_IDS.filter(f => stockOf(v, f) >= 1).map(f => ({ f, pr: priceAt(g, v, f, true), have: inv[f] || 0 }))
      .filter(o => o.pr <= g.player.gold);
    if (!opts.length) break;
    opts.sort((a, b) => (a.have > 0) - (b.have > 0) || a.pr - b.pr);
    // past the first unit of each kind, mostly cheap staples
    const pick = opts.find(o => o.have === 0 && o.pr < 60) || opts.slice().sort((a, b) => a.pr - b.pr)[0];
    const r = tradeGoods(g, v, pick.f, 1);
    if (!r.n) break;
    spent += r.total; got += r.n; bought[pick.f] = (bought[pick.f] || 0) + 1;
  }
  return { spent, got, bought };
}
// Healing can consume a fraction of a stack. Markets trade in whole units.
function availableUnits(g, gid) {
  return Math.floor(g.player.inventory.goods[gid] || 0);
}
// Sell every non-food good (keeps rations and horses for carrying).
function cargoForSale(g) {
  return Object.keys(g.player.inventory.goods)
    .filter(id => GOODS[id] && GOODS[id].category !== 'food' && id !== 'horses' && availableUnits(g, id) > 0)
    .map(id => [id, availableUnits(g, id)]);
}
export function sellCargo(g, v) {
  let earned = 0, n = 0;
  for (const [gid, count] of cargoForSale(g)) {
    const r = tradeGoods(g, v, gid, -count); earned += r.total; n += r.n;
  }
  return { earned, n };
}

// =====================================================================================
// Glyphs (no emoji): every good, item and troop class has its own ink drawing (goodArt.js,
// itemArt.js), cached as data URLs per key/size/dpr by glyphKit.js.
// =====================================================================================
export { glyphURL };
export function goodIcon(gid, size = 28) {
  return el('img.tr-ico', { src: glyphURL('g:' + gid, size, c => paintGood(c, gid)), width: size, height: size, alt: '', draggable: 'false' });
}
export function itemIcon(id, size = 30) {
  const it = ITEMS[id];
  return el('img.tr-ico', { src: glyphURL('i:' + id, size, c => paintItem(c, it || { id, tier: 1, stats: {} })), width: size, height: size, alt: '', draggable: 'false' });
}
// Troop class badge (used by the party screen too): the class's weapon or mount from the troop's own culture.
export function troopBadge(tr, size = 30) {
  const cls = tr?.cls || 'inf', cul = tr?.culture && CULTURES[tr.culture];
  const field = cul ? cul.colors[1] : '#3d362b', rim = cul ? cul.colors[0] : '#b8903e';
  const tier = tr?.tier || 1;
  return el('img.tr-ico.badge', { src: glyphURL(`t:${cls}:${tr?.culture || 'x'}:${tier}`, size, c => {
    c.beginPath(); c.moveTo(4, 3); c.lineTo(28, 3); c.bezierCurveTo(28, 18, 24, 25, 16, 30); c.bezierCurveTo(8, 25, 4, 18, 4, 3); c.closePath();
    P(c, shade(field, -0.35), rim, 1.4);
    c.save(); c.translate(6.2, 4.2); c.scale(0.62, 0.62); paintTroopClass(c, cls, tr?.culture || null, tier); c.restore();
    if (tr?.noble) noShadow(c, () => { Pl(c, [[13, 26], [16, 23], [19, 26], [16, 29]]); c.fillStyle = '#e0bd6a'; c.fill(); });
  }), width: size, height: size, alt: '', draggable: 'false' });
}

// =====================================================================================
// Item helpers
// =====================================================================================
export const ITEM_FILTERS = [
  { id: 'all', label: 'Tümü', types: null },
  { id: 'melee', label: 'Yakın Dövüş', types: ['1h', '2h', 'polearm'] },
  { id: 'ranged', label: 'Menzilli', types: ['bow', 'xbow', 'throw', 'ammo'] },
  { id: 'shield', label: 'Kalkan', types: ['shield'] },
  { id: 'armor', label: 'Zırh', types: ['head', 'body', 'hands', 'legs', 'cape'] },
];
export const HORSE_FILTERS = [
  { id: 'all', label: 'Tümü', types: null }, { id: 'horse', label: 'Atlar', types: ['horse'] }, { id: 'harness', label: 'Koşum & Çul', types: ['harness'] },
];
export const TYPE_NAMES = { '1h': 'Tek el silahı', '2h': 'Çift el silahı', polearm: 'Uzun saplı', bow: 'Yay', xbow: 'Arbalet', throw: 'Atma silahı', ammo: 'Mühimmat', shield: 'Kalkan',
  head: 'Başlık', body: 'Gövde zırhı', hands: 'Eldiven', legs: 'Ayakkabı', cape: 'Omuzluk', horse: 'Binek', harness: 'Koşum' };
const MELEE = [['swing', 'Savuruş'], ['thrust', 'Saplama'], ['speed', 'Hız'], ['reach', 'Erim']];
export const STAT_DEFS = {
  '1h': MELEE, '2h': MELEE, polearm: MELEE,
  bow: [['dmg', 'Hasar'], ['speed', 'Çekiş'], ['reach', 'Menzil']], xbow: [['dmg', 'Hasar'], ['speed', 'Kurma'], ['reach', 'Menzil']],
  throw: [['dmg', 'Hasar'], ['speed', 'Hız'], ['reach', 'Menzil'], ['count', 'Adet']], ammo: [['dmg', 'Ek hasar'], ['count', 'Adet']],
  shield: [['hp', 'Dayanım'], ['block', 'Koruma'], ['armor', 'Zırh'], ['speed', 'Hız']],
  head: [['armor', 'Zırh']], body: [['armor', 'Zırh']], hands: [['armor', 'Zırh']], legs: [['armor', 'Zırh']], cape: [['armor', 'Zırh']],
  horse: [['hp', 'Can'], ['horseSpeed', 'Sürat'], ['speed', 'Çeviklik'], ['charge', 'Hücum'], ['armor', 'Zırh']], harness: [['armor', 'Zırh']],
};
export function equippedFor(hero, item) {
  const slot = slotForEquip(hero, item);
  const current = ITEMS[hero?.equip?.[slot]];
  return current ? { slot, item: current } : null;
}
export function slotForEquip(hero, item) {
  if (!item) return null;
  if (WEAPON_TYPES.includes(item.type)) {
    const slots = ['w0', 'w1', 'w2', 'w3'];
    return slots.find(s => ITEMS[hero?.equip?.[s]]?.type === item.type)
      || slots.find(s => !hero?.equip?.[s]) || 'w0';
  }
  return SLOTS.find(s => slotAccepts(s, item)) || null;
}
export function compareItems(item, other) {
  const defs = STAT_DEFS[item.type] || [];
  const rows = defs.filter(([k]) => item.stats?.[k] != null || other?.stats?.[k] != null).map(([k, label]) => {
    const a = item.stats?.[k] || 0, b = other ? other.stats?.[k] || 0 : null;
    return { k, label, a, b, d: b == null ? null : a - b };
  });
  const pa = itemPower(item), pb = other ? itemPower(other) : null;
  return { rows, power: pa, otherPower: pb, dPower: pb == null ? null : +(pa - pb).toFixed(1), dWeight: other ? +(item.weight - other.weight).toFixed(1) : null };
}
function statLine(item) {
  const defs = STAT_DEFS[item.type] || [];
  return defs.filter(([k]) => item.stats?.[k] != null).slice(0, 3).map(([k, l]) => `${l} ${item.stats[k]}`).join(' · ');
}
function deltaEl(d, invert = false, digits = 0) {
  if (d == null) return null;
  if (Math.abs(d) < 1e-6) return el('span.tr-d.eq', {}, '＝');
  const good = invert ? d < 0 : d > 0;
  return el('span.tr-d.' + (good ? 'up' : 'down'), {}, (d > 0 ? '▲' : '▼') + (digits ? Math.abs(d).toFixed(digits) : fmt(Math.abs(d))));
}
export function itemTip(g, id, { price = null, priceLabel = '' } = {}) {
  const it = ITEMS[id]; if (!it) return el('div', {}, '?');
  const hero = playerHero(g);
  const eq = equippedFor(hero, it);
  const cmp = compareItems(it, eq?.item);
  const C = it.culture && CULTURES[it.culture];
  return el('div.tr-itip', {},
    el('div.tr-itip__h', {}, itemIcon(id, 40), el('div', {}, el('h4', {}, it.name), el('div.muted', {}, `${Tt(TYPE_NAMES[it.type] || it.type)} · ${C ? Tt('{p1} işi', { p1: Tt(C.name) }) : Tt('Yaygın')} · `, stars(it.tier, 6)))),
    el('table.tr-stat', {},
      el('tr', {}, el('th', {}), el('th', {}, 'Bu'), el('th', {}, eq ? 'Kuşanılı' : ''), el('th', {})),
      cmp.rows.map(r => el('tr', {}, el('td', {}, r.label), el('td.r', {}, fmt(r.a)), el('td.r.muted', {}, r.b == null ? '' : fmt(r.b)), el('td', {}, deltaEl(r.d)))),
      el('tr.sum', {}, el('td', {}, 'Güç'), el('td.r', {}, cmp.power.toFixed(1)), el('td.r.muted', {}, cmp.otherPower == null ? '' : cmp.otherPower.toFixed(1)), el('td', {}, deltaEl(cmp.dPower, false, 1))),
      el('tr', {}, el('td', {}, 'Ağırlık'), el('td.r', {}, it.weight + ' kg'), el('td.r.muted', {}, eq ? eq.item.weight + ' kg' : ''), el('td', {}, deltaEl(cmp.dWeight, true, 1)))),
    eq ? el('div.tr-itip__eq', {}, Tt('Kuşandığın: {p1}', { p1: eq.item.name })) : el('div.tr-itip__eq.muted', {}, 'Bu yuvada kuşanılı bir şey yok.'),
    it.desc ? el('p.tr-itip__d', {}, it.desc) : null,
    price != null ? el('div.tr-itip__p', {}, el('span', {}, priceLabel), el('b', {}, coin(price))) : null);
}
function coin(n, cls = '') { return el('span.tr-gold' + (cls ? '.' + cls : ''), {}, el('i.tr-coin'), fmt(n)); }

// =====================================================================================
// UI state remembered across openings
// =====================================================================================
const UI = { tab: 0, goodsCat: 'all', goodsQuery: '', itemFilter: 'all', itemSort: 'tier', horseFilter: 'all', horseSort: 'price', sel: null };

// =====================================================================================
// openTrade
// =====================================================================================
export function loadExplanation() {
  return locale().startsWith('en')
    ? 'Each foot soldier carries 12 kg, each rider 40 kg, and each spare mount or packhorse 65 kg.'
    : 'Her yaya asker 12, atlı 40, heybedeki at 65, yük atı 65 kg taşır.';
}

export function openTrade(ctx, settlement) {
  if (!HAS_DOM() || !settlement) return null;
  ensureTradeCss();
  const { g, sim } = ctx;
  const v = tradeVenue(g, sim, settlement);
  rememberHere(g, v);
  const isTown = settlement.kind === 'town';
  const session = { spent: 0, earned: 0 };
  const sn = seasonalNotes(g.season), cheap = sn.filter(x => x.mul < 1).slice(0, 2), dear = sn.filter(x => x.mul > 1).slice(-2).reverse();
  const nm = l => l.map(x => TXg(GOODS[x.id].name)).join(', ');
  const seasonLine = [cheap.length ? Tt('{p1} ucuz', { p1: nm(cheap) }) : '', dear.length ? Tt('{p1} pahalı', { p1: nm(dear) }) : ''].filter(Boolean).join(' · ');
  const sub = (isTown ? Tt('{p1} çarşısı', { p1: settlement.name }) : Tt('{p1} köy meydanı', { p1: settlement.name })) + (seasonLine ? ' · ' + Tt('mevsimden: {p1}', { p1: seasonLine }) : '');
  const p = panel(isTown ? 'Çarşı' : 'Köy Pazarı', { wide: true, cls: 'tr-panel', sub, onClose: () => { hideTip(); ctx.refresh && ctx.refresh(); } });
  const footer = el('div.tr-foot');
  const after = () => { rememberHere(g, v); try { ctx.refresh && ctx.refresh(); } catch (e) { console.error(e); } renderFooter(); };

  // ---------------- footer ----------------
  function renderFooter() {
    clear(footer);
    const w = cargoWeight(g), cap = carryCapacity(g), fd = foodDays(g);
    const net = session.earned - session.spent;
    const inv = g.player.inventory.goods;
    footer.append(
      el('div.tr-foot__cell.gold', { tip: () => el('div', {}, el('b', {}, 'Kese'), el('div', {}, Tt('Bu ziyarette harcanan: {p1} · kazanılan: {p2}', { p1: fmt(session.spent), p2: fmt(session.earned) }))) },
        el('span.tr-lab', {}, 'Kese'), coin(g.player.gold, 'big'), net ? el('span.tr-net.' + (net > 0 ? 'pos' : 'neg'), {}, sign(net)) : null),
      el('div.tr-foot__cell.load', { tip: () => el('div', {}, el('b', {}, 'Yük'), el('div', {}, `${w.toFixed(0)} / ${fmt(cap)} kg`), el('div.muted', {}, loadExplanation()), w > cap ? el('div.neg', {}, Tt('Taşıma sınırını aştın, bölük %{p1} yavaş yürür.', { p1: Math.round((1 - overloadFactor(w, cap)) * 100) })) : null) },
        el('span.tr-lab', {}, 'Yük'), el('div.tr-loadbar', {}, bar(w, cap, w > cap ? 'red' : w > cap * 0.85 ? '' : 'green')), el('span.tr-v', { class: w > cap ? 'neg' : '' }, `${fmt(w)}/${fmt(cap)} kg`)),
      el('div.tr-foot__cell.food', { tip: () => foodTip(g) },
        el('span.tr-lab', {}, 'Erzak'), el('span.tr-v', { class: fd < 3 ? 'neg' : fd < 7 ? 'gold' : 'pos' }, foodDaysText(fd)),
        el('span.tr-kinds', {}, FOOD_IDS.filter(f => (inv[f] || 0) > 0).map(f => goodIcon(f, 16)))),
      el('div.tr-foot__cell.skill', { tip: () => el('div', {}, el('b', {}, 'Ticaret becerisi'), el('div', {}, Tt('Alış ile satış arasındaki makas: %{p1}', { p1: (spreadOf(g) * 200).toFixed(1) })), el('div.muted', {}, 'Becerin arttıkça makas daralır.')) },
        el('span.tr-lab', {}, 'Ticaret'), el('span.tr-v', {}, String(playerHero(g)?.skills?.trade || 0))),
      el('div.tr-foot__keys', {}, el('span', {}, el('kbd', {}, 'Tık'), ' 1'), el('span', {}, el('kbd', {}, 'Shift'), ' 5'), el('span', {}, el('kbd', {}, 'Ctrl'), ' ', Tt('tümü')), el('span', {}, el('kbd', {}, 'Simge'), ' ', Tt('incele'))));
  }

  const defs = [{ label: 'Mallar', render: renderGoods }];
  if (isTown) { defs.push({ label: 'Silah & Zırh', render: () => renderItems(false) }); defs.push({ label: 'Atlar', render: () => renderItems(true) }); }
  let tabReady = false;
  const t = tabs(defs, Math.min(UI.tab, defs.length - 1), i => { UI.tab = i; hideTip(); if (tabReady) sfx('page'); });
  tabReady = true;
  p.body.classList.add('tr-body');
  p.body.append(t.el, footer);
  renderFooter();
  sfx('open');
  return p;

  // ---------------- goods tab ----------------
  function renderGoods() {
    const root = el('div.tr-barter');
    const left = el('div.tr-col.mine'), right = el('div.tr-col.theirs'), bench = el('div.tr-bench');
    const leftList = el('div.tr-list'), rightList = el('div.tr-list');
    const leftHead = el('div.tr-col__head'), rightHead = el('div.tr-col__head');
    const print = el('canvas.tr-print', { width: 800, height: 350, 'aria-hidden': 'true' });
    drawCaravan(print.getContext('2d'), hashStr(v.real.id));
    left.append(print, leftHead, leftList); right.append(rightHead, rightList);
    root.append(left, bench, right);
    const rowsL = new Map(), rowsR = new Map();
    let flashGid = null, flashSide = null;

    function act(gid, delta, side) {
      const r = tradeGoods(g, v, gid, delta);
      if (!r.n) {
        const q = quoteGoods(g, v, gid, delta);
        sfx('error');
        toast(q.limit === 'gold' ? 'Kesende yeterli altın yok.' : q.limit === 'stock' ? Tt('{p1} kalmadı.', { p1: GOODS[gid].name }) : 'Satacak malın yok.', 'war');
        renderBench();
        return;
      }
      if (r.buying) session.spent += r.total; else session.earned += r.total;
      sfx(r.buying ? 'buy' : 'sell');
      UI.sel = gid; flashGid = gid; flashSide = side;
      sync(); after();
    }
    function onRowClick(ev, gid, side) {
      ev.preventDefault();
      const have = availableUnits(g, gid), st = stockOf(v, gid);
      const n = ev.ctrlKey || ev.metaKey ? (side === 'L' ? have : st) : ev.shiftKey ? 5 : 1;
      act(gid, side === 'L' ? -n : n, side);
    }
    function makeRow(gid, side) {
      const G = GOODS[gid];
      const qty = el('span.tr-qty'), price = el('span.tr-price'), hint = el('span.tr-hint');
      function inspect(ev) {
        ev.preventDefault(); ev.stopPropagation();
        UI.sel = gid; sync(); sfx('click');
        if (window.innerWidth <= 860) bench.scrollIntoView({ block: 'nearest' });
      }
      const inspectBtn = el('button.tr-inspect', { type: 'button', onclick: inspect,
        'aria-label': Tt('{p1} malını incele', { p1: TXg(G.name) }), tip: 'Tezgâhta incele' }, goodIcon(gid, 28));
      const row = el('div.tr-row', { dataset: { gid }, tip: () => goodTip(g, sim, v, gid) },
        inspectBtn, el('span.tr-name', {}, el('b', {}, G.name), hint), qty, price);
      row.addEventListener('click', ev => onRowClick(ev, gid, side));
      row.addEventListener('contextmenu', inspect);
      inspectBtn.addEventListener('keydown', ev => {
        if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
        ev.preventDefault(); ev.stopPropagation();
        const items = [...row.parentElement.querySelectorAll('.tr-inspect')];
        const next = items[items.indexOf(inspectBtn) + (ev.key === 'ArrowUp' ? -1 : 1)];
        if (next) { next.click(); next.focus(); }
      });
      row._u = { qty, price, hint, inspectBtn };
      return row;
    }
    function updRow(row, gid, side) {
      const u = row._u;
      const have = availableUnits(g, gid), st = stockOf(v, gid);
      u.qty.textContent = fmt(side === 'L' ? have : st);
      const pr = priceAt(g, v, gid, side === 'R');
      clear(u.price).append(el('i.tr-coin'), fmt(pr));
      u.price.className = 'tr-price ' + priceTone(midPrice(v, gid), gid);
      clear(u.hint);
      if (side === 'L') {
        const bl = g.player.buyLog?.[gid];
        if (bl) { const d = Math.round(pr - bl.price); u.hint.append(el('span.' + (d >= 0 ? 'pos' : 'neg'), {}, (d >= 0 ? '▲' : '▼') + fmt(Math.abs(d)))); }
      } else {
        const best = bestElsewhere(g, gid, v.real.id);
        if (best && best.sell > pr) u.hint.append(el('span.pos', {}, `→ ${fmt(best.sell)}`));
      }
      row.classList.toggle('sel', UI.sel === gid);
      u.inspectBtn.setAttribute('aria-pressed', String(UI.sel === gid));
      row.classList.toggle('food', GOODS[gid].category === 'food');
      if (flashGid === gid && flashSide === side) { row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash'); }
    }
    function syncList(list, map, gids, side) {
      const want = new Set(gids);
      for (const [k, r] of map) if (!want.has(k)) { r.remove(); map.delete(k); }
      let lastCat = null;
      const frag = [];
      for (const gid of gids) {
        const cat = GOODS[gid].category;
        if (cat !== lastCat) { frag.push(el('div.tr-cat', {}, CAT_NAMES[cat])); lastCat = cat; }
        let r = map.get(gid); if (!r) { r = makeRow(gid, side); map.set(gid, r); }
        updRow(r, gid, side); frag.push(r);
      }
      // keep scroll position; re-append in order (moves existing nodes)
      const sc = list.scrollTop;
      const active = list.contains(document.activeElement) ? document.activeElement : null;
      for (const c of [...list.children]) if (c.classList.contains('tr-cat') || c.classList.contains('tr-empty')) c.remove();
      list.append(...frag);
      if (!gids.length) list.append(el('div.tr-empty', {}, UI.goodsQuery.trim() || UI.goodsCat !== 'all'
        ? 'Bu aramaya uyan mal bulunamadı.' : side === 'L' ? 'Heybende satılacak mal yok.' : 'Tezgâhlar bomboş.'));
      list.scrollTop = sc;
      active?.focus({ preventScroll: true });
    }
    function matchesGoodFilter(gid) {
      const G = GOODS[gid];
      if (!G) return false;
      if (UI.goodsCat !== 'all' && G.category !== UI.goodsCat) return false;
      const q = UI.goodsQuery.trim();
      return !q || G.name.toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR'))
        || TXg(G.name).toLocaleLowerCase(locale()).includes(q.toLocaleLowerCase(locale()))
        || gid.includes(q.toLowerCase());
    }
    function ordered(pred) {
      return GOOD_IDS.filter(gid => pred(gid) && matchesGoodFilter(gid)).sort((a, b) => CAT_ORDER.indexOf(GOODS[a].category) - CAT_ORDER.indexOf(GOODS[b].category) || GOODS[a].basePrice - GOODS[b].basePrice);
    }
    function sync() {
      const mine = ordered(gid => availableUnits(g, gid) > 0);
      const theirs = ordered(gid => stockOf(v, gid) > 0);
      const val = mine.reduce((a, gid) => a + quoteGoods(g, v, gid, -availableUnits(g, gid)).total, 0);
      clear(leftHead).append(el('h3', {}, 'Heyben'), el('span.muted', {}, (Tt('{p1} çeşit · satışta ≈', { p1: mine.length }) + ' ')), coin(val));
      clear(rightHead).append(el('h3', {}, v.village ? 'Köyün Ambarı' : 'Pazar'), el('span.muted', {}, Tt('{p1} çeşit', { p1: theirs.length })),
        ...(v.village && v.town ? [el('span.muted.tr-bound', {}, Tt('· {p1} fiyatlarına bağlı', { p1: v.town.name }))] : []));
      // Never leave the purchase controls on a good hidden by a new search.
      if (!mine.includes(UI.sel) && !theirs.includes(UI.sel)) UI.sel = mine[0] || theirs[0] || null;
      print.hidden = mine.length > 5;
      syncList(leftList, rowsL, mine, 'L'); syncList(rightList, rowsR, theirs, 'R');
      renderBench();
      flashGid = null;
    }

    // ---- bench (the haggling table) ----
    let dragging = false;
    function renderBench() {
      if (dragging) return;
      clear(bench);
      const gid = UI.sel;
      if (!gid) { bench.append(el('div.tr-bench__empty', {}, 'Bu aramaya uyan mal bulunamadı.')); return; }
      const G = GOODS[gid];
      const have = availableUnits(g, gid), st = stockOf(v, gid);
      const buyP = st > 0 ? priceAt(g, v, gid, true) : null, sellP = priceAt(g, v, gid, false), mid = midPrice(v, gid);
      const range = el('input.tr-slider', { type: 'range', min: 0, max: have + st, value: have, step: 1, 'aria-label': 'Miktar' });
      const pct = (have + st) ? have / (have + st) * 100 : 50;
      range.style.setProperty('--mark', pct + '%');
      const preview = el('div.tr-preview');
      const setPreview = () => {
        const d = +range.value - have;
        clear(preview);
        if (!d) { preview.append(el('span.muted', {}, 'Sürükle: sağa al, sola sat')); return; }
        const q = quoteGoods(g, v, gid, d);
        preview.append(el('span', {}, d > 0 ? Tt('Al {p1}', { p1: fmt(q.n) }) : Tt('Sat {p1}', { p1: fmt(q.n) })), el('b.' + (d > 0 ? 'neg' : 'pos'), {}, (d > 0 ? '−' : '+') + fmt(q.total)),
          el('span.muted', {}, Tt('ort. {p1}', { p1: fmt(q.avg) })), ...(q.n < Math.abs(d) && q.limit === 'gold' ? [el('span.neg', {}, '(altın yetmez)')] : []));
      };
      range.addEventListener('pointerdown', () => { dragging = true; });
      range.addEventListener('pointercancel', () => { dragging = false; renderBench(); });
      range.addEventListener('input', () => { setPreview(); range.style.setProperty('--val', (+range.value / Math.max(1, have + st) * 100) + '%'); });
      range.addEventListener('change', () => { dragging = false; const d = +range.value - have; if (d) act(gid, d, d > 0 ? 'R' : 'L'); else renderBench(); });
      range.addEventListener('pointerup', () => { if (dragging && +range.value === have) { dragging = false; } });
      range.style.setProperty('--val', pct + '%');
      setPreview();
      const btn = (label, d, tipText) => el('button.sk-btn.small' + (d > 0 ? '.green' : ''), { disabled: (d < 0 ? have < 1 : st < 1 || g.player.gold < (buyP || 1e9)) ? true : null, tip: tipText,
        onclick: ev => act(gid, ev.ctrlKey || ev.metaKey ? (d > 0 ? st : -have) : d, d > 0 ? 'R' : 'L') }, label);
      const rec = priceRecall(g, sim, v, gid);
      bench.append(
        el('div.tr-bench__top', {}, el('div.tr-bench__ico', {}, goodIcon(gid, 112)),
          el('div', {}, el('h3', {}, G.name), el('div.muted', {}, Tt(CAT_NAMES[G.category]) + ` · ${G.weight ? G.weight + ' kg' : Tt('kendi yürür')}`),
            el('div.tr-bench__base', {}, Tt('Olağan fiyat') + ' ', coin(G.basePrice), el('span.tr-tone.' + priceTone(mid, gid), {}, toneWord(priceTone(mid, gid)))))),
        el('p.tr-bench__desc', {}, G.desc),
        el('div.tr-bench__prices', {},
          el('div', {}, el('span.tr-lab', {}, 'Satarsın'), coin(sellP), el('span.muted', {}, Tt('elinde {p1}', { p1: fmt(have) }))),
          el('div', {}, el('span.tr-lab', {}, 'Alırsın'), buyP == null ? el('span.muted', {}, 'yok') : coin(buyP), el('span.muted', {}, Tt('pazarda {p1}', { p1: fmt(st) })))),
        el('div.tr-slidewrap', {}, el('span.tr-side', {}, 'Sat'), range, el('span.tr-side', {}, 'Al')),
        preview,
        el('div.tr-bench__btns', {}, btn('« 5', -5, 'Beş sat (Ctrl: hepsini)'), btn('‹ 1', -1, 'Bir sat'), btn('1 ›', 1, 'Bir al'), btn('5 »', 5, 'Beş al (Ctrl: hepsini)')),
        recallTable(rec, gid, 5));
    }

    // category filters, search box, and quick actions above columns (QA-065)
    const GOOD_FILTERS = [['all', 'Tümü'], ...CAT_ORDER.map(c => [c, CAT_NAMES[c]])];
    const filterBar = el('div.tr-filters.tr-gfilter');
    const searchInput = el('input.tr-search', { type: 'search', placeholder: Tt('Mal ara…'), value: UI.goodsQuery || '', 'aria-label': Tt('Mal ara…') });
    searchInput.addEventListener('input', () => { UI.goodsQuery = searchInput.value; sync(); });
    function renderGoodBar() {
      clear(filterBar);
      for (const [cid, lab] of GOOD_FILTERS) {
        filterBar.append(el('button.tr-chip' + (UI.goodsCat === cid ? '.on' : ''), { onclick: () => { UI.goodsCat = cid; sfx('click'); renderGoodBar(); sync(); } }, lab));
      }
      filterBar.append(searchInput, el('span.tr-filters__gap'),
        el('button.sk-btn.small.green', { tip: 'Çeşit gözeterek en ucuz yiyeceklerden on günlük erzak al. Çeşitlilik morali yükseltir.', onclick: () => {
          const r = provision(g, v, 10);
          if (!r.got) { sfx('error'); toast(foodDays(g) >= 10 ? 'Erzağın zaten on günü aşıyor.' : 'Erzak alınamadı: pazar boş ya da kese hafif.', 'war'); return; }
          session.spent += r.spent; sfx('buy');
          const days = foodDays(g);
          const summary = Tt('{p1} çuval erzak alındı ({p2} altın). {p3}.', { p1: fmt(r.got), p2: fmt(r.spent), p3: Object.entries(r.bought).map(([k, n]) => `${TXg(GOODS[k].name)} ${n}`).join(', ') });
          const short = locale().startsWith('en') ? 'Short of 10 days' : '10 güne yetmedi';
          toast(days < 10 ? `${summary} ${short} · ${foodDaysText(days)}` : summary, days < 10 ? 'war' : 'good');
          sync(); after();
        } }, '10 günlük erzak'),
        el('button.sk-btn.small', { tip: 'Yiyecek ve yük atları dışında heybendeki her şeyi bu pazarda sat.', onclick: async () => {
          const goods = cargoForSale(g);
          if (!goods.length) { sfx('error'); toast('Satılacak ticari mal yok.', 'war'); return; }
          const lines = goods.map(([id, n]) => el('div', {}, GOODS[id].name, ' × ', fmt(n)));
          const prompt = locale().startsWith('en') ? 'Sell all these goods, including any hidden by filters?' : 'Süzgeç dışında kalanlar dahil bu malların tümü satılsın mı?';
          if (!await choice('Ticari yükü sat', el('div.sk-choice__text', {}, el('p', {}, prompt), lines),
            [{ label: 'Sat', danger: true, value: true }, { label: 'Vazgeç', value: false }])) return;
          const r = sellCargo(g, v);
          if (!r.n) { sfx('error'); toast('Satılacak ticari mal yok.', 'war'); return; }
          session.earned += r.earned; sfx('coins'); toast(Tt('{p1} parça mal satıldı: +{p2} altın.', { p1: fmt(r.n), p2: fmt(r.earned) }), 'good');
          sync(); after();
        } }, 'Ticari yükü sat'));
    }
    renderGoodBar();
    const wrap = el('div.tr-goods', {}, filterBar, root);
    sync();
    return wrap;
  }

  // ---------------- items / horses tab ----------------
  function renderItems(horses) {
    const filters = horses ? HORSE_FILTERS : ITEM_FILTERS;
    const fKey = horses ? 'horseFilter' : 'itemFilter', sKey = horses ? 'horseSort' : 'itemSort';
    const allowed = it => it && (horses ? (it.type === 'horse' || it.type === 'harness') : (it.type !== 'horse' && it.type !== 'harness'));
    const root = el('div.tr-items');
    const bar1 = el('div.tr-filters'), cols = el('div.tr-icols');
    const left = el('div.tr-col.mine'), right = el('div.tr-col.theirs');
    const lh = el('div.tr-col__head'), rh = el('div.tr-col__head'), ll = el('div.tr-list'), rl = el('div.tr-list');
    left.append(lh, ll); right.append(rh, rl); cols.append(left, right); root.append(bar1, cols);
    const hero = playerHero(g);

    function renderBar() {
      clear(bar1);
      for (const f of filters) bar1.append(el('button.tr-chip' + (UI[fKey] === f.id ? '.on' : ''), { onclick: () => { UI[fKey] = f.id; sfx('click'); renderBar(); sync(); } }, f.label));
      bar1.append(el('span.tr-filters__gap'), el('span.muted', {}, 'Sırala:'));
      for (const [id, label] of [['tier', 'Kademe'], ['price', 'Fiyat'], ['power', 'Güç'], ['gain', 'Kazanç']])
        bar1.append(el('button.tr-chip.sort' + (UI[sKey] === id ? '.on' : ''), { tip: id === 'gain' ? 'Kuşandığına göre en çok güç katan önce' : null, onclick: () => { UI[sKey] = id; sfx('click'); renderBar(); sync(); } }, label));
    }
    const pass = it => { const f = filters.find(x => x.id === UI[fKey]); return allowed(it) && (!f?.types || f.types.includes(it.type)); };
    const gain = it => { const e = equippedFor(hero, it); return itemPower(it) - (e ? itemPower(e.item) : 0); };
    const sorter = (a, b) => {
      const A = ITEMS[a.id], B = ITEMS[b.id];
      switch (UI[sKey]) {
        case 'price': return B.price - A.price;
        case 'power': return itemPower(B) - itemPower(A);
        case 'gain': return gain(B) - gain(A);
        default: return B.tier - A.tier || B.price - A.price;
      }
    };
    function row(entry, side) {
      const it = ITEMS[entry.id];
      const pr = itemPrice(g, settlement, entry.id, side === 'R');
      const eq = equippedFor(hero, it);
      const dP = +(itemPower(it) - (eq ? itemPower(eq.item) : 0)).toFixed(1);
      const afford = side === 'L' || g.player.gold >= pr;
      const detail = () => itemTip(g, entry.id, { price: pr, priceLabel: side === 'R' ? 'Alış fiyatı' : 'Satış fiyatı' });
      const r = el('div.tr-row.item' + (afford ? '' : '.poor'), { tip: detail },
        el('button.tr-inspect.t' + it.tier, { 'aria-label': Tt('{p1} malını incele', { p1: TXg(it.name) }), onclick: ev => {
          ev.stopPropagation();
          choice(it.name, detail(), [{ label: 'Kapat', value: null }]);
        } }, itemIcon(entry.id, 30)),
        el('span.tr-name', {}, el('b.t' + it.tier, {}, it.name), el('span.tr-sub', {}, stars(it.tier, 6), ' ', statLine(it))),
        el('span.tr-qty', {}, entry.count > 1 ? '×' + entry.count : ''),
        el('span.tr-pw', { tip: eq ? Tt('Kuşandığın {p1} ile kıyas', { p1: eq.item.name }) : 'Bu yuva boş' }, deltaEl(dP, false, 1) || ''),
        el('button.tr-price', { class: afford ? '' : 'neg',
          'aria-label': [Tt(side === 'R' ? 'Al' : 'Sat'), TXg(it.name), Tt('{p1} altın', { p1: fmt(pr) })].join(' · '), onclick: transact }, el('i.tr-coin'), fmt(pr)),
        side === 'L' ? el('button.tr-equip', { 'aria-label': Tt('Kuşan') + ' · ' + TXg(it.name), tip: 'Kuşan', onclick: ev => {
          ev.stopPropagation();
          const slot = slotForEquip(hero, it);
          if (slot && equipItem(g, hero.id, slot, entry.id)) { sfx('shield'); toast(Tt('{p1} kuşanıldı.', { p1: it.name }), 'good'); hideTip(); sync(); after(); } else sfx('error');
        } }, '⚔') : null);
      r.addEventListener('click', transact);
      return r;
      function transact(ev) {
        ev.stopPropagation();
        if (!r.isConnected || p.root.inert) return;
        const n = ev.ctrlKey || ev.metaKey ? entry.count : ev.shiftKey ? Math.min(5, entry.count) : 1;
        let k = 0, tot = 0;
        for (let i = 0; i < n; i++) {
          const price = itemPrice(g, settlement, entry.id, side === 'R');
          if (side === 'R' ? buyItem(g, settlement, entry.id) : sellItem(g, settlement, entry.id)) { k++; tot += price; } else break;
        }
        if (!k) { sfx('error'); toast(side === 'R' ? 'Kesende yeterli altın yok.' : 'Satılamadı.', 'war'); return; }
        if (side === 'R') session.spent += tot; else session.earned += tot;
        sfx(side === 'R' ? 'buy' : 'sell'); hideTip(); sync(); after();
      }
    }
    function sync() {
      const shop = shopFor(g, settlement);
      const mine = g.player.inventory.items.filter(e => e.count > 0 && pass(ITEMS[e.id])).slice().sort(sorter);
      const theirs = shop.stock.filter(e => e.count > 0 && pass(ITEMS[e.id])).slice().sort(sorter);
      const sc1 = ll.scrollTop, sc2 = rl.scrollTop;
      clear(lh).append(el('h3', {}, horses ? 'Ahırın' : 'Cebeliğin'), el('span.muted', {}, Tt('{p1} parça', { p1: mine.reduce((a, e) => a + e.count, 0) })));
      clear(rh).append(el('h3', {}, horses ? 'At Pazarı' : 'Silahçı Dükkânı'), el('span.muted', {}, Tt('{p1} çeşit · stok her hafta yenilenir', { p1: theirs.length })));
      clear(ll).append(...(mine.length ? mine.map(e => row(e, 'L')) : [el('div.tr-empty', {}, horses ? 'Ahırında satacak hayvan yok.' : 'Satacak silahın ya da zırhın yok.')]));
      clear(rl).append(...(theirs.length ? theirs.map(e => row(e, 'R')) : [el('div.tr-empty', {}, 'Bu süzgece uyan mal yok.')]));
      ll.scrollTop = sc1; rl.scrollTop = sc2;
      if (horses) rh.append(el('span.muted.tr-bound', {}, '· her at 65 kg yük taşır'));
    }
    renderBar(); sync();
    return root;
  }
}

// ---------------------------------------------------------------- tooltips & tables
function toneWord(t) { return { cheap2: 'çok ucuz', cheap: 'ucuz', fair: 'olağan', dear: 'pahalı', dear2: 'çok pahalı' }[t]; }
function bestElsewhere(g, gid, hereId) {
  let best = null; const sp = spreadOf(g);
  for (const [sid, mem] of Object.entries(g.player.priceMemory || {})) {
    if (sid === hereId || mem?.prices?.[gid] == null) continue;
    const sell = Math.round(mem.prices[gid] * (1 - sp));
    if (!best || sell > best.sell) best = { sid, name: mem.name, sell };
  }
  return best;
}
function recallTable(rec, gid, max = 8) {
  const wrap = el('div.tr-recall', {}, el('div.tr-recall__t', {}, 'Fiyat hafızası'));
  if (!rec.rows.length) { wrap.append(el('div.muted.tr-recall__none', {}, 'Bu malın başka yerlerdeki fiyatını henüz bilmiyorsun. Gezdikçe defterin dolar.')); return wrap; }
  const buying = rec.buyHere != null;
  wrap.append(el('table', {},
    el('tr', {}, el('th', {}, 'Yer'), el('th.r', {}, 'Satış'), el('th.r', {}, 'Yol'), el('th.r', {}, 'Görüldü'), el('th.r', {}, buying ? 'Kâr/birim' : 'Fark')),
    rec.rows.slice(0, max).map(r => {
      const pf = buying ? r.profitBuyHere : r.sellThere - rec.sellHere;
      return el('tr', { class: r.ago > 14 ? 'stale' : '' }, el('td', {}, r.name), el('td.r', {}, fmt(r.sellThere)), el('td.r.muted', {}, travelText(r.hours)),
        el('td.r.muted', {}, agoText(r.ago)), el('td.r', { class: pf > 0 ? 'pos' : pf < 0 ? 'neg' : 'muted' }, pf ? sign(pf) : '0'));
    })));
  if (rec.rows.length > max) wrap.append(el('div.muted.tr-recall__more', {}, Tt('+{p1} yer daha', { p1: rec.rows.length - max })));
  return wrap;
}
function goodTip(g, sim, v, gid) {
  const G = GOODS[gid], have = availableUnits(g, gid), st = stockOf(v, gid);
  const rec = priceRecall(g, sim, v, gid);
  const bl = g.player.buyLog?.[gid];
  const blS = bl && g.settlements[bl.town];
  return el('div.tr-gtip', {},
    el('div.tr-gtip__h', {}, goodIcon(gid, 34), el('div', {}, el('h4', {}, G.name), el('div.muted', {}, Tt('{p1} · olağan {p2} altın', { p1: Tt(CAT_NAMES[G.category]), p2: fmt(G.basePrice) })))),
    el('div.tr-gtip__row', {}, el('span', {}, Tt('Burada sat:') + ' ', el('b', {}, fmt(rec.sellHere))), el('span', {}, Tt('Al:') + ' ', el('b', {}, rec.buyHere == null ? '—' : fmt(rec.buyHere)))),
    el('div.tr-gtip__row.muted', {}, el('span', {}, Tt('Elinde {p1}', { p1: fmt(have) })), el('span', {}, Tt('Pazarda {p1}', { p1: fmt(st) }))),
    bl ? el('div.tr-gtip__row', {}, el('span.muted', {},
      locale().startsWith('en') ? 'Average cost ' : 'Ortalama maliyet ', fmt(bl.price), ' · ',
      locale().startsWith('en') ? 'Last purchase ' : 'Son alış ', blS?.name || '', ' ', agoText(g.day - bl.day))) : null,
    recallTable(rec, gid, 8));
}
function foodTip(g) {
  const inv = g.player.inventory.goods;
  const kinds = FOOD_IDS.filter(f => (inv[f] || 0) > 0);
  return el('div', {}, el('b', {}, 'Erzak'),
    el('div', {}, kinds.length ? kinds.map(f => `${TXg(GOODS[f].name)} ${fmt(inv[f])}`).join(', ') : 'Hiç yiyecek yok!'),
    el('div.muted', {}, 'Her yirmi kişi günde bir çuval yer. Her farklı yiyecek morale katkı sağlar.'));
}
