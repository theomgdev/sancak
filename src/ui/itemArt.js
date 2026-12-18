import { ramp } from '../scenes/atelier.js';
// Sancak — item glyphs. Every catalogue item has its own look: a form chosen for what the thing
// is (a viking sword is not a gladius, a kettle hat is not a great helm), plus a few parameters
// (blade, guard, pommel, trim, plume, coat...) and the culture's colours. Crafted forge items are
// drawn from the parts they were made of. Weapons share one composition: handle bottom-left,
// business end top-right. Pure canvas calls on a 32-unit grid; no DOM.
import { INK, shade, P, E, Pl, L, R, noShadow, horseHead } from './glyphKit.js';
import { CULTURES } from '../data/cultures.js';
import { CRAFT_PART_INDEX, ITEMS } from '../data/items.js';
import { hashStr } from '../core/rng.js';

export const TIER_METAL = ['#6f665a', '#858b8c', '#9aa3a6', '#aeb7ba', '#c3cbce', '#d6c58e', '#e3c472'];
const GOLD = '#d4ac4c', BRONZE = '#b07a3e', BRASS = '#c99f4a', SILVER = '#d9dee1', IRON = '#7b7a76', DARK = '#4a4e52';
const WOOD = '#7a5232', WOOD_L = '#a07a4e', WOOD_D = '#5a3a22', LEATHER = '#7a4a28', LEATHER_D = '#5a3418';
const MAT_METAL = { wrought_iron: '#7d7c78', steel: '#a5afb4', fine_steel: '#c4d0d6', hare_steel: '#b8c4ca', hardwood: WOOD };
const accentOf = it => (it?.culture && CULTURES[it.culture]) ? CULTURES[it.culture].colors[1] : '#8a5a32';
const clothOf = it => (it?.culture && CULTURES[it.culture]) ? CULTURES[it.culture].colors[0] : '#7a6a4a';
// Worked steel brightens with tier; gold belongs to fittings, never to a blade.
const STEEL = ['#706a60', '#85888a', '#9aa2a6', '#adb6ba', '#bfc9ce', '#ccd7dc', '#dae4e9'];
const metalOf = it => MAT_METAL[it?.armorParts?.metal] || MAT_METAL[CRAFT_PART_INDEX[it?.parts?.head]?.material] || STEEL[Math.max(0, Math.min(6, it?.tier ?? 1))];
// Small deterministic variation per item id (never the main form, only details).
const hv = (it, n, salt = '') => hashStr((it?.id || '') + salt) % n;
// A thick ink stroke with a coloured core: shafts, bars, cords.
function rod(c, pts, col, w = 1.8) { L(c, pts, INK, w + 1.3); L(c, pts, col, w); }
function dot(c, x, y, r, col) { E(c, x, y, r, r); c.fillStyle = col; c.fill(); }
function hammered(c,col,x,w) {
  return ramp(c,x,0,x+w,0,shade(col,-.4),col,shade(col,.48),col,shade(col,-.31),shade(col,.13));
}
function ring(c, x, y, r, col, w = 0.8) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.strokeStyle = col; c.lineWidth = w; c.stroke(); }
// Weapons are composed in a local frame: y runs along the weapon (negative = tip), x across it.
function diag(c, f) { c.save(); c.translate(16, 16); c.rotate(Math.PI / 4); try { f(); } finally { c.restore(); } }

// =====================================================================================
// Hilted weapons: swords, sabres, daggers, falxes.
// =====================================================================================
// t: blade profile, len/w: blade length/width, cv: curve, f: fuller, g/gw: guard and width,
// gr: grip length, gc: grip colour, p: pommel, gold: gilt fittings, pat: blade pattern, lugs: parrying hooks.
const HILT = {
  short_sword: { t: 'broad', len: 17, w: 4.4, g: 'bar', gw: 7, gr: 5, p: 'round', gc: LEATHER },
  arming_sword: { t: 'point', len: 23, w: 3.4, f: 1, g: 'bar', gw: 10, gr: 5.5, p: 'wheel' },
  jarl_sword: { t: 'spatha', len: 22, w: 4.2, f: 1, g: 'lobed', gw: 7, gr: 5, p: 'tea', pat: 'weld' },
  seawolf_sword: { t: 'spatha', len: 23, w: 4.4, f: 1, g: 'lobed', gw: 7.5, gr: 5, p: 'tea', gold: 1, pat: 'weld' },
  squire_sword: { t: 'point', len: 22, w: 3.2, f: 1, g: 'bar', gw: 9, gr: 5, p: 'disc' },
  knight_sword: { t: 'point', len: 24, w: 3.4, f: 1, g: 'down', gw: 11, gr: 5.5, p: 'wheel', pat: 'cross' },
  count_sword: { t: 'point', len: 25, w: 3.3, f: 1, g: 'down', gw: 13, gr: 6, p: 'scent', gold: 1 },
  legion_sword: { t: 'leaf', len: 17, w: 4.8, g: 'disc', gw: 6, gr: 5, p: 'knob', gc: '#c9b48a' },
  cavalry_spatha: { t: 'spatha', len: 25, w: 3.2, f: 1, g: 'disc', gw: 5.5, gr: 5, p: 'knob', gc: '#8a6a4a' },
  archon_sword: { t: 'spatha', len: 25, w: 3.4, f: 1, g: 'disc', gw: 6.5, gr: 5, p: 'eagle', gold: 1 },
  knez_sword: { t: 'point', len: 23, w: 4, f: 1, g: 'down', gw: 9, gr: 5, p: 'fivelobe' },
  clan_sword: { t: 'point', len: 22, w: 3.6, f: 1, g: 'quatre', gw: 11, gr: 5, p: 'wheel' },
  chief_sword: { t: 'point', len: 23, w: 3.8, f: 1, g: 'quatre', gw: 12, gr: 5.5, p: 'ring', gold: 1 },
  west_estoc_short: { t: 'needle', len: 22, w: 3, ridge: 1, g: 'ring', gw: 9, gr: 5, p: 'scent' },
  highland_basket_sword: { t: 'broad', len: 22, w: 3.8, f: 1, g: 'basket', gw: 9, gr: 5, p: 'round' },
  longsword: { t: 'point', len: 24, w: 3.3, f: 1, g: 'bar', gw: 12, gr: 8, p: 'pear' },
  great_sword: { t: 'point', len: 23, w: 3.9, f: 1, g: 'bar', gw: 14, gr: 8, p: 'scent', lugs: 1 },
  west_zweihander: { t: 'wave', len: 23, w: 3.9, g: 'sbend', gw: 15, gr: 8, p: 'pear', lugs: 1, gold: 1 },
  highland_claymore: { t: 'point', len: 23, w: 3.8, f: 1, g: 'quatre', gw: 15, gr: 8, p: 'wheel' },
  steppe_saber: { t: 'saber', len: 23, w: 3.2, cv: 0.12, g: 'bar', gw: 6, gr: 5, p: 'cap' },
  curved_saber: { t: 'saber', len: 23, w: 3.4, cv: 0.22, g: 'ball', gw: 7, gr: 5, p: 'cap', pat: 'teeth' },
  khan_saber: { t: 'yelman', len: 23, w: 3.4, cv: 0.18, g: 'ball', gw: 8, gr: 5, p: 'hook', gold: 1 },
  desert_pala: { t: 'yelman', len: 21, w: 4, cv: 0.14, g: 'bar', gw: 7, gr: 5, p: 'hook' },
  crescent_sword: { t: 'saber', len: 24, w: 2.8, cv: 0.34, g: 'ball', gw: 7, gr: 5, p: 'hook' },
  emir_sword: { t: 'saber', len: 24, w: 3, cv: 0.3, g: 'crescent', gw: 8, gr: 5, p: 'lion', gold: 1 },
  falchion: { t: 'clip', len: 20, w: 3.6, g: 'bar', gw: 8, gr: 5, p: 'disc' },
  forest_boyar_saber: { t: 'saber', len: 23, w: 3.2, cv: 0.16, g: 'knuckle', gw: 7, gr: 5, p: 'cap', gold: 1 },
  steppe_bey_saber: { t: 'yelman', len: 23, w: 3.2, cv: 0.2, g: 'sbend', gw: 7, gr: 5, p: 'cap', pat: 'etch' },
  twin_pala: { t: 'yelman', len: 22, w: 4.4, cv: 0.16, g: 'ball', gw: 8, gr: 8, p: 'hook' },
  steppe_great_saber: { t: 'saber', len: 24, w: 3.8, cv: 0.2, g: 'bar', gw: 8, gr: 8, p: 'cap', pat: 'black' },
  knife: { t: 'knife', len: 11, w: 3.4, g: 'none', gw: 3.8, gr: 6.5, gc: WOOD_L, p: 'none', rivets: 1 },
  clan_dirk: { t: 'dirk', len: 15, w: 3, g: 'ballock', gw: 5, gr: 6, gc: '#3a2a1e', p: 'cap' },
  pilgrim_staff_knife: { t: 'point', len: 12, w: 2.6, g: 'bar', gw: 6, gr: 5, p: 'round', gc: '#9a8a6a' },
  north_seax: { t: 'seax', len: 15, w: 3.8, g: 'none', gw: 4.4, gr: 6.5, gc: '#4a3a28', p: 'none', pat: 'weld' },
  desert_khanjar: { t: 'khanjar', len: 12, w: 4, cv: 0.4, g: 'crescent', gw: 7, gr: 5, p: 'tbar', gold: 1 },
  empire_parazonium: { t: 'leaf', len: 13, w: 4.4, g: 'disc', gw: 6, gr: 5, p: 'eagle', gold: 1 },
  cleaver: { t: 'square', len: 11, w: 7.5, g: 'none', gw: 3, gr: 7, gc: WOOD_L, p: 'none', rivets: 1 },
  falx: { t: 'sickle', len: 19, w: 3.4, cv: -0.3, g: 'none', gw: 4.4, gr: 9, p: 'round', gc: LEATHER },
  heavy_falx: { t: 'sickle', len: 21, w: 4.6, cv: -0.26, g: 'disc', gw: 5.5, gr: 9, p: 'knob' },
  empire_rhomphaia: { t: 'single', len: 21, w: 3.2, cv: -0.1, g: 'bar', gw: 6, gr: 11, p: 'cap' },
};
// Blade half-widths (left = back, right = edge) and centre offset along the blade, t in 0..1.
function bladeAt(b, t) {
  const h = b.w / 2;
  let l = h, r = h, cx = (b.cv || 0) * b.len * t * t;
  const taper = (s, e) => t < s ? 1 : Math.max(0, (1 - t) / (1 - s)) ** e;
  switch (b.t) {
    case 'broad': l = r = h * (1 - 0.15 * t) * taper(0.86, 0.8); break;
    case 'spatha': l = r = h * (1 - 0.1 * t) * taper(0.86, 0.45); break;
    case 'leaf': { const k = t < 0.72 ? 1 - 0.16 * Math.sin(Math.PI * t / 0.72) : 1; l = r = h * k * taper(0.72, 1.1); break; }
    case 'needle': l = r = h * (1 - 0.92 * t); break;
    case 'clip': l = h * taper(0.92, 1); r = t < 0.74 ? h * (1 + 0.75 * t) : h * 1.55 * (1 - t) / .26; break;
    case 'yelman': l = h * (1 - 0.15 * t) * taper(0.9, 1); r = h * (1 - 0.15 * t) * (t > 0.6 && t < 0.86 ? 1 + 0.7 * Math.sin(Math.PI * (t - 0.6) / 0.26) : 1) * taper(0.86, 1); break;
    case 'saber': l = h * (1 - 0.3 * t) * taper(0.9, 1.2); r = h * (1 - 0.2 * t) * taper(0.86, 0.9); break;
    case 'single': l = h * taper(0.9, 1); r = h * (1 - 0.1 * t) * taper(0.84, 0.8); break;
    case 'seax': l = h * taper(.66,1); r = h * taper(.95,1); break;
    case 'dirk': l = h * (1 - 0.2 * t) * taper(0.82, 1); r = h * (1 - 0.75 * t); break;
    case 'knife': l = h * taper(0.9, 1); r = h * (1 + 0.35 * Math.sin(Math.PI * t * 0.8)) * taper(0.78, 0.7); break;
    case 'khanjar': l = r = h * (1 - 0.88 * t); break;
    case 'sickle': l = h * (1 - 0.2 * t) * taper(0.9, 1); r = h * (1 - 0.25 * t) * taper(0.85, 1); break;
    case 'square': l = h; r = t > 0.9 ? h - 1.2 * h * (t - 0.9) / 0.1 : h; break;
    case 'wave': { const k = 1 - 0.1 * t + 0.13 * Math.sin(t * 34); l = r = h * k * taper(0.86, 1); break; }
    default: l = r = h * (1 - 0.3 * t) * taper(0.82, 1);
  }
  return [cx, Math.max(0, l), r];
}
function hilted(c, it, s, ox = 0) {
  const m = s.metal || metalOf(it), fit = s.gold ? GOLD : shade(m, -0.12), gc = s.gc || accentOf(it);
  const pr = s.p === 'none' ? 0 : s.p === 'tea' || s.p === 'wheel' || s.p === 'eagle' || s.p === 'knob' ? 2.4 : 1.9;
  const total = s.len + 1.6 + s.gr + pr * 2;
  const g = -total / 2 + s.len + ox, e = g + 1.6 + s.gr;
  diag(c, () => {
    // Share the bend between hilt and point to keep curved tips in frame.
    c.translate(-(s.cv || 0) * s.len * .43,0);
    // grip
    const gw2 = s.gr > 7 ? 1.3 : 1.2;
    R(c, -gw2, g + 1, gw2 * 2, s.gr + 0.6); P(c, gc, INK, 1);
    noShadow(c, () => { if (s.rivets) for (const y of [g + 2.6, g + s.gr - 0.6]) dot(c, 0, y, 0.5, '#d8c8a0');
      else for (let y = g + 2; y < e; y += 1.4) L(c, [[-gw2, y], [gw2, y + 0.9]], s.gold ? 'rgba(220,180,80,.75)' : shade(gc, -0.35), 0.5); });
    // blade
    const N = 30, left = [], right = [];
    for (let i = 0; i <= N; i++) { const t = i / N, [cx, l, r] = bladeAt(s, t), y = g - t * s.len; left.push([cx - l, y]); right.push([cx + r, y]); }
    const bladeCol = s.pat === 'black' ? '#5c6268' : m;
    Pl(c, [...left, ...right.reverse()]); P(c, ramp(c,0,g,0,g-s.len,shade(bladeCol,-.35),bladeCol,shade(bladeCol,.42),bladeCol,shade(bladeCol,-.17)), INK, 1);
    right.reverse();
    noShadow(c, () => {
      c.save(); Pl(c, [...left, ...[...right].reverse()]); c.clip();
      const ridge = left.map(([x,y],i)=>[(x+right[i][0])*.5,y]);
      Pl(c,[...left,...ridge.reverse()]); P(c,'#14162f43',null);
      // edge bevel + highlight
      L(c, right.map(([x, y]) => [x - 0.55, y]), shade(bladeCol, 0.35), 0.6);
      if (s.f) L(c, [0.06, 0.2, 0.4, 0.6, 0.72].map(t => { const [cx] = bladeAt(s, t); return [cx, g - t * s.len]; }), shade(bladeCol, -0.35), Math.min(1.1, s.w * 0.28));
      if (s.ridge) L(c, [[0, g], [0, g - s.len]], shade(bladeCol, 0.45), 0.5);
      if (s.pat === 'weld') for (let k = 0; k < 9; k++) { const t = 0.08 + k * 0.07, [cx] = bladeAt(s, t), y = g - t * s.len; L(c, [[cx - 0.5, y], [cx, y - 0.8], [cx + 0.5, y]], k % 2 ? 'rgba(40,40,50,.5)' : 'rgba(255,255,255,.55)', 0.45); }
      if (s.pat === 'cross') { const y = g - s.len * 0.14; L(c, [[0, y - 1.2], [0, y + 1.2]], GOLD, 0.6); L(c, [[-0.9, y], [0.9, y]], GOLD, 0.6); }
      if (s.pat === 'etch') for (const t of [0.12, 0.2, 0.28]) { const [cx] = bladeAt(s, t); dot(c, cx, g - t * s.len, 0.35, GOLD); }
      if (s.pat === 'teeth') for (const t of [0.5, 0.58, 0.66]) { const [cx, , r] = bladeAt(s, t); L(c, [[cx + r - 0.2, g - t * s.len], [cx + r - 1, g - t * s.len - 0.6]], INK, 0.4); }
      c.restore();
    });
    if (s.lugs) { const y = g - 3.2; for (const d of [-1, 1]) { Pl(c, [[d * s.w / 2, y + 0.6], [d * (s.w / 2 + 1.8), y - 0.2], [d * s.w / 2, y - 1]]); P(c, m, INK, 0.7); } }
    // guard
    const gw = s.gw / 2;
    switch (s.g) {
      case 'none': R(c, -s.w / 2 - 0.3, g - 0.2, s.w + 0.6, 1.4); P(c, s.rivets ? '#c9b48a' : fit, INK, 0.8); break;
      case 'lobed': R(c, -gw, g - 0.4, gw * 2, 1.9); P(c, fit, INK, 1); for (const d of [-1, 1]) { E(c, d * gw, g + 0.55, 1.1, 1.2); P(c, fit, INK, 0.8); } break;
      case 'disc': E(c, 0, g + 0.4, gw, 1.5); P(c, s.gold ? GOLD : shade(gc, 0.1), INK, 1); break;
      case 'down': c.beginPath(); c.moveTo(-gw, g - 2.2); c.quadraticCurveTo(-gw * 0.4, g + 0.6, 0, g + 0.4); c.quadraticCurveTo(gw * 0.4, g + 0.6, gw, g - 2.2); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = fit; c.lineWidth = 1.4; c.stroke(); break;
      case 'quatre': c.beginPath(); c.moveTo(-gw, g + 1.4); c.lineTo(0, g - 0.8); c.lineTo(gw, g + 1.4); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke(); c.strokeStyle = fit; c.lineWidth = 1.2; c.stroke();
        for (const d of [-1, 1]) for (let k = 0; k < 4; k++) { E(c, d * gw + Math.cos(k * 1.57) * 0.8, g + 1.4 + Math.sin(k * 1.57) * 0.8, 0.6, 0.6); P(c, fit, INK, 0.5); } break;
      case 'ball': R(c, -gw, g - 0.3, gw * 2, 1.5); P(c, fit, INK, 0.9); for (const d of [-1, 1]) { E(c, d * gw, g + 0.45, 1.1, 1.1); P(c, fit, INK, 0.8); } break;
      case 'crescent': c.beginPath(); c.moveTo(-gw, g - 1.8); c.quadraticCurveTo(0, g + 2.6, gw, g - 1.8); c.quadraticCurveTo(0, g + 0.6, -gw, g - 1.8); c.closePath(); P(c, fit, INK, 0.9); break;
      case 'ring': R(c, -gw, g - 0.2, gw * 2, 1.3); P(c, fit, INK, 0.9); c.beginPath(); c.arc(0, g - 1.4, 1.7, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); c.strokeStyle = fit; c.lineWidth = 0.8; c.stroke(); break;
      case 'sbend': c.beginPath(); c.moveTo(-gw, g + 2); c.bezierCurveTo(-gw * 0.6, g - 1.5, gw * 0.6, g + 2, gw, g - 2); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke(); c.strokeStyle = fit; c.lineWidth = 1.2; c.stroke(); break;
      case 'basket': R(c, -gw * 0.8, g - 0.2, gw * 1.6, 1.3); P(c, fit, INK, 0.8);
        for (const [x0, x1] of [[-gw * 0.8, -1.4], [-gw * 0.45, -0.6], [gw * 0.45, 0.6], [gw * 0.8, 1.4]]) { c.beginPath(); c.moveTo(x0, g + 0.6); c.quadraticCurveTo(x0 * 1.25, g + s.gr * 0.55, x1, e + 0.2); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke(); c.strokeStyle = fit; c.lineWidth = 0.7; c.stroke(); }
        noShadow(c, () => { E(c, 0, g + s.gr * 0.4, gw * 0.75, 0.6); c.strokeStyle = fit; c.lineWidth = 0.6; c.stroke(); }); break;
      case 'knuckle': R(c, -gw, g - 0.3, gw * 2, 1.4); P(c, fit, INK, 0.9); c.beginPath(); c.moveTo(gw, g + 0.4); c.quadraticCurveTo(gw + 1.2, (g + e) / 2, 1, e); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.strokeStyle = fit; c.lineWidth = 0.9; c.stroke(); break;
      case 'ballock': for (const d of [-1, 1]) { E(c, d * 1.5, g + 1.2, 1.6, 1.4); P(c, gc, INK, 0.9); } R(c, -s.w / 2 - 0.2, g - 0.4, s.w + 0.4, 1.1); P(c, fit, INK, 0.7); break;
      default: R(c, -gw, g - 0.3, gw * 2, 1.6); P(c, fit, INK, 1); noShadow(c, () => L(c, [[-gw + 0.6, g + 0.1], [gw - 0.6, g + 0.1]], shade(fit, 0.35), 0.4));
    }
    // pommel
    const py = e + pr - 0.2;
    switch (s.p) {
      case 'none': break;
      case 'wheel': E(c, 0, py, 2.4, 2.4); P(c, fit, INK, 1); noShadow(c, () => ring(c, 0, py, 1.1, shade(fit, -0.35), 0.6)); break;
      case 'disc': E(c, 0, py, 2.6, 1.3); P(c, fit, INK, 0.9); break;
      case 'tea': c.beginPath(); c.moveTo(-2.6, e); c.bezierCurveTo(-2.6, e + 3.6, 2.6, e + 3.6, 2.6, e); c.closePath(); P(c, fit, INK, 1); noShadow(c, () => { for (const x of [-0.9, 0.9]) L(c, [[x, e + 0.3], [x * 1.2, e + 2.3]], shade(fit, -0.4), 0.5); }); break;
      case 'fivelobe': for (let k = 0; k < 5; k++) { const a = Math.PI * (0.1 + k * 0.2); E(c, -Math.cos(a) * 2, e + Math.sin(a) * 2, 0.95, 0.95); P(c, fit, INK, 0.6); } break;
      case 'pear': E(c, 0, py + 0.3, 1.5, 2.3); P(c, fit, INK, 1); break;
      case 'scent': Pl(c, [[0, e - 0.2], [1.6, e + 1.4], [0.9, e + 3.6], [0, e + 4.2], [-0.9, e + 3.6], [-1.6, e + 1.4]]); P(c, fit, INK, 0.9); break;
      case 'ring': c.beginPath(); c.arc(0, py, 1.6, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 1.9; c.stroke(); c.strokeStyle = fit; c.lineWidth = 0.9; c.stroke(); break;
      case 'cap': c.beginPath(); c.moveTo(-1.5, e - 0.2); c.quadraticCurveTo(0, e + 3, 1.5, e - 0.2); c.closePath(); P(c, fit, INK, 0.9); break;
      case 'hook': c.beginPath(); c.moveTo(-1.2, e - 0.4); c.quadraticCurveTo(-1.6, e + 2.6, -3.4, e + 2.8); c.lineTo(-3, e + 1.4); c.quadraticCurveTo(-0.4, e + 1, 1.2, e - 0.4); c.closePath(); P(c, fit, INK, 0.9); break;
      case 'lion': c.beginPath(); c.moveTo(-1.2, e - 0.4); c.quadraticCurveTo(-1.8, e + 2.4, -3.6, e + 2.4); c.lineTo(-3.4, e + 0.8); c.quadraticCurveTo(-0.4, e + 0.8, 1.2, e - 0.4); c.closePath(); P(c, fit, INK, 0.9); noShadow(c, () => dot(c, -2.4, e + 1.3, 0.35, INK)); break;
      case 'eagle': E(c, 0, py, 2, 1.8); P(c, fit, INK, 0.9); Pl(c, [[1.6, py - 0.6], [3.2, py + 0.4], [1.4, py + 0.6]]); P(c, fit, INK, 0.7); noShadow(c, () => dot(c, 0.6, py - 0.4, 0.35, INK)); break;
      case 'knob': E(c, 0, py, 2.3, 1.9); P(c, s.gold ? GOLD : shade(gc, 0.1), INK, 1); E(c, 0, py + 2, 0.8, 0.7); P(c, fit, INK, 0.6); break;
      case 'tbar': R(c, -2.6, e - 0.1, 5.2, 1.5); P(c, fit, INK, 0.8); noShadow(c, () => dot(c, 0, e + 0.6, 0.5, '#2e8a7a')); break;
      default: E(c, 0, py, 1.8, 1.8); P(c, fit, INK, 1);
    }
    if (s.gold) noShadow(c, () => dot(c, 0, g + 0.3, 0.45, '#a33a3a'));
  });
}

// =====================================================================================
// Hafted weapons: axes, maces, hammers and polearms. In the local frame the haft runs along y
// (top at y = 0 after translate), the business end reaches toward −y, blades hang toward +x.
// =====================================================================================
// h: head form, k: head scale, len: haft length [butt, top] in the local frame, hc: haft colour,
// extras: poll, spike, langet, wrap, gold, holes, pen (pennon), tassel, vamp (vamplate), butt.
const HAFT = {
  hatchet: { h: 'wedge', k: 0.95, len: [14, -13] },
  north_hand_axe: { h: 'bearded', k: 0.85, len: [14, -13], wrap: 1 },
  bearded_axe: { h: 'bearded', k: 1.1, len: [15, -14] },
  forest_axe: { h: 'wedge', k: 1.1, len: [15, -14], poll: 1, hc: WOOD_L },
  forest_bearded_hatchet: { h: 'bearded', k: 0.95, len: [14, -13], spike: 1, wrap: 1 },
  highland_broad_axe: { h: 'broad', k: 1.15, len: [15, -14] },
  wood_axe: { h: 'wedge', k: 1.15, len: [20, -16], poll: 1, hc: WOOD_L },
  great_axe: { h: 'crescent', k: 1.2, len: [20, -16], wrap: 1 },
  hassa_axe: { h: 'crescent', k: 1.35, len: [20, -16], gold: 1, langet: 1 },
  forest_war_axe: { h: 'bearded', k: 1.3, len: [20, -16], spike: 1 },
  steppe_poleaxe: { h: 'moon', k: 1.3, len: [20, -16], holes: 1 },
  bastard_axe: { h: 'double', k: 1.1, len: [20, -16] },
  north_dane_axe: { h: 'dane', k: 1.35, len: [20, -16], hc: '#8a6a44' },
  forest_berdysh: { h: 'berdysh', k: 1, len: [20, -12] },
  steppe_axe_tabar: { h: 'tabar', k: 1.15, len: [20, -16], spike: 1, langet: 1 },
  club: { h: 'club', len: [15, -6] },
  iron_mace: { h: 'ball', len: [15, -13] },
  steppe_gurz: { h: 'ribbed', len: [15, -13], hc: '#5a3a2a', wrap: 1 },
  flanged_mace: { h: 'flanged', len: [15, -13] },
  desert_mace: { h: 'pear', len: [15, -13], hc: '#6a4a2a' },
  ceremony_mace: { h: 'winged', len: [15, -13], gold: 1 },
  wolfhead_mace: { h: 'wolf', len: [15, -12] },
  morning_star: { h: 'star', len: [15, -13] },
  steppe_kistin: { h: 'kistin', len: [16, 2] },
  flail: { h: 'flail', len: [20, -3], hc: WOOD_L },
  war_hammer: { h: 'hammer', len: [20, -15], langet: 1 },
  empire_maul: { h: 'maul', len: [20, -14] },
  desert_great_mace: { h: 'pear', k: 1.35, len: [20, -14], gold: 1 },
  north_raven_hammer: { h: 'raven', len: [20, -15], wrap: 1 },
  scythe_blade: { h: 'scythe', len: [21, -4], hc: WOOD_L },
  pitchfork: { h: 'fork', len: [21, -6], hc: WOOD_L },
  spear: { h: 'leaf', len: [22, -9] },
  north_spear: { h: 'split', len: [22, -9] },
  west_spear: { h: 'winged', len: [22, -9] },
  legion_spear: { h: 'legion', len: [22, -8], butt: 1 },
  boar_spear: { h: 'boar', len: [22, -8] },
  bear_spear: { h: 'bear', len: [22, -8], tassel: '#7a2a1f' },
  highland_spear: { h: 'lozenge', len: [22, -9], tassel: '#4a3a2a' },
  partisan: { h: 'partisan', len: [22, -7] },
  steppe_ayber: { h: 'ayber', len: [22, -7], tassel: '#c9c1ad' },
  north_hewing_spear: { h: 'hewing', len: [22, -6] },
  forest_rogatina: { h: 'rogatina', len: [22, -7], tassel: '#a33a2a', gold: 1 },
  pike: { h: 'needle', len: [23, -13] },
  phalanx_spear: { h: 'leafsm', len: [21, -11], butt: 1 },
  steppe_kargi: { h: 'cone', len: [22, -10], pen: 'tri' },
  steppe_lance: { h: 'cone', len: [22, -10], pen: 'tug' },
  knight_lance: { h: 'cone', len: [22, -10], vamp: 1, pen: 'swallow' },
  heavy_lance: { h: 'cone', len: [22, -10], vamp: 1, pen: 'stripes' },
  bedouin_spear: { h: 'needle', len: [22, -12], tassel: '#2a2420' },
  emir_lance: { h: 'cone', len: [22, -10], pen: 'crescent', gold: 1 },
  cataphract_lance: { h: 'leafsm', len: [22, -11], pen: 'tails' },
  druzhina_lance: { h: 'cone', len: [22, -10], pen: 'fork' },
  empire_contus: { h: 'leafsm', len: [23, -12], pen: 'draco' },
  halberd: { h: 'halberd', len: [22, -7] },
  glaive: { h: 'glaive', len: [22, -6] },
  bill: { h: 'bill', len: [22, -7], hc: WOOD_L },
  desert_naginata: { h: 'naginata', len: [22, -6], wrap: 1 },
  highland_lochaber: { h: 'lochaber', len: [22, -6] },
};
function haftBody(c, s, it, yb, yt, hc) {
  const w = yb - yt > 30 ? 0.95 : 1.15;
  R(c, -w, yt, w * 2, yb - yt); P(c, ramp(c,-w,0,w,0,shade(hc,-.28),shade(hc,.21),hc,shade(hc,-.36)), INK, 1);
  noShadow(c, () => { L(c, [[-w * 0.35, yt + 1], [-w * 0.35, yb - 1]], shade(hc, 0.25), 0.4);
    if (s.wrap) for (let y = yb - 6; y < yb - 0.5; y += 1.1) L(c, [[-w, y], [w, y + 0.7]], s.gold ? GOLD : LEATHER_D, 0.6);
    else if (s.gold) for (const y of [yb - 4, yb - 2.5]) L(c, [[-w, y], [w, y]], GOLD, 0.6); });
  if(!s.wrap&&!s.gold) for(let i=1;i<5;i++) {
    L(c,[[-w,yb-i],[w,yb-i+.52]],i===1?BRASS:LEATHER_D,.52);
  }
  if (s.butt) { Pl(c, [[-w, yb], [w, yb], [0, yb + 2.4]]); P(c, BRONZE, INK, 0.7); }
}
function axeHead(c, s, m, k) {
  R(c,-1.2,-1.9,2.6,4.1); P(c,hammered(c,m,-1.2,2.6),INK,.55);
  dot(c,0,.2,.41,BRASS);
  const iron=ramp(c,1,1,6*k,-.8*k,shade(m,-.44),shade(m,-.08),shade(m,.39),m,shade(m,-.15));
  const e = s.gold ? GOLD : null;
  switch (s.h) {
    case 'wedge': Pl(c, [[0.8, -1.6], [5.4 * k, -3.2 * k], [6 * k, 3.6 * k], [0.8, 1.9]]); break;
    case 'bearded': c.beginPath(); c.moveTo(0.8, -1.8); c.lineTo(5.2 * k, -3 * k); c.quadraticCurveTo(6.8 * k, 1, 6 * k, 6 * k); c.quadraticCurveTo(3.6 * k, 4.6 * k, 2.6 * k, 2.4); c.lineTo(0.8, 1.8); c.closePath(); break;
    case 'broad': c.beginPath(); c.moveTo(0.8, -2.2); c.lineTo(6 * k, -5 * k); c.quadraticCurveTo(7.4 * k, 0, 6.4 * k, 5 * k); c.lineTo(0.8, 2.2); c.closePath(); break;
    case 'crescent': c.beginPath(); c.moveTo(0.8, -1.6); c.quadraticCurveTo(3.4 * k, -2.4 * k, 5.2 * k, -5.4 * k); c.quadraticCurveTo(8.6 * k, 0, 5.2 * k, 5.4 * k); c.quadraticCurveTo(3.4 * k, 2.4 * k, 0.8, 1.6); c.closePath(); break;
    case 'dane': c.beginPath(); c.moveTo(0.8, -1.2); c.quadraticCurveTo(4 * k, -1.6, 5.6 * k, -6 * k); c.quadraticCurveTo(7.6 * k, 0, 5.8 * k, 6.4 * k); c.quadraticCurveTo(4 * k, 1.6, 0.8, 1.2); c.closePath(); break;
    case 'double': for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 0.8, -1.6); c.quadraticCurveTo(d * 3 * k, -2 * k, d * 5 * k, -4.6 * k); c.quadraticCurveTo(d * 7.6 * k, 0, d * 5 * k, 4.6 * k); c.quadraticCurveTo(d * 3 * k, 2 * k, d * 0.8, 1.6); c.closePath(); P(c, iron, INK, .8); } return;
    case 'moon': c.beginPath(); c.moveTo(0.8, -2); c.quadraticCurveTo(4 * k, -3 * k, 5 * k, -7 * k); c.quadraticCurveTo(10 * k, 0, 5 * k, 7 * k); c.quadraticCurveTo(4 * k, 3 * k, 0.8, 2); c.closePath(); break;
    case 'tabar': c.beginPath(); c.moveTo(0.8, -1.2); c.lineTo(4.4 * k, -2 * k); c.quadraticCurveTo(5.6 * k, -4.8 * k, 6.4 * k, -5 * k); c.quadraticCurveTo(7.6 * k, 0, 6.4 * k, 5 * k); c.quadraticCurveTo(5.6 * k, 4.8 * k, 4.4 * k, 2 * k); c.lineTo(0.8, 1.2); c.closePath(); break;
    case 'berdysh': c.beginPath(); c.moveTo(0.8, 6); c.lineTo(3.4, 6.4); c.quadraticCurveTo(6.6, 0, 4.8, -8); c.quadraticCurveTo(3.8, -11, 0.6, -12.5); c.lineTo(0.8, -3); c.closePath(); break;
  }
  P(c, iron, INK, .8);
  noShadow(c, () => {
    if (s.h === 'berdysh') { L(c, [[3.6, 5.6], [5.6, -2], [3.8, -9]], shade(m, 0.4), 0.6); return; }
    L(c, [[5.2 * k, -2.6 * k], [5.9 * k, 0], [5.5 * k, 3 * k]], shade(m, 0.4), 0.6);
    if (e) for (const y of [-1, 0.6]) dot(c, 2.4, y, 0.45, e);
    if (s.holes) for (const y of [-1.8, 1.8]) dot(c, 3.6 * k, y * k, 0.75, '#2a2420');
  });
  if (s.poll) { R(c, -2.4, -1.4, 1.6, 2.8); P(c, shade(m, -0.15), INK, 0.8); }
  if (s.h === 'tabar' || s.spike) { Pl(c, [[-0.8, -1], [-4, 0.2], [-0.8, 1]]); P(c, shade(m, -0.1), INK, 0.8); }
  if (s.langet) { R(c, -1.4, 1.6, 0.6, 5); P(c, m, INK, 0.5); R(c, 0.8, 1.6, 0.6, 5); P(c, m, INK, 0.5); }
}
function maceHead(c, s, m, it) {
  const fit = s.gold ? GOLD : m;
  switch (s.h) {
    case 'club': c.beginPath(); c.moveTo(-1.1, 8); c.lineTo(-2.8, -3); c.quadraticCurveTo(0, -6, 2.8, -3); c.lineTo(1.1, 8); c.closePath(); P(c, '#6a4a2a', INK, 1);
      noShadow(c, () => { for (const [x, y] of [[-1.6, 0], [1.2, -2], [0.6, 2.4], [-1, 4.8], [1.4, 5.4]]) { E(c, x, y, 0.7, 0.55); c.fillStyle = '#4a321e'; c.fill(); } L(c, [[-1.4, -2.6], [-0.6, 6]], 'rgba(255,220,170,.2)', 0.6); }); break;
    case 'ball': R(c, -1.4, -0.4, 2.8, 1.6); P(c, shade(m, -0.2), INK, 0.8); E(c, 0, -3.4, 3.2, 3.2); P(c, m, INK, 1); noShadow(c, () => { for (const a of [-0.6, 0, 0.6]) L(c, [[Math.sin(a) * 3, -6.4], [Math.sin(a) * 3.2, -0.4]], shade(m, -0.3), 0.5); dot(c, -1.2, -4.6, 0.6, 'rgba(255,255,255,.5)'); }); break;
    case 'ribbed': E(c, 0, -3.6, 2.8, 3.8); P(c, m, INK, 1); noShadow(c, () => { for (const x of [-1.8, -0.6, 0.6, 1.8]) L(c, [[x * 0.9, -7], [x, -3.6], [x * 0.9, -0.2]], shade(m, -0.35), 0.6); }); E(c, 0, -7.6, 0.9, 0.9); P(c, m, INK, 0.7); R(c, -1.5, -0.2, 3, 1.2); P(c, BRASS, INK, 0.7); break;
    case 'flanged': for (const [x, w] of [[-2.6, 1.6], [2.6, 1.6], [0, 2]]) { Pl(c, [[x * 0.4, 0], [x - w / 2, -2], [x * 1.2, -6.2], [x * 0.4, -8], [x + w / 2, -2]]); P(c, x ? shade(m, -0.1) : m, INK, 0.9); } noShadow(c, () => L(c, [[0, -7], [0, -1]], shade(m, 0.35), 0.5)); break;
    case 'pear': { const k = s.k || 1; c.beginPath(); c.moveTo(-1.2, 0); c.bezierCurveTo(-4.6 * k, -1.5 * k, -3 * k, -6.5 * k, 0, -6.8 * k); c.bezierCurveTo(3 * k, -6.5 * k, 4.6 * k, -1.5 * k, 1.2, 0); c.closePath(); P(c, fit, INK, 1);
      noShadow(c, () => { for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.15 - i * Math.PI * 0.12; dot(c, Math.cos(a + Math.PI / 2) * 2.4 * k, -3 * k + Math.sin(a) * 1.4 * k, 0.55 * k, s.gold ? '#8a6a20' : shade(m, -0.35)); } dot(c, -1.2 * k, -4.6 * k, 0.6, 'rgba(255,255,255,.45)'); });
      Pl(c, [[-0.7, -6.6 * k], [0, -8.6 * k], [0.7, -6.6 * k]]); P(c, fit, INK, 0.7); break; }
    case 'winged': for (const [x, sz] of [[-3, 0.8], [3, 0.8], [-1.5, 1], [1.5, 1], [0, 1.15]]) { c.beginPath(); c.moveTo(x * 0.3, 0); c.quadraticCurveTo(x * 1.3, -2 * sz, x * 1.1, -5.6 * sz); c.quadraticCurveTo(x * 0.6 + (x < 0 ? -1 : 1) * 0.6, -6.4 * sz, x * 0.3, -6.4 * sz); c.closePath(); P(c, x ? shade(fit, -0.08) : fit, INK, 0.8); }
      E(c, 0, -7.6, 1.2, 1.4); P(c, fit, INK, 0.8); Pl(c, [[-0.5, -8.8], [0, -10.2], [0.5, -8.8]]); P(c, fit, INK, 0.6); break;
    case 'wolf': c.beginPath(); c.moveTo(-1.6, 0); c.lineTo(-2.6, -4); c.lineTo(-2, -7.6); c.lineTo(-0.8, -5.8); c.lineTo(0.6, -6.6); c.lineTo(1.2, -4.6); c.lineTo(4.6, -3); c.lineTo(4.4, -1.6); c.lineTo(1.8, -1.2); c.lineTo(1.6, 0); c.closePath(); P(c, m, INK, 1);
      noShadow(c, () => { dot(c, 0.6, -3.6, 0.45, INK); L(c, [[1.6, -2.2], [4, -2.2]], shade(m, -0.4), 0.5); L(c, [[-2, -1.4], [-1.2, -3.4]], shade(m, -0.4), 0.5); }); break;
    case 'star': for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; Pl(c, [[Math.cos(a - 0.22) * 2.4, -4 + Math.sin(a - 0.22) * 2.4], [Math.cos(a) * 5.4, -4 + Math.sin(a) * 5.4], [Math.cos(a + 0.22) * 2.4, -4 + Math.sin(a + 0.22) * 2.4]]); P(c, shade(m, -0.1), INK, 0.6); } E(c, 0, -4, 3, 3); P(c, m, INK, 1); R(c, -1.3, -1.2, 2.6, 1.6); P(c, IRON, INK, 0.6); break;
    case 'kistin': c.beginPath(); c.arc(0, -1.6, 1.6, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke(); c.strokeStyle = IRON; c.lineWidth = 0.6; c.stroke();
      for (let i = 0; i < 6; i++) { const x = 1.4 + i * 0.9, y = -3 - i * 1.5; E(c, x, y, 0.55, 0.8, -0.5); c.strokeStyle = INK; c.lineWidth = 1; c.stroke(); c.strokeStyle = IRON; c.lineWidth = 0.4; c.stroke(); }
      E(c, 7.6, -13, 2.6, 2.6); P(c, m, INK, 1); noShadow(c, () => { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; dot(c, 7.6 + Math.cos(a) * 1.6, -13 + Math.sin(a) * 1.6, 0.45, shade(m, -0.35)); } }); break;
    case 'flail': R(c, -1.3, -1.6, 2.6, 2.2); P(c, IRON, INK, 0.7); // iron cap with a ring and a short chain
      for (let i = 0; i < 3; i++) { E(c, 0.6 + i * 0.7, -2.6 - i * 1.3, 0.5, 0.75, 0.4); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); c.strokeStyle = IRON; c.lineWidth = 0.35; c.stroke(); }
      c.save(); c.translate(2.6, -6.2); c.rotate(0.32); R(c, -1.3, -9, 2.6, 9); P(c, '#8a6a44', INK, 1);
      noShadow(c, () => { for (const y of [-7.6, -4.4, -1.2]) L(c, [[-1.3, y], [1.3, y]], IRON, 0.8); L(c, [[-0.5, -8.6], [-0.5, -0.4]], 'rgba(255,230,190,.25)', 0.4); }); c.restore(); break;
    case 'hammer': R(c, -4.6, -2.2, 3.8, 4.4); P(c, m, INK, 1); R(c, -5.4, -2.6, 1, 5.2); P(c, shade(m, -0.2), INK, 0.7); noShadow(c, () => { for (const y of [-1, 0.4]) L(c, [[-5.2, y], [-4.6, y]], INK, 0.4); });
      Pl(c, [[0.8, -1.6], [6.4, 0.4], [0.8, 1.6]]); P(c, m, INK, 0.9); Pl(c, [[-0.9, -1.6], [0, -6], [0.9, -1.6]]); P(c, m, INK, 0.8); break;
    case 'maul': R(c, -5, -3, 10, 6); P(c, m, INK, 1.1); noShadow(c, () => { for (const x of [-3.6, 3.6]) L(c, [[x, -3], [x, 3]], BRONZE, 1.2); L(c, [[-4.6, -2.2], [4.6, -2.2]], 'rgba(255,255,255,.35)', 0.6); dot(c, 0, 0, 0.9, BRONZE); }); break;
    case 'raven': R(c, -3.4, -1.6, 2.6, 3.2); P(c, m, INK, 0.9); c.beginPath(); c.moveTo(0.8, -1.6); c.quadraticCurveTo(5, -1.4, 8.4, 3.4); c.quadraticCurveTo(4.6, 0.8, 0.8, 1.4); c.closePath(); P(c, m, INK, 0.9);
      Pl(c, [[-0.9, -1.6], [0, -4.8], [0.9, -1.6]]); P(c, m, INK, 0.7); noShadow(c, () => dot(c, -2.1, 0, 0.4, INK)); break;
  }
  if (s.langet) { R(c, -1.4, 1.6, 0.6, 6); P(c, m, INK, 0.5); R(c, 0.8, 1.6, 0.6, 6); P(c, m, INK, 0.5); }
}
function poleHead(c, s, m, it) {
  const fit = s.gold ? GOLD : m, leaf = (len, w, y0 = 0) => { c.beginPath(); c.moveTo(-0.9, y0); c.quadraticCurveTo(-w, y0 - len * 0.35, 0, y0 - len); c.quadraticCurveTo(w, y0 - len * 0.35, 0.9, y0); c.closePath(); P(c, m, INK, 1); noShadow(c, () => L(c, [[0, y0 - 0.5], [0, y0 - len + 1]], shade(m, 0.4), 0.5)); };
  const socket = (h = 2.4) => { R(c, -1.05, -h, 2.1, h + 0.4); P(c, shade(m, -0.2), INK, 0.8); };
  switch (s.h) {
    case 'leaf': socket(); leaf(10, 2.8, -2.2); break;
    case 'leafsm': socket(1.6); leaf(6.4, 1.8, -1.4); break;
    case 'lozenge': socket(); Pl(c, [[-0.7, -2.2], [-1.8, -6], [0, -12], [1.8, -6], [0.7, -2.2]]); P(c, m, INK, 1); noShadow(c, () => L(c, [[0, -2.6], [0, -11.4]], shade(m, 0.4), 0.5)); break;
    case 'legion': socket(4.2); leaf(7.6, 2, -4); break;
    case 'split': socket(); Pl(c, [[-0.9, -2.2], [-2.4, -7], [-1.4, -12.6], [0, -9.4], [1.4, -12.6], [2.4, -7], [0.9, -2.2]]); P(c, m, INK, 1); noShadow(c, () => L(c, [[0, -3], [0, -9]], shade(m, -0.4), 0.6)); break;
    case 'winged': socket(3); leaf(9.6, 2.6, -3); for (const d of [-1, 1]) { Pl(c, [[d * 0.8, -1.4], [d * 3.4, -2.4], [d * 0.8, -2.6]]); P(c, m, INK, 0.7); } break;
    case 'boar': socket(3); leaf(9, 3.6, -3); R(c, -3.4, -2.2, 6.8, 1.1); P(c, shade(m, -0.15), INK, 0.8); break;
    case 'bear': socket(3.4); leaf(11.4, 3.4, -3.4); R(c, -3.8, -2.6, 7.6, 1.3); P(c, shade(m, -0.15), INK, 0.8); noShadow(c, () => L(c, [[-1, -1], [1, 0.4]], LEATHER, 0.8)); break;
    case 'rogatina': socket(3.4); leaf(11, 4.2, -3.4); R(c, -3.8, -2.6, 7.6, 1.3); P(c, fit, INK, 0.8); break;
    case 'partisan': socket(2); Pl(c, [[-1, -2], [-2.6, -4.6], [0, -13], [2.6, -4.6], [1, -2]]); P(c, m, INK, 1); for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 1.6, -3.2); c.quadraticCurveTo(d * 4.4, -3.4, d * 4.6, -6.6); c.quadraticCurveTo(d * 3.4, -4.6, d * 1.8, -4.6); c.closePath(); P(c, m, INK, 0.7); } break;
    case 'ayber': socket(2.4); leaf(9.6, 2.2, -2.4); c.beginPath(); c.moveTo(-3.6, -6); c.quadraticCurveTo(0, -0.8, 3.6, -6); c.quadraticCurveTo(0, -2.6, -3.6, -6); c.closePath(); P(c, m, INK, 0.8); break;
    case 'hewing': socket(3); Pl(c, [[-0.9, -3], [-2.2, -5], [-2, -13], [0, -15.6], [2, -13], [2.2, -5], [0.9, -3]]); P(c, m, INK, 1); noShadow(c, () => L(c, [[0, -4], [0, -14]], shade(m, -0.35), 0.7)); for (const d of [-1, 1]) { Pl(c, [[d * 0.9, -1.6], [d * 2.6, -2.2], [d * 0.9, -2.8]]); P(c, m, INK, 0.6); } break;
    case 'needle': socket(1.6); Pl(c, [[-0.8, -1.6], [0, -6], [0.8, -1.6]]); P(c, m, INK, 0.8); break;
    case 'cone': Pl(c, [[-1.3, 0], [0, -7], [1.3, 0]]); P(c, m, INK, 0.9); break;
    case 'halberd': socket(1.4); Pl(c, [[-0.6, -1.4], [0, -11], [0.6, -1.4]]); P(c, m, INK, 0.8);
      c.beginPath(); c.moveTo(0.8, -2); c.lineTo(5.4, -4.6); c.quadraticCurveTo(6.6, -1, 5.6, 2.6); c.lineTo(0.8, 0.6); c.closePath(); P(c, m, INK, 1);
      c.beginPath(); c.moveTo(-0.8, -2.2); c.quadraticCurveTo(-3.6, -2.8, -4.4, -5); c.quadraticCurveTo(-3, -1.6, -0.8, -0.6); c.closePath(); P(c, m, INK, 0.8); break;
    case 'glaive': socket(2); c.beginPath(); c.moveTo(-1, -2); c.lineTo(-1, -13); c.quadraticCurveTo(2.2, -12, 3.2, -6); c.quadraticCurveTo(3, -3, 1, -2); c.closePath(); P(c, m, INK, 1); Pl(c, [[-1, -6], [-2.8, -7.4], [-1, -8]]); P(c, m, INK, 0.6); break;
    case 'bill': socket(2.4); c.beginPath(); c.moveTo(-1, -2.4); c.lineTo(-1, -11); c.quadraticCurveTo(3.4, -12, 3.6, -7.4); c.quadraticCurveTo(2.6, -9, 1, -8.4); c.lineTo(2.6, -3.6); c.lineTo(1, -2.4); c.closePath(); P(c, m, INK, 1); Pl(c, [[-1, -11], [-0.2, -14], [0.6, -11]]); P(c, m, INK, 0.6); break;
    case 'naginata': R(c, -1.4, -2.4, 2.8, 1.4); P(c, GOLD, INK, 0.7); c.beginPath(); c.moveTo(-1, -2.4); c.quadraticCurveTo(-1.8, -10, 2.6, -15.4); c.quadraticCurveTo(2.6, -8, 1.2, -2.4); c.closePath(); P(c, m, INK, 1); noShadow(c, () => L(c, [[0.8, -3], [0.4, -9], [2, -14]], shade(m, 0.4), 0.5)); break;
    case 'lochaber': c.beginPath(); c.moveTo(0.8, 2); c.lineTo(4, 2.6); c.quadraticCurveTo(6, -4, 4.4, -11); c.lineTo(0.8, -5); c.closePath(); P(c, m, INK, 1); c.beginPath(); c.moveTo(-0.8, -2); c.lineTo(-1, -6); c.quadraticCurveTo(-3.8, -7, -3.6, -4.6); c.quadraticCurveTo(-2.8, -5.4, -1.6, -5); c.lineTo(-0.8, -2); P(c, m, INK, 0.8); break;
    case 'fork': c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-2.6, -2, -2.4, -9); c.moveTo(0, 0); c.quadraticCurveTo(2.6, -2, 2.4, -9); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke(); c.strokeStyle = WOOD_L; c.lineWidth = 1; c.stroke(); noShadow(c, () => L(c, [[-1, -0.6], [1, -0.6]], '#6a5a3a', 0.8)); break;
    case 'scythe': R(c, -1.2, -1.2, 2.4, 1.4); P(c, IRON, INK, 0.7); c.beginPath(); c.moveTo(-0.6, -1); c.quadraticCurveTo(-3.6, -10, 1.6, -17); c.quadraticCurveTo(0.2, -9, 1.2, -1); c.closePath(); P(c, m, INK, 1); noShadow(c, () => L(c, [[-1.6, -6], [0.4, -15]], shade(m, 0.4), 0.5)); break;
  }
}
function pennon(c, s, it, y) {
  const a = accentOf(it), b = clothOf(it);
  switch (s.pen) {
    case 'tri': Pl(c, [[-0.8, y], [-6.4, y + 1.4], [-0.8, y + 3.2]]); P(c, b, INK, 0.7); break;
    case 'swallow': Pl(c, [[-0.8, y], [-7, y + 0.6], [-5, y + 2], [-7, y + 3.6], [-0.8, y + 3.6]]); P(c, b, INK, 0.7); noShadow(c, () => L(c, [[-1, y + 1.8], [-5.5, y + 1.8]], a, 0.8)); break;
    case 'fork': Pl(c, [[-0.8, y], [-6, y + 0.2], [-4.4, y + 1.8], [-6, y + 3.4], [-0.8, y + 3.2]]); P(c, a, INK, 0.7); break;
    case 'stripes': R(c, -6.4, y, 5.6, 3.4); P(c, b, INK, 0.7); noShadow(c, () => { for (const x of [-5.4, -3.6, -1.8]) R(c, x, y + 0.1, 0.8, 3.2), c.fillStyle = a, c.fill(); }); break;
    case 'crescent': Pl(c, [[-0.8, y], [-6.4, y + 1.6], [-0.8, y + 3.4]]); P(c, '#2a6a4a', INK, 0.7); noShadow(c, () => { c.beginPath(); c.arc(-3, y + 1.7, 0.9, 0.6, 5.6); c.strokeStyle = GOLD; c.lineWidth = 0.5; c.stroke(); }); break;
    case 'tails': for (let i = 0; i < 3; i++) L(c, [[-0.8, y + i], [-4, y + 1 + i * 1.2], [-6.4, y + 2.4 + i * 1.5]], i % 2 ? a : b, 0.9); break;
    case 'tug': for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(-0.6, y + 0.3); c.quadraticCurveTo(-2 - i * 0.2, y + 2 + i * 0.4, -1.6 - i * 0.6, y + 5 + i * 0.5); c.strokeStyle = i % 2 ? '#2a2420' : '#5a4a3a'; c.lineWidth = 0.8; c.stroke(); } R(c, -1.2, y - 0.4, 2.4, 1.2); P(c, GOLD, INK, 0.6); break;
    case 'draco': c.beginPath(); c.moveTo(-0.8, y + 0.4); c.quadraticCurveTo(-4, y - 0.6, -7.4, y + 1.6); c.quadraticCurveTo(-4, y + 2.2, -0.8, y + 2.8); c.closePath(); P(c, '#8a2a2a', INK, 0.7); E(c, -1.6, y + 1.6, 1.4, 1.5); P(c, BRONZE, INK, 0.6); break;
  }
}
// Head extents [ymin, ymax, xmin, xmax] in the head's own frame (axe heads scale with k).
const HEAD_BOX = {
  wedge: [-3.2, 3.6, -2.4, 6, 1], bearded: [-3, 6, -4, 6.8, 1], broad: [-5, 5, -2.4, 7.4, 1], crescent: [-5.4, 5.4, -1.4, 8, 1],
  dane: [-6, 6.4, -1.4, 7.6, 1], double: [-4.6, 4.6, -7.6, 7.6, 1], moon: [-7, 7, -1.4, 9, 1], tabar: [-5, 5, -4, 7.6, 1],
  berdysh: [-12.5, 6.4, -1.2, 6.6], club: [-6, 8, -3, 3], ball: [-6.6, 1.2, -3.2, 3.2], ribbed: [-8.5, 1, -2.8, 2.8],
  flanged: [-8, 0, -3.4, 3.4], pear: [-8.6, 0, -4, 4, 1], winged: [-10.2, 0, -4, 4], wolf: [-7.6, 0, -2.6, 4.6],
  star: [-9.4, 1.4, -5.4, 5.4], kistin: [-15.6, 0.2, -1.8, 10.2], flail: [-15, 0.6, -1.4, 6.4], hammer: [-6, 2.6, -5.4, 6.4],
  maul: [-3, 3, -5, 5], raven: [-4.8, 3.4, -3.4, 8.4], leaf: [-12.2, 0.4, -2.2, 2.2], leafsm: [-7.8, 0.4, -1.6, 1.6],
  lozenge: [-12, 0.4, -1.8, 1.8], legion: [-11.6, 0.4, -1.6, 1.6], split: [-12.6, 0.4, -2.4, 2.4], winged_s: [-12.6, 0.4, -3.4, 3.4],
  boar: [-12, 0.4, -3.4, 3.4], bear: [-14.8, 0.4, -3.8, 3.8], rogatina: [-14.4, 0.4, -3.8, 3.8], partisan: [-13, 0.4, -4.6, 4.6],
  ayber: [-12, 0.4, -3.6, 3.6], hewing: [-15.6, 0.4, -2.6, 2.6], needle: [-6, 0.4, -1, 1], cone: [-7, 0, -1.3, 1.3],
  halberd: [-11, 2.6, -4.4, 6.6], glaive: [-13, 0.4, -2.8, 3.2], bill: [-14, 0.4, -1, 3.6], naginata: [-15.4, 0, -1.4, 2.6],
  lochaber: [-11, 2.6, -3.8, 6], fork: [-9, 0.4, -3, 3], scythe: [-17, 0.2, -3.6, 1.8],
};
function hafted(c, it, s) {
  const m = metalOf(it), hc = s.hc || WOOD;
  const [yb, yt] = s.len, k = s.k || 1;
  const box = HEAD_BOX[s.h === 'winged' && !['ceremony_mace'].includes(it.id) && it.type === 'polearm' ? 'winged_s' : s.h] || [-8, 1, -3, 3];
  const f = box[4] ? k : 1;
  let [y0, y1, x0, x1] = [yt + box[0] * f, yt + box[1] * f, box[2] * f, box[3] * f];
  if (s.pen) { x0 = Math.min(x0, -7.4); y1 = Math.max(y1, yt + 8); }
  // Fit the head and the butt to the two diagonals of the icon. Compress
  // the wooden shaft only, leaving sockets, blades and lanyards in proportion.
  const W=x1-x0;
  const scale=Math.min(1.55,14/W,20/(y1-y0));
  const dx=-(x0+x1)*scale*.39;
  const tip=-19.8+Math.max(Math.abs(x0*scale+dx),Math.abs(x1*scale+dx));
  const bottom=19.8-Math.abs(dx)-1.65*scale;
  const butt=s.butt?2.4:0;
  const visible=Math.min((yb-y0+butt)*scale,bottom-tip);
  const dy=(tip+bottom-visible)*.5-y0*scale;
  diag(c, () => {
    c.translate(dx,dy); c.scale(scale,scale);
    haftBody(c,s,it,y0+visible/scale-butt,yt,hc);
    if (s.pen) pennon(c, s, it, yt + 2.4);
    if (s.vamp) { E(c, 0, yt + 9, 3, 1.2); P(c, s.gold ? GOLD : m, INK, 0.9); }
    if (s.tassel) noShadow(c, () => { for (let i = 0; i < 5; i++) L(c, [[0.8, yt + 1], [2 + i * 0.4, yt + 4 + i * 0.5]], s.tassel, 0.6); });
    c.save(); c.translate(0, yt);
    if (['wedge', 'bearded', 'broad', 'crescent', 'dane', 'double', 'moon', 'tabar', 'berdysh'].includes(s.h)) axeHead(c, s, m, k);
    else if (['club', 'ball', 'ribbed', 'flanged', 'pear', 'winged', 'wolf', 'star', 'kistin', 'flail', 'hammer', 'maul', 'raven'].includes(s.h) && it.type !== 'polearm') maceHead(c, s, m, it);
    else poleHead(c, s, m, it);
    c.restore();
  });
}

