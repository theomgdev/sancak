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
import { overloadFactor } from '../sim/load.js';
import {
  marketPrice, buyGood, sellGood, rememberPrices, cargoWeight, carryCapacity, shopFor, itemPrice, buyItem, sellItem,
  foodDays, foodDaysText, playerHero, playerParty, equipItem, SLOTS, slotAccepts,
} from '../sim/player.js';

const HAS_DOM = () => typeof document !== 'undefined' && typeof window !== 'undefined';
// ui.js touches window at import time, so load it only where a DOM exists (Node tests import this file headless).
const U = HAS_DOM() ? await import('./ui.js') : {};
const { el, panel, tabs, toast, bar, clear, hideTip, stars } = U;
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
  let gold = g.player.gold, have = g.player.inventory.goods[gid] || 0, n = 0, total = 0, limit = null;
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
// Sell every non-food good (keeps rations and horses for carrying).
export function sellCargo(g, v) {
  let earned = 0, n = 0;
  for (const gid of Object.keys(g.player.inventory.goods)) {
    const c = GOODS[gid]?.category; if (!c || c === 'food' || gid === 'horses') continue;
    const r = tradeGoods(g, v, gid, -(g.player.inventory.goods[gid] || 0)); earned += r.total; n += r.n;
  }
  return { earned, n };
}

// =====================================================================================
// Procedural glyphs (no emoji): tiny ink drawings, cached as data URLs per key/size/dpr.
// =====================================================================================
const INK = '#15130f';
const urlCache = new Map();
function dpr() { return HAS_DOM() ? Math.min(3, Math.max(1, window.devicePixelRatio || 1)) : 1; }
export function glyphURL(key, size, paint) {
  if (!HAS_DOM()) return '';
  const r = dpr(), k = key + '@' + size + 'x' + r;
  let u = urlCache.get(k); if (u) return u;
  const c = document.createElement('canvas'); c.width = c.height = Math.round(size * r);
  const x = c.getContext('2d');
  x.scale(c.width / 32, c.height / 32);
  x.lineJoin = 'round'; x.lineCap = 'round';
  x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowOffsetY = 0.9 * size / 32 * r; x.shadowOffsetX = 0.4 * size / 32 * r;
  try { paint(x); } catch (e) { /* never break a row for a glyph */ }
  u = c.toDataURL(); urlCache.set(k, u);
  if (urlCache.size > 600) urlCache.delete(urlCache.keys().next().value);
  return u;
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(Math.max(0, Math.min(255, k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
}
function P(c, fill, stroke = INK, lw = 1.3) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { const s = c.shadowColor; c.shadowColor = 'transparent'; c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); c.shadowColor = s; }
}
function E(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
function Pl(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); }
function L(c, pts, col = INK, lw = 1.3) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); const s = c.shadowColor; c.shadowColor = 'transparent'; c.strokeStyle = col; c.lineWidth = lw; c.stroke(); c.shadowColor = s; }
function R(c, x, y, w, h) { c.beginPath(); c.rect(x, y, w, h); }
function noShadow(c, f) { const s = c.shadowColor; c.shadowColor = 'transparent'; f(); c.shadowColor = s; }

function sack(c, col, tie = '#7a1f1f') {
  c.beginPath(); c.moveTo(11, 11); c.bezierCurveTo(3, 16, 4, 29, 16, 29); c.bezierCurveTo(28, 29, 29, 16, 21, 11); c.closePath(); P(c, col);
  Pl(c, [[11, 11], [21, 11], [20, 6], [12, 6]]); P(c, shade(col, -0.12));
  L(c, [[11, 11], [21, 11]], tie, 2);
  noShadow(c, () => { L(c, [[10, 20], [12, 24]], shade(col, -0.3), 0.8); L(c, [[20, 17], [22, 23]], shade(col, -0.3), 0.8); });
}
function jar(c, body, content, lid = '#8a6a3a') {
  c.beginPath(); c.moveTo(11, 9); c.bezierCurveTo(5, 12, 5, 27, 11, 29); c.lineTo(21, 29); c.bezierCurveTo(27, 27, 27, 12, 21, 9); c.closePath(); P(c, body);
  R(c, 11, 5, 10, 4); P(c, lid);
  noShadow(c, () => { R(c, 8, 15, 16, 6); c.fillStyle = content; c.fill(); L(c, [[9, 13], [10, 25]], 'rgba(255,240,210,.35)', 1.2); });
}
function bolt(c, col, pat) {
  R(c, 6, 11, 17, 13); P(c, col);
  E(c, 23, 17.5, 3, 6.5); P(c, shade(col, -0.2));
  E(c, 23, 17.5, 1, 2.4); P(c, shade(col, -0.45), null);
  c.beginPath(); c.moveTo(6, 24); c.lineTo(6, 29); c.lineTo(13, 27); c.lineTo(15, 24); c.closePath(); P(c, shade(col, 0.1));
  noShadow(c, () => { if (pat) for (let x = 9; x < 22; x += 4) L(c, [[x, 11], [x, 24]], pat, 0.9); });
}
function rock(c, col, vein, sparkle) {
  Pl(c, [[5, 22], [8, 12], [15, 7], [24, 9], [28, 18], [24, 27], [11, 28]]); P(c, col);
  noShadow(c, () => {
    L(c, [[9, 16], [16, 18], [20, 14]], vein, 1.6); L(c, [[12, 24], [19, 22], [25, 19]], vein, 1.2);
    if (sparkle) for (const [x, y] of [[14, 12], [22, 15], [17, 25]]) { E(c, x, y, 1, 1); c.fillStyle = sparkle; c.fill(); }
    L(c, [[8, 12], [15, 7], [24, 9]], 'rgba(255,255,255,.25)', 1);
  });
}
function horseHead(c, col, mane = '#2a1c12', armor = null) {
  c.beginPath(); c.moveTo(10, 29); c.bezierCurveTo(9, 22, 11, 15, 14, 11); c.lineTo(13, 4); c.lineTo(17, 8);
  c.bezierCurveTo(22, 9, 27, 15, 28, 21); c.bezierCurveTo(28, 24, 25, 25, 23, 23); c.bezierCurveTo(21, 21, 19, 21, 18, 23); c.lineTo(20, 29); c.closePath(); P(c, col);
  noShadow(c, () => {
    c.beginPath(); c.moveTo(14, 11); c.bezierCurveTo(10, 15, 8, 22, 9, 29); c.lineTo(11, 29); c.bezierCurveTo(11, 22, 12, 16, 15, 12); c.closePath(); c.fillStyle = mane; c.fill();
    E(c, 20, 13.5, 1, 1); c.fillStyle = INK; c.fill(); E(c, 26, 21, 0.8, 0.8); c.fill();
    if (armor) { Pl(c, [[16, 9], [23, 11], [27, 18], [22, 18], [17, 13]]); c.fillStyle = armor; c.fill(); L(c, [[16, 9], [23, 11], [27, 18]], INK, 0.8); }
  });
}