// =====================================================================================
// Bows. Local frame: the bow stands along y (tips at ±L), its back bows toward −x (up-left on
// screen), the string sits at +x. A nocked arrow points the way the bow shoots.
// =====================================================================================
// t: self | long | flat | recurve, L: half length, b: bend, w: limb width at the grip,
// wood/back: belly and back colours (two-tone yew, horn and sinew), grip/tip/ring colours, arrow,
// marks: carving or paint (runes, bands, flowers, scales), tassel.
const BOW = {
  self_bow: { t: 'self', L: 13, b: 5, w: 1.7, wood: '#a88a5a', grip: '#8a6a44', knots: 1 },
  hunting_bow: { t: 'self', L: 13.5, b: 5.2, w: 1.8, wood: '#9a7046', grip: LEATHER, arrow: 'broad' },
  north_bow: { t: 'self', L: 14, b: 4.8, w: 1.9, wood: '#c8b08a', grip: LEATHER_D, marks: 'runes' },
  north_elm_bow: { t: 'flat', L: 14, b: 4.6, w: 2.6, wood: '#8a5e3a', grip: '#3a2a20', tip: '#d8cfb8', marks: 'runes' },
  forest_bow: { t: 'self', L: 13.5, b: 5, w: 1.9, wood: '#7a6a3a', grip: '#4f6a32', marks: 'leaves' },
  hunter_bow: { t: 'flat', L: 14, b: 5.4, w: 2.2, wood: '#4a3420', grip: '#8a7258', tip: '#e2d6bc', fur: 1, arrow: 'barbed', fl: '#a33a2a' },
  longbow: { t: 'long', L: 15.5, b: 4.2, w: 1.7, wood: '#c99a5a', back: '#8a5226', tip: '#e4dcc8' },
  war_longbow: { t: 'long', L: 16, b: 4.4, w: 2, wood: '#c99a5a', back: '#7a4220', tip: '#e4dcc8', grip: '#6a1f1a', bands: '#a33a2a', arrow: 'bodkin' },
  forest_yew_bow: { t: 'long', L: 16, b: 4.6, w: 2, wood: '#d8a85e', back: '#8a4a1e', tip: GOLD, grip: '#3f5a2a', tassel: '#4f7a32', marks: 'leaves' },
  steppe_bow: { t: 'recurve', L: 12.5, b: 4.6, w: 1.9, wood: '#c9b48a', back: '#a07a4e', tip: '#5a4632', grip: '#7a2a1f' },
  horn_bow: { t: 'recurve', L: 12.5, b: 4.8, w: 2, wood: '#e8ddc4', back: '#3a332c', tip: '#2a2420', grip: '#5a3418', marks: 'bands' },
  khan_bow: { t: 'recurve', L: 13, b: 5, w: 2.1, wood: '#a3261f', back: '#7a1a14', tip: '#2a2420', grip: GOLD, ring: GOLD, marks: 'flowers', tassel: '#c9a23a' },
  desert_bow: { t: 'recurve', L: 12.5, b: 4.6, w: 1.9, wood: '#d8c39a', back: '#b8a072', tip: '#3a2a20', grip: '#2a5a8a', marks: 'bands', mc: '#2a5a8a' },
  desert_tower_bow: { t: 'recurve', L: 14, b: 5, w: 2.2, wood: '#efe6d2', back: '#2f7a72', tip: '#2a2420', grip: GOLD, ring: GOLD, marks: 'flowers', mc: '#2f7a72' },
  empire_bow: { t: 'recurve', L: 13.5, b: 4.6, w: 2, wood: '#b48a5a', back: '#6a3a6a', tip: '#efe8d8', grip: '#5a2a5a', laths: 1 },
  empire_cataphract_bow: { t: 'recurve', L: 13.5, b: 4.8, w: 2.1, wood: '#2a2226', back: '#4a2a4a', tip: '#efe8d8', grip: '#6a2a6a', ring: GOLD, laths: 1, tassel: '#7a2a7a' },
};
// Centre line of a limb at parameter u in [−1, 1] (u = ±1 at the tips).
function bowPt(s, u) {
  const L = s.L, y = u * L, a = Math.abs(u);
  let x = -s.b * (1 - u * u);
  if (s.t === 'recurve') x += Math.max(0, a - 0.55) ** 2 * 42 - 0.9 * Math.exp(-u * u * 30);      // ears (siyah) swept toward the string
  if (s.t === 'flat') x -= 0.6 * Math.sin(a * Math.PI) * 0.4;
  return [x, y];
}
function arrowShaft(c, x0, x1, y, head, fl = '#d8d2c4', shaft = '#b89a6a') {
  rod(c, [[x0, y], [x1, y]], shaft, 0.7);
  noShadow(c, () => { Pl(c, [[x0 - 0.2, y], [x0 + 3.2, y - 1.5], [x0 + 3.8, y - 1.5], [x0 + 1.6, y]]); c.fillStyle = fl; c.fill(); Pl(c, [[x0 - 0.2, y], [x0 + 3.2, y + 1.5], [x0 + 3.8, y + 1.5], [x0 + 1.6, y]]); c.fill(); });
  arrowHead(c, x1, y, -1, head);
}
// An arrowhead at (x, y) pointing along dir (−1 = −x); drawn small, by kind.
function arrowHead(c, x, y, dir, kind, col = '#9aa2a6') {
  const d = dir, pts = {
    broad: [[0, -1.3], [-2.6, 0], [0, 1.3], [0.6, 0]], bodkin: [[0, -0.45], [-3, 0], [0, 0.45]],
    barbed: [[0.8, -1.4], [0, -0.5], [-2.8, 0], [0, 0.5], [0.8, 1.4], [0.2, 0]], leaf: [[0, -0.9], [-2.6, 0], [0, 0.9], [0.6, 0]],
    wide: [[0.4, -1.9], [-2.4, 0], [0.4, 1.9], [-0.2, 0]], square: [[0, -0.8], [-2.2, 0], [0, 0.8]],
  }[kind] || [[0, -0.8], [-2.4, 0], [0, 0.8]];
  Pl(c, pts.map(([px, py]) => [x - px * d, y + py]));
  P(c, col, INK, 0.6);
}
function limb(c, s, col, w, back) {
  const N = 28, left = [], right = [];
  for (let i = 0; i <= N; i++) {
    const u = -1 + 2 * i / N, [x, y] = bowPt(s, u), [x2, y2] = bowPt(s, Math.min(1, u + 0.01)), [x1, y1] = bowPt(s, Math.max(-1, u - 0.01));
    const tx = x2 - x1, ty = y2 - y1, n = Math.hypot(tx, ty) || 1, nx = -ty / n, ny = tx / n;
    const hw = w * (0.55 + 0.45 * (1 - Math.abs(u) ** 1.6)) / 2;
    left.push([x + nx * hw, y + ny * hw]); right.push([x - nx * hw, y - ny * hw]);
  }
  Pl(c, [...left, ...right.reverse()]); P(c, col, INK, 0.9);
  if (back) noShadow(c, () => { const pts = []; for (let i = 0; i <= N; i++) { const u = -1 + 2 * i / N, [x, y] = bowPt(s, u); pts.push([x - w * 0.24 * (0.55 + 0.45 * (1 - Math.abs(u) ** 1.6)), y]); } L(c, pts, back, w * 0.3); });
}
function bow(c, it, s) {
  diag(c, () => {
    c.translate(-2.6, 0);
    const [tx, ty] = bowPt(s, -1), [bx, by] = bowPt(s, 1);
    // string first, so the limbs sit over its loops
    L(c, [[tx + 0.2, ty + 0.6], [s.arrow ? 3.2 : tx + 0.2, 0], [bx + 0.2, by - 0.6]], '#e8e0cc', 0.5);
    limb(c, s, s.wood, s.w * 1.4, s.back);
    noShadow(c, () => {
      // horn nocks / ears
      if (s.tip) for (const u of [-1, 1]) { const pts = []; for (let k = 0; k <= 6; k++) pts.push(bowPt(s, u * (0.86 + k * 0.14 / 6))); rod(c, pts, s.tip, s.w * 0.55); }
      if (s.marks === 'runes') for (const u of [-0.6, -0.42, 0.42, 0.6]) { const [x, y] = bowPt(s, u); L(c, [[x - 0.5, y - 0.4], [x + 0.5, y + 0.4]], shade(s.wood, -0.45), 0.4); L(c, [[x - 0.5, y + 0.4], [x, y]], shade(s.wood, -0.45), 0.4); }
      if (s.marks === 'leaves') for (const u of [-0.55, -0.35, 0.35, 0.55]) { const [x, y] = bowPt(s, u); E(c, x, y, 0.45, 0.9, 0.6 * Math.sign(u)); c.fillStyle = '#5a8a3a'; c.fill(); }
      if (s.marks === 'bands') for (const u of [-0.5, -0.3, 0.3, 0.5]) { const [x, y] = bowPt(s, u); L(c, [[x - s.w * 0.5, y], [x + s.w * 0.5, y]], s.mc || '#c9a23a', 0.6); }
      if (s.marks === 'flowers') for (const u of [-0.55, 0.55]) { const [x, y] = bowPt(s, u); for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; dot(c, x + Math.cos(a) * 0.55, y + Math.sin(a) * 0.55, 0.35, s.mc || GOLD); } dot(c, x, y, 0.3, '#f0e0a0'); }
      if (s.knots) for (const u of [-0.45, 0.3]) { const [x, y] = bowPt(s, u); E(c, x, y, 0.4, 0.6); c.fillStyle = shade(s.wood, -0.4); c.fill(); }
      if (s.laths) for (const u of [-1, 1]) { const [x, y] = bowPt(s, u * 0.86); L(c, [[x - 0.8, y], [x + 0.8, y]], INK, 0.4); }
      if (s.bands) for (const u of [-0.22, 0.22]) { const [x, y] = bowPt(s, u); L(c, [[x - s.w * 0.6, y], [x + s.w * 0.6, y]], s.bands, 0.7); }
    });
    // grip
    const gx = bowPt(s, 0)[0];
    R(c, gx - s.w * 0.62, -2.1, s.w * 1.24, 4.2); P(c, s.grip || LEATHER, INK, 0.7);
    noShadow(c, () => { for (let y = -1.6; y < 2; y += 0.8) L(c, [[gx - s.w * 0.6, y], [gx + s.w * 0.6, y + 0.4]], shade(s.grip || LEATHER, -0.35), 0.35);
      if (s.ring) for (const y of [-2.1, 2.1]) L(c, [[gx - s.w * 0.7, y], [gx + s.w * 0.7, y]], s.ring, 0.6);
      if (s.fur) { E(c, gx, 0, s.w * 1.1, 3); c.fillStyle = '#8a7258'; c.fill(); for (let k = -2; k <= 2; k++) L(c, [[gx - s.w * 0.9, k], [gx + s.w * 0.9, k + 0.3]], '#5a4632', 0.3); } });
    if (s.tassel) noShadow(c, () => { for (let k = 0; k < 5; k++) L(c, [[gx + 0.6, 2], [gx + 1.4 + k * 0.4, 5.6 + k * 0.3]], s.tassel, 0.5); });
    if (s.arrow) arrowShaft(c, 3.4, gx - 5.2, 0, s.arrow, s.fl);
  });
}

// =====================================================================================
// Crossbows. Local frame: stock along y (butt +y), prod across x near the top, bolt on top.
// =====================================================================================
// prod: wood | steel | horn | composite, pw: prod half width, thick, stock colour,
// spanning: stirrup | lever | windlass | cranequin | belly | magazine, len: stock length.
const XBOW = {
  hunting_xbow: { prod: 'wood', pw: 8, th: 1.4, st: '#8a6a44', len: 20, span: null },
  light_xbow: { prod: 'wood', pw: 9, th: 1.6, st: '#7a5232', len: 22, span: 'lever' },
  crossbow: { prod: 'steel', pw: 10, th: 1.5, st: '#6a4a2a', len: 23, span: 'stirrup' },
  heavy_xbow: { prod: 'steel', pw: 11, th: 2.1, st: '#5a3a22', len: 24, span: 'windlass' },
  siege_xbow: { prod: 'steel', pw: 12.5, th: 2.6, st: '#4a3220', len: 25, span: 'cranequin', bands: 1 },
  empire_xbow: { prod: 'composite', pw: 10.5, th: 1.8, st: '#6a3a5a', len: 23, span: 'belly', trim: GOLD },
  north_ice_xbow: { prod: 'horn', pw: 10, th: 1.8, st: '#c8d4da', len: 23, span: 'stirrup', frost: 1 },
  desert_repeating_xbow: { prod: 'wood', pw: 9, th: 1.7, st: '#8a5a32', len: 22, span: 'magazine', trim: '#2a5a8a' },
};
function xbow(c, it, s) {
  const m = metalOf(it);
  diag(c, () => {
    c.translate(0, 1.2); c.scale(.94, .94);
    const top = -s.len / 2 - 1, bot = s.len / 2, py = top + 4;
    // string drawn back to the nut
    const nut = py + 6.5;
    L(c, [[-s.pw, py + 1.6], [0, nut], [s.pw, py + 1.6]], '#e8e0cc', 0.55);
    // stock: a tiller that widens to the butt
    c.beginPath(); c.moveTo(-1.1, top); c.lineTo(1.1, top); c.lineTo(1.5, bot - 6); c.quadraticCurveTo(2.8, bot - 2, 2, bot); c.lineTo(-2, bot); c.quadraticCurveTo(-2.8, bot - 2, -1.5, bot - 6); c.closePath(); P(c, s.st, INK, 1);
    noShadow(c, () => { L(c, [[-0.4, top + 1], [-0.6, bot - 1]], shade(s.st, 0.3), 0.4);
      if (s.frost) for (const [x, y] of [[0.4, 2], [-0.6, 6], [0.5, 9]]) { for (let a = 0; a < 3; a++) L(c, [[x - Math.cos(a) * 0.8, y - Math.sin(a) * 0.8], [x + Math.cos(a) * 0.8, y + Math.sin(a) * 0.8]], '#eef6fa', 0.3); }
      if (s.trim) for (const y of [bot - 1.2, nut + 3]) L(c, [[-1.8, y], [1.8, y]], s.trim, 0.6); });
    // trigger lever under the stock
    c.beginPath(); c.moveTo(0.9, nut + 1.4); c.quadraticCurveTo(3.4, nut + 4, 2.4, nut + 9); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke(); c.strokeStyle = IRON; c.lineWidth = 0.5; c.stroke();
    E(c, 0, nut, 1.1, 1.1); P(c, '#d8cfb8', INK, 0.6);
    // prod
    const pc = { wood: '#8a6a44', steel: m, horn: '#d8cfb8', composite: '#b48a5a' }[s.prod];
    c.beginPath(); c.moveTo(-s.pw, py + 1.6);
    if (s.prod === 'composite') { c.quadraticCurveTo(-s.pw * 0.6, py - 2.4, 0, py - 1); c.quadraticCurveTo(s.pw * 0.6, py - 2.4, s.pw, py + 1.6); }
    else { c.quadraticCurveTo(-s.pw * 0.5, py - 1.4, 0, py - 1.1); c.quadraticCurveTo(s.pw * 0.5, py - 1.4, s.pw, py + 1.6); }
    c.strokeStyle = INK; c.lineWidth = s.th + 1.2; c.stroke(); c.strokeStyle = pc; c.lineWidth = s.th; c.stroke();
    noShadow(c, () => { if (s.prod === 'composite') for (const d of [-1, 1]) dot(c, d * s.pw, py + 1.6, 0.7, '#efe8d8');
      if (s.prod === 'steel') L(c, [[-s.pw * 0.7, py - 0.2], [s.pw * 0.7, py - 0.2]], 'rgba(255,255,255,.35)', 0.4); });
    R(c, -1.6, py - 1.8, 3.2, 2.2); P(c, s.prod === 'steel' ? IRON : shade(s.st, -0.2), INK, 0.7); // bridle
    // loaded bolt
    rod(c, [[0, nut - 0.4], [0, top - 3]], '#b89a6a', 0.7); Pl(c, [[-0.8, top - 2.8], [0, top - 5], [0.8, top - 2.8]]); P(c, '#9aa2a6', INK, 0.5);
    // spanning gear
    switch (s.span) {
      case 'stirrup': c.beginPath(); c.moveTo(-1.4, top); c.lineTo(-2.4, top - 3.4); c.quadraticCurveTo(0, top - 5.2, 2.4, top - 3.4); c.lineTo(1.4, top); c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke(); c.strokeStyle = IRON; c.lineWidth = 0.6; c.stroke(); break;
      case 'lever': c.beginPath(); c.moveTo(-1.6, nut + 2); c.lineTo(-4.6, nut - 3); c.lineTo(-5.4, nut + 6); c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke(); c.strokeStyle = IRON; c.lineWidth = 0.6; c.stroke(); break;
      case 'windlass': R(c, -3.4, bot - 3.4, 6.8, 1.8); P(c, IRON, INK, 0.7); for (const d of [-1, 1]) { L(c, [[d * 3.4, bot - 2.5], [d * 5, bot + 1.4]], INK, 1.2); L(c, [[d * 3.4, bot - 2.5], [d * 5, bot + 1.4]], IRON, 0.5); E(c, d * 5, bot + 1.6, 0.8, 0.8); P(c, WOOD_L, INK, 0.5); }
        L(c, [[-2.6, bot - 3], [-s.pw * 0.6, py + 2]], '#d8d0bc', 0.4); L(c, [[2.6, bot - 3], [s.pw * 0.6, py + 2]], '#d8d0bc', 0.4); break;
      case 'cranequin': E(c, 2.6, bot - 4, 2.4, 2.4); P(c, IRON, INK, 0.8); noShadow(c, () => { for (let a = 0; a < 8; a++) dot(c, 2.6 + Math.cos(a * 0.785) * 2.4, bot - 4 + Math.sin(a * 0.785) * 2.4, 0.4, INK); });
        R(c, 0.8, nut - 1, 1, bot - 4 - nut); P(c, IRON, INK, 0.5); L(c, [[2.6, bot - 4], [6.4, bot - 1]], INK, 1.2); L(c, [[2.6, bot - 4], [6.4, bot - 1]], IRON, 0.5); E(c, 6.6, bot - 0.8, 0.8, 0.8); P(c, WOOD_L, INK, 0.5); break;
      case 'belly': c.beginPath(); c.moveTo(-4.2, bot + 1.4); c.quadraticCurveTo(0, bot - 2.4, 4.2, bot + 1.4); c.lineTo(3.6, bot + 2.4); c.quadraticCurveTo(0, bot - 0.4, -3.6, bot + 2.4); c.closePath(); P(c, s.st, INK, 0.9); noShadow(c, () => L(c, [[-3.4, bot + 1.2], [3.4, bot + 1.2]], s.trim, 0.5)); break;
      case 'magazine': R(c, -1.6, top - 1, 3.2, 8.6); P(c, '#6a4a2a', INK, 0.9); noShadow(c, () => { for (let y = top; y < top + 7.6; y += 1.4) L(c, [[-1.4, y], [1.4, y]], shade('#6a4a2a', -0.4), 0.35); L(c, [[-1.6, top + 3], [1.6, top + 3]], s.trim, 0.6); });
        c.beginPath(); c.moveTo(1.6, top + 6); c.quadraticCurveTo(6, top + 9, 5.6, nut + 4); c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke(); c.strokeStyle = WOOD_L; c.lineWidth = 0.6; c.stroke(); break;
    }
    if (s.bands) noShadow(c, () => { for (const y of [nut + 2, nut + 6]) L(c, [[-1.7, y], [1.7, y]], IRON, 0.7); });
  });
}

// =====================================================================================
// Thrown weapons: bundles, pouches and fans, so a stack reads as several.
// =====================================================================================
// n: how many, head: leaf | long | pyramid | barbed | needle, shaft, len, bind (cord colour),
// fl: fletching colour, tuft: horsetail colour, shank: long iron shank (pilum), weight: lead bulb, loop: throwing thong.
const THROW = {
  javelins: { f: 'jav', n: 3, head: 'leaf', shaft: '#a07a4e', len: 26, bind: '#2a5a8a' },
  heavy_javelins: { f: 'jav', n: 2, head: 'long', shaft: '#7a5232', len: 27, bind: '#7a2a1f', loop: 1 },
  pila: { f: 'jav', n: 2, head: 'pyramid', shaft: '#8a6440', len: 27, shank: 1, weight: '#5a5e62' },
  highland_darts: { f: 'jav', n: 4, head: 'leaf', shaft: '#9a7a54', len: 20, fl: '#8a8a86', bind: '#4a6a3a' },
  forest_darts: { f: 'jav', n: 4, head: 'barbed', shaft: '#6a5a3a', len: 20, fl: '#5a7a3a', bark: 1 },
  steppe_javelins: { f: 'jav', n: 3, head: 'needle', shaft: '#a88a5a', len: 25, tuft: '#c9c1ad', bind: '#a3261f' },
  north_war_darts: { f: 'jav', n: 3, head: 'barbed', shaft: '#5a4632', len: 22, fl: '#1e1c22', bind: '#a33a2a' },
  stones: { f: 'pouch' }, sling_stones: { f: 'sling' },
  throwing_axes: { f: 'taxes' }, west_francisca: { f: 'francisca' },
  throwing_knives: { f: 'tknives' }, empire_plumbatae: { f: 'plumbatae' },
};
function javHead(c, kind, m, y) {
  switch (kind) {
    case 'leaf': Pl(c, [[-0.8, y], [-1.5, y - 2.4], [0, y - 5.2], [1.5, y - 2.4], [0.8, y]]); break;
    case 'long': Pl(c, [[-0.8, y], [-1.4, y - 3], [0, y - 7.4], [1.4, y - 3], [0.8, y]]); break;
    case 'pyramid': Pl(c, [[-0.9, y], [0, y - 2.6], [0.9, y]]); break;
    case 'barbed': Pl(c, [[-0.7, y], [-1.8, y - 0.6], [-0.9, y - 1.6], [0, y - 4.4], [0.9, y - 1.6], [1.8, y - 0.6], [0.7, y]]); break;
    case 'needle': Pl(c, [[-0.6, y], [0, y - 4.6], [0.6, y]]); break;
  }
  P(c, m, INK, 0.7);
}
function javelin(c, s, m) {
  const top = -s.len / 2, bot = s.len / 2;
  let hy = top + 5;
  if (s.shank) { rod(c, [[0, hy + 6], [0, hy - 3]], IRON, 0.5); hy -= 3; }
  rod(c, [[0, bot], [0, s.shank ? top + 11 : hy]], s.shaft, 0.9);
  if (s.bark) noShadow(c, () => { for (let y = hy + 2; y < bot - 2; y += 2.2) L(c, [[-0.55, y], [0.55, y + 0.8]], '#3a2e1e', 0.4); });
  if (s.weight) { E(c, 0, top + 11.6, 1.3, 1.8); P(c, s.weight, INK, 0.7); }
  javHead(c, s.head, m, hy);
  if (s.bind) noShadow(c, () => { for (const y of [hy + 0.6, hy + 1.3, s.len > 24 ? 2 : 0, s.len > 24 ? 2.7 : 0.7]) L(c, [[-0.7, y], [0.7, y]], s.bind, 0.5); });
  if (s.fl) noShadow(c, () => { for (const d of [-1, 1]) { Pl(c, [[0, bot - 0.4], [d * 1.6, bot - 1], [d * 1.4, bot - 4.6], [0, bot - 4]]); c.fillStyle = s.fl; c.fill(); } });
  if (s.tuft) noShadow(c, () => { for (let k = 0; k < 6; k++) L(c, [[0, hy + 1], [-1.6 - k * 0.3, hy + 4 + k * 0.6]], s.tuft, 0.5); });
  if (s.loop) { c.beginPath(); c.ellipse(1.2, 2.4, 1.4, 2.6, 0.2, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); c.strokeStyle = LEATHER; c.lineWidth = 0.45; c.stroke(); }
}
function thrown(c, it, s) {
  const m = metalOf(it);
  if (s.f === 'jav') return diag(c, () => {
    const spread = s.n === 2 ? [-0.13, 0.13] : s.n === 3 ? [-0.2, 0, 0.2] : [-0.27, -0.09, 0.09, 0.27];
    for (const a of spread) { c.save(); c.translate(0, 7); c.rotate(a); c.translate(0, -7); javelin(c, s, m); c.restore(); }
    if (s.bind || s.n > 2) { R(c, -2.4, 6, 4.8, 1.8); P(c, LEATHER, INK, 0.7); }
  });
  if (s.f === 'pouch') {
    c.beginPath(); c.moveTo(7, 14); c.quadraticCurveTo(4, 27, 16, 28); c.quadraticCurveTo(28, 27, 25, 14); c.closePath(); P(c, '#8a6a44', INK, 1.2);
    noShadow(c, () => { L(c, [[9, 18], [12, 26]], 'rgba(0,0,0,.18)', 1); L(c, [[7.5, 15.5], [24.5, 15.5]], '#5a3a22', 1); });
    for (const [x, y, r, col] of [[11, 12, 3.4, '#8f8a80'], [18, 11, 3.8, '#a29d92'], [14.5, 7.6, 3, '#7d786f'], [22, 13.4, 2.8, '#96918a']]) { E(c, x, y, r, r * 0.86, 0.4); P(c, col, INK, 1); noShadow(c, () => dot(c, x - r * 0.35, y - r * 0.3, r * 0.25, 'rgba(255,255,255,.35)')); }
    return;
  }
  if (s.f === 'sling') {
    c.beginPath(); c.moveTo(4, 5); c.bezierCurveTo(8, 18, 10, 22, 15, 21); c.moveTo(26, 6); c.bezierCurveTo(24, 16, 21, 21, 17, 21); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); c.strokeStyle = '#c9b48a'; c.lineWidth = 0.7; c.stroke();
    E(c, 4, 4.4, 1.6, 1.6); c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke(); c.strokeStyle = '#c9b48a'; c.lineWidth = 0.6; c.stroke();
    E(c, 16, 21.4, 4.4, 2.4); P(c, LEATHER, INK, 1); noShadow(c, () => L(c, [[12.4, 21], [19.6, 21]], LEATHER_D, 0.5));
    for (const [x, y] of [[9, 27], [15.6, 27.6], [22, 26.6], [16, 19.6]]) { E(c, x, y, 2.2, 1.7, 0.2); P(c, '#b4ae9c', INK, 0.9); noShadow(c, () => dot(c, x - 0.8, y - 0.6, 0.5, 'rgba(255,255,255,.45)')); }
    return;
  }
  if (s.f === 'taxes') return [[-0.42, -1], [0.42, 1]].forEach(([a, mir]) => {
    c.save(); c.translate(16, 23); c.rotate(a); c.scale(mir, 1);
    rod(c, [[0, 6], [0, -16]], WOOD, 1.2); noShadow(c, () => { for (let y = 1; y < 5.5; y += 1.1) L(c, [[-0.7, y], [0.7, y + 0.4]], LEATHER_D, 0.45); });
    c.translate(0, -15); axeHead(c, { h: 'bearded' }, m, 0.95); c.restore();
  });
  if (s.f === 'francisca') return diag(c, () => {
    c.beginPath(); c.moveTo(-0.6, 15); c.quadraticCurveTo(-1.8, 2, 0.4, -9); c.lineTo(2.2, -9); c.quadraticCurveTo(0.4, 2, 1.6, 15); c.closePath(); P(c, WOOD, INK, 1);
    c.save(); c.translate(1.3, -8.4); c.beginPath(); c.moveTo(-0.6, -1.8); c.lineTo(5, -4.6); c.quadraticCurveTo(7, -7.8, 8.6, -8.4); c.quadraticCurveTo(9.4, -2, 7.4, 2.6); c.quadraticCurveTo(4, 0.6, 1.2, 2); c.lineTo(-0.6, 1.6); c.closePath(); P(c, m, INK, 1);
    noShadow(c, () => L(c, [[8.2, -7], [8.6, -2.4], [7.2, 1.6]], shade(m, 0.4), 0.6)); c.restore();
    noShadow(c, () => { for (const y of [12, 13.2]) L(c, [[-0.4, y], [1.4, y]], '#3a5a8a', 0.6); });
  });
  if (s.f === 'tknives') return [-0.55, 0, 0.55].forEach(a => {
    c.save(); c.translate(16, 25); c.rotate(a + 0.0);
    Pl(c, [[-1.4, -6], [0, -21], [1.4, -6]]); P(c, m, INK, 1); noShadow(c, () => L(c, [[0, -7], [0, -19]], shade(m, 0.4), 0.4));
    R(c, -0.9, -6, 1.8, 5.2); P(c, '#3a2e28', INK, 0.8); noShadow(c, () => { for (const y of [-5, -3.4, -1.8]) L(c, [[-0.9, y], [0.9, y]], '#c9b48a', 0.4); });
    c.beginPath(); c.arc(0, 0.6, 1.3, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke(); c.strokeStyle = m; c.lineWidth = 0.5; c.stroke(); c.restore();
  });
  if (s.f === 'plumbatae') return diag(c, () => {
    for (const a of [-0.17, 0, 0.17]) { c.save(); c.translate(0, 3); c.rotate(a); c.translate(0, -3);
      rod(c, [[0, 11], [0, -8]], '#8a6440', 0.7); Pl(c, [[-0.7, -8], [-1.6, -9], [0, -13.4], [1.6, -9], [0.7, -8]]); P(c, m, INK, 0.6);
      E(c, 0, -5.4, 1.5, 2.2); P(c, '#6a6e72', INK, 0.7); noShadow(c, () => dot(c, -0.5, -6, 0.4, 'rgba(255,255,255,.4)'));
      noShadow(c, () => { for (const d of [-1, 1]) { Pl(c, [[0, 11], [d * 1.8, 10.4], [d * 1.6, 6.4], [0, 7.2]]); c.fillStyle = '#7a2a6a'; c.fill(); } }); c.restore(); }
  });
}

// =====================================================================================
// Ammunition: tied bundles, quivers and bolt cases; the heads tell the kinds apart.
// =====================================================================================
const AMMO = {
  arrows: { f: 'bundle', n: 5, head: 'leaf', fl: '#e4ded0', shaft: '#b89a6a', tie: '#8a7a5a' },
  hunting_arrows: { f: 'bundle', n: 4, head: 'broad', fl: '#8a6a44', bar: '#3a2a20', shaft: '#a88a5a', tie: LEATHER },
  barbed_arrows: { f: 'bundle', n: 4, head: 'barbed', fl: '#e8e2d6', tip2: '#1e1c22', shaft: '#9a7a54', tie: '#5a2a1f' },
  bodkin_arrows: { f: 'bundle', n: 5, head: 'bodkin', fl: '#8a8a86', shaft: '#8a6a44', tie: '#3a3a3a', dark: 1 },
  fire_arrows: { f: 'bundle', n: 3, head: 'leaf', fl: '#c9b48a', shaft: '#9a7a54', tie: LEATHER, fire: 1 },
  highland_broadheads: { f: 'bundle', n: 4, head: 'wide', fl: '#9a9a94', shaft: '#a88a5a', tie: '#4a6a3a' },
  desert_reed_arrows: { f: 'bundle', n: 5, head: 'leaf', fl: '#2a5a8a', shaft: '#c9b47a', tie: '#c9a23a', reed: 1 },
  steppe_arrows: { f: 'quiver', n: 5, fl: '#a3261f', fl2: '#efe8d8', body: '#7a2a1f', trim: GOLD },
  bolts: { f: 'bundle', n: 4, head: 'square', fl: '#a07a4e', shaft: '#9a7a54', tie: LEATHER, short: 1 },
  heavy_bolts: { f: 'bundle', n: 3, head: 'bodkin', fl: '#7a5232', shaft: '#7a5a3a', tie: IRON, short: 1, fat: 1 },
  square_bolts: { f: 'case', n: 4, head: 'square', body: '#5a3a22', trim: IRON },
};
function ammo(c, it, s) {
  const m = s.dark ? '#5a5e64' : metalOf(it);
  if (s.f === 'bundle') return diag(c, () => {
    const n = s.n, sp = 0.13, len = s.short ? 10 : 13;
    for (let k = 0; k < n; k++) {
      const a = (k - (n - 1) / 2) * sp;
      c.save(); c.translate(0, 4); c.rotate(a); c.translate(0, -4);
      rod(c, [[0, len], [0, -len + 2]], s.shaft, s.fat ? 1.1 : 0.75);
      if (s.reed) noShadow(c, () => { for (let y = -6; y < len - 3; y += 3.4) L(c, [[-0.6, y], [0.6, y]], shade(s.shaft, -0.35), 0.45); });
      noShadow(c, () => { for (const d of [-1, 1]) { Pl(c, s.short ? [[0, len], [d * 1.7, len - 0.6], [d * 1.5, len - 3.4], [0, len - 3]] : [[0, len - 0.4], [d * 1.5, len - 1.6], [d * 1.4, len - 5.8], [0, len - 5]]); c.fillStyle = k % 2 && s.tip2 ? s.tip2 : s.fl; c.fill(); }
        if (s.bar) for (const y of [len - 2, len - 3.6]) L(c, [[-1.4, y], [1.4, y]], s.bar, 0.4); });
      c.save(); c.translate(0, -len + 2); c.rotate(Math.PI / 2); c.scale(1.7, 1.7); arrowHead(c, 0, 0, -1, s.head, m); c.restore();
      if (s.fire && k === 1) { E(c, 0, -len + 4.6, 1.3, 1.9); P(c, '#2a2420', INK, 0.6); noShadow(c, () => { c.beginPath(); c.moveTo(-1.4, -len + 4); c.quadraticCurveTo(-1.8, -len - 0.4, 0.2, -len - 3); c.quadraticCurveTo(0.6, -len + 0.4, 1.6, -len + 4); c.closePath(); c.fillStyle = '#e8822a'; c.fill(); c.beginPath(); c.moveTo(-0.6, -len + 4); c.quadraticCurveTo(-0.6, -len + 1, 0.2, -len - 0.8); c.quadraticCurveTo(0.4, -len + 1.6, 0.8, -len + 4); c.fillStyle = '#f6d26a'; c.fill(); }); }
      else if (s.fire) { E(c, 0, -len + 4.6, 1.1, 1.6); P(c, '#2a2420', INK, 0.5); }
      c.restore();
    }
    R(c, -2.6, 2.6, 5.2, 2); P(c, s.tie, INK, 0.7);
  });
  if (s.f === 'quiver') return diag(c, () => {
    for (let k = 0; k < s.n; k++) { const x = -2.4 + k * 1.2; rod(c, [[x, -1], [x * 1.4, -12]], '#a88a5a', 0.6);
      noShadow(c, () => { for (const d of [-1, 1]) { Pl(c, [[x * 1.4, -12.5], [x * 1.4 + d * 1.3, -11.6], [x * 1.3 + d * 1.2, -8], [x * 1.3, -8.6]]); c.fillStyle = k % 2 ? s.fl2 : s.fl; c.fill(); } }); }
    c.beginPath(); c.moveTo(-4, -4); c.lineTo(4, -4); c.lineTo(3, 12); c.quadraticCurveTo(0, 14, -3, 12); c.closePath(); P(c, s.body, INK, 1.1);
    noShadow(c, () => { L(c, [[-4, -3], [4, -3]], s.trim, 0.8); L(c, [[-3.4, 10], [3.4, 10]], s.trim, 0.6);
      for (const [x, y] of [[0, 2], [-1.6, 5], [1.6, 5], [0, 8]]) { for (let a = 0; a < 4; a++) dot(c, x + Math.cos(a * 1.57) * 0.7, y + Math.sin(a * 1.57) * 0.7, 0.35, s.trim); dot(c, x, y, 0.3, '#2a5a8a'); } });
    c.beginPath(); c.moveTo(-4, -4); c.quadraticCurveTo(-6.6, 2, -4.6, 6); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke(); c.strokeStyle = LEATHER; c.lineWidth = 0.5; c.stroke();
  });
  if (s.f === 'case') return diag(c, () => {
    for (let k = 0; k < s.n; k++) { const x = -2.4 + k * 1.6; rod(c, [[x, 0], [x * 1.1, -11]], '#8a6a44', 0.9); c.save(); c.translate(x * 1.1, -11); c.rotate(Math.PI / 2); c.scale(1.5, 1.5); arrowHead(c, 0, 0, -1, 'square', m); c.restore(); }
    c.beginPath(); c.moveTo(-4.4, -4); c.lineTo(4.4, -4); c.lineTo(4, 12); c.lineTo(-4, 12); c.closePath(); P(c, s.body, INK, 1.1);
    noShadow(c, () => { for (const y of [-3, 4, 11]) L(c, [[-4.3, y], [4.3, y]], s.trim, 0.8); for (const y of [-3, 4, 11]) for (const x of [-3.2, 3.2]) dot(c, x, y, 0.4, '#d8d0bc');
      for (let y = 5; y < 10.5; y += 1.4) L(c, [[-3.6, y], [3.6, y]], 'rgba(255,240,210,.12)', 0.6); });
  });
}

// =====================================================================================
// Shields, seen from the front. Every shield has its own face: planks, weave, coil, studs,
// heraldry. Colours come from the culture so a band's shields read as theirs.
// =====================================================================================
const SHIELD = {
  wood_shield: { sh: 'round', face: 'planks', wood: '#9a7448', boss: IRON, bossR: 2.6 },
  wicker_shield: { sh: 'round', face: 'wicker', wood: '#b89a5e' },
  north_round: { sh: 'round', face: 'spiral', rim: LEATHER, boss: IRON },
  north_banded: { sh: 'round', face: 'bands', rim: IRON, boss: IRON, wood: '#8a6a44' },
  north_jarl_shield: { sh: 'round', face: 'sunwheel', rim: LEATHER_D, studs: 12, boss: GOLD },
  steppe_shield: { sh: 'round', face: 'coil', wood: '#c4a874', thread: '#a3261f', boss: IRON, bossR: 2 },
  steppe_cav_shield: { sh: 'round', r: 11, face: 'rays', rim: GOLD, boss: IRON },
  steppe_khan_shield: { sh: 'round', face: 'coil', wood: '#d8b85a', thread: '#a3261f', thread2: '#1f5f63', boss: '#c9ced1', bosses: 4, rim: GOLD },
  desert_round: { sh: 'round', r: 11.5, face: 'cane', wood: '#d6c08a', thread: '#2f6e5a', boss: BRASS, bossR: 1.8 },
  empire_cav_shield: { sh: 'round', r: 11.5, face: 'wreath', rim: GOLD, boss: GOLD },
  forest_shield: { sh: 'round', face: 'wave', rim: LEATHER, boss: IRON },
  highland_targe: { sh: 'round', r: 11.5, face: 'targe', leather: '#6a4426', boss: BRASS },
  highland_chief_targe: { sh: 'round', face: 'targe', leather: '#4a2e1a', boss: SILVER, spike: 1, knot: 1 },
  kite_shield: { sh: 'kite', face: 'split', rim: IRON },
  forest_kite: { sh: 'kite', face: 'wolf', rim: LEATHER },
  forest_knez_shield: { sh: 'kite', face: 'star', rim: GOLD },
  knight_shield: { sh: 'heater', face: 'quarterly', rim: IRON },
  pavise: { sh: 'pavise', face: 'stripe', rim: LEATHER },
  west_tower_pavise: { sh: 'pavise', face: 'chevrony', rim: IRON, foot: 1, big: 1 },
  desert_adarga: { sh: 'heart', face: 'studs', leather: '#b8915a', tassel: '#7a2a1f' },
  desert_emir_shield: { sh: 'heart', face: 'arabesque', leather: '#2f6e5a', tassel: GOLD },
  legion_scutum: { sh: 'tower', face: 'wings', rim: BRONZE },
  heavy_scutum: { sh: 'tower', face: 'eagle', rim: IRON, big: 1 },
};
function shieldPath(c, s) {
  const r = s.r || 12.5;
  switch (s.sh) {
    case 'round': E(c, 16, 16, r, r); break;
    case 'kite': c.beginPath(); c.moveTo(16, 2.5); c.bezierCurveTo(23, 2.5, 26.4, 6, 26, 10.5); c.bezierCurveTo(25, 18, 20, 25, 16, 30.5); c.bezierCurveTo(12, 25, 7, 18, 6, 10.5); c.bezierCurveTo(5.6, 6, 9, 2.5, 16, 2.5); c.closePath(); break;
    case 'heater': c.beginPath(); c.moveTo(5.5, 4); c.lineTo(26.5, 4); c.lineTo(26.5, 13); c.bezierCurveTo(26.5, 21, 21, 26.5, 16, 29.5); c.bezierCurveTo(11, 26.5, 5.5, 21, 5.5, 13); c.closePath(); break;
    case 'pavise': { const w = s.big ? 10.5 : 9.5; c.beginPath(); c.moveTo(16 - w, 4); c.quadraticCurveTo(16, 1.6, 16 + w, 4); c.lineTo(16 + w * 0.94, 28); c.lineTo(16 - w * 0.94, 28); c.closePath(); break; }
    case 'heart': c.beginPath(); c.moveTo(16, 8.4); c.bezierCurveTo(12, 2, 2.6, 4, 3.4, 13); c.bezierCurveTo(4, 20, 10, 26, 16, 29.6); c.bezierCurveTo(22, 26, 28, 20, 28.6, 13); c.bezierCurveTo(29.4, 4, 20, 2, 16, 8.4); c.closePath(); break;
    case 'tower': { const w = s.big ? 10.5 : 9.5; c.beginPath(); c.moveTo(16 - w, 4); c.quadraticCurveTo(16, 2.4, 16 + w, 4); c.lineTo(16 + w, 28); c.quadraticCurveTo(16, 29.6, 16 - w, 28); c.closePath(); break; }
  }
}
function boss(c, x, y, r, col) { E(c, x, y, r, r); P(c, hammered(c,col,x-r,2*r), INK, 0.9); noShadow(c, () => { dot(c, x - r * 0.35, y - r * 0.35, r * 0.35, 'rgba(255,255,255,.55)'); }); }
function shield(c, it, s) {
  const [cA, cB, cC, cD] = (CULTURES[it.culture]?.colors) || ['#8a6a44', '#c9b48a', '#e4dccb', '#5a3a22'];
  const r = s.r || 12.5;
  shieldPath(c, s);
  const base = { planks: s.wood, wicker: s.wood, coil: s.wood, cane: s.wood, targe: s.leather, studs: s.leather, arabesque: s.leather, bands: s.wood }[s.face] || cC;
  P(c, base, INK, 1.4);
  c.save(); shieldPath(c, s); c.clip();
  noShadow(c, () => {
    switch (s.face) {
      case 'planks': for (let x = 6; x < 28; x += 4.2) { L(c, [[x, 2], [x, 30]], shade(s.wood, -0.35), 0.6); L(c, [[x + 1.2, 4], [x + 1.6, 28]], shade(s.wood, 0.15), 0.4); } break;
      case 'wicker': for (let y = 4; y < 29; y += 2.2) for (let x = 3 + ((y / 2.2) % 2) * 2.2; x < 30; x += 4.4) { E(c, x, y, 1.9, 0.9); c.fillStyle = shade(s.wood, -0.18); c.fill(); }
        for (let x = 5; x < 30; x += 4.4) L(c, [[x, 2], [x, 30]], shade(s.wood, -0.45), 0.5); break;
      case 'spiral': { c.fillStyle = cA; for (let k = 0; k < 4; k++) { c.save(); c.translate(16, 16); c.rotate(k * Math.PI / 2); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(4, -2, 9, -8, 3, -14); c.lineTo(9, -14); c.bezierCurveTo(13, -6, 6, -1, 0, 0); c.fill(); c.restore(); } break; }
      case 'bands': for (let x = 6; x < 28; x += 4.2) L(c, [[x, 2], [x, 30]], shade(s.wood, -0.35), 0.6); for (const a of [0, Math.PI / 2]) { c.save(); c.translate(16, 16); c.rotate(a + 0.4); R(c, -r, -1.1, r * 2, 2.2); c.fillStyle = IRON; c.fill(); for (let x = -r + 2; x < r; x += 3.4) dot(c, x, 0, 0.45, '#c9ced1'); c.restore(); } break;
      case 'sunwheel': { E(c, 16, 16, r, r); c.fillStyle = cA; c.fill(); for (let k = 0; k < 6; k++) { c.save(); c.translate(16, 16); c.rotate(k * Math.PI / 3); c.beginPath(); c.moveTo(0, -2.4); c.quadraticCurveTo(5, -6, 2, -11.5); c.lineTo(5.4, -11); c.quadraticCurveTo(7.6, -5, 1.6, -1.6); c.closePath(); c.fillStyle = cC; c.fill(); c.restore(); } break; }
      case 'coil': for (let k = 0; k < 11; k++) { ring(c, 16, 16, 2 + k * 1.05, k % 3 === 2 ? (k % 2 ? s.thread : (s.thread2 || s.thread)) : shade(s.wood, k % 2 ? -0.12 : 0.05), k % 3 === 2 ? 0.8 : 1); }
        for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; L(c, [[16 + Math.cos(a) * 3, 16 + Math.sin(a) * 3], [16 + Math.cos(a) * 13, 16 + Math.sin(a) * 13]], 'rgba(40,20,10,.18)', 0.35); } break;
      case 'cane': for (let k = 0; k < 10; k++) ring(c, 16, 16, 2.2 + k * 1.05, shade(s.wood, k % 2 ? -0.15 : 0.06), 1);
        ring(c, 16, 16, 6.4, s.thread, 1.1); ring(c, 16, 16, 9.6, s.thread, 0.8); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; dot(c, 16 + Math.cos(a) * 8, 16 + Math.sin(a) * 8, 0.5, s.thread); } break;
      case 'rays': E(c, 16, 16, r, r); c.fillStyle = cB; c.fill(); for (let k = 0; k < 12; k++) { c.save(); c.translate(16, 16); c.rotate(k * Math.PI / 6); Pl(c, [[-1, -3], [0, -r], [1, -3]]); c.fillStyle = cA; c.fill(); c.restore(); } break;
      case 'wreath': E(c, 16, 16, r, r); c.fillStyle = cA; c.fill(); for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283; E(c, 16 + Math.cos(a) * 7.6, 16 + Math.sin(a) * 7.6, 0.7, 1.6, a); c.fillStyle = cB; c.fill(); } ring(c, 16, 16, 7.6, shade(cB, -0.2), 0.4); break;
      case 'wave': R(c, 0, 0, 32, 32); c.fillStyle = cA; c.fill(); c.beginPath(); c.moveTo(2, 30); c.lineTo(2, 16); for (let x = 2; x <= 30; x += 4) c.quadraticCurveTo(x + 1, 13.4 + (x % 8 ? 0 : 5.2), x + 4, 16); c.lineTo(30, 30); c.closePath(); c.fillStyle = cC; c.fill(); break;
      case 'targe': for (const rr of [4.4, 7.6, 10.4]) { const n = Math.round(rr * 2.2); for (let k = 0; k < n; k++) { const a = k / n * 6.283; dot(c, 16 + Math.cos(a) * rr, 16 + Math.sin(a) * rr, 0.55, BRASS); } }
        if (s.knot) { ring(c, 16, 16, 6, cB, 1.1); ring(c, 16, 16, 9, cD, 0.9); }
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; E(c, 16 + Math.cos(a) * 9, 16 + Math.sin(a) * 9, 1.6, 1.6); c.fillStyle = BRASS; c.fill(); } break;
      case 'split': R(c, 16, 0, 16, 32); c.fillStyle = cA; c.fill(); R(c, 0, 0, 16, 32); c.fillStyle = cB; c.fill(); Pl(c, [[6, 14], [16, 9], [26, 14], [26, 17], [16, 12], [6, 17]]); c.fillStyle = cC; c.fill(); break;
      case 'wolf': R(c, 0, 0, 32, 32); c.fillStyle = cA; c.fill(); c.beginPath(); c.moveTo(11, 9); c.lineTo(12.6, 13); c.lineTo(15, 12); c.lineTo(17, 12); c.lineTo(19.4, 13); c.lineTo(21, 9); c.lineTo(21.6, 15.4); c.lineTo(19.4, 20); c.lineTo(16, 23.4); c.lineTo(12.6, 20); c.lineTo(10.4, 15.4); c.closePath(); c.fillStyle = cC; c.fill(); dot(c, 14, 16, 0.8, cB); dot(c, 18, 16, 0.8, cB); dot(c, 16, 21.6, 0.9, INK); break;
      case 'star': R(c, 0, 0, 32, 32); c.fillStyle = cD; c.fill(); c.beginPath(); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283 - Math.PI / 2, rr = k % 2 ? 2.8 : 7.6; c.lineTo(16 + Math.cos(a) * rr, 13.4 + Math.sin(a) * rr); } c.closePath(); c.fillStyle = GOLD; c.fill(); dot(c, 16, 13.4, 1.6, cA); break;
      case 'quarterly': for (const [x, y, col] of [[0, 0, cA], [16, 0, cB], [0, 15, cB], [16, 15, cA]]) { R(c, x, y, 16, 15); c.fillStyle = col; c.fill(); }
        c.beginPath(); c.moveTo(10, 8); c.lineTo(12.4, 6); c.lineTo(13, 9); c.lineTo(11, 11); c.closePath(); c.fillStyle = cB; c.fill(); c.beginPath(); c.moveTo(19, 18); c.lineTo(23, 19); c.lineTo(21, 23); c.closePath(); c.fillStyle = cB; c.fill(); break;
      case 'stripe': R(c, 0, 0, 32, 32); c.fillStyle = cA; c.fill(); R(c, 13, 0, 6, 32); c.fillStyle = cB; c.fill(); L(c, [[16, 3], [16, 29]], 'rgba(0,0,0,.35)', 0.8); L(c, [[16.6, 3], [16.6, 29]], 'rgba(255,255,255,.25)', 0.5); break;
      case 'chevrony': R(c, 0, 0, 32, 32); c.fillStyle = cD; c.fill(); for (const y of [9, 16, 23]) { Pl(c, [[4, y + 4], [16, y - 2], [28, y + 4], [28, y + 7], [16, y + 1], [4, y + 7]]); c.fillStyle = cA; c.fill(); } L(c, [[16, 3], [16, 28]], 'rgba(0,0,0,.3)', 0.8); break;
      case 'studs': for (const [x, y] of [[10, 12], [22, 12], [16, 19], [16, 25]]) { E(c, x, y, 1.7, 1.7); c.fillStyle = BRASS; c.fill(); ring(c, x, y, 2.4, '#7a5a3a', 0.5); }
        c.beginPath(); c.moveTo(16, 9); c.lineTo(16, 27); c.strokeStyle = shade(s.leather, -0.3); c.lineWidth = 0.6; c.stroke(); break;
      case 'arabesque': for (const [x, y] of [[10, 13], [22, 13]]) { ring(c, x, y, 3.2, GOLD, 0.6); ring(c, x, y, 1.6, GOLD, 0.5); }
        c.beginPath(); c.moveTo(9.6, 20); c.quadraticCurveTo(16, 15, 22.4, 20); c.quadraticCurveTo(16, 28, 9.6, 20); c.strokeStyle = GOLD; c.lineWidth = 0.6; c.stroke();
        c.beginPath(); c.arc(16, 22, 2.2, 0.5, 5.8); c.strokeStyle = GOLD; c.lineWidth = 0.9; c.stroke(); break;
      case 'wings': R(c, 0, 0, 32, 32); c.fillStyle = cA; c.fill(); for (const d of [-1, 1]) { c.beginPath(); c.moveTo(16 + d * 2.6, 13); c.quadraticCurveTo(16 + d * 8, 9, 16 + d * 8.6, 5); c.quadraticCurveTo(16 + d * 6, 11, 16 + d * 8.8, 12.6); c.quadraticCurveTo(16 + d * 6, 14.6, 16 + d * 2.6, 15); c.fill(); c.fillStyle = cB; c.fill(); c.fillStyle = cA;
        Pl(c, [[16 + d * 2, 19], [16 + d * 7, 22], [16 + d * 5, 22.6], [16 + d * 8, 26.6], [16 + d * 2.4, 21.6]]); c.fillStyle = cB; c.fill(); c.fillStyle = cA; } break;
      case 'eagle': R(c, 0, 0, 32, 32); c.fillStyle = cA; c.fill(); c.fillStyle = cB;
        c.beginPath(); c.moveTo(16, 6.4); c.quadraticCurveTo(18, 7, 17.4, 9.6); c.lineTo(19.6, 10); c.quadraticCurveTo(24, 6.4, 26.6, 8.4); c.quadraticCurveTo(24, 10, 25.4, 12.4); c.quadraticCurveTo(22, 12, 20.6, 15); c.lineTo(18.4, 20); c.lineTo(20, 24); c.lineTo(16, 22.4); c.lineTo(12, 24); c.lineTo(13.6, 20); c.lineTo(11.4, 15); c.quadraticCurveTo(10, 12, 6.6, 12.4); c.quadraticCurveTo(8, 10, 5.4, 8.4); c.quadraticCurveTo(8, 6.4, 12.4, 10); c.lineTo(14.6, 9.6); c.quadraticCurveTo(14, 7, 16, 6.4); c.closePath(); c.fill(); break;
    }
    const glow=c.createRadialGradient(10,9,1,16,16,14);
    glow.addColorStop(0,'#fff3d535'); glow.addColorStop(.64,'#fff8df00'); glow.addColorStop(1,'#180e1a80');
    c.fillStyle=glow; c.fillRect(0,0,32,32);
    if(s.sh==='round') {
      ring(c,16,16,r-1.3,'#edd2a575',.32);
      for(let i=0;i<12;i++){
        const a=Math.PI*i/6;
        dot(c,16+(r-1.6)*Math.sin(a),16+(r-1.6)*Math.cos(a),.33,'#1a0c15a0');
      }
    }
  });
  c.restore();
  if (s.rim) { shieldPath(c, s); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke(); shieldPath(c, s); c.strokeStyle = hammered(c,s.rim,3,26); c.lineWidth = 1.3; c.stroke(); }
  if (s.studs) for (let k = 0; k < s.studs; k++) { const a = k / s.studs * 6.283; dot(c, 16 + Math.cos(a) * (r - 0.4), 16 + Math.sin(a) * (r - 0.4), 0.55, GOLD); }
  if (s.boss) {
    const br = s.bossR || 3.2, by = s.sh === 'kite' ? 13 : s.sh === 'pavise' || s.sh === 'tower' || s.sh === 'heater' ? 15.5 : 16;
    if (s.sh === 'round' || s.sh === 'tower') boss(c, 16, by, br, s.boss);
    if (s.bosses) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; boss(c, 16 + Math.cos(a) * 7.4, 16 + Math.sin(a) * 7.4, 1.3, s.boss); }
    if (s.spike) { Pl(c, [[14.8, 16], [16, 8.6], [17.2, 16]]); P(c, SILVER, INK, 0.7); }
  }
  if (s.sh === 'tower' && !s.boss) { E(c, 16, 16, 2.6, 3.4); P(c, s.rim, INK, 0.9); noShadow(c, () => dot(c, 15, 14.6, 0.9, 'rgba(255,255,255,.5)')); }
  if (s.sh === 'pavise') noShadow(c, () => L(c, [[16, 3.4], [16, 28]], 'rgba(0,0,0,.25)', 0.5));
  if (s.foot) { Pl(c, [[9, 28], [10, 31], [11, 28]]); P(c, IRON, INK, 0.6); Pl(c, [[21, 28], [22, 31], [23, 28]]); P(c, IRON, INK, 0.6); }
  if (s.tassel) noShadow(c, () => { for (const x of [6, 26]) for (let k = 0; k < 4; k++) L(c, [[x, 22 - (x < 16 ? 4 : 4)], [x + (x < 16 ? -1 : 1) * (0.6 + k * 0.4), 27 + k * 0.6]], s.tassel, 0.6); });
}