const GOOD_GLYPHS = {
  grain: c => { sack(c, '#c9a96a'); E(c, 16, 5, 3.5, 1.8); P(c, '#e3c47b', INK, 0.9); },
  fish: c => {
    Pl(c, [[24, 16], [30, 9], [29, 23]]); P(c, '#5e7d86');
    E(c, 14, 16, 11, 5.5); P(c, '#7d9aa0');
    noShadow(c, () => { c.beginPath(); c.ellipse(14, 18, 9, 2.3, 0, 0, Math.PI); c.fillStyle = '#c7d3cf'; c.fill(); E(c, 7, 15, 1.1, 1.1); c.fillStyle = INK; c.fill();
      L(c, [[10, 12], [9, 16], [10, 20]], INK, 0.8); for (let x = 13; x < 22; x += 3) L(c, [[x, 13], [x + 1.5, 15]], '#4b666d', 0.7); });
  },
  meat: c => {
    L(c, [[17, 18], [26, 27]], INK, 4.4); L(c, [[17, 18], [26, 27]], '#efe3c4', 2.6);
    E(c, 27, 25.5, 2, 2); P(c, '#efe3c4', INK, 1); E(c, 25, 28, 2, 2); P(c, '#efe3c4', INK, 1);
    E(c, 13, 13, 9, 7.5, -0.7); P(c, '#9c3b2e');
    noShadow(c, () => { E(c, 12, 12, 5.5, 4, -0.7); c.fillStyle = '#c0604a'; c.fill(); L(c, [[9, 8], [14, 7]], 'rgba(255,230,200,.4)', 1); });
  },
  cheese: c => {
    Pl(c, [[4, 23], [27, 23], [27, 15], [9, 10]]); P(c, '#e2b84e');
    Pl(c, [[4, 23], [27, 23], [27, 27], [4, 27]]); P(c, '#c99a35');
    noShadow(c, () => { for (const [x, y, r] of [[12, 16, 1.8], [20, 18, 2.2], [24, 15, 1.2], [9, 25, 1.2], [19, 25, 1.4]]) { E(c, x, y, r, r * 0.8); c.fillStyle = '#9a7424'; c.fill(); } });
  },
  butter: c => jar(c, '#b98a5a', '#f1dc8c', '#6f5232'),
  olives: c => { jar(c, '#7e6b4a', '#3f4a2a'); for (const [x, y] of [[13, 6], [17, 5], [20, 7]]) { E(c, x, y, 2, 1.5); P(c, '#4a5a2a', INK, 0.8); } },
  dates: c => {
    L(c, [[6, 8], [16, 6], [26, 9]], '#6a4a2a', 1.4);
    for (const [x, y, r] of [[9, 17, 0.25], [16, 19, 0], [23, 17, -0.25]]) { E(c, x, y, 3.2, 7, r); P(c, '#7a3f1e'); }
    noShadow(c, () => { for (const [x, y] of [[8, 14], [15, 16], [22, 14]]) L(c, [[x, y], [x + 0.5, y + 5]], 'rgba(255,200,150,.35)', 1); });
  },
  grapes: c => {
    L(c, [[16, 3], [16, 8]], '#5a4020', 1.6);
    c.beginPath(); c.moveTo(16, 6); c.quadraticCurveTo(23, 1, 28, 5); c.quadraticCurveTo(23, 10, 16, 6); P(c, '#5f8a4a', INK, 0.9);
    for (const [x, y] of [[11, 11], [16, 10], [21, 11], [13, 16], [18, 16], [23, 16], [10, 16], [15, 21], [20, 21], [17, 26]]) { E(c, x, y, 3, 3); P(c, '#5a2a52', INK, 0.9); }
    noShadow(c, () => { for (const [x, y] of [[10, 10], [15, 15], [19, 20]]) { E(c, x, y, 0.9, 0.9); c.fillStyle = 'rgba(255,220,255,.4)'; c.fill(); } });
  },
  honey: c => { jar(c, '#a77a3a', '#e3a63a', '#6a4a2a'); L(c, [[20, 3], [26, 14]], INK, 2.4); L(c, [[20, 3], [26, 14]], '#a07848', 1.2); },
  salt: c => {
    Pl(c, [[3, 27], [11, 13], [16, 9], [22, 13], [29, 27]]); P(c, '#e7e3da');
    noShadow(c, () => { for (const [x, y] of [[10, 22], [16, 17], [21, 23], [14, 25]]) { Pl(c, [[x, y - 2], [x + 2, y], [x, y + 2], [x - 2, y]]); c.fillStyle = '#ffffff'; c.fill(); L(c, [[x - 2, y], [x + 2, y]], '#b9b3a6', 0.5); }
      L(c, [[3, 27], [29, 27]], '#9a9384', 1); });
  },
  flax: c => {
    for (let i = -4; i <= 4; i++) L(c, [[16, 27], [16 + i * 2.4, 6 + Math.abs(i) * 1.2]], i % 2 ? '#c8b06a' : '#a8904a', 1.5);
    for (let i = -4; i <= 4; i += 2) { E(c, 16 + i * 2.4, 5 + Math.abs(i) * 1.2, 1.4, 2); P(c, '#d9c27a', INK, 0.6); }
    R(c, 13, 18, 6, 3); P(c, '#7a1f1f', INK, 0.8);
  },
  cotton: c => {
    Pl(c, [[16, 29], [12, 20], [20, 20]]); P(c, '#6b4a2a');
    for (const [x, y, r] of [[11, 14, 5], [21, 14, 5], [16, 9, 5.5], [16, 17, 5]]) { E(c, x, y, r, r); P(c, '#f3efe4', INK, 0.9); }
    noShadow(c, () => { for (const [x, y] of [[12, 13], [17, 8], [21, 15]]) L(c, [[x, y], [x + 2, y + 1]], '#cfc7b4', 0.8); });
  },
  wool: c => {
    for (const [x, y, r] of [[10, 18, 6], [22, 18, 6], [16, 12, 7], [16, 22, 6]]) { E(c, x, y, r, r); P(c, '#e4d6b4', INK, 1); }
    noShadow(c, () => { for (const [x, y] of [[11, 16], [16, 11], [21, 19], [15, 22], [19, 13]]) { c.beginPath(); c.arc(x, y, 1.8, 0.3, 4.6); c.strokeStyle = '#a8946a'; c.lineWidth = 0.8; c.stroke(); } });
  },
  hides: c => {
    Pl(c, [[6, 7], [12, 9], [20, 8], [26, 6], [25, 13], [28, 20], [24, 27], [16, 25], [8, 28], [5, 21], [7, 14]]); P(c, '#a7754a');
    noShadow(c, () => { Pl(c, [[10, 12], [22, 11], [23, 22], [10, 23]]); c.fillStyle = '#bd8c5e'; c.fill(); L(c, [[16, 10], [16, 24]], '#7a4f2e', 0.7); });
  },
  hardwood: c => {
    for (const [y, l] of [[12, 3], [21, 6]]) {
      R(c, l, y - 4.5, 19, 9); P(c, '#7a5232');
      E(c, l + 19, y, 4, 4.5); P(c, '#c49a62');
      noShadow(c, () => { c.beginPath(); c.arc(l + 19, y, 2.2, 0, 7); c.strokeStyle = '#8a6238'; c.lineWidth = 0.7; c.stroke(); L(c, [[l + 3, y - 2], [l + 14, y - 2]], '#5a3a22', 0.7); });
    }
  },
  clay: c => {
    c.beginPath(); c.moveTo(5, 25); c.bezierCurveTo(3, 15, 10, 8, 17, 9); c.bezierCurveTo(26, 9, 30, 18, 27, 25); c.closePath(); P(c, '#a35a3a');
    noShadow(c, () => { for (const [x, y] of [[12, 16], [19, 15], [15, 21]]) { E(c, x, y, 2.2, 1.6, 0.4); c.fillStyle = '#7f4229'; c.fill(); } L(c, [[8, 13], [14, 10]], 'rgba(255,210,180,.3)', 1); });
  },
  iron_ore: c => rock(c, '#5c5752', '#a3452a', null),
  silver_ore: c => rock(c, '#4a4d52', '#9aa6ad', '#eef3f5'),
  linen: c => bolt(c, '#d9cfb4', 'rgba(150,130,90,.35)'),
  cloth: c => bolt(c, '#2e4a6b', 'rgba(180,140,60,.7)'),
  leather: c => {
    E(c, 16, 17, 11, 8); P(c, '#7a4a28');
    noShadow(c, () => { c.beginPath(); c.arc(16, 17, 5, 0, 7); c.strokeStyle = '#5a321a'; c.lineWidth = 1; c.stroke(); c.beginPath(); c.arc(16, 17, 2.2, 0, 7); c.stroke(); });
    L(c, [[5, 25], [27, 25]], INK, 3); L(c, [[5, 25], [27, 25]], '#b8903e', 1.6);
  },
  pottery: c => {
    c.beginPath(); c.moveTo(12, 6); c.lineTo(20, 6); c.lineTo(19, 9); c.bezierCurveTo(28, 12, 28, 24, 20, 29); c.lineTo(12, 29); c.bezierCurveTo(4, 24, 4, 12, 13, 9); c.closePath(); P(c, '#b5603a');
    noShadow(c, () => { L(c, [[7, 15], [25, 15]], '#2a1c12', 1.2); for (let x = 9; x < 24; x += 3) L(c, [[x, 18], [x + 1.5, 21], [x + 3, 18]], '#e9dfc6', 0.8); L(c, [[7, 23], [25, 23]], '#2a1c12', 1); });
  },
  tools: c => {
    c.beginPath(); c.arc(17, 13, 9, Math.PI * 0.95, Math.PI * 1.95); c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = '#a9b0b2'; c.lineWidth = 2; c.stroke();
    L(c, [[8, 14], [6, 28]], INK, 3); L(c, [[8, 14], [6, 28]], '#8a6238', 1.6);
    L(c, [[12, 28], [24, 12]], INK, 3); L(c, [[12, 28], [24, 12]], '#8a6238', 1.6);
    Pl(c, [[20, 8], [28, 14], [26, 17], [18, 11]]); P(c, '#7d8a8f');
  },
  woodwork: c => {
    R(c, 4, 14, 24, 13); P(c, '#8a5a32');
    c.beginPath(); c.moveTo(4, 14); c.quadraticCurveTo(16, 4, 28, 14); c.closePath(); P(c, '#9e6a3c');
    noShadow(c, () => { for (const x of [8, 24]) { R(c, x - 1, 10, 2, 17); c.fillStyle = '#4a4440'; c.fill(); } R(c, 14, 16, 4, 4); c.fillStyle = '#b8903e'; c.fill(); L(c, [[4, 20], [28, 20]], '#5a3a22', 0.7); });
  },
  beer: c => {
    E(c, 16, 17, 10, 12); P(c, '#8a5a32');
    noShadow(c, () => { for (const y of [9, 25]) L(c, [[7, y], [25, y]], '#4a4440', 2); for (const x of [11, 16, 21]) L(c, [[x, 6], [x, 28]], '#6a4224', 0.7); });
    E(c, 16, 6, 6, 2.2); P(c, '#efe8d0', INK, 0.9);
  },
  oil: c => {
    c.beginPath(); c.moveTo(14, 5); c.lineTo(18, 5); c.lineTo(18, 11); c.bezierCurveTo(27, 13, 27, 28, 16, 29); c.bezierCurveTo(5, 28, 5, 13, 14, 11); c.closePath(); P(c, '#8f8a3a');
    noShadow(c, () => { c.beginPath(); c.ellipse(16, 22, 7, 5, 0, 0, Math.PI * 2); c.fillStyle = '#c7b24a'; c.fill(); L(c, [[11, 15], [10, 22]], 'rgba(255,255,220,.4)', 1.1); });
    R(c, 13, 3, 6, 3); P(c, '#6a4a2a', INK, 0.8);
  },
  wine: c => {
    c.beginPath(); c.moveTo(13, 4); c.lineTo(19, 4); c.lineTo(18, 9); c.bezierCurveTo(26, 12, 25, 22, 16, 30); c.bezierCurveTo(7, 22, 6, 12, 14, 9); c.closePath(); P(c, '#7a2a24');
    c.beginPath(); c.moveTo(14, 8); c.bezierCurveTo(8, 7, 8, 13, 11, 13); c.moveTo(18, 8); c.bezierCurveTo(24, 7, 24, 13, 21, 13); c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke();
    noShadow(c, () => { L(c, [[10, 14], [24, 14]], '#d8b25a', 1); L(c, [[12, 13], [11, 20]], 'rgba(255,200,180,.35)', 1.1); });
  },
  velvet: c => bolt(c, '#4a1f4a', 'rgba(224,189,106,.5)'),
  jewelry: c => {
    c.beginPath(); c.arc(15, 19, 8, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 4.6; c.stroke(); c.strokeStyle = '#d6b35a'; c.lineWidth = 2.8; c.stroke();
    Pl(c, [[15, 6], [20, 10], [15, 14], [10, 10]]); P(c, '#a33a4a');
    noShadow(c, () => { Pl(c, [[15, 7], [17, 10], [15, 11], [13, 10]]); c.fillStyle = '#e88a98'; c.fill(); E(c, 25, 7, 1.2, 1.2); c.fillStyle = '#fff5d0'; c.fill(); L(c, [[25, 4], [25, 10]], '#fff5d0', 0.6); L(c, [[22, 7], [28, 7]], '#fff5d0', 0.6); });
  },
  spice: c => {
    sack(c, '#8a2f22', '#b8903e');
    E(c, 16, 7, 6, 2.4); P(c, '#d8672a', INK, 0.9);
    L(c, [[22, 4], [29, 13]], INK, 2.6); L(c, [[22, 4], [29, 13]], '#9a5a2a', 1.4);
  },
  fur: c => {
    c.beginPath(); c.moveTo(4, 14); c.bezierCurveTo(8, 6, 18, 6, 24, 11); c.bezierCurveTo(29, 15, 29, 22, 24, 25); c.bezierCurveTo(16, 29, 7, 26, 5, 22); c.closePath(); P(c, '#6a5040');
    c.beginPath(); c.moveTo(24, 22); c.bezierCurveTo(30, 24, 30, 30, 24, 30); c.bezierCurveTo(27, 28, 26, 26, 22, 25); c.closePath(); P(c, '#4a3830');
    noShadow(c, () => { for (let x = 8; x < 24; x += 3) L(c, [[x, 10], [x + 1, 24]], 'rgba(220,200,170,.25)', 0.8); });
  },
  horses: c => horseHead(c, '#8a5a36'),
  cattle: c => {
    c.beginPath(); c.moveTo(6, 8); c.quadraticCurveTo(3, 3, 9, 4); c.lineTo(12, 9); P(c, '#efe3c4', INK, 1.1);
    c.beginPath(); c.moveTo(26, 8); c.quadraticCurveTo(29, 3, 23, 4); c.lineTo(20, 9); P(c, '#efe3c4', INK, 1.1);
    c.beginPath(); c.moveTo(9, 9); c.lineTo(23, 9); c.bezierCurveTo(25, 17, 23, 23, 21, 28); c.lineTo(11, 28); c.bezierCurveTo(9, 23, 7, 17, 9, 9); c.closePath(); P(c, '#6a4228');
    noShadow(c, () => { E(c, 16, 25, 5.5, 3.6); c.fillStyle = '#c28a74'; c.fill(); for (const x of [14, 18]) { E(c, x, 25, 0.8, 1); c.fillStyle = INK; c.fill(); } for (const x of [12, 20]) { E(c, x, 15, 1, 1); c.fill(); }
      Pl(c, [[14, 9], [18, 9], [16, 14]]); c.fillStyle = '#efe3c4'; c.fill(); });
  },
  sheep: c => {
    for (const x of [10, 14, 18, 22]) L(c, [[x, 22], [x, 28]], INK, 1.8);
    for (const [x, y, r] of [[10, 16, 5], [16, 13, 6], [21, 16, 5], [15, 19, 5.5]]) { E(c, x, y, r, r); P(c, '#ece3cc', INK, 0.9); }
    E(c, 26, 13, 3.4, 2.6, 0.3); P(c, '#2a2420');
    noShadow(c, () => { E(c, 27, 12, 0.6, 0.6); c.fillStyle = '#e9dfc6'; c.fill(); });
  },
};
export function goodIcon(gid, size = 28) {
  const paint = GOOD_GLYPHS[gid] || (c => sack(c, '#a89a7a'));
  return el('img.tr-ico', { src: glyphURL('g:' + gid, size, paint), width: size, height: size, alt: '', draggable: 'false' });
}

// ---- items ----------------------------------------------------------------------------
const TIER_METAL = ['#6f665a', '#858b8c', '#9aa3a6', '#aeb7ba', '#c3cbce', '#d6c58e', '#e3c472'];
function accentOf(item) { const C = item?.culture && CULTURES[item.culture]; return C ? C.colors[1] : '#6a4a2e'; }
function clothOf(item) { const C = item?.culture && CULTURES[item.culture]; return C ? C.colors[0] : '#7a6a4a'; }
function swordG(c, m, grip, curved = false, len = 1) {
  c.save(); c.translate(16, 16); c.rotate(-Math.PI / 4); c.scale(1, len);
  c.beginPath();
  if (curved) { c.moveTo(-1.6, 4); c.quadraticCurveTo(-2.8, -6, 2.2, -14.5); c.quadraticCurveTo(1.6, -5, 1.6, 4); }
  else { c.moveTo(-1.7, 4); c.lineTo(-1.7, -11); c.lineTo(0, -14.5); c.lineTo(1.7, -11); c.lineTo(1.7, 4); }
  c.closePath(); P(c, m, INK, 1.1 / len);
  noShadow(c, () => L(c, [[0, 3], [0, -10]], shade(m, -0.3), 0.6));
  R(c, -5.2, 4, 10.4, 2); P(c, shade(m, -0.1), INK, 1);
  R(c, -1.2, 6, 2.4, 6); P(c, grip, INK, 1);
  E(c, 0, 13, 2, 1.6); P(c, shade(m, -0.05), INK, 1);
  c.restore();
}
function shaft(c, x0, y0, x1, y1, col = '#7a5232', w = 1.8) { L(c, [[x0, y0], [x1, y1]], INK, w + 1.4); L(c, [[x0, y0], [x1, y1]], col, w); }
const ITEM_GLYPHS = {
  sword: (c, it) => swordG(c, TIER_METAL[it.tier], accentOf(it), false, it.type === '2h' ? 1.12 : 1),
  saber: (c, it) => swordG(c, TIER_METAL[it.tier], accentOf(it), true, it.type === '2h' ? 1.12 : 1),
  dagger: (c, it) => { c.save(); c.translate(3, 3); c.scale(0.82, 0.82); swordG(c, TIER_METAL[it.tier], accentOf(it), false, 0.7); c.restore(); },
  axe: (c, it) => {
    shaft(c, 7, 28, 22, 6);
    const m = TIER_METAL[it.tier];
    c.beginPath(); c.moveTo(18, 9); c.quadraticCurveTo(24, 4, 29, 9); c.quadraticCurveTo(28, 17, 23, 19); c.quadraticCurveTo(23, 13, 20, 12); c.closePath(); P(c, m);
    noShadow(c, () => L(c, [[28, 9], [24, 18]], shade(m, 0.35), 0.8));
  },
  mace: (c, it) => {
    shaft(c, 7, 28, 20, 11, accentOf(it), 2);
    const m = TIER_METAL[it.tier];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; Pl(c, [[21, 10], [21 + Math.cos(a) * 7, 10 + Math.sin(a) * 7], [21 + Math.cos(a + 0.5) * 4, 10 + Math.sin(a + 0.5) * 4]]); P(c, shade(m, -0.15), INK, 0.8); }
    E(c, 21, 10, 4, 4); P(c, m);
  },
  polearm: (c, it) => {
    shaft(c, 3, 29, 25, 7, '#8a6238', 1.6);
    const m = TIER_METAL[it.tier], k = it.kind;
    if (k === 'halberd') { Pl(c, [[21, 7], [27, 3], [29, 11], [24, 13]]); P(c, m); }
    if (k === 'fork') { L(c, [[24, 8], [29, 1]], INK, 2.2); L(c, [[24, 8], [29, 1]], m, 1); L(c, [[22, 7], [25, 1]], INK, 2.2); L(c, [[22, 7], [25, 1]], m, 1); L(c, [[25, 9], [31, 4]], INK, 2.2); L(c, [[25, 9], [31, 4]], m, 1); return; }
    Pl(c, [[24, 8], [30.5, 1.5], [26, 6.5]]); c.beginPath(); c.moveTo(23, 9); c.lineTo(31, 1); c.lineTo(26.5, 9.5); c.closePath(); P(c, m, INK, 1);
    if (k === 'lance') { c.beginPath(); c.moveTo(25, 10); c.lineTo(20, 17); c.lineTo(22, 10); c.closePath(); P(c, clothOf(it), INK, 0.8); }
  },
  bow: (c, it) => {
    const w = accentOf(it), long = it.kind === 'longbow', comp = it.kind === 'composite';
    c.beginPath();
    if (comp) { c.moveTo(9, 3); c.quadraticCurveTo(4, 5, 8, 9); c.quadraticCurveTo(26, 16, 8, 23); c.quadraticCurveTo(4, 27, 9, 29); }
    else { c.moveTo(9, long ? 1 : 4); c.quadraticCurveTo(long ? 30 : 28, 16, 9, long ? 31 : 28); }
    c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = w === '#6a4a2e' ? '#8a5a32' : w; c.lineWidth = 2; c.stroke();
    L(c, [[9, long ? 1 : comp ? 3 : 4], [9, long ? 31 : comp ? 29 : 28]], '#e9dfc6', 0.7);
    shaft(c, 6, 16, 27, 16, '#c9b48a', 0.9); Pl(c, [[27, 14], [30, 16], [27, 18]]); P(c, TIER_METAL[it.tier], INK, 0.8);
  },
  xbow: (c, it) => {
    shaft(c, 6, 27, 22, 9, '#7a5232', 2.8);
    c.beginPath(); c.moveTo(12, 4); c.quadraticCurveTo(25, 6, 28, 18); c.strokeStyle = INK; c.lineWidth = 3.2; c.stroke(); c.strokeStyle = TIER_METAL[it.tier]; c.lineWidth = 1.8; c.stroke();
    L(c, [[12, 4], [17, 15], [28, 18]], '#e9dfc6', 0.7);
  },
  throw: (c, it) => {
    if (it.kind === 'stone') { for (const [x, y, r] of [[10, 22, 5], [20, 23, 4.5], [15, 15, 4.5], [23, 15, 3]]) { E(c, x, y, r, r * 0.85); P(c, '#8a8478'); } return; }
    for (const d of [-4, 0, 4]) { shaft(c, 4 + d, 28, 24 + d, 6, '#9a7448', 1.1); Pl(c, [[23 + d, 7], [28 + d, 2], [26 + d, 8]]); P(c, TIER_METAL[it.tier], INK, 0.8); }
  },
  ammo: (c, it) => {
    for (const d of [-3, 0, 3]) { L(c, [[16 + d, 11], [16 + d * 1.6, 2]], '#c9b48a', 1); Pl(c, [[16 + d * 1.6 - 1.5, 3], [16 + d * 1.6, 0], [16 + d * 1.6 + 1.5, 3], [16 + d * 1.6, 5.5]]); P(c, it.kind === 'bolts' ? '#a33a2a' : '#e9dfc6', INK, 0.6); }
    c.beginPath(); c.moveTo(10, 9); c.lineTo(22, 9); c.lineTo(21, 30); c.lineTo(11, 30); c.closePath(); P(c, accentOf(it) === '#6a4a2e' ? '#7a4a28' : accentOf(it));
    noShadow(c, () => { L(c, [[10.5, 13], [21.5, 13]], '#b8903e', 1.3); L(c, [[11, 26], [21, 26]], '#b8903e', 1.3); });
  },
  shield: (c, it) => {
    const col = clothOf(it), m = TIER_METAL[it.tier];
    if (it.kind === 'kite' || it.kind === 'heater') { c.beginPath(); c.moveTo(6, 5); c.lineTo(26, 5); c.bezierCurveTo(26, 18, 22, 24, 16, 30); c.bezierCurveTo(10, 24, 6, 18, 6, 5); c.closePath(); }
    else if (it.kind === 'tower' || it.kind === 'pavise') { R(c, 7, 3, 18, 27); }
    else E(c, 16, 16, 12.5, 12.5);
    P(c, col, INK, 1.4);
    noShadow(c, () => {
      c.save(); c.clip(); L(c, [[0, 16], [32, 16]], shade(col, -0.35), 3); L(c, [[16, 0], [16, 32]], shade(col, -0.35), 3); c.restore();
      E(c, 16, 15, 3.4, 3.4); c.fillStyle = m; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke();
    });
  },
  head: (c, it) => {
    const m = it.stats?.armor > 6 ? TIER_METAL[it.tier] : clothOf(it);
    c.beginPath(); c.moveTo(6, 22); c.bezierCurveTo(5, 8, 27, 8, 26, 22); c.lineTo(26, 26); c.lineTo(6, 26); c.closePath(); P(c, m);
    noShadow(c, () => { if (it.stats?.armor > 6) { R(c, 14.8, 13, 2.4, 13); c.fillStyle = shade(m, -0.3); c.fill(); L(c, [[6, 21], [26, 21]], shade(m, -0.35), 1.2); }
      if (it.tier >= 4) { L(c, [[16, 9], [16, 3]], INK, 1.8); E(c, 16, 3, 1.8, 1.8); c.fillStyle = accentOf(it); c.fill(); }
      L(c, [[9, 13], [12, 10]], 'rgba(255,255,255,.3)', 1); });
  },
  body: (c, it) => {
    const heavy = (it.stats?.armor || 0) > 18, m = heavy ? TIER_METAL[it.tier] : clothOf(it);
    c.beginPath(); c.moveTo(9, 4); c.lineTo(13, 6); c.lineTo(19, 6); c.lineTo(23, 4); c.lineTo(29, 9); c.lineTo(25, 15); c.lineTo(24, 29); c.lineTo(8, 29); c.lineTo(7, 15); c.lineTo(3, 9); c.closePath(); P(c, m);
    noShadow(c, () => {
      if (heavy) for (let y = 12; y < 29; y += 3) L(c, [[8, y], [24, y]], shade(m, -0.3), 0.7);
      else { L(c, [[16, 7], [16, 28]], shade(m, -0.3), 0.8); }
      L(c, [[8, 21], [24, 21]], '#5a3a22', 2); R(c, 14.5, 19.8, 3, 2.4); c.fillStyle = '#b8903e'; c.fill();
    });
  },
  hands: (c, it) => {
    const m = (it.stats?.armor || 0) > 6 ? TIER_METAL[it.tier] : '#8a5a36';
    c.beginPath(); c.moveTo(9, 29); c.lineTo(9, 15); c.lineTo(10, 6); c.lineTo(13, 6); c.lineTo(14, 13); c.lineTo(15, 4); c.lineTo(18, 4); c.lineTo(18, 13); c.lineTo(20, 5); c.lineTo(23, 6); c.lineTo(22, 15); c.lineTo(26, 12); c.lineTo(27, 15); c.lineTo(22, 23); c.lineTo(21, 29); c.closePath(); P(c, m);
    noShadow(c, () => L(c, [[9, 24], [21, 24]], shade(m, -0.35), 1.4));
  },
  legs: (c, it) => {
    const m = (it.stats?.armor || 0) > 8 ? TIER_METAL[it.tier] : '#7a4a28';
    c.beginPath(); c.moveTo(10, 3); c.lineTo(19, 3); c.lineTo(19, 20); c.lineTo(28, 24); c.lineTo(28, 29); c.lineTo(8, 29); c.lineTo(10, 20); c.closePath(); P(c, m);
    noShadow(c, () => { L(c, [[10, 8], [19, 8]], shade(m, -0.35), 1.2); L(c, [[8, 27], [28, 27]], '#2a1c12', 1.4); });
  },
  cape: (c, it) => {
    const col = clothOf(it);
    c.beginPath(); c.moveTo(11, 4); c.lineTo(21, 4); c.bezierCurveTo(25, 12, 28, 22, 29, 29); c.lineTo(3, 29); c.bezierCurveTo(4, 22, 7, 12, 11, 4); c.closePath(); P(c, col);
    noShadow(c, () => { for (const x of [11, 16, 21]) L(c, [[x - 1 + (x - 16) * 0.1, 8], [x + (x - 16) * 0.5, 28]], shade(col, -0.3), 0.8); });
    E(c, 16, 6, 2.5, 2.5); P(c, '#b8903e', INK, 0.9);
  },
  horse: (c, it) => horseHead(c, ['#6a4a30', '#8a5a36', '#9a6a3e', '#5a3a26', '#3a2a22', '#c8b89a', '#e0d4bc'][hashStr(it.id) % 7], it.stats?.armor > 10 ? '#2a1c12' : '#1e140e', it.stats?.armor > 4 ? TIER_METAL[it.tier] : null),
  harness: (c, it) => {
    if (it.kind === 'barding') {
      c.beginPath(); c.moveTo(3, 12); c.quadraticCurveTo(16, 4, 29, 12); c.lineTo(27, 27); c.quadraticCurveTo(16, 22, 5, 27); c.closePath(); P(c, (it.stats?.armor || 0) > 15 ? TIER_METAL[it.tier] : clothOf(it));
      noShadow(c, () => { for (let x = 7; x < 27; x += 4) L(c, [[x, 12], [x, 25]], 'rgba(0,0,0,.25)', 0.8); }); return;
    }
    c.beginPath(); c.moveTo(4, 18); c.quadraticCurveTo(6, 10, 11, 11); c.quadraticCurveTo(16, 15, 21, 11); c.quadraticCurveTo(27, 9, 28, 17); c.quadraticCurveTo(16, 23, 4, 18); c.closePath(); P(c, '#7a4a28');
    L(c, [[16, 18], [16, 27]], INK, 1.2); c.beginPath(); c.arc(16, 28, 2.5, 0, Math.PI * 2); c.strokeStyle = '#a9b0b2'; c.lineWidth = 1.4; c.stroke();
  },
};
function itemGlyphKey(it) {
  if (!it) return 'sword';
  switch (it.type) {
    case '1h': case '2h': return it.kind === 'saber' ? 'saber' : it.kind === 'axe' ? 'axe' : it.kind === 'mace' ? 'mace' : it.kind === 'dagger' ? 'dagger' : 'sword';
    default: return ITEM_GLYPHS[it.type] ? it.type : 'sword';
  }
}
export function itemIcon(id, size = 30) {
  const it = ITEMS[id];
  const k = itemGlyphKey(it);
  return el('img.tr-ico', { src: glyphURL('i:' + id, size, c => ITEM_GLYPHS[k](c, it || { tier: 1, stats: {} })), width: size, height: size, alt: '', draggable: 'false' });
}
// Troop class badge (used by the party screen too).
const CLASS_GLYPH = {
  inf: (c, m) => swordG(c, m, '#5a3a22'), spear: (c, m) => ITEM_GLYPHS.polearm(c, { tier: 2, kind: 'spear', stats: {} }),
  shield: (c, m, col) => ITEM_GLYPHS.shield(c, { tier: 2, kind: 'round', culture: null, stats: {} }),
  arc: c => ITEM_GLYPHS.bow(c, { tier: 2, kind: 'bow' }), xbow: c => ITEM_GLYPHS.xbow(c, { tier: 2 }), skirm: c => ITEM_GLYPHS.throw(c, { tier: 2, kind: 'javelin' }),
  cav: c => horseHead(c, '#8a5a36'), hcav: c => horseHead(c, '#5a3a26', '#1e140e', '#aeb7ba'), harc: c => horseHead(c, '#9a6a3e'),
};
export function troopBadge(tr, size = 30) {
  const cls = tr?.cls || 'inf', cul = tr?.culture && CULTURES[tr.culture];
  const field = cul ? cul.colors[1] : '#3d362b', rim = cul ? cul.colors[0] : '#b8903e';
  const tier = tr?.tier || 1;
  return el('img.tr-ico.badge', { src: glyphURL(`t:${cls}:${tr?.culture || 'x'}:${tier}`, size, c => {
    c.beginPath(); c.moveTo(4, 3); c.lineTo(28, 3); c.bezierCurveTo(28, 18, 24, 25, 16, 30); c.bezierCurveTo(8, 25, 4, 18, 4, 3); c.closePath();
    P(c, shade(field, -0.35), rim, 1.4);
    c.save(); c.translate(6.5, 4.5); c.scale(0.6, 0.6); (CLASS_GLYPH[cls] || CLASS_GLYPH.inf)(c, TIER_METAL[tier]); c.restore();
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
  if (!hero?.equip || !item) return null;
  if (WEAPON_TYPES.includes(item.type)) {
    for (const s of ['w0', 'w1', 'w2', 'w3']) { const e = ITEMS[hero.equip[s]]; if (e && e.type === item.type) return { slot: s, item: e }; }
    return null;
  }
  const e = ITEMS[hero.equip[item.type]]; return e ? { slot: item.type, item: e } : null;
}
export function slotForEquip(hero, item) {
  if (!item) return null;
  if (WEAPON_TYPES.includes(item.type)) {
    const same = equippedFor(hero, item); if (same) return same.slot;
    return ['w0', 'w1', 'w2', 'w3'].find(s => !hero.equip?.[s]) || 'w0';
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
  const after = () => { try { ctx.refresh && ctx.refresh(); } catch (e) { console.error(e); } renderFooter(); };

  // ---------------- footer ----------------
  function renderFooter() {
    clear(footer);
    const w = cargoWeight(g), cap = carryCapacity(g), fd = foodDays(g);
    const net = session.earned - session.spent;
    const inv = g.player.inventory.goods;
    footer.append(
      el('div.tr-foot__cell.gold', { tip: () => el('div', {}, el('b', {}, 'Kesen'), el('div', {}, Tt('Bu ziyarette harcanan: {p1} · kazanılan: {p2}', { p1: fmt(session.spent), p2: fmt(session.earned) }))) },
        el('span.tr-lab', {}, 'Kese'), coin(g.player.gold, 'big'), net ? el('span.tr-net.' + (net > 0 ? 'pos' : 'neg'), {}, sign(net)) : null),
      el('div.tr-foot__cell.load', { tip: () => el('div', {}, el('b', {}, 'Yük'), el('div', {}, `${w.toFixed(0)} / ${fmt(cap)} kg`), el('div.muted', {}, 'Her yaya asker 12, atlı 40, heybedeki at 65, yük atı 55 kg taşır.'), w > cap ? el('div.neg', {}, Tt('Taşıma sınırını aştın, bölük %{p1} yavaş yürür.', { p1: Math.round((1 - overloadFactor(w, cap)) * 100) })) : null) },
        el('span.tr-lab', {}, 'Yük'), el('div.tr-loadbar', {}, bar(w, cap, w > cap ? 'red' : w > cap * 0.85 ? '' : 'green')), el('span.tr-v', { class: w > cap ? 'neg' : '' }, `${fmt(w)}/${fmt(cap)} kg`)),
      el('div.tr-foot__cell.food', { tip: () => foodTip(g) },
        el('span.tr-lab', {}, 'Erzak'), el('span.tr-v', { class: fd < 3 ? 'neg' : fd < 7 ? 'gold' : 'pos' }, foodDaysText(fd)),
        el('span.tr-kinds', {}, FOOD_IDS.filter(f => (inv[f] || 0) > 0).map(f => goodIcon(f, 16)))),
      el('div.tr-foot__cell.skill', { tip: () => el('div', {}, el('b', {}, 'Ticaret becerisi'), el('div', {}, Tt('Alış ile satış arasındaki makas: %{p1}', { p1: (spreadOf(g) * 200).toFixed(1) })), el('div.muted', {}, 'Becerin arttıkça makas daralır.')) },
        el('span.tr-lab', {}, 'Ticaret'), el('span.tr-v', {}, String(playerHero(g)?.skills?.trade || 0))),
      el('div.tr-foot__keys', {}, el('span', {}, el('kbd', {}, 'Tık'), ' 1'), el('span', {}, el('kbd', {}, 'Shift'), ' 5'), el('span', {}, el('kbd', {}, 'Ctrl'), ' ', Tt('tümü')), el('span', {}, el('kbd', {}, 'Sağ tık'), ' ', Tt('incele'))));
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
    left.append(leftHead, leftList); right.append(rightHead, rightList);
    root.append(left, bench, right);
    const rowsL = new Map(), rowsR = new Map();
    let flashGid = null, flashSide = null;

    function act(gid, delta, side) {
      const r = tradeGoods(g, v, gid, delta);
      if (!r.n) {
        const q = quoteGoods(g, v, gid, delta);
        sfx('error');
        toast(q.limit === 'gold' ? 'Kesende yeterli altın yok.' : q.limit === 'stock' ? Tt('{p1} kalmadı.', { p1: GOODS[gid].name }) : 'Satacak malın yok.', 'war');
        return;
      }
      if (r.buying) session.spent += r.total; else session.earned += r.total;
      sfx(r.buying ? 'buy' : 'sell');
      UI.sel = gid; flashGid = gid; flashSide = side;
      sync(); after();
    }
    function onRowClick(ev, gid, side) {
      ev.preventDefault();
      const have = g.player.inventory.goods[gid] || 0, st = stockOf(v, gid);
      const n = ev.ctrlKey || ev.metaKey ? (side === 'L' ? have : st) : ev.shiftKey ? 5 : 1;
      act(gid, side === 'L' ? -n : n, side);
    }
    function makeRow(gid, side) {
      const G = GOODS[gid];
      const qty = el('span.tr-qty'), price = el('span.tr-price'), hint = el('span.tr-hint');
      const row = el('div.tr-row', { dataset: { gid }, tip: () => goodTip(g, sim, v, gid) },
        el('span.tr-icobox', {}, goodIcon(gid, 28)), el('span.tr-name', {}, el('b', {}, G.name), hint), qty, price);
      row.addEventListener('click', ev => onRowClick(ev, gid, side));
      row.addEventListener('contextmenu', ev => { ev.preventDefault(); UI.sel = gid; sync(); sfx('click'); });
      row._u = { qty, price, hint };
      return row;
    }
    function updRow(row, gid, side) {
      const u = row._u;
      const have = g.player.inventory.goods[gid] || 0, st = stockOf(v, gid);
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
      for (const c of [...list.children]) if (c.classList.contains('tr-cat') || c.classList.contains('tr-empty')) c.remove();
      list.append(...frag);
      if (!gids.length) list.append(el('div.tr-empty', {}, side === 'L' ? 'Heybende satılacak mal yok.' : 'Tezgâhlar bomboş.'));
      list.scrollTop = sc;
    }
    function matchesGoodFilter(gid) {
      const G = GOODS[gid];
      if (!G) return false;
      if (UI.goodsCat !== 'all' && G.category !== UI.goodsCat) return false;
      const q = (UI.goodsQuery || '').trim().toLocaleLowerCase();
      if (!q) return true;
      return G.name.toLocaleLowerCase().includes(q) || TXg(G.name).toLocaleLowerCase().includes(q) || gid.toLowerCase().includes(q);
    }
    function ordered(pred) {
      return GOOD_IDS.filter(gid => pred(gid) && matchesGoodFilter(gid)).sort((a, b) => CAT_ORDER.indexOf(GOODS[a].category) - CAT_ORDER.indexOf(GOODS[b].category) || GOODS[a].basePrice - GOODS[b].basePrice);
    }
    function sync() {
      const mine = ordered(gid => (g.player.inventory.goods[gid] || 0) > 0);
      const theirs = ordered(gid => stockOf(v, gid) > 0);
      const val = mine.reduce((a, gid) => a + priceAt(g, v, gid, false) * (g.player.inventory.goods[gid] || 0), 0);
      clear(leftHead).append(el('h3', {}, 'Heyben'), el('span.muted', {}, (Tt('{p1} çeşit · satışta ≈', { p1: mine.length }) + ' ')), coin(val));
      clear(rightHead).append(el('h3', {}, v.village ? 'Köyün Ambarı' : 'Pazar'), el('span.muted', {}, Tt('{p1} çeşit', { p1: theirs.length })),
        ...(v.village && v.town ? [el('span.muted.tr-bound', {}, Tt('· {p1} fiyatlarına bağlı', { p1: v.town.name }))] : []));
      syncList(leftList, rowsL, mine, 'L'); syncList(rightList, rowsR, theirs, 'R');
      if (!UI.sel || !GOODS[UI.sel] || (!(g.player.inventory.goods[UI.sel] > 0) && stockOf(v, UI.sel) < 1)) UI.sel = mine[0] || theirs[0] || null;
      renderBench();
      flashGid = null;
    }

    // ---- bench (the haggling table) ----
    let dragging = false;
    function renderBench() {
      if (dragging) return;
      clear(bench);
      const gid = UI.sel;
      if (!gid) { bench.append(el('div.tr-bench__empty', {}, 'Bir mala sağ tıklayarak tezgâha koy.')); return; }
      const G = GOODS[gid];
      const have = g.player.inventory.goods[gid] || 0, st = stockOf(v, gid);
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
      range.addEventListener('input', () => { setPreview(); range.style.setProperty('--val', (+range.value / Math.max(1, have + st) * 100) + '%'); });
      range.addEventListener('change', () => { dragging = false; const d = +range.value - have; if (d) act(gid, d, d > 0 ? 'R' : 'L'); else renderBench(); });
      range.addEventListener('pointerup', () => { if (dragging && +range.value === have) { dragging = false; } });
      range.style.setProperty('--val', pct + '%');
      setPreview();
      const btn = (label, d, tipText) => el('button.sk-btn.small' + (d > 0 ? '.green' : ''), { disabled: (d < 0 ? have < 1 : st < 1 || g.player.gold < (buyP || 1e9)) ? true : null, tip: tipText,
        onclick: ev => act(gid, ev.ctrlKey || ev.metaKey ? (d > 0 ? st : -have) : d, d > 0 ? 'R' : 'L') }, label);
      const rec = priceRecall(g, sim, v, gid);
      bench.append(
        el('div.tr-bench__top', {}, el('div.tr-bench__ico', {}, goodIcon(gid, 64)),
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
          toast(Tt('{p1} çuval erzak alındı ({p2} altın). {p3}.', { p1: fmt(r.got), p2: fmt(r.spent), p3: Object.entries(r.bought).map(([k, n]) => `${TXg(GOODS[k].name)} ${n}`).join(', ') }), 'good');
          sync(); after();
        } }, '10 günlük erzak'),
        el('button.sk-btn.small', { tip: 'Yiyecek ve yük atları dışında heybendeki her şeyi bu pazarda sat.', onclick: () => {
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
      const r = el('div.tr-row.item' + (afford ? '' : '.poor'), { tip: () => itemTip(g, entry.id, { price: pr, priceLabel: side === 'R' ? 'Alış fiyatı' : 'Satış fiyatı' }) },
        el('span.tr-icobox.t' + it.tier, {}, itemIcon(entry.id, 30)),
        el('span.tr-name', {}, el('b.t' + it.tier, {}, it.name), el('span.tr-sub', {}, stars(it.tier, 6), ' ', statLine(it))),
        el('span.tr-qty', {}, entry.count > 1 ? '×' + entry.count : ''),
        el('span.tr-pw', { tip: eq ? Tt('Kuşandığın {p1} ile kıyas', { p1: eq.item.name }) : 'Bu yuva boş' }, deltaEl(dP, false, 1) || ''),
        el('span.tr-price', { class: afford ? '' : 'neg' }, el('i.tr-coin'), fmt(pr)),
        side === 'L' ? el('button.tr-equip', { tip: 'Kuşan', onclick: ev => {
          ev.stopPropagation();
          const slot = slotForEquip(hero, it);
          if (slot && equipItem(g, hero.id, slot, entry.id)) { sfx('shield'); toast(Tt('{p1} kuşanıldı.', { p1: it.name }), 'good'); hideTip(); sync(); after(); } else sfx('error');
        } }, '⚔') : null);
      r.addEventListener('click', ev => {
        const n = ev.ctrlKey || ev.metaKey ? entry.count : ev.shiftKey ? Math.min(5, entry.count) : 1;
        let k = 0, tot = 0;
        for (let i = 0; i < n; i++) {
          const price = itemPrice(g, settlement, entry.id, side === 'R');
          if (side === 'R' ? buyItem(g, settlement, entry.id) : sellItem(g, settlement, entry.id)) { k++; tot += price; } else break;
        }
        if (!k) { sfx('error'); toast(side === 'R' ? 'Kesende yeterli altın yok.' : 'Satılamadı.', 'war'); return; }
        if (side === 'R') session.spent += tot; else session.earned += tot;
        sfx(side === 'R' ? 'buy' : 'sell'); hideTip(); sync(); after();
      });
      return r;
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
  const G = GOODS[gid], have = g.player.inventory.goods[gid] || 0, st = stockOf(v, gid);
  const rec = priceRecall(g, sim, v, gid);
  const bl = g.player.buyLog?.[gid];
  const blS = bl && g.settlements[bl.town];
  return el('div.tr-gtip', {},
    el('div.tr-gtip__h', {}, goodIcon(gid, 34), el('div', {}, el('h4', {}, G.name), el('div.muted', {}, Tt('{p1} · olağan {p2} altın', { p1: Tt(CAT_NAMES[G.category]), p2: fmt(G.basePrice) })))),
    el('div.tr-gtip__row', {}, el('span', {}, Tt('Burada sat:') + ' ', el('b', {}, fmt(rec.sellHere))), el('span', {}, Tt('Al:') + ' ', el('b', {}, rec.buyHere == null ? '—' : fmt(rec.buyHere)))),
    el('div.tr-gtip__row.muted', {}, el('span', {}, Tt('Elinde {p1}', { p1: fmt(have) })), el('span', {}, Tt('Pazarda {p1}', { p1: fmt(st) }))),
    bl ? el('div.tr-gtip__row', {}, el('span.muted', {}, Tt('Son alışın: {p1} · {p2}, {p3}', { p1: fmt(bl.price), p2: blS?.name || '', p3: agoText(g.day - bl.day) }))) : null,
    recallTable(rec, gid, 8));
}
function foodTip(g) {
  const inv = g.player.inventory.goods;
  const kinds = FOOD_IDS.filter(f => (inv[f] || 0) > 0);
  return el('div', {}, el('b', {}, 'Erzak'),
    el('div', {}, kinds.length ? kinds.map(f => `${TXg(GOODS[f].name)} ${fmt(inv[f])}`).join(', ') : 'Hiç yiyecek yok!'),
    el('div.muted', {}, 'Her yirmi kişi günde bir çuval yer. Her farklı yiyecek morale katkı sağlar.'));
}