// =====================================================================================
// Headgear, front view. A dome (or cloth form) plus parts: nasal, spectacles, cheek plates,
// mask, aventail, crest, horns, tuğ, fur brim, turban wrap. Brow line at y = 15.
// =====================================================================================
const HEAD = {
  hood: { d: 'hood', col: '#7a5a3a', tail: 1 },
  straw_hat: { d: 'straw', col: '#d8bf7a', band: '#7a3a1f' },
  leather_cap: { d: 'cap', col: LEATHER, seams: 1, flaps: 1 },
  padded_coif: { d: 'padded', col: '#e0d6bc', ties: 1 },
  steppe_cap: { d: 'bork', col: '#a3261f', fur: '#8a6a44' },
  forest_cap: { d: 'kalpak', col: '#3f5a2e', fur: '#5a4030' },
  highland_bonnet: { d: 'bonnet', col: '#2a3a5a', band: 'check', pom: '#a33a2a' },
  highland_crested_cap: { d: 'bonnet', col: '#2f4a2e', band: 'check', feather: '#e8e2d6', brooch: SILVER },
  desert_turban: { d: 'turban', col: '#e8dcc0', wrap: '#d8c39a', tailc: '#d8c39a' },
  desert_war_turban: { d: 'turban', col: '#2f6e5a', wrap: '#2f6e5a', point: 1, veil: '#2f6e5a' },
  west_coif: { d: 'coif', col: '#9aa2a6' },
  mail_hood: { d: 'coif', col: '#8a9296', cape: 1, lace: LEATHER },
  nasal_helm: { d: 'cone', nasal: 1 },
  kettle_hat: { d: 'kettle', rivets: 1 },
  north_cap: { d: 'cone', bands: 1, tall: 2 },
  north_helm: { d: 'round', spect: 1, av: 1 },
  north_spectacle_helm: { d: 'round', spect: 1, av: 1, brows: BRONZE, ridge: BRONZE },
  hassa_helm: { d: 'round', spect: 1, av: 'face', brows: GOLD, ridge: GOLD, plume: '#2e4a6b', band: GOLD },
  steppe_helm: { d: 'tolga', av: 1, spike: 1, band: BRONZE },
  khan_helm: { d: 'tolga', av: 'face', spike: 1, gilt: 1, band: GOLD, tassel: '#a3261f' },
  steppe_fur_helm: { d: 'tolga', fur: '#7a5a3a', spike: 1, plume: '#c49a3a', av: 1 },
  gok_tug_helm: { d: 'tolga', tall: 3, cheeks: 1, av: 1, spike: 1, tug: '#efe8d8', band: GOLD, enamel: '#1f5f63' },
  great_helm: { d: 'bucket', cross: 1 },
  crest_helm: { d: 'sugar', cross: 1, crest: 'wings', mantle: '#7a1f1f', band: GOLD },
  west_bascinet: { d: 'bascinet', av: 1 },
  desert_helm: { d: 'cone', wrap: '#e8dcc0', nasal: 1, av: 1 },
  emir_helm: { d: 'cone', tall: 2, wrap: '#2f6e5a', nasal: 1, av: 1, gilt: 1, band: GOLD, plume: '#a8452a' },
  sultan_helm: { d: 'cone', tall: 3, flutes: 1, cheeks: 1, av: 1, gilt: 1, band: GOLD, plume: '#efe6d2', feathers: 1 },
  legion_helm: { d: 'legion', cheeks: 1, studs: BRONZE },
  centurion_helm: { d: 'legion', cheeks: 1, studs: GOLD, crest: 'trans', crestc: '#a3261f' },
  cataphract_helm: { d: 'round', mask: SILVER, av: 1, band: GOLD, spike: 1 },
  empire_ridge_helm: { d: 'ridge', cheeks: 1, nasal: 1, gilt: 1, gems: 1 },
  forest_helm: { d: 'onion', av: 1 },
  knez_helm: { d: 'onion', av: 1, nasal: 1, band: GOLD, plaque: 1 },
  grand_knez_helm: { d: 'onion', av: 1, gilt: 1, band: GOLD, plaque: 1, half: 1, plume: '#b8442c' },
  highland_helm: { d: 'round', ridge: 1, strap: 1 },
  chief_helm: { d: 'round', horns: 'bull', nasal: 1 },
  high_chief_helm: { d: 'round', horns: 'ram', band: GOLD, av: 1, cheeks: 1 },
};
function domePath(c, h) {
  const t = h.tall || 0;
  c.beginPath();
  switch (h.d) {
    case 'round': c.moveTo(8, 15.6); c.bezierCurveTo(7.6, 8, 11, 4.4, 16, 4.4); c.bezierCurveTo(21, 4.4, 24.4, 8, 24, 15.6); break;
    case 'cone': c.moveTo(8.4, 15.6); c.bezierCurveTo(9, 11, 13, 6 - t, 16, 2.4 - t); c.bezierCurveTo(19, 6 - t, 23, 11, 23.6, 15.6); break;
    case 'tolga': c.moveTo(8.4, 15.6); c.bezierCurveTo(8.4, 10, 12.4, 6.6 - t, 15.2, 2 - t); c.lineTo(16.8, 2 - t); c.bezierCurveTo(19.6, 6.6 - t, 23.6, 10, 23.6, 15.6); break;
    case 'onion': c.moveTo(8.6, 15.6); c.bezierCurveTo(7, 11, 10.4, 8.4, 13.4, 6.6); c.quadraticCurveTo(15.4, 5, 16, 1.6); c.quadraticCurveTo(16.6, 5, 18.6, 6.6); c.bezierCurveTo(21.6, 8.4, 25, 11, 23.4, 15.6); break;
    case 'kettle': c.moveTo(9.4, 15); c.bezierCurveTo(9.4, 8, 12, 5.4, 16, 5.4); c.bezierCurveTo(20, 5.4, 22.6, 8, 22.6, 15); break;
    case 'legion': c.moveTo(8.4, 15.6); c.bezierCurveTo(7.8, 8, 11.4, 4.6, 16, 4.6); c.bezierCurveTo(20.6, 4.6, 24.2, 8, 23.6, 15.6); break;
    case 'ridge': c.moveTo(8.4, 15.6); c.bezierCurveTo(7.8, 7, 12, 3.6, 16, 3.4); c.bezierCurveTo(20, 3.6, 24.2, 7, 23.6, 15.6); break;
    case 'bascinet': c.moveTo(8.6, 15.6); c.bezierCurveTo(8.6, 10, 12.6, 5, 16, 2.4); c.bezierCurveTo(19.4, 5, 23.4, 10, 23.4, 15.6); break;
  }
  c.closePath();
}
function helm(c, it, h) {
  const m = h.gilt ? '#c9b47a' : metalOf(it), [cA, cB, cC] = (CULTURES[it.culture]?.colors) || ['#7a6a4a', '#c9b48a', '#e4dccb'];
  const dark = '#1e1b18';
  // --- cloth and fur forms (no metal dome) ---
  if (h.d === 'hood') {
    c.beginPath(); c.moveTo(4, 30); c.bezierCurveTo(5, 22, 7, 18, 8.4, 12); c.bezierCurveTo(9, 5, 12.6, 3, 16, 3); c.bezierCurveTo(19.4, 3, 23, 5, 23.6, 12); c.bezierCurveTo(25, 18, 27, 22, 28, 30); c.closePath(); P(c, h.col, INK, 1.2);
    E(c, 16, 15.6, 5, 6.4); P(c, dark, INK, 0.8);
    noShadow(c, () => { L(c, [[10.4, 10], [11, 24]], shade(h.col, -0.25), 0.6); L(c, [[21.6, 10], [21, 24]], shade(h.col, -0.25), 0.6); L(c, [[6, 27], [26, 27]], shade(h.col, -0.3), 0.6); for (const x of [9, 14, 19, 24]) L(c, [[x, 28], [x + 1, 30]], shade(h.col, -0.3), 0.5); });
    if (h.tail) { c.beginPath(); c.moveTo(21, 5); c.quadraticCurveTo(27, 2, 29, 8); c.quadraticCurveTo(27, 5.4, 22, 7.6); c.closePath(); P(c, h.col, INK, 0.8); }
    return;
  }
  if (h.d === 'straw') {
    E(c, 16, 19, 14, 5.2); P(c, h.col, INK, 1.2);
    noShadow(c, () => { for (let k = 1; k < 4; k++) { c.beginPath(); c.ellipse(16, 19, 14 - k * 3, 5.2 - k * 1.1, 0, 0, Math.PI * 2); c.strokeStyle = shade(h.col, -0.2); c.lineWidth = 0.4; c.stroke(); } });
    c.beginPath(); c.moveTo(9.6, 18.4); c.bezierCurveTo(9.6, 9, 12, 7, 16, 7); c.bezierCurveTo(20, 7, 22.4, 9, 22.4, 18.4); c.quadraticCurveTo(16, 20.4, 9.6, 18.4); P(c, shade(h.col, 0.05), INK, 1.1);
    noShadow(c, () => { for (let y = 9; y < 17; y += 1.6) L(c, [[10.2, y], [21.8, y]], shade(h.col, -0.2), 0.4); });
    R(c, 9.7, 15, 12.6, 2.4); P(c, h.band, INK, 0.6); return;
  }
  if (h.d === 'cap' || h.d === 'padded') {
    if (h.flaps) for (const d of [-1, 1]) { c.beginPath(); c.moveTo(16 + d * 7.6, 14); c.lineTo(16 + d * 8.2, 22); c.quadraticCurveTo(16 + d * 6.4, 24, 16 + d * 5, 22); c.lineTo(16 + d * 5, 15); c.closePath(); P(c, shade(h.col, -0.08), INK, 0.9); }
    if (h.ties) for (const d of [-1, 1]) L(c, [[16 + d * 7, 18], [16 + d * 4, 27], [16 + d * 2, 28]], '#c9b48a', 0.8);
    c.beginPath(); c.moveTo(7.6, 18); c.bezierCurveTo(6.6, 9, 10.6, 5, 16, 5); c.bezierCurveTo(21.4, 5, 25.4, 9, 24.4, 18); c.quadraticCurveTo(16, 15.6, 7.6, 18); c.closePath(); P(c, h.col, INK, 1.2);
    c.save(); c.beginPath(); c.moveTo(7.6, 18); c.bezierCurveTo(6.6, 9, 10.6, 5, 16, 5); c.bezierCurveTo(21.4, 5, 25.4, 9, 24.4, 18); c.closePath(); c.clip();
    noShadow(c, () => {
      if (h.seams) { for (const x of [12, 16, 20]) { c.beginPath(); c.moveTo(16, 5); c.quadraticCurveTo(x + (x - 16) * 0.4, 10, x, 18); c.strokeStyle = shade(h.col, -0.35); c.lineWidth = 0.5; c.stroke(); } }
      if (h.d === 'padded') for (let k = -8; k < 10; k += 2.4) { L(c, [[8 + k, 4], [16 + k, 18]], shade(h.col, -0.2), 0.45); L(c, [[24 - k, 4], [16 - k, 18]], shade(h.col, -0.2), 0.45); }
      E(c, 12.4, 9, 3, 2.2); c.fillStyle = 'rgba(255,255,255,.12)'; c.fill();
    }); c.restore();
    E(c, 16, 5.2, 1, 0.7); P(c, shade(h.col, -0.2), INK, 0.5); return;
  }
  if (h.d === 'bork' || h.d === 'kalpak') {
    if (h.d === 'bork') { c.beginPath(); c.moveTo(9.6, 16); c.bezierCurveTo(9.4, 8, 12, 2.4, 17, 2); c.quadraticCurveTo(21, 2.4, 22.4, 7); c.lineTo(22.4, 16); c.closePath(); P(c, h.col, INK, 1.2); noShadow(c, () => { L(c, [[16, 2.4], [15, 15]], shade(h.col, -0.3), 0.5); dot(c, 17, 2.2, 0.9, GOLD); }); }
    else { E(c, 16, 6.4, 7, 2.6); P(c, h.col, INK, 1); noShadow(c, () => { L(c, [[9.6, 6.4], [22.4, 6.4]], GOLD, 0.5); L(c, [[16, 3.8], [16, 9]], GOLD, 0.5); }); }
    if (h.d === 'kalpak') { c.beginPath(); c.moveTo(7.6, 22); c.lineTo(8.6, 7); c.quadraticCurveTo(16, 9.4, 23.4, 7); c.lineTo(24.4, 22); c.quadraticCurveTo(16, 24, 7.6, 22); c.closePath(); P(c, h.fur, INK, 1.2); }
    else { c.beginPath(); c.moveTo(7, 21); c.bezierCurveTo(6, 15, 8, 12, 16, 12); c.bezierCurveTo(24, 12, 26, 15, 25, 21); c.quadraticCurveTo(16, 23, 7, 21); c.closePath(); P(c, h.fur, INK, 1.2); }
    noShadow(c, () => { const y0 = h.d === 'kalpak' ? 8.4 : 13, yr = h.d === 'kalpak' ? 13 : 8; for (let k = 0; k < (h.d === 'kalpak' ? 44 : 26); k++) { const x = 7.8 + (k * 7.13) % 16.6, y = y0 + (k * 3.7) % yr; L(c, [[x, y], [x + 0.6, y + 1.4]], shade(h.fur, k % 2 ? -0.35 : 0.25), 0.5); } });
    return;
  }
  if (h.d === 'bonnet') {
    // a soft wool bonnet: wide flat crown leaning to one side over a checked band
    c.beginPath(); c.moveTo(7.4, 18); c.bezierCurveTo(4.6, 15, 4.4, 11.4, 9, 9.4); c.bezierCurveTo(14, 7.4, 23, 7.4, 26.6, 10.6); c.bezierCurveTo(28.6, 12.6, 27, 16.6, 24.6, 18); c.closePath(); P(c, h.col, INK, 1.2);
    noShadow(c, () => { E(c, 12, 10.6, 4.6, 1.6, -0.1); c.fillStyle = 'rgba(255,255,255,.12)'; c.fill(); L(c, [[9, 15], [24, 15.4]], shade(h.col, -0.3), 0.5); });
    R(c, 8, 17, 16, 3.6); P(c, '#2a2a2a', INK, 0.8);
    noShadow(c, () => { for (let r = 0; r < 3; r++) for (let x = 8 + (r % 2) * 1.2; x < 23.8; x += 2.4) { R(c, x, 17 + r * 1.2, 1.2, 1.2); c.fillStyle = r === 1 ? '#a33a2a' : '#e8e2d6'; c.fill(); } });
    if (h.pom) { E(c, 17, 7.6, 2.2, 1.8); P(c, h.pom, INK, 0.8); noShadow(c, () => { for (let k = 0; k < 6; k++) L(c, [[17, 7.6], [17 + Math.cos(k) * 1.8, 7.6 + Math.sin(k) * 1.5]], shade(h.pom, -0.3), 0.3); }); }
    if (h.feather) {
      for (const [dx, col, lean] of [[0, h.feather, 1], [-1.6, '#2a2420', 0.6]]) { c.beginPath(); c.moveTo(21.6 + dx, 17); c.bezierCurveTo(22 + dx, 11, 24 + dx * lean, 5, 26 + dx * lean, 1.2); c.bezierCurveTo(26.4 + dx, 5.4, 25 + dx, 11, 23 + dx, 17); c.closePath(); P(c, col, INK, 0.6); noShadow(c, () => L(c, [[22.2 + dx, 16.6], [25.6 + dx * lean, 2]], col === '#2a2420' ? '#5a5048' : '#9a9a94', 0.35)); }
      E(c, 22.4, 17.6, 1.8, 1.8); P(c, h.brooch, INK, 0.7); noShadow(c, () => dot(c, 22.4, 17.6, 0.7, '#2f6e5a'));
    }
    return;
  }
  if (h.d === 'turban') {
    if (h.point) { c.beginPath(); c.moveTo(12, 8); c.quadraticCurveTo(15, 3, 16, 0.6); c.quadraticCurveTo(17, 3, 20, 8); c.closePath(); P(c, metalOf(it), INK, 1); }
    if (h.tailc) { c.beginPath(); c.moveTo(22, 10); c.quadraticCurveTo(28, 15, 26, 27); c.lineTo(23.4, 26); c.quadraticCurveTo(24.6, 16, 20.6, 12); c.closePath(); P(c, h.tailc, INK, 0.9); }
    E(c, 16, 10.6, 9.6, 6.4); P(c, h.wrap, INK, 1.2);
    c.save(); E(c, 16, 10.6, 9.6, 6.4); c.clip();
    noShadow(c, () => { for (let k = -3; k < 5; k++) { c.beginPath(); c.moveTo(5, 6 + k * 2.6); c.quadraticCurveTo(16, 11 + k * 2.6 - 5, 27, 9 + k * 2.6); c.strokeStyle = shade(h.wrap, -0.22); c.lineWidth = 0.6; c.stroke(); } }); c.restore();
    R(c, 8, 15, 16, 2); P(c, shade(h.wrap, -0.1), INK, 0.8);
    if (h.veil) { c.beginPath(); c.moveTo(8.2, 17); c.lineTo(23.8, 17); c.lineTo(23, 27); c.quadraticCurveTo(16, 29.4, 9, 27); c.closePath(); P(c, h.veil, INK, 1); R(c, 11, 17.4, 10, 2.4); P(c, dark, INK, 0.5); noShadow(c, () => { dot(c, 13.4, 18.6, 0.6, '#d8c39a'); dot(c, 18.6, 18.6, 0.6, '#d8c39a'); L(c, [[9, 22], [23, 22]], shade(h.veil, -0.3), 0.5); }); }
    else { E(c, 16, 21, 5.4, 4.4); P(c, dark, INK, 0.6); }
    noShadow(c, () => dot(c, 16, 9, 1.1, h.d === 'turban' && !h.veil ? '#2f6e5a' : GOLD));
    return;
  }
  if (h.d === 'coif') {
    if (h.cape) { c.beginPath(); c.moveTo(3, 30); c.quadraticCurveTo(6, 22, 9, 20); c.lineTo(23, 20); c.quadraticCurveTo(26, 22, 29, 30); c.closePath(); P(c, h.col, INK, 1.1); mailTex(c, 3, 20, 29, 30, h.col); }
    c.beginPath(); c.moveTo(6.6, 27); c.bezierCurveTo(6, 16, 7.6, 4, 16, 4); c.bezierCurveTo(24.4, 4, 26, 16, 25.4, 27); c.closePath(); P(c, h.col, INK, 1.2);
    mailTex(c, 6, 4, 26, 27, h.col, 1);
    E(c, 16, 16.4, 5.2, 6); P(c, dark, INK, 0.9);
    if (h.lace) { L(c, [[9.4, 10], [22.6, 10]], h.lace, 1.1); noShadow(c, () => { for (let x = 10; x < 22.6; x += 1.8) L(c, [[x, 9.4], [x + 0.9, 10.6]], shade(h.lace, -0.3), 0.4); }); }
    return;
  }
  // --- metal helmets ---
  if (h.mantle) { c.beginPath(); c.moveTo(9, 8); c.bezierCurveTo(2, 12, 4, 22, 2.4, 28); c.quadraticCurveTo(6, 24, 8, 27); c.lineTo(9, 14); c.moveTo(23, 8); c.bezierCurveTo(30, 12, 28, 22, 29.6, 28); c.quadraticCurveTo(26, 24, 24, 27); c.lineTo(23, 14); P(c, h.mantle, INK, 0.9); }
  if (h.av) {
    c.beginPath(); c.moveTo(8.2, 15); c.bezierCurveTo(6.4, 20, 6.4, 25, 7, 28.4); c.quadraticCurveTo(16, 30.4, 25, 28.4); c.bezierCurveTo(25.6, 25, 25.6, 20, 23.8, 15); c.closePath(); P(c, '#8a9296', INK, 1.1);
    mailTex(c, 6.4, 15, 25.6, 29.6, '#8a9296');
    if (h.av === 'face') { mailTex(c, 10, 15, 22, 27, '#8a9296'); noShadow(c, () => { R(c, 11.4, 16.6, 9.2, 1.6); c.fillStyle = dark; c.fill(); }); }
    else { E(c, 16, 20, 4.6, 5.2); P(c, dark, INK, 0.8); }
  }
  if (h.d === 'legion') {
    c.beginPath(); c.moveTo(6.6, 16); c.quadraticCurveTo(4.4, 19, 3.4, 22); c.lineTo(28.6, 22); c.quadraticCurveTo(27.6, 19, 25.4, 16); c.closePath(); P(c, shade(m, -0.1), INK, 1);
    E(c, 16, 20.6, 5, 5.6); P(c, dark, INK, 0.8);
  }
  if (h.d === 'kettle') { E(c, 16, 15.4, 13.6, 3.8); P(c, shade(m, -0.08), INK, 1.2); noShadow(c, () => { c.beginPath(); c.ellipse(16, 15.4, 12.4, 3, 0, 0.1, Math.PI - 0.1); c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 0.5; c.stroke(); }); }
  if (h.d === 'bucket' || h.d === 'sugar') {
    c.beginPath(); if (h.d === 'bucket') { c.moveTo(8, 27.6); c.lineTo(8, 6.6); c.quadraticCurveTo(16, 3.6, 24, 6.6); c.lineTo(24, 27.6); } else { c.moveTo(8, 27.6); c.lineTo(8, 10.6); c.quadraticCurveTo(9.6, 4, 16, 1.6); c.quadraticCurveTo(22.4, 4, 24, 10.6); c.lineTo(24, 27.6); }
    c.quadraticCurveTo(16, 29.4, 8, 27.6); c.closePath(); P(c, hammered(c,m,8,16), INK, 1.3);
    noShadow(c, () => { L(c, [[9.4, 8], [9.6, 27]], 'rgba(255,255,255,.3)', 0.8); L(c, [[22.6, 8], [22.4, 27]], 'rgba(0,0,0,.2)', 1);
      for (const d of [-1, 1]) { R(c, 16 + (d < 0 ? -6.6 : 1.2), 13, 5.4, 1.3); c.fillStyle = dark; c.fill(); }
      if (h.cross) { L(c, [[16, h.d === 'bucket' ? 5 : 2.6], [16, 27.6]], shade(m, -0.3), 1.6); L(c, [[8.4, 13.6], [23.6, 13.6]], shade(m, -0.3), 1); L(c, [[16, 5], [16, 27.6]], h.band || shade(m, 0.2), 0.7); }
      for (let k = 0; k < 6; k++) dot(c, 18.6 + (k % 3) * 1.4, 19.6 + Math.floor(k / 3) * 1.6, 0.42, dark);
      for (let k = 0; k < 6; k++) dot(c, 10.6 + (k % 3) * 1.4, 19.6 + Math.floor(k / 3) * 1.6, 0.42, dark);
      L(c, [[8, 10.6], [24, 10.6]], shade(m, -0.25), 0.5); });
    if (h.crest === 'wings') for (const d of [-1, 1]) { c.beginPath(); c.moveTo(16 + d * 1.2, 3); c.bezierCurveTo(16 + d * 6, 0, 16 + d * 12, 0.4, 16 + d * 14, -1); c.lineTo(16 + d * 12, 2); c.lineTo(16 + d * 14, 3); c.lineTo(16 + d * 11, 5.4); c.lineTo(16 + d * 12.6, 6.6); c.quadraticCurveTo(16 + d * 6, 7, 16 + d * 1.4, 5.4); c.closePath(); P(c, cB, INK, 0.8); }
    if (h.band) { E(c, 16, 2.6, 2.6, 1.2); P(c, h.band, INK, 0.6); }
    return;
  }
  domePath(c, h); P(c, hammered(c,m,6,20), INK, 1.3);
  c.save(); domePath(c, h); c.clip();
  noShadow(c, () => {
    E(c, 12.2, 8.4, 3.4, 5.6, -0.3); c.fillStyle = 'rgba(255,255,255,.22)'; c.fill();
    E(c, 21.4, 12, 3.6, 6); c.fillStyle = 'rgba(0,0,0,.14)'; c.fill();
    if (h.bands) for (const x of [12, 16, 20]) { c.beginPath(); c.moveTo(16, 0); c.quadraticCurveTo(x + (x - 16) * 0.5, 8, x + (x - 16) * 0.4, 16); c.strokeStyle = shade(m, -0.35); c.lineWidth = 1.4; c.stroke(); for (let y = 6; y < 15; y += 3) dot(c, x + (x - 16) * 0.35 * (y / 15), y, 0.4, '#d8dde0'); }
    if (h.ridge) { L(c, [[16, 0], [16, 16]], h.ridge === 1 ? shade(m, -0.3) : h.ridge, 1.5); L(c, [[16.5, 1], [16.5, 16]], 'rgba(255,255,255,.3)', 0.4); }
    if (h.d === 'ridge') { L(c, [[16, 2], [16, 16]], h.gilt ? GOLD : shade(m, -0.3), 2); if (h.gems) for (const y of [6, 10]) dot(c, 16, y, 0.8, '#a3261f'); }
    if (h.flutes) for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(16, -2); c.quadraticCurveTo(16 + k * 1.6, 8, 16 + k * 2.2, 16); c.strokeStyle = shade(m, -0.25); c.lineWidth = 0.5; c.stroke(); }
    if (h.studs) { L(c, [[7, 11.6], [25, 11.6]], h.studs, 0.9); for (const x of [10, 16, 22]) dot(c, x, 8.4, 0.9, h.studs); }
    if (h.enamel) for (const y of [8.6, 11.6]) L(c, [[6, y], [26, y]], h.enamel, 1);
  });
  c.restore();
  if (h.wrap) { c.beginPath(); c.moveTo(7.4, 16.4); c.quadraticCurveTo(16, 18, 24.6, 16.4); c.lineTo(24.2, 11.8); c.quadraticCurveTo(16, 9.4, 7.8, 11.8); c.closePath(); P(c, h.wrap, INK, 1); noShadow(c, () => { for (const y of [13, 14.8]) { c.beginPath(); c.moveTo(8, y); c.quadraticCurveTo(16, y + 1.4 - 2, 24, y + 0.4); c.strokeStyle = shade(h.wrap, -0.25); c.lineWidth = 0.5; c.stroke(); } }); }
  // brow band
  const browCol = h.band || shade(m, -0.15);
  if (!h.wrap && h.d !== 'kettle') { c.beginPath(); c.moveTo(7.8, 16); c.quadraticCurveTo(16, 17.4, 24.2, 16); c.lineTo(24.1, 14); c.quadraticCurveTo(16, 15.4, 7.9, 14); c.closePath(); P(c, browCol, INK, 0.8); if (h.d !== 'legion' && h.d !== 'bascinet') noShadow(c, () => { for (const x of [10, 13, 19, 22]) dot(c, x, 15.1, 0.35, INK); }); }
  if (h.plaque) { Pl(c, [[13.6, 15.4], [16, 11], [18.4, 15.4]]); P(c, GOLD, INK, 0.6); noShadow(c, () => dot(c, 16, 13.8, 0.6, '#a33a2a')); }
  if (h.d === 'bascinet') {
    c.beginPath(); c.moveTo(9, 15.2); c.bezierCurveTo(9.6, 20, 12, 25, 16, 26); c.bezierCurveTo(20, 25, 22.4, 20, 23, 15.2); c.quadraticCurveTo(16, 13.4, 9, 15.2); P(c, shade(m, 0.05), INK, 1.1);
    noShadow(c, () => { for (const d of [-1, 1]) { R(c, 16 + (d < 0 ? -5 : 1), 17, 4, 1.1); c.fillStyle = dark; c.fill(); } L(c, [[16, 15], [16, 26]], 'rgba(255,255,255,.35)', 0.6); for (const [x, y] of [[13.6, 21], [18.4, 21], [14.6, 23], [17.4, 23], [16, 22.4]]) dot(c, x, y, 0.4, dark); });
  }
  if (!h.av && !['bascinet', 'legion'].includes(h.d)) { E(c, 16, 20, 5.2, 4.4); P(c, dark, INK, 0.6); }
  if (h.mask) { c.beginPath(); c.moveTo(10.4, 16); c.quadraticCurveTo(16, 15, 21.6, 16); c.bezierCurveTo(22, 21, 20, 26, 16, 26.6); c.bezierCurveTo(12, 26, 10, 21, 10.4, 16); P(c, h.mask, INK, 1);
    noShadow(c, () => { for (const d of [-1, 1]) { E(c, 16 + d * 2.6, 18.6, 1.4, 0.6); c.fillStyle = dark; c.fill(); L(c, [[16 + d * 4.2, 17.6], [16 + d * 1.2, 17.8]], shade(h.mask, -0.3), 0.5); } L(c, [[16, 18.4], [15.4, 22], [16.6, 22]], shade(h.mask, -0.3), 0.5); L(c, [[14.6, 24], [17.4, 24]], dark, 0.7); }); }
  if (h.half) { c.beginPath(); c.moveTo(10, 15.6); c.quadraticCurveTo(16, 14.6, 22, 15.6); c.lineTo(21.4, 20.4); c.quadraticCurveTo(16, 19.4, 10.6, 20.4); c.closePath(); P(c, GOLD, INK, 0.9); noShadow(c, () => { for (const d of [-1, 1]) { E(c, 16 + d * 2.6, 17.4, 1.5, 0.7); c.fillStyle = dark; c.fill(); } L(c, [[16, 16], [16, 20]], shade(GOLD, -0.3), 0.8); }); }
  if (h.nasal) { R(c, 15.2, 15, 1.6, 7.4); P(c, h.gilt ? GOLD : shade(m, -0.05), INK, 0.8); }
  if (h.spect) { for (const d of [-1, 1]) { c.beginPath(); c.ellipse(16 + d * 2.9, 18, 2.5, 2, 0, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.strokeStyle = shade(m, -0.05); c.lineWidth = 1; c.stroke(); }
    R(c, 15.3, 15.4, 1.4, 6.4); P(c, shade(m, -0.05), INK, 0.7); }
  if (h.brows) for (const d of [-1, 1]) { c.beginPath(); c.moveTo(16, 15.6); c.quadraticCurveTo(16 + d * 4, 13.6, 16 + d * 7.4, 15.4); c.strokeStyle = INK; c.lineWidth = 1.7; c.stroke(); c.strokeStyle = h.brows; c.lineWidth = 0.9; c.stroke(); }
  if (h.cheeks) for (const d of [-1, 1]) { c.beginPath(); c.moveTo(16 + d * 7.6, 15.6); c.quadraticCurveTo(16 + d * 8.6, 21, 16 + d * 6.6, 26); c.quadraticCurveTo(16 + d * 4.4, 24, 16 + d * 4.6, 18.6); c.lineTo(16 + d * 5.4, 16); c.closePath(); P(c, h.gilt ? '#c9b47a' : shade(m, -0.05), INK, 0.9); noShadow(c, () => dot(c, 16 + d * 6.4, 18.6, 0.5, h.studs || (h.gilt ? GOLD : INK))); }
  if (h.strap) L(c, [[8.6, 16], [11, 24], [21, 24], [23.4, 16]], LEATHER, 0.9);
  if (h.fur) { c.beginPath(); c.moveTo(6.6, 18); c.bezierCurveTo(6, 13, 9, 11.6, 16, 11.6); c.bezierCurveTo(23, 11.6, 26, 13, 25.4, 18); c.quadraticCurveTo(16, 16.4, 6.6, 18); c.closePath(); P(c, h.fur, INK, 1.1); noShadow(c, () => { for (let k = 0; k < 20; k++) { const x = 7 + (k * 7.13) % 18, y = 12.4 + (k * 3.7) % 4.6; L(c, [[x, y], [x + 0.6, y + 1.2]], shade(h.fur, k % 2 ? -0.35 : 0.25), 0.5); } }); }
  // top: spike, plume, tuğ, crest, horns
  const topY = h.d === 'tolga' ? 2 - (h.tall || 0) : h.d === 'cone' ? 2.4 - (h.tall || 0) : h.d === 'onion' ? 1.6 : 4.4;
  if (h.horns === 'bull') for (const d of [-1, 1]) { c.beginPath(); c.moveTo(16 + d * 6.4, 9); c.bezierCurveTo(16 + d * 11, 8, 16 + d * 13.4, 4, 16 + d * 12.6, -0.4); c.bezierCurveTo(16 + d * 11.4, 3, 16 + d * 9.6, 5, 16 + d * 6, 6); c.closePath(); P(c, '#e4dcc8', INK, 0.9); noShadow(c, () => L(c, [[16 + d * 12, 1], [16 + d * 12.6, -0.2]], '#5a4a3a', 0.9)); }
  if (h.horns === 'ram') for (const d of [-1, 1]) { c.save(); c.translate(16 + d * 8.6, 10); c.scale(d, 1); c.beginPath(); c.arc(1.6, 0, 3.6, Math.PI * 0.9, Math.PI * 2.6); c.strokeStyle = INK; c.lineWidth = 3.2; c.stroke(); c.strokeStyle = '#c9b48a'; c.lineWidth = 2; c.stroke(); noShadow(c, () => { for (let a = 0; a < 7; a++) { const t = Math.PI * (0.95 + a * 0.22); L(c, [[1.6 + Math.cos(t) * 2.6, Math.sin(t) * 2.6], [1.6 + Math.cos(t) * 4.6, Math.sin(t) * 4.6]], '#8a7a5a', 0.4); } }); c.restore(); }
  if (h.spike) { R(c, 15.4, topY - 2.6, 1.2, 2.8); P(c, h.band || shade(m, -0.2), INK, 0.6); Pl(c, [[15.3, topY - 2.4], [16, topY - 5.6], [16.7, topY - 2.4]]); P(c, m, INK, 0.6); }
  if (h.tug) { c.beginPath(); c.moveTo(16, topY - 5); c.bezierCurveTo(22, topY - 6, 27, topY + 4, 29, 16); c.quadraticCurveTo(26, 10, 22, topY + 2); c.quadraticCurveTo(19, topY - 2, 16, topY - 3.6); c.closePath(); P(c, h.tug, INK, 0.9); noShadow(c, () => { for (let k = 0; k < 5; k++) L(c, [[17 + k, topY - 3], [24 + k * 1.2, topY + 6 + k * 1.6]], '#c9c1ad', 0.4); }); dot(c, 16, topY - 4.6, 1, GOLD); }
  if (h.plume) { const py = Math.max(topY - (h.spike ? 3 : 0), 3.2);
    c.beginPath(); c.moveTo(16, py); c.bezierCurveTo(19, py - 4.6, 25, py - 4.4, 28, py + 1.6); c.quadraticCurveTo(23, py - 1, 16.6, py + 1.8); c.closePath(); P(c, h.plume, INK, 0.8);
    noShadow(c, () => { for (let k = 0; k < 4; k++) L(c, [[18 + k * 2, py - 2.6 + k * 0.2], [19.4 + k * 2.2, py - 0.6 + k * 0.5]], shade(h.plume, -0.25), 0.35); });
    if (h.feathers) { c.beginPath(); c.moveTo(16, py); c.bezierCurveTo(13, py - 4.6, 7, py - 4.4, 4, py + 1.6); c.quadraticCurveTo(9, py - 1, 15.4, py + 1.8); c.closePath(); P(c, h.plume, INK, 0.8); }
    E(c, 16, py + 0.6, 1, 1.2); P(c, GOLD, INK, 0.5); }
  if (h.tassel) noShadow(c, () => { for (let k = 0; k < 5; k++) L(c, [[16, topY - 2], [17.4 + k * 0.8, topY + 3 + k * 0.4]], h.tassel, 0.6); });
  if (h.crest === 'trans') { c.beginPath(); c.moveTo(4, 9); c.quadraticCurveTo(16, -3.6, 28, 9); c.lineTo(26, 9.6); c.quadraticCurveTo(16, 1.6, 6, 9.6); c.closePath(); P(c, h.crestc, INK, 1); noShadow(c, () => { for (let k = 0; k < 13; k++) { const x = 6 + k * 1.66; L(c, [[x, 9 - Math.sin(k / 12 * Math.PI) * 6.6], [x, 9.6 - Math.sin(k / 12 * Math.PI) * 4.8]], shade(h.crestc, -0.3), 0.4); } }); R(c, 15, 4, 2, 1.6); P(c, GOLD, INK, 0.5); }
  if (h.rivets) noShadow(c, () => { for (let k = 0; k < 9; k++) { const a = Math.PI + k / 8 * Math.PI; dot(c, 16 + Math.cos(a) * 12, 15.4 + Math.sin(a) * 3.2, 0.4, INK); } });
}
// Mail: rows of tiny rings, clipped by the caller's path where needed.
function mailTex(c, x0, y0, x1, y1, col, clipToLast) {
  noShadow(c, () => {
    c.save(); if (clipToLast) c.clip();
    c.beginPath();
    for (let y = y0 + 1; y < y1; y += 1.3) for (let x = x0 + ((Math.round((y - y0) / 1.3)) % 2) * 0.7; x < x1; x += 1.4) { c.moveTo(x + 0.5, y); c.arc(x, y, 0.5, 0, Math.PI * 2); }
    c.strokeStyle = shade(col, -0.35); c.lineWidth = 0.3; c.stroke();
    c.restore();
  });
}

// =====================================================================================
// Body armour and clothes, front view. A garment outline (hem length, sleeves, flare) filled with
// its material (cloth, quilting, leather, mail, lamellar, scale, plate), then what is worn over
// it: belt, sash, surcoat, robe, fur, pteruges, pauldrons, discs.
// =====================================================================================
const MAIL = '#8a9296';
const BODY = {
  rags: { hem: 23, sl: 'short', mat: 'cloth', col: '#8a7a5a', torn: 1, patches: 1, belt: '#6a5a3a', rope: 1 },
  tunic: { hem: 24, sl: 'short', mat: 'cloth', col: '#d8cdb0', belt: '#8a6a44', rope: 1, slit: 1 },
  work_smock: { hem: 25, sl: 'long', mat: 'cloth', col: '#8a8a7a', apron: '#7a5232' },
  gambeson: { hem: 24, sl: 'long', mat: 'quilt', col: '#e0d6bc' },
  west_padded: { hem: 24, sl: 'long', mat: 'quilt', col: 'cA', half: 'cB', belt: LEATHER_D },
  steppe_robe: { hem: 30, sl: 'long', mat: 'quilt', col: 'cD', flare: 2, wrap: 1, trim: GOLD, sash: 'cB' },
  forest_coat: { hem: 29, sl: 'long', mat: 'cloth', col: 'cA', flare: 1.6, front: 1, belt: LEATHER_D, buttons: GOLD },
  desert_robe: { hem: 30, sl: 'long', mat: 'cloth', col: '#e8dcc0', flare: 2.4, sash: 'cB', stripes: 'cC' },
  north_furcoat: { hem: 27, sl: 'long', mat: 'cloth', col: '#5a4030', flare: 1.2, fur: '#c9b48a', belt: LEATHER_D, front: 1 },
  highland_plaid: { hem: 25, sl: 'short', mat: 'cloth', col: '#e4dccb', plaid: 1, belt: LEATHER_D },
  leather_jerkin: { hem: 24, sl: 'none', under: '#9a9488', mat: 'leather', col: '#8a5a32', laces: 1 },
  legion_vest: { hem: 23, sl: 'none', under: '#a3261f', mat: 'leather', col: '#7a4a28', pteruges: '#6a3a20', studs: BRONZE },
  highland_leather: { hem: 25, sl: 'none', under: '#7a7066', mat: 'leather', col: '#6a4426', studs: BRASS, sides: 1, belt: '#3a2a1a' },
  highland_cuir: { hem: 23, sl: 'none', under: '#4a5a3a', mat: 'leather', col: '#7a4a24', cuir: 1, tassets: 1 },
  mail_shirt: { hem: 24, sl: 'short', mat: 'mail', belt: LEATHER },
  north_mail: { hem: 26, sl: 'long', mat: 'mail', belt: LEATHER_D, trimCol: 'cA', skirtCloth: '#2e4a6b' },
  hassa_mail: { hem: 28, sl: 'long', mat: 'mail', gilt: 1, scaleSh: GOLD, belt: '#2e4a6b', under: '#2e4a6b' },
  west_hauberk: { hem: 29, sl: 'long', mat: 'mail', slitHem: 1, belt: LEATHER_D, collar: '#e0d6bc', cuffs: '#e0d6bc' },
  highland_mail: { hem: 27, sl: 'long', mat: 'mail', plaidSash: 1, belt: LEATHER_D },
  high_chief_armor: { hem: 28, sl: 'long', mat: 'mail', plaidSash: 1, belt: LEATHER_D, furSh: '#5a4632', brooch: GOLD, gilt: 1 },
  desert_mail: { hem: 30, sl: 'long', mat: 'mail', robeOpen: '#e8dcc0', sash: 'cB' },
  steppe_kaftan_mail: { hem: 29, sl: 'long', mat: 'mail', kaftanOver: 'cD', trim: GOLD, sash: 'cB' },
  forest_druzhina_mail: { hem: 27, sl: 'long', mat: 'mail', trimCol: 'cB', belt: LEATHER_D, plaques: GOLD },
  west_surcoat_mail: { hem: 29, sl: 'long', mat: 'mail', surcoat: 1, belt: LEATHER_D },
  steppe_lamellar: { hem: 27, sl: 'short', mat: 'lamellar', lace: '#a3261f', sleeveMail: 1 },
  khan_armor: { hem: 29, sl: 'long', mat: 'lamellar', gilt: 1, lace: '#a3261f', sleeveMail: 1, disc: GOLD, skirtCloth: '#a3261f' },
  emir_armor: { hem: 29, sl: 'long', mat: 'lamellar', lace: GOLD, tint: '#2f6e5a', sleeveMail: 1, belt: GOLD },
  cataphract_armor: { hem: 28, sl: 'long', mat: 'lamellar', lace: GOLD, sleeveMail: 1, pteruges: '#5a2a5e', belt: GOLD, gilt: 1 },
  north_lamellar: { hem: 27, sl: 'short', mat: 'lamellar', lace: '#3a2a20', tint: '#5a6066', sleeveMail: 1, belt: '#2e4a6b' },
  forest_scale: { hem: 25, sl: 'short', mat: 'scale', belt: LEATHER_D },
  knez_armor: { hem: 27, sl: 'long', mat: 'scale', gilt: 1, sleeveMail: 1, belt: '#a3261f', skirtMail: 1 },
  empire_lorica_scale: { hem: 24, sl: 'short', mat: 'scale', tint: BRONZE, pteruges: '#5a2a5e', under: '#5a2a5e' },
  legion_segmented: { hem: 22, sl: 'none', under: '#a3261f', mat: 'segmented', pteruges: '#6a3a20' },
  brigandine: { hem: 24, sl: 'none', under: '#8a8a7a', mat: 'brig', col: '#7a1f1f' },
  coat_of_plates: { hem: 26, sl: 'long', mat: 'coatplates', col: '#3a4a6a', sleeveMail: 1 },
  plate_harness: { hem: 25, sl: 'long', mat: 'plate', pauldrons: 1 },
  desert_mirror_armor: { hem: 28, sl: 'long', mat: 'mail', mirror: 1, belt: GOLD },
};
function torsoPath(c, o) {
  const hem = o.hem, f = o.flare || 0;
  c.beginPath(); c.moveTo(12.4, 3.6); c.quadraticCurveTo(16, 6.4, 19.6, 3.6); c.lineTo(24.8, 5.4);
  if (o.sl === 'long') { c.quadraticCurveTo(27.4, 6.4, 28.2, 9); c.lineTo(29.6, 19.4); c.lineTo(26.2, 20); c.lineTo(24.2, 11.6); }
  else if (o.sl === 'short') { c.quadraticCurveTo(27.4, 6.4, 28.4, 9.4); c.lineTo(28.8, 12.6); c.lineTo(25, 13.2); c.lineTo(24.2, 11.6); }
  else { c.quadraticCurveTo(25.2, 7.6, 23.8, 9.8); }
  c.lineTo(23.6 + f * 0.3, 15); c.lineTo(24 + f, hem); c.lineTo(8 - f, hem); c.lineTo(8.4 - f * 0.3, 15);
  if (o.sl === 'long') { c.lineTo(7.8, 11.6); c.lineTo(5.8, 20); c.lineTo(2.4, 19.4); c.lineTo(3.8, 9); c.quadraticCurveTo(4.6, 6.4, 7.2, 5.4); }
  else if (o.sl === 'short') { c.lineTo(7.8, 11.6); c.lineTo(7, 13.2); c.lineTo(3.2, 12.6); c.lineTo(3.6, 9.4); c.quadraticCurveTo(4.6, 6.4, 7.2, 5.4); }
  else { c.lineTo(8.2, 9.8); c.quadraticCurveTo(6.8, 7.6, 7.2, 5.4); }
  c.closePath();
}
function sleevesPath(c, o) { // the sleeve parts only, for mail sleeves under a short or sleeveless garment
  c.beginPath(); c.moveTo(24.8, 5.4); c.quadraticCurveTo(27.4, 6.4, 28.2, 9); c.lineTo(29.6, 19.4); c.lineTo(26.2, 20); c.lineTo(23.8, 11); c.closePath();
  c.moveTo(7.2, 5.4); c.quadraticCurveTo(4.6, 6.4, 3.8, 9); c.lineTo(2.4, 19.4); c.lineTo(5.8, 20); c.lineTo(8.2, 11); c.closePath();
}
function scaleTex(c, x0, y0, x1, y1, col, r = 1.1) {
  c.beginPath();
  for (let y = y0; y < y1; y += r * 1.1) for (let x = x0 + (Math.round((y - y0) / (r * 1.1)) % 2) * r; x < x1; x += r * 2) { c.moveTo(x - r, y); c.arc(x, y, r, Math.PI, 0, true); }
  c.strokeStyle = shade(col, -0.4); c.lineWidth = 0.35; c.stroke();
}
function body(c, it, b) {
  const cols = (CULTURES[it.culture]?.colors) || ['#7a6a4a', '#c9b48a', '#e4dccb', '#5a3a22'];
  const cc = v => v && v[0] === 'c' && v.length === 2 ? cols['ABCD'.indexOf(v[1])] : v;
  const m = metalOf(it), dark = '#1e1b18';
  const base = b.mat === 'mail' ? (b.gilt ? '#a4a08a' : MAIL) : b.mat === 'lamellar' ? (b.gilt ? '#c9b47a' : b.tint || m) : b.mat === 'scale' ? (b.gilt ? '#c9b47a' : b.tint || m) : b.mat === 'plate' || b.mat === 'segmented' ? m : cc(b.col);
  // what shows under a sleeveless or short garment
  if (b.sl !== 'long' && (b.under || b.sleeveMail)) { sleevesPath(c, b); P(c, b.sleeveMail ? MAIL : b.under, INK, 1.1); if (b.sleeveMail) { sleevesPath(c, b); mailTex(c, 2, 5, 30, 20, MAIL, 1); } }
  if (b.under && b.sl === 'none' || b.under && b.mat === 'lamellar') { c.beginPath(); c.moveTo(8.2, b.hem - 1); c.lineTo(7.6, b.hem + 3.4); c.lineTo(24.4, b.hem + 3.4); c.lineTo(23.8, b.hem - 1); c.closePath(); P(c, b.under, INK, 0.9); }
  if (b.skirtCloth || b.skirtMail) { c.beginPath(); c.moveTo(8, b.hem - 2); c.lineTo(6.6, 31); c.lineTo(25.4, 31); c.lineTo(24, b.hem - 2); c.closePath(); P(c, b.skirtMail ? MAIL : b.skirtCloth, INK, 1); if (b.skirtMail) mailTex(c, 6, b.hem - 2, 26, 31, MAIL, true); }
  if (b.sleeveMail && b.sl === 'long') { torsoPath(c, b); P(c, MAIL, INK, 1.3); torsoPath(c, b); mailTex(c, 2, 4, 30, 31, MAIL, 1); }
  if (b.kaftanOver) { torsoPath(c, { ...b, sl: 'long' }); P(c, MAIL, INK, 1.3); torsoPath(c, { ...b, sl: 'long' }); mailTex(c, 2, 4, 30, 31, MAIL, 1); }
  // the garment itself
  const own = b.kaftanOver ? { ...b, sl: 'short', flare: 1.4 } : b.sleeveMail && b.sl === 'long' ? { ...b, sl: 'short' } : b;
  torsoPath(c, own); P(c, b.kaftanOver ? cc(b.kaftanOver) : base, INK, 1.4);
  c.save(); torsoPath(c, own); c.clip();
  noShadow(c, () => {
    for(const d of [-1,1]){
      const fold=c.createLinearGradient(16+4*d,8,16+8*d,8);
      fold.addColorStop(0,'#23132000');fold.addColorStop(.65,'#27162b43');fold.addColorStop(1,'#fff4cf19');
      Pl(c,[[16+7*d,7],[16+3*d,17],[16+6*d,b.hem],[16+9*d,11]]); P(c,fold,null);
      L(c,[[16+6*d,9],[16+4*d,14],[16+2*d,16]],'#fff6cf54',.6);
      L(c,[[16+5*d,18],[16+7*d,b.hem]],'#31162c57',.85);
    }
    switch (b.kaftanOver ? 'kaftan' : b.mat) {
      case 'mail': mailTex(c, 2, 4, 30, 31, base); break;
      case 'quilt': { if (b.half) { R(c, 16, 0, 16, 32); c.fillStyle = cc(b.half); c.fill(); } c.beginPath(); for (let x = 5; x < 29; x += 2) { c.moveTo(x, 4); c.lineTo(x, 31); } c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 0.45; c.stroke(); c.beginPath(); for (let y = 8; y < 31; y += 3) { c.moveTo(2, y); c.lineTo(30, y); } c.strokeStyle = 'rgba(0,0,0,.1)'; c.lineWidth = 0.3; c.stroke(); break; }
      case 'lamellar': { const lc = shade(base, -0.4); c.beginPath(); for (let y = 6; y < 31; y += 2.4) for (let x = 2 + (Math.round(y / 2.4) % 2) * 0.7; x < 30; x += 1.4) { c.moveTo(x, y); c.lineTo(x, y + 2.2); } c.strokeStyle = lc; c.lineWidth = 0.35; c.stroke();
        c.beginPath(); for (let y = 6; y < 31; y += 2.4) { c.moveTo(2, y); c.lineTo(30, y); } c.strokeStyle = cc(b.lace); c.lineWidth = 0.55; c.stroke(); break; }
      case 'scale': scaleTex(c, 2, 5, 30, 31, base); break;
      case 'leather': { E(c, 12, 10, 5, 7); c.fillStyle = 'rgba(255,255,255,.08)'; c.fill(); c.beginPath(); for (let k = 0; k < 9; k++) { c.moveTo(8 + (k * 5.3) % 15, 8 + (k * 4.7) % 15); c.lineTo(9 + (k * 5.3) % 15, 9 + (k * 4.7) % 15); } c.strokeStyle = shade(base, -0.3); c.lineWidth = 0.3; c.stroke(); break; }
      case 'segmented': { for (let y = 9; y < 23; y += 2.2) { R(c, 2, y, 28, 2); c.fillStyle = shade(m, (y % 4.4 < 2.2) ? 0.05 : -0.08); c.fill(); L(c, [[2, y], [30, y]], INK, 0.45); }
        for (const d of [-1, 1]) for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(16 + d * 6, 9.6, 3.2 + k * 1.1, d < 0 ? Math.PI : 1.5 * Math.PI, d < 0 ? 1.5 * Math.PI : 2 * Math.PI); c.strokeStyle = INK; c.lineWidth = 0.4; c.stroke(); }
        L(c, [[16, 9], [16, 23]], BRASS, 0.8); for (const y of [12, 16, 20]) { dot(c, 14.8, y, 0.4, BRASS); dot(c, 17.2, y, 0.4, BRASS); } break; }
      case 'brig': { c.fillStyle = BRASS; for (let y = 8; y < 24; y += 2.6) for (let x = 9.6; x < 23; x += 2.2) dot(c, x, y, 0.42, BRASS); L(c, [[16, 5], [16, 24]], shade(base, -0.3), 0.5); break; }
      case 'coatplates': { for (const [x, y, w, h] of [[8.4, 7.6, 6.8, 7], [16.8, 7.6, 6.8, 7], [8.4, 15.6, 15.2, 4], [8.4, 20.6, 15.2, 4.6]]) { R(c, x, y, w, h); c.strokeStyle = shade(base, -0.4); c.lineWidth = 0.5; c.stroke(); for (let k = 0; k < 4; k++) dot(c, x + 1 + k * (w - 2) / 3, y + 0.8, 0.4, BRASS); } break; }
      case 'plate': { c.beginPath(); c.moveTo(9, 7); c.quadraticCurveTo(16, 4.6, 23, 7); c.lineTo(22.6, 17); c.quadraticCurveTo(16, 19, 9.4, 17); c.closePath(); c.fillStyle = shade(m, 0.08); c.fill(); L(c, [[16, 6], [16, 17.6]], 'rgba(255,255,255,.4)', 0.7); L(c, [[16.7, 6], [16.7, 17.6]], 'rgba(0,0,0,.2)', 0.6);
        for (let y = 18.6; y < 26; y += 2) { L(c, [[8.2, y], [23.8, y]], INK, 0.45); L(c, [[8.2, y + 0.4], [23.8, y + 0.4]], 'rgba(255,255,255,.25)', 0.4); }
        for (const x of [5.6, 26.4]) for (let y = 11; y < 19; y += 2.2) L(c, [[x - 2.2, y], [x + 2.2, y + 0.4]], INK, 0.4); E(c, 12, 10, 2.4, 3.4); c.fillStyle = 'rgba(255,255,255,.22)'; c.fill(); break; }
      case 'kaftan': break;
      default: { E(c, 12, 10, 5, 7); c.fillStyle = 'rgba(255,255,255,.06)'; c.fill(); c.beginPath(); for (let x = 9; x < 24; x += 3.2) { c.moveTo(x, 15); c.lineTo(x + (x - 16) * 0.1, b.hem); } c.strokeStyle = 'rgba(0,0,0,.14)'; c.lineWidth = 0.4; c.stroke(); }
    }
    // A stitched hem and cloth compressed at the armholes.
    for(const side of [-1,1]) {
      const x=16+side*7.6;
      L(c,[[x+side,6],[x,12],[x+side*.5,b.hem]],'#24131a62',.8);
      L(c,[[x-side*.4,7],[x-side*.95,12],[x-side*.4,18]],'#ffeac747',.53);
    }
    L(c,[[7,b.hem-1.5],[16,b.hem-.8],[25,b.hem-1.5]],'#2b17198c',.6);
    for(let i=0;i<9;i++) L(c,[[8+i*1.9,b.hem-1.6],[8.9+i*1.9,b.hem-1.54]],'#ffdb9a9f',.43);
    if (b.stripes) for (const x of [11, 21]) { L(c, [[x, 5], [x + (x - 16) * 0.2, 31]], cc(b.stripes), 0.8); }
    if (b.torn) { c.fillStyle = 'rgba(30,25,20,1)'; for (const x of [9.4, 13.6, 18.4, 22.2]) { Pl(c, [[x - 1.2, b.hem + 0.2], [x, b.hem - 2.2], [x + 1.2, b.hem + 0.2]]); c.fill(); } }
    if (b.patches) { for (const [x, y, w, col] of [[10, 9, 3.4, '#a08a5a'], [18.6, 16, 3.2, '#6a6a5a']]) { R(c, x, y, w, w * 0.9); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.35; c.stroke(); } }
    if (b.plaid) { c.save(); c.beginPath(); c.moveTo(20, 3.4); c.lineTo(25, 5.4); c.lineTo(28.4, 12.4); c.lineTo(12, 26); c.lineTo(6.4, 26); c.lineTo(8, 18); c.closePath(); c.fillStyle = cols[0]; c.fill(); c.clip(); c.beginPath(); for (let k = 0; k < 40; k += 3) { c.moveTo(k - 10, 0); c.lineTo(k - 10 + 30, 30); c.moveTo(k, 0); c.lineTo(k - 30, 30); } c.strokeStyle = cols[3]; c.lineWidth = 0.7; c.stroke(); c.restore(); }
  });
  c.restore();
  // over-garments and fittings
  if (b.slit) L(c, [[16, 5], [16, 9.4]], INK, 0.6);
  if (b.slitHem) L(c, [[16, b.hem], [16, b.hem - 5]], INK, 0.7);
  if (b.wrap) { c.beginPath(); c.moveTo(12.4, 3.8); c.lineTo(20.6, 15); c.lineTo(20.6, b.hem); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); c.strokeStyle = cc(b.trim); c.lineWidth = 0.8; c.stroke(); }
  if (b.front) { L(c, [[16, 5.6], [16, b.hem]], INK, 0.7); if (b.buttons) for (let y = 7.6; y < 14; y += 1.8) dot(c, 16.8, y, 0.45, b.buttons); }
  if (b.trim && !b.wrap && !b.kaftanOver) L(c, [[12.4, 3.8], [16, 6.2], [19.6, 3.8]], cc(b.trim), 0.8);
  if (b.trimCol) { L(c, [[12.4, 3.8], [16, 6.2], [19.6, 3.8]], cc(b.trimCol), 1); L(c, [[8, b.hem - 0.6], [24, b.hem - 0.6]], cc(b.trimCol), 1); }
  if (b.kaftanOver) { L(c, [[13, 4], [16, 9], [16, b.hem]], cc(b.trim), 0.8); L(c, [[19, 4], [16, 9]], cc(b.trim), 0.8); }
  if (b.robeOpen) { for (const d of [-1, 1]) { c.beginPath(); c.moveTo(16 + d * 3.6, 3.8); c.lineTo(16 + d * (d < 0 ? 7.2 : 7.2), 5.4); c.lineTo(16 + d * 9.6, 14); c.lineTo(16 + d * 10.4, b.hem); c.lineTo(16 + d * 4.4, b.hem); c.quadraticCurveTo(16 + d * 3.6, 14, 16 + d * 3.6, 3.8); c.closePath(); P(c, b.robeOpen, INK, 1); } }
  if (b.surcoat) { c.beginPath(); c.moveTo(11.6, 4); c.quadraticCurveTo(16, 6.6, 20.4, 4); c.lineTo(23, 6); c.lineTo(23.4, 29); c.lineTo(8.6, 29); c.lineTo(9, 6); c.closePath(); P(c, cols[0], INK, 1.1); c.save(); c.clip(); for (const [x, y, col] of [[16, 4, cols[1]], [8, 16, cols[1]]]) { R(c, x, y, 8, 12); c.fillStyle = col; c.fill(); } c.restore(); L(c, [[16, 6], [16, 29]], 'rgba(0,0,0,.25)', 0.4); }
  if (b.apron) { c.beginPath(); c.moveTo(11.4, 11); c.lineTo(20.6, 11); c.lineTo(21.4, 27); c.lineTo(10.6, 27); c.closePath(); P(c, b.apron, INK, 1); L(c, [[11.4, 11], [9.4, 4.6]], b.apron, 0.6); L(c, [[20.6, 11], [22.6, 4.6]], b.apron, 0.6); R(c, 13.4, 17, 5.2, 4); P(c, shade(b.apron, -0.12), INK, 0.6); }
  if (b.laces) { for (let y = 7; y < b.hem - 1; y += 2) L(c, [[15, y], [17, y + 1], [15, y + 2]], '#e0d6bc', 0.4); L(c, [[16, 5.6], [16, b.hem]], INK, 0.6); }
  if (b.sides) for (const x of [9.4, 22.6]) for (let y = 11; y < b.hem - 1; y += 2) L(c, [[x - 0.6, y], [x + 0.6, y + 1]], '#c9b48a', 0.4);
  if (b.cuir) { c.beginPath(); c.moveTo(9.4, 7.4); c.quadraticCurveTo(12, 6.4, 16, 9); c.quadraticCurveTo(20, 6.4, 22.6, 7.4); c.strokeStyle = shade(base, -0.4); c.lineWidth = 0.6; c.stroke(); for (const y of [14, 16.6]) L(c, [[11, y], [21, y]], shade(base, -0.35), 0.5); }
  if (b.tassets) for (let k = 0; k < 4; k++) { R(c, 8.4 + k * 3.9, b.hem - 0.4, 3.6, 4); P(c, shade(base, -0.08), INK, 0.7); dot(c, 10.2 + k * 3.9, b.hem + 0.8, 0.4, BRASS); }
  if (b.studs && b.mat === 'leather') for (let y = 8; y < b.hem - 2; y += 3.4) for (const x of [10.4, 21.6]) dot(c, x, y, 0.5, b.studs);
  if (b.pteruges) { for (let k = 0; k < 7; k++) { R(c, 8.2 + k * 2.3, b.hem - 0.4, 2.1, 4.4); P(c, cc(b.pteruges), INK, 0.5); }
    for (const d of [-1, 1]) for (let k = 0; k < 3; k++) { c.save(); c.translate(16 + d * (9.4 + k * 1.3), 6.6 + k * 0.6); c.rotate(d * 0.5); R(c, -0.9, 0, 1.8, 4); P(c, cc(b.pteruges), INK, 0.45); c.restore(); } }
  if (b.scaleSh) for (const d of [-1, 1]) { c.save(); c.beginPath(); c.ellipse(16 + d * 8.6, 7.4, 4.4, 3, d * 0.4, 0, Math.PI * 2); P(c, b.scaleSh, INK, 0.9); c.beginPath(); c.ellipse(16 + d * 8.6, 7.4, 4.4, 3, d * 0.4, 0, Math.PI * 2); c.clip(); scaleTex(c, 16 + d * 8.6 - 5, 4, 16 + d * 8.6 + 5, 11, b.scaleSh, 0.8); c.restore(); }
  if (b.pauldrons) for (const d of [-1, 1]) { c.beginPath(); c.ellipse(16 + d * 9.4, 7.6, 4.4, 3.4, d * 0.3, Math.PI, 2 * Math.PI); c.lineTo(16 + d * 13.6, 9); c.quadraticCurveTo(16 + d * 9.4, 12, 16 + d * 5.2, 8.4); c.closePath(); P(c, shade(m, 0.05), INK, 1); L(c, [[16 + d * 6, 8.6], [16 + d * 13, 9.6]], INK, 0.4); }
  if (b.furSh) for (const d of [-1, 1]) { E(c, 16 + d * 7.4, 6, 4.2, 2.6, d * 0.3); P(c, b.furSh, INK, 0.9); noShadow(c, () => { for (let k = 0; k < 8; k++) L(c, [[16 + d * (4.6 + k * 0.7), 5 + (k % 3)], [16 + d * (5 + k * 0.7), 6.6 + (k % 3)]], shade(b.furSh, 0.3), 0.4); }); }
  if (b.fur) { c.beginPath(); c.moveTo(10.6, 3.4); c.quadraticCurveTo(16, 8, 21.4, 3.4); c.lineTo(23.4, 6); c.quadraticCurveTo(16, 11.4, 8.6, 6); c.closePath(); P(c, b.fur, INK, 1); L(c, [[7.6, b.hem - 0.4], [24.4, b.hem - 0.4]], INK, 2.6); L(c, [[7.6, b.hem - 0.4], [24.4, b.hem - 0.4]], b.fur, 1.8); }
  if (b.plaidSash) { c.save(); c.beginPath(); c.moveTo(19.4, 3.4); c.lineTo(23, 4.6); c.lineTo(11, 25); c.lineTo(7.6, 23.4); c.closePath(); P(c, cols[0], INK, 1); c.clip(); c.beginPath(); for (let k = -10; k < 40; k += 2.4) { c.moveTo(k, 0); c.lineTo(k - 20, 30); } c.strokeStyle = cols[3]; c.lineWidth = 0.6; c.stroke(); c.restore(); }
  if (b.mirror) { E(c, 16, 12.4, 4.6, 4.6); P(c, '#d9dee1', INK, 1.1); ring(c, 16, 12.4, 3.4, GOLD, 0.6); dot(c, 14.8, 11, 1, 'rgba(255,255,255,.7)'); for (const d of [-1, 1]) { R(c, 16 + d * 6.6 - 1.6, 9, 3.2, 7); P(c, '#c9ced1', INK, 0.7); } }
  if (b.disc) { E(c, 16, 11.4, 3.6, 3.6); P(c, b.disc, INK, 1); ring(c, 16, 11.4, 2.4, '#8a6a20', 0.5); dot(c, 15, 10.4, 0.8, 'rgba(255,255,255,.6)'); }
  if (b.sash) { const y = b.hem > 27 ? 15 : 14; c.beginPath(); c.moveTo(7.8 - (b.flare || 0) * 0.2, y); c.lineTo(24.2 + (b.flare || 0) * 0.2, y); c.lineTo(24.3 + (b.flare || 0) * 0.2, y + 2.6); c.lineTo(7.7 - (b.flare || 0) * 0.2, y + 2.6); c.closePath(); P(c, cc(b.sash), INK, 0.8); Pl(c, [[19, y + 2.4], [21, y + 7.6], [22.4, y + 7]]); P(c, cc(b.sash), INK, 0.6); }
  if (b.belt) { const y = 15.4; R(c, 8.2, y, 15.6, 1.8); P(c, cc(b.belt), INK, 0.7); if (!b.rope) { R(c, 14.8, y - 0.3, 2.4, 2.4); P(c, BRASS, INK, 0.5); } if (b.plaques) for (const x of [10.4, 12.6, 19.4, 21.6]) dot(c, x, y + 0.9, 0.5, b.plaques); if (b.rope) L(c, [[15, y + 1.8], [14.4, y + 5], [15.6, y + 5.4]], cc(b.belt), 0.6); }
  if (b.collar) { c.beginPath(); c.moveTo(11.4, 3.4); c.quadraticCurveTo(16, 8.2, 20.6, 3.4); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = b.collar; c.lineWidth = 1.8; c.stroke(); }
  if (b.cuffs && b.sl === 'long') for (const [x0, x1] of [[2.5, 5.9], [26.1, 29.5]]) { L(c, [[x0, 19.2], [x1, 19.8]], INK, 1.8); L(c, [[x0, 19.2], [x1, 19.8]], b.cuffs, 1.1); }
  if (b.brooch) { E(c, 20.4, 5.6, 1.6, 1.6); P(c, b.brooch, INK, 0.7); dot(c, 20.4, 5.6, 0.6, '#a3261f'); }
  if (b.gilt && b.mat === 'mail') L(c, [[12.4, 3.8], [16, 6.2], [19.6, 3.8]], GOLD, 0.9);
}

// =====================================================================================
// Hands: one glove, mitten or gauntlet seen from the back of the hand, fingers up, cuff below;
// or one forearm guard. Every shape is drawn as a union: all outlines first, then all fills.
// =====================================================================================
function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arc(x + w - r, y + r, r, -Math.PI / 2, 0); c.lineTo(x + w, y + h - r); c.arc(x + w - r, y + h - r, r, 0, Math.PI / 2); c.lineTo(x + r, y + h); c.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI); c.lineTo(x, y + r); c.arc(x + r, y + r, r, Math.PI, 1.5 * Math.PI); c.closePath(); }
function union(c, parts, fill, lw = 1.3) { // parts: functions that add subpaths; outline everything, then fill everything
  c.beginPath(); parts.forEach(f => f(c)); c.strokeStyle = INK; c.lineWidth = lw * 2; noShadow(c, () => c.stroke()); c.fillStyle = fill; c.fill();
}
const FINGERS = [[10.6, 6.6], [13.5, 4.4], [16.4, 4.8], [19.3, 7.2]];
function handParts(o) {
  const parts = [c => rr(c, 9.4, 11, 12.8, 12, 3)];
  if (o.mitten) parts.push(c => rr(c, 9.4, 4.6, 12.8, 12, 6));
  else for (const [x, y] of FINGERS) parts.push(c => rr(c, x - 1.35, y, 2.7, 13 - y + 2, 1.35));
  parts.push(c => { c.save(); c.translate(9.8, 17); c.rotate(-0.75); rr(c, -1.5, -7.2, 3.2, 8, 1.6); c.restore(); });
  return parts;
}
const HANDS = {
  leather_gloves: { col: '#8a5a32', cuff: 'flare', cuffCol: '#7a4a28', stitch: 1 },
  work_mitts: { col: '#9a8a6a', mitten: 1, cuff: 'straight', cuffCol: '#8a7a5a', patch: '#6a5a3a' },
  north_mitts: { col: '#7a5a3a', mitten: 1, cuff: 'fur', cuffCol: '#c9b48a', band: 'cA' },
  forest_gloves: { col: '#6a4426', cuff: 'fur', cuffCol: '#8a6a4a', band: 'cA', stitch: 1 },
  mail_mittens: { col: MAIL, mat: 'mail', mitten: 1, cuff: 'straight', cuffCol: MAIL, strap: LEATHER_D },
  west_gauntlets_mail: { col: MAIL, mat: 'mail', cuff: 'flare', cuffCol: LEATHER, band: 'cA', strap: LEATHER_D },
  north_mail_mitts: { col: MAIL, mat: 'mail', mitten: 1, cuff: 'fur', cuffCol: '#5a4632', band: 'cA' },
  plate_gauntlets: { col: 'metal', mat: 'plate', mitten: 1, cuff: 'hourglass', lames: 1 },
  desert_gauntlets: { col: 'metal', mat: 'plate', cuff: 'hourglass', inlay: SILVER, knuckles: BRASS, fingerLames: 1 },
  empire_plate_gauntlets: { col: BRONZE, mat: 'scale', cuff: 'flare', cuffCol: BRONZE, scaleCuff: 1, fingerLames: 1 },
  steppe_bracers: { bracer: 1, col: '#8a5a32', laces: '#d8cdb0', wear: 1, motif: 'cB' },
  desert_bracers: { bracer: 1, col: '#6a4a2a', laces: GOLD, arabesque: GOLD, rim: GOLD },
  empire_bracers: { bracer: 1, col: 'metal', mat: 'scale', rim: BRONZE, under: '#5a2a5e' },
  steppe_khan_bracers: { bracer: 1, col: '#c9a040', mat: 'gold', rim: '#8a6a20', disc: '#a3261f', laces: '#a3261f' },
  highland_wraps: { wraps: 1, col: '#e0d6bc', skin: '#c99a72', plaid: 1 },
};
function hands(c, it, h) {
  const cols = (CULTURES[it.culture]?.colors) || ['#7a6a4a', '#c9b48a'];
  const cc = v => v === 'metal' ? metalOf(it) : v && v[0] === 'c' && v.length === 2 ? cols['ABCD'.indexOf(v[1])] : v;
  const col = cc(h.col);
  if (h.bracer) {
    c.save(); c.translate(16, 16); c.rotate(-0.55);
    const pth = () => { c.beginPath(); c.moveTo(-6.4, -11.4); c.quadraticCurveTo(0, -13.6, 6.4, -11.4); c.lineTo(5, 11.4); c.quadraticCurveTo(0, 13, -5, 11.4); c.closePath(); };
    if (h.under) { R(c, -4.4, 10.4, 8.8, 3.4); P(c, h.under, INK, 0.9); }
    pth(); P(c, col, INK, 1.4);
    c.save(); pth(); c.clip();
    noShadow(c, () => {
      if (h.mat === 'scale') scaleTex(c, -7, -12, 7, 12, col, 0.9);
      if (h.mat === 'lamellar') {
        for (let y=-10; y<12; y+=3) {
          L(c,[[-7,y],[7,y]],h.laces,.55);
          for(let x=-6; x<7; x+=2) L(c,[[x,y],[x,y+3]],shade(col,-.42),.38);
        }
      }
      if (h.mat === 'gold') { for (let y = -9; y < 10; y += 3.8) L(c, [[-6, y], [6, y]], shade(col, -0.25), 0.5); E(c, -2.4, -4, 1.6, 8); c.fillStyle = 'rgba(255,255,255,.25)'; c.fill(); }
      if (h.arabesque) { for (let y = -7; y < 9; y += 5.2) { c.beginPath(); c.moveTo(-3.6, y); c.bezierCurveTo(-3.6, y - 2.6, 0, y - 2.6, 0, y); c.bezierCurveTo(0, y + 2.6, 3.6, y + 2.6, 3.6, y); c.strokeStyle = h.arabesque; c.lineWidth = 0.55; c.stroke(); dot(c, 0, y, 0.6, h.arabesque); } }
      if (h.wear) { E(c, 1.4, -1, 2.4, 4.4); c.fillStyle = shade(col, 0.22); c.fill(); }
      if (h.motif) { c.beginPath(); c.moveTo(-3, 6); c.lineTo(0, 3.4); c.lineTo(3, 6); c.lineTo(0, 8.6); c.closePath(); c.strokeStyle = cc(h.motif); c.lineWidth = 0.7; c.stroke(); }
      if (!h.mat) { E(c, -3, -2, 1.6, 9); c.fillStyle = 'rgba(255,255,255,.1)'; c.fill(); }
    });
    c.restore();
    if (h.rim) { L(c, [[-6.4, -11.4], [0, -12.9], [6.4, -11.4]], h.rim, 1.4); L(c, [[-5, 11.4], [0, 12.4], [5, 11.4]], h.rim, 1.4); }
    if (h.laces) for (let y = -8; y < 10; y += 3) { L(c, [[5.6 - (y + 11) * 0.06, y], [7.6, y + 1.4]], h.laces, 0.6); dot(c, 5.6 - (y + 11) * 0.06, y, 0.45, h.laces); }
    if (h.disc) { E(c, 0, 0, 2.8, 2.8); P(c, GOLD, INK, 0.8); dot(c, 0, 0, 1.3, h.disc); }
    c.restore(); return;
  }
  if (h.wraps) { // a bare hand with a cloth wrap round palm and wrist
    union(c, handParts({}), h.skin, 1.1);
    noShadow(c, () => { for (const [x, y] of FINGERS) L(c, [[x - 0.9, y + 1.4], [x + 0.9, y + 1.4]], 'rgba(0,0,0,.18)', 0.5); });
    union(c, [c => rr(c, 8.8, 14.6, 14, 6.4, 1), c => rr(c, 10.2, 20, 11.6, 10.4, 1)], h.col, 1.1);
    noShadow(c, () => { for (let y = 15.6; y < 30; y += 1.8) L(c, [[9, y], [22, y + 1.2]], 'rgba(0,0,0,.25)', 0.45); L(c, [[11.4, 15.6], [21, 21]], cols[0], 1); L(c, [[11, 22], [21.6, 26]], cols[3] || cols[0], 0.9); });
    return;
  }
  // cuff below the hand
  const cy = 21.6;
  if (h.cuff === 'flare' || h.cuff === 'hourglass') { c.beginPath(); c.moveTo(10, cy); c.lineTo(22, cy); c.lineTo(25.6, 30.4); c.quadraticCurveTo(16, 32, 6.4, 30.4); c.closePath(); P(c, cc(h.cuffCol) || col, INK, 1.3);
    if (h.scaleCuff) { c.save(); c.clip(); scaleTex(c, 6, cy, 26, 31, BRONZE, 0.9); c.restore(); }
    if (h.cuff === 'hourglass') { L(c, [[8.2, 26], [23.8, 26]], INK, 0.5); L(c, [[7.2, 29.6], [24.8, 29.6]], 'rgba(255,255,255,.4)', 0.6); }
    if (h.band) L(c, [[6.8, 29.6], [25.2, 29.6]], cc(h.band), 1.4); }
  else if (h.cuff === 'fur') {
    const fur = cc(h.cuffCol);
    c.beginPath(); rr(c, 8.4, cy - 0.6, 15.2, 9.2, 2.6);
    P(c, hammered(c,fur,8.4,15.2), INK, 1.1);
    for (let k = 0; k < 16; k++) {
      const x = 9 + k * .9, y = cy + 1.2 + k % 3;
      L(c, [[x,y], [x + (x - 16) * .1,y + 2.3]], shade(fur,k % 2 ? .35 : -.27),.47);
    }
    if (h.band) {
      R(c,8.4,cy + 6,15.2,1.6); P(c, cc(h.band), INK, .5);
      for (let x = 10; x <= 22; x += 3) dot(c,x,cy + 6.8,.35,BRASS);
    }
  }
  else { c.beginPath(); rr(c, 10, cy - 0.6, 12, 9.4, 1.4); P(c, cc(h.cuffCol) || col, INK, 1.3); if (h.mat === 'mail') { c.beginPath(); rr(c, 10, cy - 0.6, 12, 9.4, 1.4); mailTex(c, 10, cy - 1, 22, 31, MAIL, 1); } }
  // the hand
  union(c, handParts(h), col, 1.2);
  c.save(); c.beginPath(); handParts(h).forEach(f => f(c)); c.clip();
  noShadow(c, () => {
    if(!h.mitten) for (const [x,y] of FINGERS) {
      L(c,[[x-.8,y+1],[x-.6,11]],'#fff7d65b',.53);
      L(c,[[x-1,y+2.6],[x,y+3],[x+1,y+2.8]],'#28152087',.38);
    }
    L(c,[[7,13],[12,17],[13,20]],'#30122160',.57);
    if (h.mat === 'mail') mailTex(c, 5, 3, 24, 24, MAIL);
    if (h.mat === 'scale') scaleTex(c, 5, 10, 24, 24, col, 0.8);
    if (h.lames) { for (let y = 7; y < 22; y += 2.2) { L(c, [[8, y], [24, y]], INK, 0.5); L(c, [[8, y + 0.5], [24, y + 0.5]], 'rgba(255,255,255,.35)', 0.5); } }
    if (h.fingerLames) { for (const [x, y] of FINGERS) for (let yy = y + 2; yy < 12; yy += 2) L(c, [[x - 1.4, yy], [x + 1.4, yy]], INK, 0.4); E(c, 15.6, 15.6, 5.4, 4.2); c.fillStyle = shade(col, 0.1); c.fill(); }
    if (h.mat === 'plate') { E(c, 13, 14, 2, 5); c.fillStyle = 'rgba(255,255,255,.3)'; c.fill(); }
    if (!h.mat) { E(c, 13, 15, 2.4, 4.6); c.fillStyle = 'rgba(255,255,255,.12)'; c.fill(); }
    if (h.stitch) { if (!h.mitten) for (const [x, y] of FINGERS) L(c, [[x, y + 1.6], [x, 12]], 'rgba(255,240,210,.35)', 0.35); L(c, [[11.6, 12.4], [15.8, 14.6], [20, 12.4]], 'rgba(255,240,210,.4)', 0.4); }
    if (h.patch) { R(c, 15, 15, 4.4, 4); c.fillStyle = h.patch; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.35; c.stroke(); }
    if (h.inlay) { c.beginPath(); c.moveTo(12, 17.6); c.bezierCurveTo(12, 14, 16, 14, 16, 17); c.bezierCurveTo(16, 20, 20, 20, 20, 16.4); c.strokeStyle = h.inlay; c.lineWidth = 0.7; c.stroke(); }
    if (h.knuckles) for (const [x] of FINGERS) dot(c, x, 12.6, 0.8, h.knuckles);
  });
  c.restore();
  if (h.strap) { R(c, 9.4, 18, 12.8, 1.8); P(c, h.strap, INK, 0.6); R(c, 19.2, 17.6, 2.2, 2.6); P(c, BRASS, INK, 0.4); }
}

// =====================================================================================
// Legs: a pair of legs in side view, toes to the left, the far one drawn darker behind.
// The leg itself (trousers, hose, bare skin) is drawn first, then the footwear over it.
// =====================================================================================
const SKIN = '#c99a72';
function footPath(c, top, toe = 'round', w = 0) {
  c.beginPath(); c.moveTo(11.6 - w, top); c.lineTo(20.6 + w, top); c.lineTo(20.6, 22); c.quadraticCurveTo(21.6, 24, 21.2, 29.2);
  if (toe === 'point') { c.lineTo(5, 29.2); c.lineTo(2, 27.8); c.quadraticCurveTo(5, 24.6, 9, 23.4); }
  else if (toe === 'up') { c.lineTo(6.4, 29.2); c.quadraticCurveTo(2.8, 28.8, 1.8, 24.6); c.quadraticCurveTo(4.8, 26.2, 8.6, 23.6); }
  else if (toe === 'square') { c.lineTo(4, 29.2); c.lineTo(4, 26); c.quadraticCurveTo(6, 23.8, 9, 23.2); }
  else { c.lineTo(6, 29.2); c.quadraticCurveTo(3.2, 29.2, 3.4, 27); c.quadraticCurveTo(3.8, 24.4, 8, 23.6); }
  c.lineTo(11.4, 21.4); c.closePath();
}
const LEGS = {
  sandals: { leg: '#b8a888', top: 22.6, col: '#9a6a3a', toe: 'round', wrap: '#e0d6bc', wrapTop: 11, cross: '#6a4426' },
  desert_sandals: { leg: '#e8dcc0', legTop: 2, bare: 19, top: 28, col: '#8a5a32', toe: 'round', thong: 1 },
  leather_boots: { leg: '#6a6a5a', top: 12, col: '#7a4a28', toe: 'round', fold: 1, sole: '#3a2a1a' },
  riding_boots: { leg: '#5a5048', top: 3, col: '#2e2620', toe: 'round', cuffHi: '#4a3a2e', spur: BRASS, sole: '#1e1a16', shine: 1 },
  felt_boots: { leg: '#6a5a4a', top: 7, col: '#d6cfc0', toe: 'round', fat: 1.2, foldFelt: 1, felt: 1 },
  steppe_boots: { leg: 'cB', top: 5, col: '#8a3a26', toe: 'up', seam: 'cB', band: 'cB', heel: 1 },
  steppe_khan_boots: { leg: 'cB', top: 4, col: '#7a1f1f', toe: 'up', vine: GOLD, band: GOLD, heel: 1, gem: 'cB' },
  legion_boots: { leg: '#a3261f', legTop: 2, bare: 13, top: 17, col: '#7a4a28', toe: 'round', caligae: 1, hob: 1 },
  north_wraps: { leg: '#4a4a52', top: 9, col: '#8a6a4a', toe: 'round', fat: 0.8, fur: 1, cross: '#3a2a1a' },
  highland_boots: { leg: '#6a6a5a', top: 23, col: '#5a3a22', toe: 'round', ghillie: '#3a2a1a', laceTop: 10, sock: '#d8cdb0' },
  highland_hose: { leg: '#e0d6bc', top: 23.4, col: '#5a3a22', toe: 'round', plaidHose: 1, garter: 'cD' },
  forest_wraps: { leg: '#e4dccb', top: 22.4, col: '#c9a86a', toe: 'square', bast: 1, wrapBands: 1, cross: '#8a6a3a' },
  mail_chausses: { leg: MAIL, top: 2, mail: 1, col: MAIL, toe: 'point', strap: LEATHER_D, knee: 0 },
  north_mail_leggings: { leg: MAIL, top: 2, mail: 1, col: MAIL, toe: 'round', wool: 'cA', boot: '#4a3020' },
  plate_greaves: { leg: MAIL, top: 2, mail: 1, col: 'metal', toe: 'point', greave: 9, poleyn: 1, sabaton: 1, cuisse: 1 },
  desert_greaves: { leg: '#e8dcc0', top: 22.4, col: '#7a1f1f', toe: 'up', greaveCol: BRASS, greave: 9, engrave: '#8a6a20', kneeCloth: 1 },
  empire_greaves: { leg: '#5a2a5e', legTop: 2, bare: 6, top: 18, col: '#7a4a28', toe: 'round', caligae: 1, greaveCol: BRONZE, greave: 5, boss: 1 },
};
function oneLeg(c, o, cc, metal) {
  const col = o.col === 'metal' ? metal : cc(o.col);
  // the leg
  footPath(c, 1.6, o.toe, o.fat || 0); P(c, o.bare ? SKIN : cc(o.leg), INK, 1.2);
  if (o.bare) { c.save(); footPath(c, 1.6, o.toe); c.clip(); R(c, 0, 0, 32, o.bare); c.fillStyle = cc(o.leg); c.fill(); L(c, [[10, o.bare], [22, o.bare]], INK, 0.7); c.restore(); }
  if (o.mail) { c.save(); footPath(c, 1.6, o.toe); c.clip(); mailTex(c, 0, 1, 24, 31, MAIL); c.restore(); }
  if (o.plaidHose) { c.save(); footPath(c, 1.6, o.toe); c.clip(); noShadow(c, () => { c.beginPath(); for (let k = -12; k < 40; k += 2.6) { c.moveTo(k, 0); c.lineTo(k + 24, 24); c.moveTo(k + 24, 0); c.lineTo(k, 24); } c.strokeStyle = cc('cA'); c.lineWidth = 0.8; c.stroke(); }); c.restore(); R(c, 11.2, 7, 9.8, 1.8); P(c, cc(o.garter), INK, 0.5); Pl(c, [[19, 8.6], [21.4, 13], [22.6, 12]]); P(c, cc(o.garter), INK, 0.5); }
  if (o.wrap) { c.save(); footPath(c, o.wrapTop, o.toe); c.clip(); R(c, 0, o.wrapTop, 32, 13); c.fillStyle = o.wrap; c.fill(); noShadow(c, () => { for (let y = o.wrapTop + 1; y < 24; y += 1.8) L(c, [[10, y], [22, y - 1]], 'rgba(0,0,0,.18)', 0.4); }); c.restore(); L(c, [[11.4, o.wrapTop], [20.6, o.wrapTop]], INK, 0.7); }
  if (o.wrapBands) { c.save(); footPath(c, 3, o.toe); c.clip(); noShadow(c, () => { for (let y = 4; y < 24; y += 1.6) L(c, [[10, y], [22, y - 1.2]], 'rgba(0,0,0,.16)', 0.45); }); c.restore(); }
  if (o.kneeCloth) { c.save(); footPath(c, 1.6, o.toe); c.clip(); noShadow(c, () => { for (let y = 4; y < 22; y += 3) L(c, [[11, y], [21, y + 0.6]], 'rgba(0,0,0,.12)', 0.5); }); c.restore(); }
  if (o.sock) { c.save(); footPath(c, 14, o.toe); c.clip(); R(c, 0, 14, 32, 10); c.fillStyle = o.sock; c.fill(); c.restore(); L(c, [[11.5, 14], [20.6, 14]], INK, 0.7); }
  // footwear
  if (o.caligae) { footPath(c, o.top, o.toe); c.save(); c.clip(); R(c, 0, 26.4, 32, 4); c.fillStyle = col; c.fill(); noShadow(c, () => { for (let k = 0; k < 6; k++) { L(c, [[4 + k * 3, 26.6], [9 + k * 2, o.top + 2 + (k % 2) * 3]], col, 1.1); } for (let y = o.top + 1; y < 26; y += 2.8) L(c, [[10.8, y], [21, y + 0.6]], col, 0.9); }); c.restore(); footPath(c, o.top, o.toe); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); }
  else if (o.thong) { R(c, 3.4, 28.2, 18, 1.4); P(c, col, INK, 0.7); L(c, [[7, 28], [9.4, 24.6], [12, 23.4]], col, 0.9); L(c, [[19.6, 28], [20.6, 23.6], [12.4, 22.8]], col, 0.9); dot(c, 9.6, 24.6, 0.6, GOLD); }
  else if (!o.mail || o.boot) { footPath(c, o.boot ? 21 : o.top, o.toe, o.fat || 0); P(c, o.boot ? o.boot : col, INK, 1.3); }
  c.save(); footPath(c, o.top, o.toe, o.fat || 0); c.clip();
  noShadow(c, () => {
    c.fillStyle=ramp(c,9,15,22,15,'#17071a44','#ffffde38','#ffe5ad00','#210e1672');
    c.fillRect(0,0,32,32);
    L(c,[[4,28],[10,28.3],[16,27.6],[21,28]],'#211218a1',.69);
    L(c,[[5,27.4],[10,27.7],[16,27],[21,27.4]],'#ffdf9978',.4);
    if(!o.mail&&!o.caligae&&!o.thong) {
      L(c,[[9,23],[11,24.4],[12,27.5]],'#35171e83',.54);
      for(let i=0;i<3;i++) {
        L(c,[[11,18+1.7*i],[15,19+1.7*i],[18,18.6+1.7*i]],'#230f1866',.47);
        L(c,[[11,18.5+1.7*i],[14,19.4+1.7*i]],'#ffedbb50',.37);
      }
    }
    if (o.shine) { E(c, 14, 12, 1, 8); c.fillStyle = 'rgba(255,255,255,.22)'; c.fill(); }
    if (o.felt) { for (let k = 0; k < 14; k++) dot(c, 6 + (k * 7.3) % 15, 9 + (k * 5.1) % 18, 0.5, 'rgba(0,0,0,.08)'); }
    if (o.fur) { c.beginPath(); for (let k = 0; k < 36; k++) { const x = 6 + (k * 7.7) % 16, y = 10 + (k * 4.3) % 19; c.moveTo(x, y); c.lineTo(x + 0.6, y + 1.4); } c.strokeStyle = shade(col, 0.3); c.lineWidth = 0.4; c.stroke(); }
    if (o.seam) L(c, [[16.4, o.top], [16, 22], [9, 24.4], [4, 26]], cc(o.seam), 0.6);
    if (o.vine) { c.beginPath(); c.moveTo(16, o.top + 2); for (let y = o.top + 2; y < 22; y += 3) { c.quadraticCurveTo(y % 6 < 3 ? 19 : 13, y + 1.5, 16, y + 3); } c.strokeStyle = o.vine; c.lineWidth = 0.7; c.stroke(); for (let y = o.top + 3.6; y < 21; y += 3) dot(c, y % 6 < 3 ? 17.6 : 14.4, y, 0.6, o.vine); L(c, [[3, 25.6], [9, 23.8]], o.vine, 0.6); }
    if (o.bast) { c.beginPath(); for (let k = -10; k < 30; k += 1.6) { c.moveTo(k, 20); c.lineTo(k + 10, 30); c.moveTo(k + 10, 20); c.lineTo(k, 30); } c.strokeStyle = shade(col, -0.35); c.lineWidth = 0.45; c.stroke(); }
    if (o.greave) { const gc = o.greaveCol || col; c.beginPath(); c.moveTo(11.2, o.greave); c.lineTo(20.8, o.greave); c.lineTo(20.8, 21.6); c.lineTo(10.8, 21.6); c.closePath(); }
  });
  c.restore();
  if (o.greave) { const gc = o.greaveCol || col; c.beginPath(); c.moveTo(10.6, o.greave); c.quadraticCurveTo(16, o.greave - 1.6, 21.2, o.greave); c.lineTo(20.8, 21.6); c.quadraticCurveTo(16, 23, 11, 21.6); c.closePath(); P(c, hammered(c,gc,11,10), INK, 1.2); E(c, 13.4, (o.greave + 21) / 2, 1, (21 - o.greave) / 2.6); c.fillStyle = 'rgba(255,255,255,.3)'; c.fill();
    if (o.greaveStyle==='scale'||o.greaveStyle==='lamellar') {
      if(o.greaveStyle==='scale') scaleTex(c,11.4,9,20,21,gc,.93);
      else for(let j=9;j<=20;j+=3) {
        L(c,[[11.4,j],[16,j+.45],[20.3,j]],'#612923',.65);
        for(let i=13;i<20;i+=2.3) L(c,[[i,j],[i,j+2.7]],'#46283083',.3);
      }
    }
    if (o.engrave) { c.beginPath(); for (let y = o.greave + 3; y < 20; y += 4) { c.moveTo(13, y); c.quadraticCurveTo(16, y - 2, 19, y); } c.strokeStyle = o.engrave; c.lineWidth = 0.55; c.stroke(); }
    if (o.boss) { E(c, 16, o.greave + 2, 2.6, 2.4); P(c, shade(gc, 0.1), INK, 0.7); dot(c, 15.4, o.greave + 1.6, 0.6, 'rgba(255,255,255,.5)'); }
    for (const y of [o.greave + 3, 19]) L(c, [[20.4, y], [22.4, y + 0.4]], LEATHER_D, 0.8); }
  if (o.poleyn) { E(c, 16, 7.4, 4.4, 3.4); P(c, shade(col, 0.06), INK, 1.1); Pl(c, [[20, 7.4], [23.6, 4.6], [23, 9.4]]); P(c, shade(col, -0.05), INK, 0.8); dot(c, 15, 6.6, 0.9, 'rgba(255,255,255,.5)'); }
  if (o.cuisse) { c.beginPath(); c.moveTo(11.4, 1.6); c.lineTo(20.6, 1.6); c.lineTo(20.2, 4.6); c.lineTo(11.6, 4.6); c.closePath(); P(c, col, INK, 0.9); }
  if (o.sabaton) { c.save(); footPath(c, 21.6, o.toe); c.clip(); R(c, 0, 21, 32, 10); c.fillStyle = col; c.fill(); noShadow(c, () => { for (let x = 6; x < 21; x += 2.2) L(c, [[x, 22], [x - 1.6, 29.4]], INK, 0.45); }); c.restore(); footPath(c, 21.6, o.toe); c.strokeStyle = INK; c.lineWidth = 1; c.stroke(); }
  if (o.fold) { c.beginPath(); c.moveTo(11.4, o.top); c.lineTo(20.8, o.top); c.lineTo(20.6, o.top + 3.4); c.lineTo(11.4, o.top + 3.4); c.closePath(); P(c, shade(col, 0.14), INK, 0.9); }
  if (o.foldFelt) { c.beginPath(); c.moveTo(10.2, o.top - 0.4); c.lineTo(22, o.top - 0.4); c.lineTo(21.8, o.top + 4); c.lineTo(10.4, o.top + 4); c.closePath(); P(c, shade(col, -0.08), INK, 1); }
  if (o.cuffHi) { c.beginPath(); c.moveTo(10.4, o.top - 1); c.lineTo(22.4, o.top - 2); c.lineTo(21, o.top + 4); c.lineTo(11.4, o.top + 4); c.closePath(); P(c, o.cuffHi, INK, 1); }
  if (o.band) { R(c, 11.4, o.top, 9.4, 2); P(c, cc(o.band), INK, 0.6); }
  if (o.gem) dot(c, 16, o.top + 1, 0.8, cc(o.gem));
  if (o.sole) L(c, [[4, 29.4], [21.2, 29.4]], o.sole, 1.2);
  if (o.heel) { R(c, 18, 28.4, 3.4, 2); P(c, '#3a2a1a', INK, 0.5); }
  if (o.spur) { L(c, [[21.2, 26], [24.2, 26.4]], o.spur, 0.9); E(c, 25, 26.4, 1, 1); P(c, null, o.spur, 0.6); }
  if (o.hob) for (let x = 6; x < 21; x += 2.4) dot(c, x, 29.6, 0.45, '#9a9a9a');
  if (o.cross) { const t = o.wrap ? o.wrapTop : o.top + 1; c.beginPath(); for (let y = t; y < 21; y += 3) { c.moveTo(11.4, y); c.lineTo(20.6, y + 3); c.moveTo(20.6, y); c.lineTo(11.4, y + 3); } c.strokeStyle = o.cross; c.lineWidth = 0.7; noShadow(c, () => c.stroke()); }
  if (o.ghillie) { c.beginPath(); for (let y = o.laceTop; y < 22; y += 2.4) { c.moveTo(11.6, y); c.lineTo(20.6, y + 2.4); c.moveTo(20.6, y); c.lineTo(11.6, y + 2.4); } c.moveTo(9, 23.6); c.lineTo(13, 22.6); c.strokeStyle = o.ghillie; c.lineWidth = 0.6; noShadow(c, () => c.stroke()); }
  if (o.strap) { L(c, [[9, 23.4], [14, 29.2]], o.strap, 1); L(c, [[11.4, 21.4], [20.6, 22.2]], o.strap, 1); dot(c, 19.6, 22.2, 0.6, BRASS); }
  if (o.wool) { for (const y of [3, 19]) { R(c, 11.4, y, 9.4, 3); P(c, cc(o.wool), INK, 0.6); noShadow(c, () => L(c, [[11.6, y + 1.5], [20.6, y + 1.5]], 'rgba(0,0,0,.2)', 0.4)); } }
}
function legs(c, it, o) {
  const cols = (CULTURES[it.culture]?.colors) || ['#7a6a4a', '#c9b48a', '#e4dccb', '#5a3a22'];
  const cc = v => v && v[0] === 'c' && v.length === 2 ? cols['ABCD'.indexOf(v[1])] : v;
  const m = metalOf(it);
  c.save(); c.translate(5.6, -0.8); oneLeg(c, o, cc, m); footPath(c, 1.6, o.toe, o.fat || 0); c.fillStyle = 'rgba(20,16,12,.32)'; noShadow(c, () => c.fill()); c.restore();
  c.save(); c.translate(-1.2, 1.2); oneLeg(c, o, cc, m); c.restore();
}

// =====================================================================================
// Capes: a cloak seen from the front, open down the middle to its lining, with what fastens it;
// a pelt laid flat; a cape made from a whole hide with the head worn as a hood; a tabard.
// =====================================================================================
const CAPES = {
  travel_cloak: { col: '#6a5a44', hood: 1, lining: '#3a3026', clasp: BRASS, patch: 1 },
  oilskin_cloak: { col: '#4a5236', hood: 1, shine: 1, lining: '#2a2e20', toggles: '#c9b48a' },
  noble_cloak: { col: '#7a1f1f', ermine: 1, clasp: GOLD, chain: 1, hemTrim: GOLD, lining: '#2e2350', flare: 1 },
  purple_cloak: { col: '#5a2a5e', asym: 1, clasp: GOLD, hemTrim: GOLD, lining: '#3a1a40' },
  steppe_felt: { col: '#2a2622', square: 1, shaggy: 1, lining: '#7a1f1f', ties: '#a3261f' },
  steppe_kepenek: { col: '#d6c9a8', square: 1, closed: 1, motif: 'cD', felt: 1 },
  desert_aba: { col: '#7a5a3a', stripes: '#e8dcc0', neckEmb: GOLD, lining: '#3a2a1a', flare: 1.6 },
  desert_burnous: { col: '#ece4d0', hood: 1, tassel: '#a3261f', lining: '#c9bea6', trimCol: 'cB' },
  highland_shawl: { plaid: 1, small: 1, brooch: SILVER, fringe: 1 },
  highland_great_plaid: { plaid: 1, brooch: GOLD, bigBrooch: 1, fringe: 1, flare: 1, belt: LEATHER_D },
  bear_pelt: { pelt: 'bear', col: '#5a3a22' },
  wolf_pelt: { pelt: 'wolf', col: '#8a8478' },
  north_wolf_cape: { headCape: 'wolf', col: '#7a7468', lining: '#2e4a6b', clasp: SILVER },
  forest_bear_cape: { headCape: 'bear', col: '#4a3020', lining: '#7a1f1f', clasp: GOLD, chain: 1 },
  west_tabard: { tabard: 1, charge: 'cross' },
  west_heraldic_tabard: { tabard: 1, charge: 'quarterly', hemTrim: GOLD },
};
function cloakPath(c, o) {
  const f = o.flare || 0, hem = o.small ? 23 : 29.6;
  c.beginPath(); c.moveTo(12.6, 3.8); c.quadraticCurveTo(16, 5.4, 19.4, 3.8);
  if (o.square) { c.lineTo(28.6, 5.6); c.lineTo(29.4 + f, hem); } else { c.bezierCurveTo(24, 4.4, 27.4, 7, 27.8, 11); if (!o.small) c.lineTo(29.6 + f, hem); }
  if (o.small) { c.lineTo(27.8, 17); c.lineTo(16, 28.4); c.lineTo(4.2, 17); } else c.quadraticCurveTo(16, 31.6, 2.4 - f, hem);
  if (o.square) { c.lineTo(3.4, 5.6); } else { c.lineTo(4.2, 11); c.bezierCurveTo(4.6, 7, 8, 4.4, 12.6, 3.8); }
  c.closePath();
}
function plaidFill(c, cols, x0, y0, x1, y1) {
  noShadow(c, () => { R(c, x0, y0, x1 - x0, y1 - y0); c.fillStyle = cols[0]; c.fill();
    c.globalAlpha = 0.55; for (let x = x0; x < x1; x += 5) { R(c, x, y0, 1.8, y1 - y0); c.fillStyle = cols[3]; c.fill(); } for (let y = y0; y < y1; y += 5) { R(c, x0, y, x1 - x0, 1.8); c.fillStyle = cols[3]; c.fill(); } c.globalAlpha = 1;
    c.beginPath(); for (let x = x0 + 3.4; x < x1; x += 5) { c.moveTo(x, y0); c.lineTo(x, y1); } for (let y = y0 + 3.4; y < y1; y += 5) { c.moveTo(x0, y); c.lineTo(x1, y); } c.strokeStyle = cols[2]; c.lineWidth = 0.35; c.stroke(); });
}
function animalHead(c, kind, x, y, s, col) { // seen from above, snout pointing down
  c.save(); c.translate(x, y); c.scale(s, s);
  const ear = kind === 'wolf' ? [[-4.2, -2.6], [-3, -7], [-1, -3.4]] : null;
  if (ear) { for (const d of [-1, 1]) { Pl(c, ear.map(([a, b]) => [a * d, b])); P(c, col, INK, 1); Pl(c, [[-3.6 * d, -3], [-3 * d, -5.6], [-1.8 * d, -3.4]]); c.fillStyle = shade(col, -0.35); c.fill(); } }
  else for (const d of [-1, 1]) { E(c, 3.8 * d, -3.6, 1.8, 1.6); P(c, col, INK, 1); dot(c, 3.8 * d, -3.6, 0.8, shade(col, -0.35)); }
  c.beginPath(); if (kind === 'wolf') { c.moveTo(-4.6, -2.4); c.quadraticCurveTo(0, -5, 4.6, -2.4); c.quadraticCurveTo(4, 2, 1.6, 6.6); c.quadraticCurveTo(0, 7.6, -1.6, 6.6); c.quadraticCurveTo(-4, 2, -4.6, -2.4); }
  else { c.moveTo(-5, -1.8); c.quadraticCurveTo(0, -5.4, 5, -1.8); c.quadraticCurveTo(5.2, 2.6, 2.4, 4.6); c.quadraticCurveTo(0, 6.2, -2.4, 4.6); c.quadraticCurveTo(-5.2, 2.6, -5, -1.8); }
  c.closePath(); P(c, col, INK, 1.2);
  const muz = kind === 'wolf' ? [0, 4.4, 1.7, 2.8] : [0, 3.4, 2.4, 1.8];
  E(c, ...muz); c.fillStyle = shade(col, 0.22); c.fill();
  E(c, 0, kind === 'wolf' ? 6.4 : 4.6, 1, 0.7); c.fillStyle = INK; c.fill();
  for (const d of [-1, 1]) { E(c, 2 * d, -0.4, 0.8, 0.5, d * 0.4); c.fillStyle = INK; c.fill(); dot(c, 2 * d + 0.2, -0.5, 0.2, '#d4ac4c'); }
  c.restore();
}
function furStrokes(c, col, x0, y0, x1, y1, n = 60) { noShadow(c, () => { c.beginPath(); for (let k = 0; k < n; k++) { const x = x0 + (k * 7.31) % (x1 - x0), y = y0 + (k * 4.77) % (y1 - y0); c.moveTo(x, y); c.lineTo(x + 0.4, y + 1.6); } c.strokeStyle = shade(col, 0.28); c.lineWidth = 0.45; c.stroke(); c.beginPath(); for (let k = 0; k < n; k++) { const x = x0 + (k * 5.13 + 2) % (x1 - x0), y = y0 + (k * 3.91 + 1) % (y1 - y0); c.moveTo(x, y); c.lineTo(x - 0.3, y + 1.4); } c.strokeStyle = shade(col, -0.3); c.stroke(); }); }
function capes(c, it, o) {
  const cols = (CULTURES[it.culture]?.colors) || ['#7a6a4a', '#c9b48a', '#e4dccb', '#5a3a22'];
  const cc = v => v && v[0] === 'c' && v.length === 2 ? cols['ABCD'.indexOf(v[1])] : v;
  if (o.pelt) {
    const wolf = o.pelt === 'wolf', col = o.col;
    c.beginPath(); // a hide laid flat: forelegs out, hind legs out, tail for the wolf
    c.moveTo(16, 6); c.bezierCurveTo(20, 6, 22, 8, 23, 10); c.lineTo(28.6, 9); c.lineTo(29.4, 12); c.lineTo(24, 14); c.bezierCurveTo(25, 18, 25, 22, 23.6, 24); c.lineTo(28.6, 27.4); c.lineTo(26.8, 29.8); c.lineTo(21, 27);
    if (wolf) { c.lineTo(17.4, 28); c.lineTo(17.6, 31.6); c.lineTo(14.4, 31.6); c.lineTo(14.6, 28); } else c.quadraticCurveTo(16, 29.4, 11, 27);
    c.lineTo(11, 27); c.lineTo(5.2, 29.8); c.lineTo(3.4, 27.4); c.lineTo(8.4, 24); c.bezierCurveTo(7, 22, 7, 18, 8, 14); c.lineTo(2.6, 12); c.lineTo(3.4, 9); c.lineTo(9, 10); c.bezierCurveTo(10, 8, 12, 6, 16, 6); c.closePath();
    P(c, col, INK, 1.3);
    c.save(); c.clip(); furStrokes(c, col, 2, 6, 30, 32, 90); E(c, 16, 18, 5, 8); c.fillStyle = 'rgba(0,0,0,.12)'; noShadow(c, () => c.fill()); if (wolf) { E(c, 16, 17, 3, 9); c.fillStyle = shade(col, 0.25); noShadow(c, () => c.fill()); } c.restore();
    for (const [x, y, d] of [[29, 10.6, 1], [3, 10.6, -1], [27.8, 28.6, 1], [4.2, 28.6, -1]]) for (let k = -1; k <= 1; k++) L(c, [[x, y + k * 0.8], [x + d * 1.2, y + k * 0.9]], '#e8e0d0', 0.45);
    animalHead(c, o.pelt, 16, 6.4, wolf ? 0.82 : 0.86, wolf ? shade(col, -0.05) : col);
    return;
  }
  if (o.tabard) {
    c.beginPath(); c.moveTo(12, 3.6); c.quadraticCurveTo(16, 6.6, 20, 3.6); c.lineTo(24, 4.8); c.lineTo(24.2, 30); c.lineTo(16.6, 30); c.lineTo(16, 27); c.lineTo(15.4, 30); c.lineTo(7.8, 30); c.lineTo(8, 4.8); c.closePath();
    P(c, cols[0], INK, 1.4);
    c.save(); c.clip(); noShadow(c, () => {
      if (o.charge === 'cross') { R(c, 14.4, 4, 3.2, 26); c.fillStyle = cols[1]; c.fill(); R(c, 7, 11.6, 18, 3.2); c.fill(); }
      else { R(c, 16, 0, 10, 15); c.fillStyle = cols[1]; c.fill(); R(c, 6, 15, 10, 16); c.fill();
        for (const [x, y, col] of [[12, 10, cols[1]], [20, 22, cols[1]], [20, 10, cols[0]], [12, 22, cols[0]]]) { c.beginPath(); c.moveTo(x, y - 3); c.lineTo(x + 2.2, y); c.lineTo(x, y + 3); c.lineTo(x - 2.2, y); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.4; c.stroke(); } }
      for (let x = 9; x < 24; x += 3) L(c, [[x, 16], [x + (x - 16) * 0.05, 30]], 'rgba(0,0,0,.12)', 0.4);
    }); c.restore();
    if (o.hemTrim) { L(c, [[8, 29.4], [15.4, 29.4]], o.hemTrim, 1); L(c, [[16.6, 29.4], [24, 29.4]], o.hemTrim, 1); L(c, [[12, 3.8], [16, 6.6], [20, 3.8]], o.hemTrim, 1); }
    R(c, 7.8, 16.4, 16.4, 1.6); P(c, LEATHER_D, INK, 0.6); R(c, 15, 16.1, 2, 2.2); P(c, BRASS, INK, 0.4);
    return;
  }
  const col = o.plaid ? cols[0] : cc(o.col);
  if (o.hood || o.headCape) { E(c, 16, 4.4, 6.6, 3.6); P(c, shade(col, -0.12), INK, 1.2); }
  cloakPath(c, o); P(c, col, INK, 1.4);
  c.save(); cloakPath(c, o); c.clip();
  noShadow(c, () => {
    if (o.plaid) plaidFill(c, cols, 0, 0, 32, 32);
    if (o.stripes) for (let x = 3; x < 30; x += 4.2) { R(c, x, 0, 1.6, 32); c.fillStyle = o.stripes; c.fill(); }
    if (o.shaggy || o.headCape) furStrokes(c, col, 2, 4, 30, 31, 110);
    if (o.felt) for (let k = 0; k < 22; k++) dot(c, 4 + (k * 7.3) % 24, 7 + (k * 5.1) % 22, 0.5, 'rgba(0,0,0,.08)');
    c.fillStyle=ramp(c,9,15,22,15,'#17071a44','#ffffde38','#ffe5ad00','#210e1672');
    c.fillRect(0,0,32,32);
    L(c,[[4,28],[10,28.3],[16,27.6],[21,28]],'#211218a1',.69);
    L(c,[[5,27.4],[10,27.7],[16,27],[21,27.4]],'#ffdf9978',.4);
    if(!o.mail&&!o.caligae&&!o.thong) {
      L(c,[[9,23],[11,24.4],[12,27.5]],'#35171e83',.54);
      for(let i=0;i<3;i++) {
        L(c,[[11,18+1.7*i],[15,19+1.7*i],[18,18.6+1.7*i]],'#230f1866',.47);
        L(c,[[11,18.5+1.7*i],[14,19.4+1.7*i]],'#ffedbb50',.37);
      }
    }
    if (o.shine) { c.beginPath(); c.moveTo(7, 12); c.quadraticCurveTo(6, 20, 6.4, 28); c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 1.2; c.stroke(); c.beginPath(); c.moveTo(24.6, 12); c.quadraticCurveTo(26, 20, 25.6, 28); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 0.9; c.stroke(); }
    if (!o.plaid && !o.shaggy && !o.headCape) for (const x of [6.8, 9.6, 22.4, 25.2]) { c.beginPath(); c.moveTo(x + (x < 16 ? 1.4 : -1.4), 12); c.quadraticCurveTo(x, 22, x + (x < 16 ? -1 : 1), 30); c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 0.6; c.stroke(); }
    if (o.motif) { const mc = cc(o.motif); for (const [x, y] of [[16, 12], [9.4, 20], [22.6, 20], [16, 25]]) { c.beginPath(); c.moveTo(x, y - 2.6); c.lineTo(x + 2.2, y); c.lineTo(x, y + 2.6); c.lineTo(x - 2.2, y); c.closePath(); c.strokeStyle = mc; c.lineWidth = 0.8; c.stroke(); for (const d of [-1, 1]) L(c, [[x + d * 2.2, y], [x + d * 3.6, y - 1.2]], mc, 0.6); } L(c, [[3.4, 7.6], [28.6, 7.6]], mc, 0.8); }
    if (o.patch) { R(c, 21.6, 22, 3.6, 3.4); c.fillStyle = '#8a7a5a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.35; c.stroke(); }
  });
  c.restore();
  if (o.fringe) { const pts = o.small ? [[27.8, 17], [16, 28.4], [4.2, 17]] : [[29.6 + (o.flare || 0), 29.6], [16, 30.6], [2.4 - (o.flare || 0), 29.6]];
    for (let k = 0; k < 2; k++) { const [a, b] = [pts[k], pts[k + 1]]; for (let t = 0.04; t < 1; t += 0.07) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; L(c, [[x, y], [x, y + 1.6]], cols[0], 0.5); } } }
  // opening down the front, with its lining
  if (!o.closed && !o.small) {
    const top = o.asym ? [21.4, 7.4] : [16, 5.6];
    c.beginPath(); c.moveTo(top[0], top[1]); c.quadraticCurveTo(top[0] + (o.asym ? -1 : 2), 18, o.asym ? 18.6 : 19.8, 30.6); c.lineTo(o.asym ? 9.6 : 12.2, 30.6); c.quadraticCurveTo(top[0] - (o.asym ? 8 : 2), 18, top[0], top[1]); c.closePath();
    P(c, o.lining || shade(col, -0.4), INK, 1.1);
    if (o.trimCol) { L(c, [[16, 5.6], [17.8, 18], [19.8, 30.6]], cc(o.trimCol), 0.9); L(c, [[16, 5.6], [14.2, 18], [12.2, 30.6]], cc(o.trimCol), 0.9); }
  }
  if (o.hemTrim) { c.beginPath(); c.moveTo(2.4 - (o.flare || 0), 29.4); c.quadraticCurveTo(16, 31.2, 29.6 + (o.flare || 0), 29.4); c.strokeStyle = o.hemTrim; c.lineWidth = 1.1; c.stroke(); }
  if (o.ermine) { c.beginPath(); c.moveTo(9, 3.8); c.quadraticCurveTo(16, 9.6, 23, 3.8); c.lineTo(26.6, 7.4); c.quadraticCurveTo(16, 15, 5.4, 7.4); c.closePath(); P(c, '#efe9dc', INK, 1); for (const [x, y] of [[9, 7.4], [13, 9.6], [19, 9.6], [23, 7.4], [16, 10.6]]) { Pl(c, [[x, y - 0.8], [x + 0.6, y + 0.8], [x - 0.6, y + 0.8]]); c.fillStyle = INK; c.fill(); } }
  if (o.headCape) {
    for (const d of [-1, 1]) { c.save(); c.translate(16 + d * 7.4, 11); c.rotate(d * 0.15); rr(c, -1.6, 0, 3.2, 9, 1.4); P(c, col, INK, 1); for (let k = -1; k <= 1; k++) L(c, [[k * 0.9, 8.6], [k * 1.1, 10.2]], '#e8e0d0', 0.45); c.restore(); }
    animalHead(c, o.headCape, 16, 4.2, o.headCape === 'wolf' ? 0.72 : 0.78, col);
  }
  if (o.square && !o.closed) { L(c, [[16, 6], [16, 9.4]], INK, 0.6); }
  if (o.ties) for (const d of [-1, 1]) L(c, [[16 + d * 0.6, 7.4], [16 + d * 2.2, 12]], o.ties, 0.8);
  if (o.neckEmb) { c.beginPath(); c.moveTo(11, 4.2); c.quadraticCurveTo(13.6, 12, 14.6, 16); c.moveTo(21, 4.2); c.quadraticCurveTo(18.4, 12, 17.4, 16); c.strokeStyle = o.neckEmb; c.lineWidth = 1.2; c.stroke(); for (const y of [7, 10, 13]) { dot(c, 13.6 - (y - 7) * 0.08 + (y - 7) * 0.2, y, 0.5, o.neckEmb); dot(c, 18.4 + (y - 7) * 0.08 - (y - 7) * 0.2, y, 0.5, o.neckEmb); } }
  if (o.tassel) { L(c, [[16, 1.4], [16, -0.2]], INK, 0.6); E(c, 16, 0.6, 0.9, 1.2); P(c, o.tassel, INK, 0.4); }
  if (o.toggles) for (const y of [8, 11.4, 14.8]) { R(c, 14.6, y - 0.5, 2.8, 1); P(c, o.toggles, INK, 0.4); }
  if (o.belt) { R(c, 4.4, 17.4, 23.2, 1.8); P(c, o.belt, INK, 0.7); R(c, 15, 17.1, 2.2, 2.4); P(c, BRASS, INK, 0.4); }
  if (o.chain) { c.beginPath(); c.moveTo(12.4, 7.6); c.quadraticCurveTo(16, 10.4, 19.6, 7.6); c.strokeStyle = o.clasp; c.lineWidth = 0.7; c.setLineDash ? c.setLineDash([0.8, 0.5]) : 0; c.stroke(); c.setLineDash && c.setLineDash([]); }
  if (o.clasp) { const [x, y] = o.asym ? [21.4, 7.4] : o.chain ? [12.4, 7.6] : [16, 6.4]; E(c, x, y, 1.7, 1.7); P(c, o.clasp, INK, 0.8); dot(c, x - 0.5, y - 0.5, 0.5, 'rgba(255,255,255,.6)'); if (o.chain) { E(c, 19.6, 7.6, 1.7, 1.7); P(c, o.clasp, INK, 0.8); } }
  if (o.brooch) { const r = o.bigBrooch ? 2.8 : 1.9, x = 21.4, y = 7.6; E(c, x, y, r, r); P(c, null, INK, 1.8); P(c, null, o.brooch, 1); L(c, [[x - r * 1.4, y + r * 0.8], [x + r * 1.4, y - r * 0.8]], o.brooch, 0.8); if (o.bigBrooch) for (let k = 0; k < 6; k++) dot(c, x + Math.cos(k) * r, y + Math.sin(k) * r, 0.45, '#a3261f'); }
}

// =====================================================================================
// Mounts: a horse's head and neck in profile, facing left, in its own coat, with its mane, face
// marking and the tack its breed and price call for. Barding draws on the same head.
// =====================================================================================
const HORSE = {
  sumpter: { coat: '#8a6a44', mane: '#4a3624', face: 'straight', mane2: 'shaggy', halter: '#b8a070', pack: 1, muzzle: '#5a4632' },
  village_horse: { coat: '#7a4a2a', mane: '#2a1e16', face: 'straight', mane2: 'shaggy', halter: '#b8a070', star: 1 },
  mule: { coat: '#6a5040', mane: '#3a2a20', face: 'mule', mane2: 'roach', halter: '#a3261f', muzzle: '#c9b49a', ears: 'long' },
  hunter_horse: { coat: '#9a5a2a', mane: '#6a3418', face: 'straight', mane2: 'flow', bridle: LEATHER_D, studs: BRASS, blaze: 1, slim: 1 },
  war_horse: { coat: '#4a2a1a', mane: '#1e1612', face: 'roman', mane2: 'flow', bridle: '#2a1e16', brow: '#a3261f', studs: IRON, neck: 1.2, half: 1 },
  steppe_horse: { coat: '#a8885a', mane: '#3a2a1a', face: 'straight', mane2: 'shaggy', bridle: '#5a3418', tassel: '#a3261f', short: 1 },
  steppe_racer: { coat: '#b8b4ac', mane: '#6a6660', face: 'dish', mane2: 'flow', bridle: '#3a2a1a', tassel: 'cB', brow: 'cB', slim: 1, dapple: 1 },
  tulpar: { coat: '#c9a050', mane: '#7a5a2a', face: 'dish', mane2: 'flow', bridle: '#7a1f1f', studs: GOLD, plume: 'feather', beads: '#2f6ea0', sheen: 1, slim: 1 },
  north_pony: { coat: '#d8c49a', mane: '#e8dcc0', maneDark: '#3a2a1a', face: 'pony', mane2: 'upright', bridle: '#3a2a1a', muzzle: '#8a7458', short: 1 },
  north_war_pony: { coat: '#7a6a50', mane: '#2a2420', face: 'pony', mane2: 'shaggy', bridle: '#2a1e16', brow: 'cA', studs: IRON, short: 1, neck: 1.1 },
  destrier: { coat: '#c8c6c0', mane: '#e8e6e0', face: 'roman', mane2: 'flow', bridle: '#3a2a1a', chanfron: 'half', cloth: 'cA', clothB: 'cB', neck: 1.25, dapple: 1 },
  great_destrier: { coat: '#2a2624', mane: '#141210', face: 'roman', mane2: 'flow', bridle: '#2a1e16', chanfron: 'full', spike: 1, crinet: 1, cloth: 'cA', clothB: 'cB', neck: 1.35 },
  desert_horse: { coat: '#8a4a26', mane: '#1e1612', face: 'dish', mane2: 'flow', bridle: '#7a1f1f', tassel: 'cB', slim: 1, sock: 1 },
  noble_desert_horse: { coat: '#e6e2d8', mane: '#cfc9bc', face: 'dish', mane2: 'flow', bridle: GOLD, beads: '#2f6ea0', crescent: GOLD, slim: 1, muzzle: '#4a4440' },
  cataphract_horse: { coat: '#3a2a22', mane: '#1e1612', face: 'roman', mane2: 'roach', bridle: '#2a1e16', chanfron: 'full', crinet: 'scale', plume: 'crest', plumeCol: '#5a2a5e', neck: 1.3 },
  empire_courser: { coat: '#9a4a22', mane: '#5a2a14', face: 'straight', mane2: 'roach', bridle: '#3a2a1a', brow: '#5a2a5e', disc: BRONZE, blaze: 1 },
  forest_horse: { coat: '#6a3a1e', mane: '#e0d0a0', face: 'straight', mane2: 'flow', bridle: '#3a2a1a', brow: 'cB', star: 1 },
  forest_courser: { coat: '#1e1a18', mane: '#141210', face: 'straight', mane2: 'braid', bridle: 'cB', studs: GOLD, bells: GOLD, slim: 1 },
  highland_pony: { coat: '#8a8a86', mane: '#d8d6d0', face: 'pony', mane2: 'shaggy', forelockLong: 1, bridle: '#3a2a1a', short: 1, dapple: 1 },
  highland_garron: { coat: '#a08a60', mane: '#2a2420', face: 'pony', mane2: 'shaggy', forelockLong: 1, bridle: '#3a2a1a', brow: 'plaid', short: 1, neck: 1.15 },
  west_palfrey: { coat: '#c09a5a', mane: '#f0e6cc', face: 'straight', mane2: 'flow', bridle: '#2e3a6a', studs: GOLD, bells: SILVER, blaze: 1, slim: 1 },
};
function horsePath(c, h) {
  const n = h.neck || 1, nose = h.face === 'pony' ? 6 : h.face === 'mule' ? 3.6 : h.slim ? 4.6 : 4.4, ny = h.face === 'pony' ? 18 : 17;
  c.beginPath(); c.moveTo(18.4, 4.8);
  c.quadraticCurveTo(25.4 + n * 2, 7.6, 29 + n, 19); c.lineTo(30.6, 31.8); c.lineTo(18.4 - (n - 1) * 6, 31.8);
  c.quadraticCurveTo(17.4 - (n - 1) * 3, 23.2, 14.8, 18.8);
  c.quadraticCurveTo(13.8, 22.8, 9.2, 22.2 - (h.face === 'pony' ? 0.6 : 0));
  c.quadraticCurveTo(nose + 1.4, 22.6, nose - 0.2, ny + 3);
  c.quadraticCurveTo(nose - 1.4, ny + 1.2, nose, ny - 0.8);
  if (h.face === 'dish') c.quadraticCurveTo(9.2, 13.8, 13.4, 6.4);
  else if (h.face === 'roman') c.quadraticCurveTo(7.4, 9.4, 13.4, 6.4);
  else c.lineTo(13.4, 6.4);
  c.quadraticCurveTo(15.4, 4.4, 18.4, 4.8); c.closePath();
}
function horseHeadArt(c, h, cc) {
  const coat = h.coat, nose = h.face === 'pony' ? 6 : h.face === 'mule' ? 3.6 : 4.4, ny = h.face === 'pony' ? 18 : 17;
  // ears
  const earH = h.ears === 'long' ? 7.6 : 4.6;
  for (const dx of [1.6, 0]) { Pl(c, [[15.8 + dx, 5.8], [16.8 + dx - (h.ears === 'long' ? 1.6 : 0), 5.4 - earH], [19 + dx, 5.2]]); P(c, dx ? shade(coat, -0.2) : coat, INK, 1); }
  // mane behind the neck
  const mc = h.mane;
  if (h.mane2 === 'flow' || h.mane2 === 'braid' || h.mane2 === 'shaggy') { c.beginPath(); c.moveTo(18.6, 4.4); c.quadraticCurveTo(28, 6.6, 31.4, 20); c.lineTo(31.6, 28); c.quadraticCurveTo(28.4, 18, 25.6, 13.6); c.quadraticCurveTo(22, 8, 18.6, 6.6); c.closePath(); P(c, mc, INK, 1); }
  horsePath(c, h); P(c, coat, INK, 1.4);
  c.save(); horsePath(c, h); c.clip();
  noShadow(c, () => {
    c.fillStyle=ramp(c,9,16,27,10,'#150c183c','#ffdfa927','#3513206a','#fff9d833','#28111e55');
    c.fillRect(0,0,32,32);
    c.beginPath(); c.moveTo(12.6,21); c.quadraticCurveTo(21,16,16,11);
    c.quadraticCurveTo(22,12,21.5,27); c.closePath(); P(c,'#22111e44',null);
    L(c,[[13,19.4],[15.3,17.2],[15.8,15]],'#f3d59568',.6);
    for(let j=0;j<4;j++) L(c,[[19+j*.84,11+j*.4],[24+j*.78,22+j]],'#f5d7a939',.4);
    E(c, 13, 14.4, 3.8, 4.6, -0.5); c.fillStyle = 'rgba(255,255,255,.12)'; c.fill(); // cheek light
    if (h.sheen) { c.beginPath(); c.moveTo(20, 9); c.quadraticCurveTo(26, 14, 27, 28); c.strokeStyle = 'rgba(255,240,190,.5)'; c.lineWidth = 1.4; c.stroke(); E(c, 12.4, 13, 1.6, 4, -0.6); c.fillStyle = 'rgba(255,245,200,.45)'; c.fill(); }
    if (h.dapple) for (let k = 0; k < 14; k++) { E(c, 16 + (k * 5.3) % 13, 14 + (k * 3.7) % 16, 1, 0.8); c.fillStyle = 'rgba(255,255,255,.22)'; c.fill(); }
    if (h.muzzle) { E(c, nose + 1.6, ny + 2.2, 3.2, 3.4, -0.4); c.fillStyle = h.muzzle; c.fill(); }
    if (h.blaze) { c.beginPath(); c.moveTo(13.2, 6.8); c.lineTo(14.6, 7.4); c.lineTo(nose + 2.6, ny + 1); c.lineTo(nose + 0.4, ny + 0.6); c.closePath(); c.fillStyle = '#f2efe6'; c.fill(); }
    if (h.star) { Pl(c, [[13.6, 8], [14.6, 9.6], [12.8, 9.8]]); c.fillStyle = '#f2efe6'; c.fill(); }
    if (h.mane2 === 'upright') { c.beginPath(); c.moveTo(18.4, 4.4); c.quadraticCurveTo(26, 6, 30.4, 16); c.lineTo(28, 17.6); c.quadraticCurveTo(24, 9, 18, 7.4); c.closePath(); c.fillStyle = h.mane; c.fill(); L(c, [[18.6, 5.4], [24, 7.6], [29.2, 16.4]], h.maneDark, 1); }
    if (h.mane2 === 'roach') { c.beginPath(); c.moveTo(18.4, 4.4); c.quadraticCurveTo(26.6, 6.4, 30.4, 17); c.lineTo(29, 17.6); c.quadraticCurveTo(25, 9.4, 18.4, 6.6); c.closePath(); c.fillStyle = h.mane; c.fill(); }
    if (h.pack) { R(c, 18, 26, 16, 2.4); c.fillStyle = '#b8a070'; c.fill(); L(c, [[18, 26], [34, 26]], INK, 0.5); }
  });
  c.restore();
  if (h.mane2 === 'shaggy' || h.mane2 === 'flow') noShadow(c, () => { c.beginPath(); for (let k = 0; k < 9; k++) { const t = k / 8, x = 19.6 + t * 10.6, y = 6 + t * t * 14; c.moveTo(x, y); c.quadraticCurveTo(x + 1.6, y + 3, x + (h.mane2 === 'shaggy' ? 0.6 : 2.4), y + 5); } c.strokeStyle = shade(mc, 0.25); c.lineWidth = 0.5; c.stroke(); });
  if (h.mane2 === 'braid') for (let k = 0; k < 6; k++) { const t = k / 5, x = 20 + t * 9.6, y = 6.4 + t * t * 13; E(c, x + 0.6, y + 1.2, 1, 1.5, -0.5); P(c, h.mane, INK, 0.5); dot(c, x + 0.6, y + 2.6, 0.4, cc('cB')); }
  // forelock
  c.beginPath(); c.moveTo(15.8, 5.4); c.quadraticCurveTo(13.6, 7.4, h.forelockLong ? 11.4 : 13, h.forelockLong ? 11.6 : 9.2); c.quadraticCurveTo(15.4, 8, 17.4, 6); c.closePath(); P(c, h.mane2 === 'upright' ? h.mane : mc, INK, 0.7);
  // eye, nostril, mouth
  L(c,[[11.2,10.1],[12.9,9],[14.1,9.5]],'#2a110c81',.56);
  L(c,[[12,11.7],[13.6,11]],'#ffe9bc90',.45);
  E(c, 12.6, 10.6, 1.1, 0.8, -0.5); P(c, '#1a120c', null); dot(c, 12.3, 10.3, 0.35, 'rgba(255,255,255,.8)');
  c.beginPath(); c.arc(nose + 1, ny + 0.2, 0.9, 0.6, 3.4); c.strokeStyle = INK; c.lineWidth = 0.6; noShadow(c, () => c.stroke());
  L(c, [[nose + 0.3, ny + 3.3], [nose + 2.8, ny + 3.6]], INK, 0.5);
}
function horseTack(c, h, cc) {
  const nose = h.face === 'pony' ? 6 : h.face === 'mule' ? 3.6 : 4.4, ny = h.face === 'pony' ? 18 : 17;
  if (h.halter) { const hc = cc(h.halter); L(c, [[15.8, 6.4], [13.8, 16.6]], hc, 1.1); L(c, [[nose + 0.4, ny - 2], [12.4, 18.4], [13.8, 16.6]], hc, 1.1); L(c, [[9.8, 20.2], [16, 31]], hc, 0.9); return; }
  if (!h.bridle) return;
  const bc = cc(h.bridle), bitX = nose + 3.4, bitY = ny + 3;
  L(c, [[16, 6.2], [14.6, 12], [bitX, bitY]], bc, 1.1); // cheekpiece
  L(c, [[nose + 0.6, ny - 2.6], [11, ny + 0.6]], bc, 1.1); // noseband
  L(c, [[14.8, 8.4], [17.6, 18.4]], bc, 0.8); // throatlatch
  const brow = h.brow === 'plaid' ? null : cc(h.brow) || bc; L(c, [[13.8, 6.8], [16.8, 6]], INK, 1.6); L(c, [[13.8, 6.8], [16.8, 6]], brow || cc('cA'), 1);
  if (h.brow === 'plaid') { L(c, [[13.8, 6.8], [16.8, 6]], cc('cA'), 1); dot(c, 15.2, 6.4, 0.4, cc('cD')); }
  E(c, bitX, bitY, 0.9, 0.9); P(c, null, IRON, 0.6);
  c.beginPath(); c.moveTo(bitX, bitY); c.quadraticCurveTo(14, 26, 18.4, 31.6); c.strokeStyle = bc; c.lineWidth = 0.9; noShadow(c, () => c.stroke()); // rein
  if (h.studs) for (const [x, y] of [[15.6, 8.2], [15, 10.6], [14.4, 13], [8.6, ny - 1.4], [10, ny - 0.4]]) dot(c, x, y, 0.5, h.studs);
  if (h.tassel) { L(c, [[16.4, 15], [16.4, 18.4]], INK, 0.6); Pl(c, [[15.4, 18], [17.4, 18], [17.8, 22], [15, 22]]); P(c, cc(h.tassel), INK, 0.5); }
  if (h.beads) for (const [x, y] of [[14, 13.6], [13.6, 15.4], [12.4, 17]]) dot(c, x, y, 0.55, h.beads);
  if (h.crescent) { c.beginPath(); c.arc(17.6, 22, 2, 0.2, Math.PI - 0.2); c.strokeStyle = h.crescent; c.lineWidth = 1; noShadow(c, () => c.stroke()); L(c, [[16.4, 16.4], [17.6, 21.4]], h.crescent, 0.5); }
  if (h.bells) for (const [x, y] of [[17.8, 19.6], [19.6, 21.4], [21.2, 23.6]]) { E(c, x, y, 0.8, 0.8); P(c, h.bells, INK, 0.4); }
  if (h.disc) { E(c, 15.2, 7, 1.6, 1.6); P(c, h.disc, INK, 0.6); E(c, 21.6, 26, 2.6, 2.6); P(c, h.disc, INK, 0.8); dot(c, 21, 25.4, 0.8, 'rgba(255,255,255,.5)'); }
}
function horseArmour(c, h, cc, m) {
  const nose = h.face === 'pony' ? 6 : 4.4, ny = 17;
  if (h.cloth) { // caparison over the lower neck
    c.save(); horsePath(c, h); c.clip();
    c.beginPath(); c.moveTo(14, 23); c.quadraticCurveTo(22, 17, 32, 15.4); c.lineTo(32, 32); c.lineTo(12, 32); c.closePath(); P(c, cc(h.cloth), INK, 1.1);
    noShadow(c, () => { c.save(); c.clip(); for (let x = 16; x < 32; x += 4.6) { R(c, x, 14, 2.3, 18); c.fillStyle = cc(h.clothB); c.fill(); } c.restore(); });
    c.restore(); c.beginPath(); c.moveTo(14, 23); c.quadraticCurveTo(22, 17, 32, 15.4); c.strokeStyle = GOLD; c.lineWidth = 0.8; noShadow(c, () => c.stroke());
  }
  if (h.crinet) { // plates or scales along the top of the neck
    c.save(); horsePath(c, h); c.clip(); c.beginPath(); c.moveTo(18.4, 4.4); c.quadraticCurveTo(27.6, 7, 31.4, 20); c.lineTo(31.4, 24); c.quadraticCurveTo(24, 10.6, 17.6, 8.6); c.closePath(); P(c, h.crinet === 'scale' ? BRONZE : m, INK, 1);
    if (h.crinet === 'scale') { c.save(); c.clip(); scaleTex(c, 16, 3, 32, 25, BRONZE, 0.9); c.restore(); } else for (let k = 0; k < 6; k++) { const t = k / 6, t2 = (k + 1) / 6; const a = [18.4 + t * 11, 4.8 + t * t * 15], b = [18.4 + t2 * 11, 4.8 + t2 * t2 * 15]; Pl(c, [a, b, [b[0] - 1.4, b[1] + 3.8], [a[0] - 1.2, a[1] + 3.6]]); P(c, shade(m, k % 2 ? -0.12 : 0.06), INK, 0.5); dot(c, (a[0] + b[0]) / 2 - 0.6, (a[1] + b[1]) / 2 + 1.6, 0.4, BRASS); }
    c.restore();
  }
  if (h.chanfron) { // face plate from poll to nose
    const end = h.chanfron === 'full' ? [nose + 1.2, ny - 0.6] : [9.6, 12.6];
    c.beginPath(); c.moveTo(16.8, 5.2); c.lineTo(13.2, 6.4); c.lineTo(end[0], end[1]); c.lineTo(end[0] + 3, end[1] + 1.4); c.lineTo(14.4, 12.4); c.lineTo(17.2, 9.4); c.closePath(); P(c, h.crinet === 'scale' ? BRONZE : m, INK, 1.1);
    L(c, [[15, 6.4], [end[0] + 1.6, end[1] + 0.6]], 'rgba(255,255,255,.4)', 0.6);
    E(c, 12.8, 10.4, 1.3, 1.1); P(c, '#1a120c', INK, 0.5); // eye cup
    if (h.spike) { Pl(c, [[14.2, 7.4], [11.6, 2.6], [15.6, 6.6]]); P(c, m, INK, 0.7); }
  }
  if (h.plume) { if (h.plume === 'feather') { for (const [dx, col] of [[0, '#e8e0d0'], [1.6, '#2f6ea0'], [-1.4, GOLD]]) { c.beginPath(); c.moveTo(16.4, 5); c.quadraticCurveTo(15 + dx, 0, 19 + dx * 1.6, -0.6); c.strokeStyle = col; c.lineWidth = 1.2; noShadow(c, () => c.stroke()); } }
    else { c.beginPath(); c.moveTo(15.6, 5.2); c.quadraticCurveTo(18, -0.4, 24, 1.4); c.quadraticCurveTo(20, 3, 17.6, 5.6); c.closePath(); P(c, h.plumeCol, INK, 0.8); } }
}
const CAMEL = {
  camel: { coat: '#c49a62', bridle: '#7a4a28', rope: 1 },
  war_camel: { coat: '#a8784a', bridle: '#7a1f1f', tassels: ['#a3261f', '#2f6e5a', GOLD], beads: '#2f6ea0', cloth: 1 },
};
function camelPath(c) {
  c.beginPath(); c.moveTo(30.6, 31.8); c.lineTo(19.8, 31.8);
  c.quadraticCurveTo(20, 22, 14.4, 16.6); c.quadraticCurveTo(12, 15.2, 8.2, 15.6); c.quadraticCurveTo(5, 15.8, 3.6, 14.6); c.quadraticCurveTo(1.6, 13.6, 2.6, 11.4);
  c.quadraticCurveTo(3, 9.4, 5.2, 8.8); c.quadraticCurveTo(9, 6.2, 13.2, 5.8); c.quadraticCurveTo(16.4, 5.6, 17.2, 8.4);
  c.quadraticCurveTo(25, 12, 27, 20); c.quadraticCurveTo(29, 25, 30.6, 31.8); c.closePath();
}
function camelHead(c, it, k) {
  const cols = (CULTURES[it.culture]?.colors) || ['#7a6a4a', '#c9b48a'];
  E(c, 15.4, 5.4, 1.2, 1.8, 0.6); P(c, shade(k.coat, -0.15), INK, 0.8); // ear
  camelPath(c); P(c, k.coat, INK, 1.4);
  c.save(); camelPath(c); c.clip(); noShadow(c, () => { E(c, 24, 26, 6, 8); c.fillStyle = 'rgba(0,0,0,.12)'; c.fill(); c.beginPath(); for (let i = 0; i < 16; i++) { const t = i / 15, x = 18 + t * 10, y = 9 + t * 18; c.moveTo(x, y); c.lineTo(x + 1, y + 1.4); } c.strokeStyle = shade(k.coat, -0.25); c.lineWidth = 0.6; c.stroke(); E(c, 9, 9.6, 3, 2.2, -0.3); c.fillStyle = 'rgba(255,255,255,.14)'; c.fill(); }); c.restore();
  E(c, 10.6, 9, 1, 0.7, -0.3); P(c, '#1a120c', null); L(c, [[9.4, 8.2], [11.8, 8]], INK, 0.6); // heavy-lidded eye
  L(c, [[3.4, 11], [4.6, 11.6]], INK, 0.6); L(c, [[3, 13.2], [7, 13.8]], INK, 0.55);
  const bc = k.bridle; L(c, [[14.4, 7.4], [12.6, 14.6]], bc, 1.1); L(c, [[5.6, 9], [6.6, 14.8]], bc, 1.1); L(c, [[6.2, 11.6], [12.4, 11]], bc, 0.9);
  if (k.rope) { c.beginPath(); c.moveTo(6.2, 13.4); c.quadraticCurveTo(10, 24, 18, 30); c.strokeStyle = '#b8a070'; c.lineWidth = 0.9; noShadow(c, () => c.stroke()); }
  if (k.cloth) { c.save(); camelPath(c); c.clip(); R(c, 14, 24, 18, 3); c.fillStyle = cols[1]; c.fill(); R(c, 14, 27, 18, 5); c.fillStyle = '#7a1f1f'; c.fill(); c.restore(); for (let x = 20.6; x < 30; x += 2) L(c, [[x, 31.6], [x, 30]], GOLD, 0.5); }
  if (k.tassels) k.tassels.forEach((col, j) => { const [x, y] = [[13, 15.4], [9.6, 15.6], [7, 15.4]][j]; L(c, [[x, y], [x, y + 2]], INK, 0.5); Pl(c, [[x - 0.9, y + 1.8], [x + 0.9, y + 1.8], [x + 1.2, y + 5], [x - 1.2, y + 5]]); P(c, col, INK, 0.45); });
  if (k.beads) for (const [x, y] of [[13.8, 9.4], [13.4, 11.4], [13, 13.4]]) dot(c, x, y, 0.55, k.beads);
}
function horse(c, it, h) {
  const cols = (CULTURES[it.culture]?.colors) || ['#7a1f1f', '#d4ac4c', '#e4dccb', '#2e2a28'];
  const cc = v => v && v[0] === 'c' && v.length === 2 ? cols['ABCD'.indexOf(v[1])] : v;
  horseHeadArt(c, h, cc); horseArmour(c, h, cc, metalOf(it)); horseTack(c, h, cc);
}

// =====================================================================================
// Harness: a saddle on its own, seen from the side; barding shown on a plain bay horse,
// covering the neck (and the face, where it has a chanfron).
// =====================================================================================
const SADDLE = {
  saddle: { seat: '#6a3a1e', blanket: '#7a1f1f', blanketB: '#d4ac4c', stirrup: IRON, high: 1 },
  highland_saddle: { seat: '#7a5a3a', pad: '#d8cdb0', blanket: 'plaid', stirrup: '#b8a070', rope: 1 },
};
function saddle(c, it, o) {
  const cols = (CULTURES[it.culture]?.colors) || ['#2f6e5a', '#c9b48a', '#e4dccb', '#7a1f1f'];
  // blanket
  c.beginPath(); c.moveTo(3, 13.4); c.lineTo(29, 13.4); c.lineTo(28, 25.6); c.lineTo(4, 25.6); c.closePath();
  if (o.blanket === 'plaid') { P(c, cols[0], INK, 1.2); c.save(); c.clip(); plaidFill(c, cols, 2, 12, 30, 27); c.restore(); c.beginPath(); c.moveTo(3, 13.4); c.lineTo(29, 13.4); c.lineTo(28, 25.6); c.lineTo(4, 25.6); c.closePath(); P(c, null, INK, 1.2); }
  else { P(c, o.blanket, INK, 1.2); L(c, [[4.4, 23.6], [27.6, 23.6]], o.blanketB, 1); for (let x = 5; x < 28; x += 1.6) L(c, [[x, 25.6], [x, 27]], o.blanketB, 0.5); }
  // saddle tree and seat
  c.beginPath();
  if (o.high) { c.moveTo(6.4, 15.4); c.lineTo(5.4, 6.6); c.quadraticCurveTo(6.6, 4.8, 8.4, 6.4); c.quadraticCurveTo(10, 11.8, 16, 12); c.quadraticCurveTo(22, 12, 24.4, 6.4); c.quadraticCurveTo(26.8, 4, 27.6, 6.4); c.lineTo(26.4, 15.4); }
  else { c.moveTo(6.4, 15.4); c.quadraticCurveTo(6, 10.4, 8.4, 10.2); c.quadraticCurveTo(16, 12.8, 24, 10.2); c.quadraticCurveTo(26.4, 10.4, 26, 15.4); }
  c.quadraticCurveTo(16, 17, 6.4, 15.4); c.closePath(); P(c, o.pad || o.seat, INK, 1.3);
  noShadow(c, () => { if (o.pad) { for (let k = 0; k < 18; k++) dot(c, 8 + (k * 5.3) % 17, 11 + (k * 3.1) % 4, 0.45, 'rgba(0,0,0,.15)'); } else { c.beginPath(); c.moveTo(9, 13.2); c.quadraticCurveTo(16, 14.6, 23.4, 13.2); c.strokeStyle = 'rgba(255,240,210,.35)'; c.lineWidth = 0.4; c.stroke(); E(c, 12, 10.6, 3, 1); c.fillStyle = 'rgba(255,255,255,.16)'; c.fill(); } });
  if (o.high) { dot(c, 6.6, 6, 0.8, BRASS); dot(c, 26.4, 5.8, 0.8, BRASS); }
  // flap, girth and stirrup
  c.beginPath(); c.moveTo(11.4, 15.4); c.lineTo(20.4, 15.4); c.lineTo(19.6, 22.6); c.quadraticCurveTo(16, 24, 12.2, 22.6); c.closePath(); P(c, o.seat, INK, 1);
  L(c, [[16, 22.8], [16, 31]], LEATHER_D, 1.4);
  L(c, [[15.4, 15.6], [15.8, 25]], o.rope ? o.stirrup : LEATHER_D, 0.9);
  if (o.rope) { E(c, 15.8, 27, 2.6, 2.2); P(c, null, INK, 1.6); P(c, null, o.stirrup, 0.9); }
  else { Pl(c, [[15.8, 24.6], [18.6, 29.6], [13, 29.6]]); P(c, null, INK, 1.8); P(c, null, o.stirrup, 1); L(c, [[12.6, 29.8], [19, 29.8]], o.stirrup, 1.4); }
}
const BARDING = {
  leather_barding: { neck: '#7a4a28', stitch: 1, face: '#6a3a1e' },
  mail_barding: { neck: 'mail', faceMail: 1 },
  steppe_felt_barding: { neck: '#d6c9a8', quilt: 'cD', tassels: ['cD', 'cB', 'cD'] },
  forest_barding: { neck: 'cA', trim: 'cB', face: '#5a3a22', fringe: 'cB' },
  scale_barding: { neck: 'scale', tint: BRONZE, face: 'scale', plume: '#5a2a5e' },
  plate_barding: { neck: 'plate', face: 'plate', spike: 1, cloth: 1 },
  north_fur_barding: { neck: 'fur', furCol: '#6a5a46', under: 'cA' },
  desert_mail_barding: { neck: 'mail', fringe: 'cB', tassels: ['cB', 'cD', 'cC'], faceCloth: 'cB' },
  steppe_lamellar_barding: { neck: 'lamellar', lace: '#a3261f', face: 'lamellar', tassels: ['#a3261f'] },
};
function neckCover(c) { c.beginPath(); c.moveTo(17, 5.4); c.quadraticCurveTo(27.4, 7.6, 31.2, 19); c.lineTo(31.4, 32); c.lineTo(15.4, 32); c.quadraticCurveTo(16.4, 24, 14.4, 17.8); c.quadraticCurveTo(16.4, 12, 17, 5.4); c.closePath(); }
function faceCover(c) { c.beginPath(); c.moveTo(17, 5.2); c.lineTo(13.2, 6.4); c.lineTo(5.4, 15.8); c.lineTo(8.8, 17.6); c.lineTo(14.6, 12.8); c.lineTo(17.2, 9.6); c.closePath(); }
function barding(c, it, b) {
  const cols = (CULTURES[it.culture]?.colors) || ['#7a1f1f', '#d4ac4c', '#e4dccb', '#2e2a28'];
  const cc = v => v && v[0] === 'c' && v.length === 2 ? cols['ABCD'.indexOf(v[1])] : v;
  const m = metalOf(it), base = { coat: '#8a8680', dapple: 1, mane: '#1e1612', face: 'straight', mane2: 'flow', bridle: '#2a1e16', neck: 1.2 };
  horseHeadArt(c, base, cc);
  const mat = b.neck, col = mat === 'mail' ? MAIL : mat === 'scale' ? (b.tint || m) : mat === 'plate' ? m : mat === 'lamellar' ? m : mat === 'fur' ? b.furCol : cc(mat);
  c.save(); horsePath(c, base); c.clip();
  if (b.under) { c.beginPath(); c.moveTo(14, 24); c.quadraticCurveTo(22, 19, 32, 17); c.lineTo(32, 32); c.lineTo(12, 32); c.closePath(); P(c, cc(b.under), INK, 1); }
  neckCover(c); P(c, col, INK, 1.2);
  c.save(); neckCover(c); c.clip();
  noShadow(c, () => {
    if (mat === 'mail') mailTex(c, 13, 4, 32, 32, MAIL);
    if (mat === 'scale') scaleTex(c, 13, 4, 32, 32, col, 1);
    if (mat === 'lamellar') { c.beginPath(); for (let y = 5; y < 32; y += 2.4) for (let x = 13 + (Math.round(y / 2.4) % 2) * 0.7; x < 32; x += 1.4) { c.moveTo(x, y); c.lineTo(x, y + 2.2); } c.strokeStyle = shade(col, -0.4); c.lineWidth = 0.35; c.stroke(); c.beginPath(); for (let y = 5; y < 32; y += 2.4) { c.moveTo(13, y); c.lineTo(32, y); } c.strokeStyle = b.lace; c.lineWidth = 0.55; c.stroke(); }
    if (mat === 'plate') for (let k = 0; k < 7; k++) { const y = 6 + k * 3.8; L(c, [[13, y + 4], [32, y - 3]], INK, 0.6); L(c, [[13, y + 4.6], [32, y - 2.4]], 'rgba(255,255,255,.35)', 0.5); }
    if (mat === 'fur') furStrokes(c, col, 13, 4, 32, 32, 90);
    if (b.stitch) { for (const off of [3, 7]) { c.beginPath(); c.moveTo(17 + off * 0.2, 6 + off); c.quadraticCurveTo(26, 10 + off, 29 - off * 0.3, 32); c.strokeStyle = 'rgba(255,240,210,.4)'; c.lineWidth = 0.4; c.setLineDash && c.setLineDash([0.8, 0.6]); c.stroke(); c.setLineDash && c.setLineDash([]); } }
    if (b.quilt) { c.beginPath(); for (let k = -20; k < 40; k += 3) { c.moveTo(k, 0); c.lineTo(k + 24, 32); } c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 0.4; c.stroke(); const qc = cc(b.quilt); for (const [x, y] of [[22, 14], [25, 22], [20.4, 26]]) { c.beginPath(); c.moveTo(x, y - 2.2); c.lineTo(x + 2, y); c.lineTo(x, y + 2.2); c.lineTo(x - 2, y); c.closePath(); c.strokeStyle = qc; c.lineWidth = 0.8; c.stroke(); } }
    if (b.trim) { c.beginPath(); c.moveTo(14.4, 17.8); c.quadraticCurveTo(16.4, 24, 15.4, 32); c.strokeStyle = cc(b.trim); c.lineWidth = 1.6; c.stroke(); }
    if (b.cloth) { c.beginPath(); c.moveTo(14, 25); c.quadraticCurveTo(22, 19.4, 32, 18); c.lineTo(32, 32); c.lineTo(12, 32); c.closePath(); c.fillStyle = cols[0]; c.fill(); c.save(); c.clip(); for (let x = 16; x < 32; x += 4.6) { R(c, x, 16, 2.3, 16); c.fillStyle = cols[1]; c.fill(); } c.restore(); L(c, [[14, 25], [22, 21], [32, 18]], GOLD, 0.8); }
  });
  c.restore();
  if (b.fringe) { c.beginPath(); c.moveTo(14.4, 17.8); c.quadraticCurveTo(16.4, 24, 15.4, 32); c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke(); for (let t = 0.05; t < 1; t += 0.09) { const x = 14.4 + (16.4 - 14.4) * 2 * t * (1 - t) + (15.4 - 14.4) * t * t, y = 17.8 + (24 - 17.8) * 2 * t * (1 - t) + (32 - 17.8) * t * t; L(c, [[x, y], [x - 1.8, y + 0.6]], cc(b.fringe), 0.7); } }
  c.restore();
  // face pieces
  if (b.face) { faceCover(c); const fc0 = 0; faceCover(c); const fc = b.face === 'plate' ? m : b.face === 'scale' ? (b.tint || m) : b.face === 'lamellar' ? m : b.face; P(c, fc, INK, 1.1);
    c.save(); faceCover(c); c.clip(); noShadow(c, () => { if (b.face === 'scale') scaleTex(c, 4, 4, 18, 18, fc, 0.8); if (b.face === 'lamellar') { c.beginPath(); for (let y = 5; y < 18; y += 2.4) { c.moveTo(4, y + 3); c.lineTo(18, y - 3); } c.strokeStyle = b.lace; c.lineWidth = 0.5; c.stroke(); } if (b.face === 'plate') { L(c, [[15.6, 6], [7, 16]], 'rgba(255,255,255,.45)', 0.7); } if (!['plate', 'scale', 'lamellar'].includes(b.face)) { for (const [x, y] of [[15, 7.4], [12.4, 10.4], [9.8, 13.4], [7.4, 16]]) dot(c, x, y, 0.5, BRASS); } }); c.restore();
    E(c, 12.6, 10.6, 1.4, 1.2); P(c, '#1a120c', INK, 0.6); dot(c, 12.3, 10.3, 0.35, 'rgba(255,255,255,.8)');
    if (b.spike) { Pl(c, [[14.2, 7.4], [11.4, 2.4], [15.6, 6.6]]); P(c, m, INK, 0.7); } }
  if (b.faceMail) { c.save(); faceCover(c); c.clip(); R(c, 0, 0, 32, 32); c.fillStyle = MAIL; c.fill(); mailTex(c, 4, 4, 18, 18, MAIL); c.restore(); faceCover(c); P(c, null, INK, 1); E(c, 12.6, 10.6, 1.4, 1.2); P(c, '#1a120c', INK, 0.6); }
  if (b.faceCloth) { faceCover(c); P(c, cc(b.faceCloth), INK, 1); E(c, 12.6, 10.6, 1.4, 1.2); P(c, '#1a120c', INK, 0.6); L(c, [[13.2, 6.4], [5.4, 15.8]], GOLD, 0.6); }
  horseTack(c, { ...base, bridle: '#2a1e16' }, cc);
  if (b.tassels) b.tassels.forEach((tc, j) => { const [x, y] = [[17.6, 18.4], [19.4, 21], [21, 23.8]][j]; L(c, [[x, y - 1.6], [x, y]], INK, 0.5); Pl(c, [[x - 0.9, y], [x + 0.9, y], [x + 1.2, y + 3.4], [x - 1.2, y + 3.4]]); P(c, cc(tc), INK, 0.45); });
  if (b.plume) { c.beginPath(); c.moveTo(15.6, 5.2); c.quadraticCurveTo(18, -0.4, 24, 1.4); c.quadraticCurveTo(20, 3, 17.6, 5.6); c.closePath(); P(c, b.plume, INK, 0.8); }
}

function camelSaddle(c, it) { // a peaked wooden frame on cushions over a fringed rug, tassels hanging
  const cols = (CULTURES[it.culture]?.colors) || ['#c9a86a', '#2f6e5a', '#8a3a1e', '#5a2a5e'];
  c.beginPath(); c.moveTo(2.4, 14); c.lineTo(29.6, 14); c.lineTo(28.4, 26); c.lineTo(3.6, 26); c.closePath(); P(c, cols[2], INK, 1.2);
  c.save(); c.clip(); noShadow(c, () => { for (const [y, col] of [[16, cols[0]], [19.4, cols[1]], [22.8, cols[0]]]) { R(c, 0, y, 32, 1.6); c.fillStyle = col; c.fill(); } for (let x = 4; x < 29; x += 4) { c.beginPath(); c.moveTo(x, 19.6); c.lineTo(x + 2, 18); c.lineTo(x + 4, 19.6); c.strokeStyle = cols[3]; c.lineWidth = 0.6; c.stroke(); } }); c.restore();
  for (let x = 4; x < 29; x += 1.4) L(c, [[x, 26], [x, 27.6]], cols[0], 0.5);
  E(c, 10, 13.6, 6, 2.6); P(c, '#a3261f', INK, 1); E(c, 22, 13.6, 6, 2.6); P(c, '#a3261f', INK, 1);
  for (const [x0, x1] of [[6.4, 12.6], [25.6, 19.4]]) { L(c, [[x0, 14], [x1 + (x0 < 16 ? 2.2 : -2.2), 3.6]], INK, 2.2); L(c, [[x0, 14], [x1 + (x0 < 16 ? 2.2 : -2.2), 3.6]], WOOD, 1.4); }
  L(c, [[11.6, 4.4], [20.4, 4.4]], INK, 2); L(c, [[11.6, 4.4], [20.4, 4.4]], WOOD_L, 1.2);
  for (const x of [12.4, 19.6]) { E(c, x, 3.8, 1.2, 1.2); P(c, GOLD, INK, 0.6); }
  for (const [x, col] of [[5, '#a3261f'], [11, cols[1]], [21, GOLD], [27, '#a3261f']]) { L(c, [[x, 26], [x, 27.4]], INK, 0.5); Pl(c, [[x - 1, 27.2], [x + 1, 27.2], [x + 1.3, 31], [x - 1.3, 31]]); P(c, col, INK, 0.45); }
}
// =====================================================================================
// Crafted items: the same forms, built from the parts the player forged them from.
// =====================================================================================
const CR_BLADE = { straight: { t: 'point', w: 3.4, f: 1 }, curved: { t: 'saber', w: 3.4, cv: 0.15 }, broad: { t: 'broad', w: 4.6, f: 1 }, long: { t: 'point', w: 3.4, f: 1 },
  short: { t: 'dirk', w: 3.4 }, sickle: { t: 'sickle', w: 3.8, cv: -0.3 }, cleaver: { t: 'square', w: 5 }, needle: { t: 'needle', w: 2.8 }, hooked: { t: 'yelman', w: 3.4, cv: 0.18 } };
const CR_GUARD = { bar: ['bar', 10], curl: ['quatre', 9], disc: ['disc', 6], basket: ['basket', 8], shell: ['ring', 7], sbend: ['sbend', 10] };
const CR_POMMEL = { round: 'round', wheel: 'wheel', faceted: 'knob', pear: 'pear', disk: 'disc' };
const CR_GRIP = { grip_short: [5, LEATHER], grip_wrapped: [5.4, '#a3261f'], grip_hand_half: [7, LEATHER_D], grip_long: [8.5, '#3a2a1a'] };
const CR_HEAD = { bearded: 'bearded', broad_axe: 'broad', flanged: 'flanged', star: 'star', leaf: 'leaf', bodkin: 'needle', glaive: 'glaive', hammer: 'hammer', raven: 'raven', winged: 'winged', moon: 'moon' };
const CR_HAFT = { haft_short: [14, -13], haft_mid: [17, -14], haft_long: [20, -16], pole: [22, -16], pole_long: [24, -17] };
function craftedWeapon(c, it) {
  const P = {}; for (const id of Object.values(it.parts || {})) { const p = CRAFT_PART_INDEX[id]; if (p) P[p.slot] = p; }
  const key = (p, slot) => p ? p.id.slice(slot.length + 1, p.id.length - p.material.length - 1) : null;
  if (P.blade) {
    const b = CR_BLADE[key(P.blade, 'blade')] || CR_BLADE.straight;
    const [gr, gc] = CR_GRIP[P.grip?.id] || CR_GRIP.grip_short;
    const g = P.guard ? CR_GUARD[key(P.guard, 'guard')] || CR_GUARD.bar : ['none', 0];
    const len = Math.max(12, Math.min(26, (P.blade.stats.reach || 78) * 0.25 + (gr > 6 ? 1 : 0)));
    return hilted(c, it, { ...b, len, g: g[0], gw: g[1], gr, gc, p: P.pommel ? CR_POMMEL[key(P.pommel, 'pommel')] || 'round' : 'none', metal: MAT_METAL[P.blade.material] });
  }
  if (P.head) {
    const h = CR_HEAD[key(P.head, 'head')] || 'wedge';
    return hafted(c, { ...it, tier: Math.min(6, P.head.tier + 1) }, { h, k: 1, len: CR_HAFT[P.grip?.id] || [15, -14], wrap: P.grip?.id === 'haft_mid' ? 1 : 0 });
  }
  return hilted(c, it, { t: 'point', len: 20, w: 3.4, g: 'bar', gw: 9, gr: 5, p: 'round' });
}
const CR_ARMOR = {
  head: { leather: { d: 'cap', col: '#5a3418', seams: 1, rivets: 1 }, scale: { d: 'round', cheeks: 1, rivets: 1, band: BRASS }, mail: { d: 'coif', col: MAIL }, lamellar: { d: 'tolga', av: 1, band: '#a3261f' }, plate: { d: 'sugar', rivets: 1 } },
  body: { leather: { hem: 24, sl: 'none', under: '#8a8478', mat: 'leather', col: '#6a3a1e', cuir: 1, belt: '#3a2a1a' }, scale: { hem: 25, sl: 'short', mat: 'scale', belt: LEATHER_D },
    mail: { hem: 27, sl: 'long', mat: 'mail', belt: LEATHER_D, collar: '#5a3418' }, lamellar: { hem: 26, sl: 'short', mat: 'lamellar', lace: '#7a1f1f', sleeveMail: 1 }, plate: { hem: 25, sl: 'long', mat: 'plate', pauldrons: 1 } },
  hands: { leather: { bracer: 1, col: '#6a3a1e', laces: '#d8cdb0', rim: BRASS, disc: '#60241c' }, scale: { col: 'metal', mat: 'scale', cuff: 'flare', cuffCol: 'metal', scaleCuff: 1, fingerLames: 1 }, mail: { col: MAIL, mat: 'mail', cuff: 'flare', cuffCol: LEATHER },
    lamellar: { bracer: 1, col: 'metal', laces: '#7a1f1f', rim: BRASS, mat: 'lamellar', disc: '#60241c' }, plate: { col: 'metal', mat: 'plate', cuff: 'hourglass', lames: 1 } },
  legs: { leather: { leg: '#6a6a5a', top: 9, col: '#5a3418', toe: 'round', fold: 1, sole: '#2a1e16', cross: '#3a2a1a' }, scale: { leg: '#6a6a5a', top: 22.4, col: '#4a3020', toe: 'round', greaveCol: 'metal', greave: 8 },
    mail: { leg: MAIL, top: 2, mail: 1, col: MAIL, toe: 'round', boot: '#4a3020' }, lamellar: { leg: '#6a6a5a', top: 22.4, col: '#4a3020', toe: 'up', greaveCol: 'metal', greave: 7, engrave: '#7a1f1f' }, plate: { leg: MAIL, top: 2, mail: 1, col: 'metal', toe: 'point', greave: 9, poleyn: 1, sabaton: 1, cuisse: 1 } },
};
function craftedArmour(c, it) {
  const ap = it.armorParts || {}, spec = CR_ARMOR[ap.piece]?.[ap.style];
  if (!spec) return false;
  const m = MAT_METAL[ap.metal] || metalOf(it), view = { ...it, culture: null };
  const fix = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === 'metal' ? m : v]));
  if (ap.piece === 'head') return helm(c, view, spec), true;
  if (ap.piece === 'body') return body(c, view, spec), true;
  if (ap.piece === 'hands') return hands(c, view, fix(spec)), true;
  if (ap.piece === 'legs') return legs(c, view, { ...fix(spec), greaveStyle: ap.style, greaveCol: spec.greaveCol === 'metal' ? m : spec.greaveCol }), true;
  return false;
}
export function hasOwnLook(it) { // every catalogue item must answer true; tests hold us to it
  const id = it?.id;
  return !!(HILT[id] || HAFT[id] || BOW[id] || XBOW[id] || THROW[id] || AMMO[id] || SHIELD[id] || HEAD[id] || BODY[id] || HANDS[id] || LEGS[id] || CAPES[id] || HORSE[id] || CAMEL[id] || SADDLE[id] || BARDING[id] || id === 'camel_harness');
}
// Curved light on the silhouette. Badge painters share a canvas with their
// background, so the material pass only runs on isolated catalogue icons.
export function paintItem(c, it) {
  if (!it) return;
  drawItem(c, it);
  const cloth = ['body','hands','legs','cape','horse','harness'].includes(it.type);
  const broad = cloth || it.type === 'shield' || it.type === 'head';
  const shift = hv(it,6,'light')-.5;
  c.save();
  c.shadowColor='transparent';
  c.globalCompositeOperation='source-atop';
  const light=c.createLinearGradient(3,5,26,cloth?11:25);
  const stops=cloth?['#2414268a','#fff2bc39','#3b18292f','#ffde9a18','#200e2280']:
    ['#151a3650','#ffefbc34','#dcfaff51','#f4f8ff00','#13213851','#ffd4834a','#140a2266'];
  stops.forEach((col,i)=>light.addColorStop(i/(stops.length-1),col));
  c.fillStyle=light;c.fillRect(0,0,32,32);
  const volume=c.createRadialGradient(12,9,1,14,10,21);
  volume.addColorStop(0,'#ffedb928'); volume.addColorStop(.48,'#fff6cf00'); volume.addColorStop(1,'#14081776');
  c.fillStyle=volume;c.fillRect(0,0,32,32);
  if (c.canvas.width>=52) {
    c.lineWidth=.22;
    for(let i=0;i<23;i++) {
      const x=(i*13.8+shift)%32,y=(i*7.9+shift)%32;
      L(c,[[x,y],[x+1.1,y-.6]],i%2?'#fff1cb58':'#210f2059',.26);
    }
    if(broad)for(let j=0;j<19;j++)L(c,[[j*2,32],[j*2+7,21]],'#21172e30',.22);
  }
  c.restore();
}

function drawItem(c,it) {
  if(!it) return;
  // Allow room for crests, spurs, tassels and the stroke around the silhouette.
  const h=HEAD[it.id];
  const high=h?.spike || h?.plume || h?.tug;
  const dy=high?(h.tall===3?3.7:2.3):it.id==='mule'?1.5:it.type==='head'?1:0;
  const zoom=high?(h.tall===3 ? .79:.85):it.id==='mule' ? .84:
    ['head','cape','horse','harness'].includes(it.type) ? .89:.94;
  c.save(); c.translate(16,16+dy); c.scale(zoom,zoom); c.translate(-16,-16);
  try { paintProfile(c,it); } finally { c.restore(); }
}

function paintProfile(c, it) {
  if (!it) return;
  if (it.crafted) { if (it.parts) return craftedWeapon(c, it); if (it.armorParts && craftedArmour(c, it)) return; }
  const id = it.id;
  const s = HILT[id]; if (s) return hilted(c, it, s);
  const h = HAFT[id]; if (h) return hafted(c, it, h);
  if (BOW[id]) return bow(c, it, BOW[id]);
  if (XBOW[id]) return xbow(c, it, XBOW[id]);
  if (THROW[id]) {
    if(THROW[id].f==='francisca') c.translate(-4,0);
    return thrown(c,it,THROW[id]);
  }
  if (AMMO[id]) return ammo(c, it, AMMO[id]);
  if (SHIELD[id]) return shield(c, it, SHIELD[id]);
  if (HEAD[id]) return helm(c, it, HEAD[id]);
  if (BODY[id]) return body(c, it, BODY[id]);
  if (HANDS[id]) return hands(c, it, HANDS[id]);
  if (LEGS[id]) return legs(c, it, LEGS[id]);
  if (CAPES[id]) return capes(c, it, CAPES[id]);
  if (HORSE[id]) return horse(c, it, HORSE[id]);
  if (CAMEL[id]) return camelHead(c, it, CAMEL[id]);
  if (SADDLE[id]) return saddle(c, it, SADDLE[id]);
  if (BARDING[id]) return barding(c, it, BARDING[id]);
  if (id === 'camel_harness') return camelSaddle(c, it);
  // An item added later without its own look still gets a fitting one for its type, never a blank.
  const t = it.type;
  if (t === 'body') return body(c, it, { hem: 24, sl: 'short', mat: 'cloth', col: clothOf(it) });
  if (t === 'head') return helm(c, it, { d: 'round', nasal: 1 });
  if (t === 'hands') return hands(c, it, HANDS.leather_gloves);
  if (t === 'legs') return legs(c, it, LEGS.leather_boots);
  if (t === 'cape') return capes(c, it, { col: clothOf(it), lining: '#2a241e', clasp: BRASS });
  if (t === 'horse') return horse(c, it, HORSE.village_horse);
  if (t === 'harness') return saddle(c, it, SADDLE.saddle);
  if (t === 'shield') return shield(c, it, SHIELD.wood_shield || Object.values(SHIELD)[0]);
  if (t === 'polearm') return hafted(c, it, { h: 'leaf', k: 1, len: [22, -16] });
  return hilted(c, it, { t: 'point', len: 22, w: 3.4, f: 1, g: 'bar', gw: 10, gr: 5.5, p: 'round' });
}
// Troop class badges: the class's own weapon or mount, from the troop's culture where it has one.
const CLASS_FILTER = {
  inf: it => it.type === '1h' && (it.kind === 'sword' || it.kind === 'saber'), spear: it => it.type === 'polearm' && (it.kind === 'spear' || it.kind === 'pike'),
  shield: it => it.type === 'shield', arc: it => it.type === 'bow', xbow: it => it.type === 'xbow', skirm: it => it.type === 'throw' && it.kind === 'javelin',
  cav: it => it.type === 'horse' && it.kind === 'horse', hcav: it => it.type === 'horse' && it.kind === 'horse', harc: it => it.type === 'horse' && it.kind === 'horse',
};
const classPick = new Map();
export function troopClassItem(cls, culture, tier = 2) {
  const key = `${cls}|${culture || ''}|${tier}`;
  if (classPick.has(key)) return classPick.get(key);
  const f = CLASS_FILTER[cls] || CLASS_FILTER.inf, want = cls === 'hcav' ? Math.min(6, tier + 2) : tier;
  const avoid = cls === 'hcav' ? troopClassItem('cav', culture, tier) : null; // heavy horse is never the same beast as the light one
  let best = null, score = Infinity;
  for (const it of Object.values(ITEMS)) { if (it.crafted || !f(it) || it === avoid) continue; const sc = Math.abs((it.tier || 0) - want) + (culture && it.culture === culture ? 0 : culture && !it.culture ? 2.5 : 4) + (hashStr(it.id) % 7) / 100; if (sc < score) { score = sc; best = it; } }
  classPick.set(key, best);
  return best;
}
export function paintTroopClass(c, cls, culture, tier) {
  drawItem(c, troopClassItem(cls, culture, tier));
  if (cls === 'harc') { const b = troopClassItem('arc', culture, tier); c.save(); c.translate(0, 13); c.scale(0.58, 0.58); drawItem(c, b); c.restore(); } // a mounted archer: the bow before the horse
}
