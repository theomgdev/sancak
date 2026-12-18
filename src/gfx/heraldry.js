// Sancak — procedural heraldry: coats of arms, banners and pennants (Canvas 2D).
// Specs are plain JSON; every render is deterministic and cached by key.
import { RNG, hash, hashStr, clamp, lerp } from '../core/rng.js';
import { CULTURES } from '../data/cultures.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------
// Canvas factory (injectable so the module imports and runs under node)
let _factory = null;
export function setCanvasFactory(fn) { _factory = typeof fn === 'function' ? fn : null; }
function newCanvas(w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (_factory) { const c = _factory(w, h); if (c.width !== w) c.width = w; if (c.height !== h) c.height = h; return c; }
  if (typeof document !== 'undefined' && document.createElement) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  throw new Error('heraldry: no canvas available — call setCanvasFactory(fn)');
}

// ---------------------------------------------------------------------------------------------
// Colour helpers
const _rgb = new Map();
function rgbOf(c) {
  let v = _rgb.get(c); if (v) return v;
  let h = String(c || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join('');
  const n = parseInt(h.slice(0, 6), 16); v = isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
  if (_rgb.size > 2000) _rgb.clear(); _rgb.set(c, v); return v;
}
const hx = (v) => { v = Math.round(clamp(v, 0, 255)); return (v < 16 ? '0' : '') + v.toString(16); };
function mix(a, b, t) { const A = rgbOf(a), B = rgbOf(b); t = clamp(t, 0, 1); return '#' + hx(A[0] + (B[0] - A[0]) * t) + hx(A[1] + (B[1] - A[1]) * t) + hx(A[2] + (B[2] - A[2]) * t); }
function shade(c, k) { return k >= 0 ? mix(c, '#fff8ec', k) : mix(c, '#100c08', -k); }
function rgba(c, a) { const v = rgbOf(c); return `rgba(${v[0]},${v[1]},${v[2]},${clamp(a, 0, 1).toFixed(3)})`; }
function lum(c) { const v = rgbOf(c); return (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255; }
const isHex = (s) => typeof s === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim());

// ---------------------------------------------------------------------------------------------
// Tinctures (toned to the chronicle palette)
export const TINCTURES = {
  or: { hex: '#c9a14a', type: 'metal', name: 'Altın' },
  argent: { hex: '#e6dfcf', type: 'metal', name: 'Gümüş' },
  gules: { hex: '#8f2a21', type: 'colour', name: 'Kızıl' },
  azure: { hex: '#2c4a6e', type: 'colour', name: 'Lacivert' },
  vert: { hex: '#3d6a4e', type: 'colour', name: 'Yeşil' },
  sable: { hex: '#211d19', type: 'colour', name: 'Kara' },
  purpure: { hex: '#5a2a5e', type: 'colour', name: 'Mor' },
  tenne: { hex: '#a2582a', type: 'colour', name: 'Tunç' },
  murrey: { hex: '#6e2438', type: 'colour', name: 'Bordo' },
  ermine: { hex: '#ece6d8', type: 'fur', name: 'Kakım' },
};
const METALS = ['or', 'argent'], COLOURS = ['gules', 'azure', 'vert', 'sable', 'purpure', 'tenne', 'murrey'];
export function tinctureHex(t) { if (isHex(t)) return t; return (TINCTURES[t] || TINCTURES.argent).hex; }
export function tinctureType(t) { if (isHex(t)) return lum(t) > 0.55 ? 'metal' : 'colour'; return (TINCTURES[t] || TINCTURES.argent).type; }
function contrasts(a, b) { const A = tinctureType(a), B = tinctureType(b); if (A === 'fur' || B === 'fur') return a !== b; return A !== B; }

const DIVISIONS = ['plain', 'per pale', 'per fess', 'per bend', 'quarterly', 'chevron', 'saltire', 'cross', 'bordure', 'chief', 'pall', 'gyronny', 'paly', 'bendy', 'chequy', 'barry'];
const DIV_NAMES = { plain: 'Düz', 'per pale': 'Dikine bölünmüş', 'per fess': 'Yatay bölünmüş', 'per bend': 'Verev bölünmüş', quarterly: 'Dörde bölünmüş', chevron: 'Kırma', saltire: 'Çarpı', cross: 'Haç', bordure: 'Kenarlık', chief: 'Başlık', pall: 'Çatal', gyronny: 'Sekiz dilim', paly: 'Dikine çubuklu', bendy: 'Verev çubuklu', chequy: 'Damalı', barry: 'Yatay çubuklu' };
const COUNTERABLE = new Set(['per pale', 'per fess', 'per bend', 'quarterly']);
const BUSY = new Set(['saltire', 'cross', 'gyronny', 'paly', 'bendy', 'chequy', 'barry', 'pall']);
const ORDINARIES = ['none', 'fess', 'pale', 'bend', 'bendSinister'];
const ORD_NAMES = { none: 'Yok', fess: 'Yatay kuşak', pale: 'Direk', bend: 'Bant', bendSinister: 'Ters bant' };
const ARRANGE = ['single', 'pair', '2-1', 'fess', 'pale', 'quad'];
const ARR_NAMES = { single: 'Tek', pair: 'Yan yana iki', '2-1': 'İki ve bir', fess: 'Yatay sıra', pale: 'Dikey sıra', quad: 'Dört köşe' };
const ARR_COUNT = { single: 1, pair: 2, '2-1': 3, fess: 3, pale: 3, quad: 4 };

// ---------------------------------------------------------------------------------------------
// Contour helper: "x,y x,y! ..." in a ±100 box; '!' marks a sharp corner, '|' separates contours.
const _contourCache = new Map();
function parseContours(str) {
  let v = _contourCache.get(str); if (v) return v;
  v = str.split('|').map(part => part.trim().split(/\s+/).filter(Boolean).map(tok => {
    const corner = tok.endsWith('!'); const [x, y] = tok.replace('!', '').split(',').map(Number); return [x, y, corner];
  }));
  _contourCache.set(str, v); return v;
}
function contourPath(ctx, str, mirror = false) {
  for (const pts of parseContours(str)) {
    const n = pts.length; if (n < 3) continue;
    let P = mirror ? pts.map(([x, y, c]) => [-x, y, c]) : pts.slice();
    let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) P = P.reverse();
    const tan = P.map((p, i) => {
      if (p[2]) return [0, 0];
      const a = P[(i - 1 + n) % n], b = P[(i + 1) % n];
      return [(b[0] - a[0]) / 6, (b[1] - a[1]) / 6];
    });
    ctx.moveTo(P[0][0], P[0][1]);
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n], tp = tan[i], tq = tan[(i + 1) % n];
      if (p[2] && q[2]) ctx.lineTo(q[0], q[1]);
      else ctx.bezierCurveTo(p[0] + tp[0], p[1] + tp[1], q[0] - tq[0], q[1] - tq[1], q[0], q[1]);
    }
    ctx.closePath();
  }
}
function starPath(ctx, n, ro, ri, rot = -Math.PI / 2, cx = 0, cy = 0) {
  for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, r = i % 2 ? ri : ro; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.closePath();
}
function circ(ctx, x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); ctx.closePath(); }
// counter-wound circle: a hole under the nonzero rule
function hole(ctx, x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, TAU, 0, true); ctx.closePath(); }
// crescent bounded by circle (0,c1y,R) and the overlapping circle (0,c2y,r), horns up
function crescentPath(ctx, c1y, R, c2y, r) {
  const d = c1y - c2y, a = (R * R - r * r + d * d) / (2 * d), hx = Math.sqrt(Math.max(0, R * R - a * a)), iy = c1y - a;
  const o1 = Math.atan2(iy - c1y, hx), o2 = Math.atan2(iy - c1y, -hx) + TAU;
  const i1 = Math.atan2(iy - c2y, -hx) + TAU, i2 = Math.atan2(iy - c2y, hx);
  ctx.moveTo(hx, iy); ctx.arc(0, c1y, R, o1, o2, false); ctx.arc(0, c2y, r, i1, i2, true); ctx.closePath();
}
function rectP(ctx, x, y, w, h) { ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); }
// a rectangle rotated about (cx,cy)
function rotRect(ctx, cx, cy, w, h, a) {
  const c = Math.cos(a), s = Math.sin(a), pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  pts.forEach(([x, y], i) => { const X = cx + x * c - y * s, Y = cy + x * s + y * c; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
  ctx.closePath();
}

// ---------------------------------------------------------------------------------------------
// Charges. Each entry: { name, shapes(ctx) -> builds fill paths, rule?, details?(ctx, ink, light), small? }
// Coordinates: ±100 box, y down, beasts face dexter (viewer's left).
const LION = '-44,-84 -36,-97! -27,-86 -14,-84 -4,-74 2,-60 2,-46 12,-36 24,-22 32,-4 40,12 46,24 56,12 62,-8 66,-30 58,-42! 72,-44 80,-36! 78,-28 72,-22! 70,-6 64,18 54,36 52,52 58,68 66,80 72,92! 56,94! 46,84 38,66 30,56 20,62 8,70 -4,78 -14,88! -24,80! -16,68 -4,58 6,44 4,28 -4,18 -14,12 -30,14 -42,14 -56,8! -66,12! -60,0! -48,-2 -34,-6 -26,-14 -36,-22 -50,-30 -62,-42! -72,-40! -68,-52! -56,-52 -42,-44 -32,-42 -32,-52 -40,-56 -50,-56! -44,-62! -58,-64! -56,-74 -52,-82';
const LION_MANE = '-40,-80 -26,-82 -10,-74 -4,-60 -6,-46 -14,-40 -26,-38 -32,-50 -36,-62';
const EAGLE_HALF = '0,-54 10,-48 26,-58 46,-70 70,-84 94,-80! 86,-66! 98,-58! 86,-46! 96,-36! 82,-26! 90,-14! 72,-8! 76,4! 58,2! 40,-6 24,0 18,18 20,30 30,40! 40,46! 30,48! 34,58! 22,52! 14,44 12,54 22,76! 10,72! 6,88! 0,80!';
const EAGLE_HEAD = '-2,-52 8,-60 10,-72 2,-82 -10,-82 -18,-76 -30,-72! -20,-66! -12,-62 -8,-54';
const WOLF = '-92,-16! -70,-24 -48,-30 -34,-40 -24,-58 -14,-94! -2,-62 6,-60 24,-90! 30,-58 44,-42 56,-20 62,6 66,40! 52,30! 46,52! 32,36! 20,58! 8,38! -6,54! -10,32 -24,16 -42,8 -60,2 -80,4! -56,-6! -84,-6!';
const HORSE = '-88,-34! -84,-44 -74,-60 -68,-72! -62,-64 -54,-66! -46,-58 -30,-46 -14,-28 8,-26 30,-26 46,-22 54,-18 64,-12 72,6 68,32! 60,12 54,2 52,10 50,24 52,44 56,64 60,74! 48,74! 46,56 40,40 34,32 32,50 36,68 38,76! 26,76! 26,56 20,32 0,26 -22,24 -26,34 -26,54 -24,72! -36,72! -36,52 -40,34 -46,30 -56,40 -64,52! -72,46! -60,30 -52,14 -54,2 -62,-10 -72,-20 -80,-24 -88,-26!';
const BOAR = '-97,10! -93,-4! -78,-6 -62,-21 -57,-38! -47,-28 -37,-42! -31,-36! -17,-52! -12,-43! 3,-52! 9,-43! 22,-50! 29,-41! 47,-42! 48,-36! 69,-29 80,-17 86,-23 85,-35 76,-33 83,-25! 72,-29 75,-42 90,-40 95,-25 84,-10 78,-6 76,8 82,23 74,44! 58,43! 66,34 65,22 51,16 45,33 26,47! 16,42! 31,28 32,13 3,20 -25,18 -31,37 -24,50! -42,50! -46,27 -51,21 -63,28 -78,44! -91,42! -82,27 -70,19 -78,13 -93,16!|-76,10 -87,3 -91,-16! -78,-3 -67,0';
const BEAR = '-94,-13! -92,-23 -76,-28 -69,-38 -54,-41 -52,-52 -41,-53 -36,-44 -21,-52 -7,-57 10,-54 28,-43 58,-40 76,-29 84,-8 80,20 86,42 78,56! 51,56! 56,47 65,40 56,19 41,35 26,49! 7,48! 16,36 22,17 3,23 -17,20 -23,41 -18,55! -47,55! -45,46 -37,38 -43,18 -57,35 -84,33! -77,22 -64,18 -56,-2 -76,-3 -91,-8';
const DRAGON = '-92,-58! -82,-70 -68,-76 -60,-92! -56,-74 -46,-62 -38,-44 -24,-26 -4,-18 18,-14 38,-6 56,8 68,28 66,50 54,62 38,64 28,58! 40,56 54,48 58,32 50,18 34,10 18,8 10,18 8,30 14,40! 2,40! -2,30 -10,26 -18,34 -16,44! -28,44! -28,30 -34,18 -44,4 -52,-12 -58,-30 -66,-44 -76,-50 -90,-50!|-30,-30 -22,-60 -8,-86! 20,-96! 22,-74 8,-72! 16,-56 2,-54! 8,-38 -6,-36! -4,-24|26,56 20,70! 34,66!';
const FISH = '-84,-2! -64,-22 -30,-32 8,-28 40,-16 58,-6 82,-30! 76,0! 84,30! 58,6 40,14 8,26 -30,30 -64,22 -84,4!|-26,-30 -12,-48! 12,-28|-10,28 0,42! 14,24|30,-18 40,-32! 46,-12';
const STAG_HALF = '0,74! 14,68 16,47 29,20 30,10 42,12 55,4 67,-17! 46,-13 33,-6 22,-16 31,-25 54,-34 72,-58! 50,-45 54,-60 63,-82! 43,-63 39,-45 31,-40 28,-54 39,-83! 23,-68 18,-52 20,-36 10,-21 0,-24!';
const LILY = '0,-94! 14,-66 18,-40 12,-14 6,4 20,2 40,-14 56,-38 58,-60! 74,-34 68,-6 52,14 30,24 14,28 8,40 12,56 34,62 44,72! 22,74 8,66 6,90! -6,90! -8,66 -22,74 -44,72! -34,62 -12,56 -8,40 -14,28 -30,24 -52,14 -68,-6 -74,-34 -58,-60! -56,-38 -40,-14 -20,2 -6,4 -12,-14 -18,-40 -14,-66';
const TREE = '-6,90! -8,60 -10,40 -30,40 -52,30 -64,10 -62,-12 -50,-30 -46,-52 -28,-70 -8,-82 14,-80 32,-68 46,-50 60,-34 66,-10 60,12 46,30 26,40 10,40 8,60 6,90!|-6,86! -30,96! -20,86! -4,80!|6,86! 28,96! 18,86! 4,80!';
const SHIP = '-92,6! -80,-4 -86,-22 -78,-30! -72,-20 -66,6 -40,14 0,16 40,14 66,6 72,-20 78,-30! 86,-22 80,-4 92,6! 78,26 50,36 0,38 -50,36 -78,26';

function heraldicShading(ctx, base, box = 100) {
  const g = ctx.createLinearGradient(-box, -box, box, box);
  g.addColorStop(0, shade(base, 0.22)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -0.22));
  return g;
}

const CHARGES = {
  lion: { name: 'Aslan', shapes: (c) => contourPath(c, LION), details: (c, ink, lt) => { c.strokeStyle = ink; c.lineWidth = 2.2; c.beginPath(); contourPath(c, LION_MANE); c.stroke(); c.fillStyle = ink; c.beginPath(); circ(c, -44, -70, 3); c.fill(); c.beginPath(); c.moveTo(10, -20); c.quadraticCurveTo(2, 0, 8, 20); c.moveTo(-2, -24); c.quadraticCurveTo(-8, -10, -6, 4); c.stroke(); } },
  eagle: { name: 'Kartal', shapes: (c) => { contourPath(c, EAGLE_HALF); contourPath(c, EAGLE_HALF, true); contourPath(c, EAGLE_HEAD); }, details: (c,ink)=> {
    c.fillStyle=ink; c.beginPath(); circ(c,-4,-70,3.6); c.fill();
  } },
  eagle2: { name: 'Çift başlı kartal', shapes: (c) => {
    contourPath(c,EAGLE_HALF); contourPath(c,EAGLE_HALF,true);
    for (const side of [-1,1]) {
      c.save(); c.translate(side*12,4);
      contourPath(c,EAGLE_HEAD,side>0); c.restore();
    }
  }, details: (c,ink)=> {
    c.fillStyle=ink; c.beginPath(); circ(c,-16,-66,3.6); circ(c,16,-66,3.6); c.fill();
  } },
  wolf: { name: 'Kurt başı', shapes: (c) => contourPath(c, WOLF), details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, -36, -28, 4); circ(c, -88, -14, 3); c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(-14, -80); c.quadraticCurveTo(-8, -66, -6, -56); c.moveTo(18, -30); c.quadraticCurveTo(28, -8, 22, 14); c.moveTo(34, -24); c.quadraticCurveTo(44, 0, 38, 20); c.moveTo(4, -16); c.quadraticCurveTo(12, 4, 6, 22); c.stroke(); } },
  horse: { name: 'At', shapes: (c) => contourPath(c, HORSE), details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, -72, -48, 3); c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(-60, -62); c.quadraticCurveTo(-40, -50, -24, -32); c.moveTo(-54, -60); c.quadraticCurveTo(-36, -46, -18, -28); c.stroke(); } },
  stag: { name: 'Geyik başı', shapes: (c) => { contourPath(c, STAG_HALF); contourPath(c, STAG_HALF, true); }, details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, -19, 12, 4.5); circ(c, 19, 12, 4.5); circ(c, -6, 62, 3); circ(c, 6, 62, 3); c.fill(); } },
  boar: { name: 'Yaban domuzu', shapes: (c) => contourPath(c, BOAR), details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, -66, -8, 3); c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(-20, -24); c.lineTo(40, -20); c.moveTo(48, -12); c.quadraticCurveTo(56, 6, 50, 20); c.stroke(); } },
  bear: { name: 'Ayı', shapes: (c) => contourPath(c, BEAR), details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, -64, -28, 3.5); circ(c, -90, -19, 4); c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(48, -16); c.quadraticCurveTo(58, 4, 52, 22); c.moveTo(-46, -20); c.quadraticCurveTo(-40, 0, -46, 16); c.stroke(); } },
  dragon: { name: 'Ejder', shapes: (c) => contourPath(c, DRAGON), details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, -74, -64, 3); c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 6; i++) { const t = i / 5; c.moveTo(-40 + t * 90, -36 + t * 50 + (i > 3 ? 10 : 0)); c.lineTo(-34 + t * 90, -28 + t * 50 + (i > 3 ? 10 : 0)); } c.stroke(); } },
  fish: { name: 'Balık', shapes: (c) => contourPath(c, FISH), details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, -64, -6, 3.5); c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(-50, -18); c.quadraticCurveTo(-42, 0, -50, 18); for (let i = 0; i < 4; i++) { c.moveTo(-26 + i * 16, -6); c.quadraticCurveTo(-20 + i * 16, 0, -26 + i * 16, 6); } c.stroke(); } },
  tower: { name: 'Kule', rule: 'evenodd', shapes: (c) => {
    c.moveTo(-52, 92); c.lineTo(-44, -40); c.lineTo(-56, -40); c.lineTo(-56, -84); c.lineTo(-40, -84); c.lineTo(-40, -70); c.lineTo(-22, -70); c.lineTo(-22, -84); c.lineTo(-8, -84); c.lineTo(-8, -70); c.lineTo(8, -70); c.lineTo(8, -84); c.lineTo(22, -84); c.lineTo(22, -70); c.lineTo(40, -70); c.lineTo(40, -84); c.lineTo(56, -84); c.lineTo(56, -40); c.lineTo(44, -40); c.lineTo(52, 92); c.closePath();
    c.moveTo(-16, 92); c.lineTo(-16, 54); c.quadraticCurveTo(0, 30, 16, 54); c.lineTo(16, 92); c.closePath();
  }, details: (c, ink) => { c.fillStyle = ink; c.beginPath(); rectP(c, -6, -26, 12, 26); c.fill(); c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); for (let y = -30; y < 90; y += 16) { c.moveTo(-46 + (y + 30) * 0.06, y); c.lineTo(46 - (y + 30) * 0.06, y); } c.stroke(); } },
  key: { name: 'Anahtar', shapes: (c) => {
    circ(c, 0, -60, 30); hole(c, 0, -60, 15);
    rectP(c, -8, -32, 16, 122);
    c.moveTo(8, 50); c.lineTo(40, 50); c.lineTo(40, 64); c.lineTo(28, 64); c.lineTo(28, 72); c.lineTo(40, 72); c.lineTo(40, 86); c.lineTo(8, 86); c.closePath();
  }, details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(-8, -20); c.lineTo(8, -20); c.moveTo(-8, -12); c.lineTo(8, -12); c.stroke(); } },
  sword: { name: 'Kılıç', shapes: (c) => {
    c.moveTo(0, -96); c.lineTo(10, -78); c.lineTo(9, 40); c.lineTo(-9, 40); c.lineTo(-10, -78); c.closePath();
    c.moveTo(-44, 40); c.quadraticCurveTo(0, 34, 44, 40); c.lineTo(46, 50); c.quadraticCurveTo(0, 44, -46, 50); c.closePath();
    rectP(c, -6, 48, 12, 32); circ(c, 0, 88, 10);
  }, details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -80); c.lineTo(0, 34); for (let y = 54; y < 80; y += 7) { c.moveTo(-6, y); c.lineTo(6, y + 3); } c.stroke(); } },
  axes: { name: 'Çapraz baltalar', shapes: (c) => {
    for (const s of [-1, 1]) {
      c.save(); c.scale(s,1); c.rotate(.62);
      rectP(c, -5, -70, 10, 168);
      c.moveTo(4, -70); c.bezierCurveTo(30, -78, 44, -92, 48, -100); c.bezierCurveTo(60, -78, 62, -42, 50, -20); c.bezierCurveTo(40, -32, 26, -40, 4, -40); c.closePath();
      c.restore();
    }
  }, details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2; for (const s of [-1, 1]) { c.save(); c.scale(s,1); c.rotate(.62); c.beginPath(); c.moveTo(40, -86); c.quadraticCurveTo(54, -60, 46, -28); c.stroke(); c.restore(); } } },
  crescent: { name: 'Hilal', shapes: (c) => crescentPath(c, 14, 76, -14, 62) },
  star5: { name: 'Beş köşeli yıldız', small: true, shapes: (c) => starPath(c, 5, 92, 38) },
  star6: { name: 'Altı köşeli yıldız', small: true, shapes: (c) => starPath(c, 6, 90, 46) },
  star8: { name: 'Sekiz köşeli yıldız', small: true, shapes: (c) => { starPath(c, 8, 92, 44, -Math.PI / 2); }, details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, 0, 0, 10); c.fill(); } },
  sun: { name: 'Güneş', small: true, shapes: (c) => {
    const n = 16; c.moveTo(0, -94);
    for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i + 1) * Math.PI / n; const r = i % 2 ? (i % 4 === 1 ? 94 : 80) : 50; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath();
  }, details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2.4; c.beginPath(); circ(c, 0, 0, 42); c.stroke(); c.beginPath(); circ(c, 0, 0, 28); c.stroke(); } },
  tree: { name: 'Ağaç', shapes: (c) => contourPath(c, TREE), details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 40); c.lineTo(0, 0); c.lineTo(-20, -26); c.moveTo(0, 0); c.lineTo(22, -20); c.moveTo(0, 8); c.lineTo(0, -40); c.stroke(); for (const [x, y] of [[-36, -10], [-20, -50], [16, -54], [38, -16], [0, -70], [-44, 14], [44, 12]]) { c.beginPath(); c.arc(x, y, 9, Math.PI * 0.1, Math.PI * 0.9); c.stroke(); } } },
  rose: { name: 'Gül', small: true, shapes: (c) => {
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5; circ(c, Math.cos(a) * 44, Math.sin(a) * 44, 42); }
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i + 0.5) * TAU / 5; c.moveTo(Math.cos(a) * 40, Math.sin(a) * 40); c.lineTo(Math.cos(a - 0.18) * 72, Math.sin(a - 0.18) * 72); c.lineTo(Math.cos(a) * 96, Math.sin(a) * 96); c.lineTo(Math.cos(a + 0.18) * 72, Math.sin(a + 0.18) * 72); c.closePath(); }
  }, details: (c, ink, lt, base) => { c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); circ(c, 0, 0, 26); c.stroke(); c.fillStyle = TINCTURES.or.hex; c.beginPath(); circ(c, 0, 0, 24); c.fill(); c.fillStyle = ink; for (let i = 0; i < 5; i++) { const a = i * TAU / 5; c.beginPath(); circ(c, Math.cos(a) * 12, Math.sin(a) * 12, 3); c.fill(); } void base; } },
  lily: { name: 'Zambak', shapes: (c) => contourPath(c, LILY), details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -70); c.lineTo(0, 0); c.moveTo(-50, -30); c.quadraticCurveTo(-30, 4, -10, 10); c.moveTo(50, -30); c.quadraticCurveTo(30, 4, 10, 10); c.stroke(); c.fillStyle = ink; c.beginPath(); circ(c, 0, 22, 7); c.fill(); } },
  hand: { name: 'El', shapes: (c) => {
    c.moveTo(-34, 90); c.lineTo(-36, 20); c.quadraticCurveTo(-38, -4, -30, -14); c.lineTo(34, -14); c.quadraticCurveTo(40, 0, 38, 20); c.lineTo(34, 90); c.closePath();
    const f = (x, top, w = 14) => { c.moveTo(x - w / 2, 0); c.lineTo(x - w / 2, top + w / 2); c.arc(x, top + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w / 2, 0); c.closePath(); };
    f(-26, -62); f(-9, -84); f(9, -88); f(26, -70);
    c.moveTo(-34, 30); c.quadraticCurveTo(-50, 20, -66, -10); c.arc(-60, -14, 7, Math.PI * 0.8, Math.PI * 1.9); c.quadraticCurveTo(-46, 8, -30, 6); c.closePath();
  }, details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(-20, 30); c.quadraticCurveTo(0, 46, 24, 26); c.moveTo(-34, 72); c.lineTo(34, 72); c.stroke(); } },
  crown: { name: 'Taç', shapes: (c) => {
    c.moveTo(-70, 60); c.lineTo(-76, -20); c.lineTo(-50, 4); c.lineTo(-36, -44); c.lineTo(-16, 0); c.lineTo(0, -62); c.lineTo(16, 0); c.lineTo(36, -44); c.lineTo(50, 4); c.lineTo(76, -20); c.lineTo(70, 60); c.closePath();
    rectP(c, -74, 50, 148, 26);
    circ(c, -76, -26, 9); circ(c, -36, -52, 9); circ(c, 0, -72, 10); circ(c, 36, -52, 9); circ(c, 76, -26, 9);
  }, details: (c, ink) => { c.fillStyle = TINCTURES.gules.hex; c.beginPath(); circ(c, -40, 63, 6); circ(c, 40, 63, 6); c.fill(); c.fillStyle = TINCTURES.azure.hex; c.beginPath(); circ(c, 0, 63, 7); c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(-72, 50); c.lineTo(72, 50); c.stroke(); } },
  horseshoe: { name: 'Nal', rule: 'evenodd', shapes: (c) => {
    c.moveTo(-60, 70); c.bezierCurveTo(-90, 20, -80, -80, 0, -80); c.bezierCurveTo(80, -80, 90, 20, 60, 70); c.lineTo(34, 70); c.bezierCurveTo(56, 20, 50, -50, 0, -50); c.bezierCurveTo(-50, -50, -56, 20, -34, 70); c.closePath();
  }, details: (c, ink) => { c.fillStyle = ink; for (const [x, y] of [[-60, 30], [-66, -6], [-52, -44], [60, 30], [66, -6], [52, -44]]) { c.beginPath(); circ(c, x, y, 4); c.fill(); } } },
  wheel: { name: 'Çark', shapes: (c) => {
    circ(c, 0, 0, 88); hole(c, 0, 0, 68);
    circ(c, 0, 0, 20);
    for (let i = 0; i < 8; i++) rotRect(c, Math.cos(i * TAU / 8) * 44, Math.sin(i * TAU / 8) * 44, 50, 10, i * TAU / 8);
  }, details: (c, ink) => { c.fillStyle = ink; c.beginPath(); circ(c, 0, 0, 7); c.fill(); } },
  bow: { name: 'Yay ve ok', shapes: (c) => {
    c.moveTo(-20, -88); c.bezierCurveTo(46, -60, 46, 60, -20, 88); c.lineTo(-14, 76); c.bezierCurveTo(30, 50, 30, -50, -14, -76); c.closePath();
    rectP(c, -72, -4, 140, 8);
    c.moveTo(-90, 0); c.lineTo(-70, -12); c.lineTo(-70, 12); c.closePath();
    c.moveTo(66, -4); c.lineTo(88, -18); c.lineTo(80, 0); c.lineTo(88, 18); c.lineTo(66, 4); c.closePath();
  }, details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-18, -84); c.lineTo(-18, 84); c.stroke(); } },
  tamga1: { name: 'Tamga (çatal)', strokeW: 16, strokes: (c) => { c.moveTo(0, 90); c.lineTo(0, -20); c.moveTo(-52, -84); c.quadraticCurveTo(-52, -20, 0, -20); c.quadraticCurveTo(52, -20, 52, -84); c.moveTo(-36, 50); c.lineTo(36, 50); } },
  tamga2: { name: 'Tamga (ok)', strokeW: 16, strokes: (c) => { c.moveTo(0, 88); c.lineTo(0, -80); c.moveTo(-36, -44); c.lineTo(0, -84); c.lineTo(36, -44); c.moveTo(-54, 30); c.arc(0, 30, 54, Math.PI, 0, true); } },
  tamga3: { name: 'Tamga (halka)', strokeW: 15, strokes: (c) => { circ(c, 0, -40, 34); c.moveTo(0, -6); c.lineTo(0, 88); c.moveTo(0, 40); c.lineTo(-50, 70); c.moveTo(0, 40); c.lineTo(50, 70); c.moveTo(-60, -40); c.lineTo(-34, -40); c.moveTo(34, -40); c.lineTo(60, -40); } },
  knot: { name: 'Düğüm', strokeW: 13, strokes: (c) => { for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * TAU / 3; c.moveTo(Math.cos(a) * 78, Math.sin(a) * 78); c.ellipse(Math.cos(a) * 34, Math.sin(a) * 34, 44, 24, a, 0, TAU); } circ(c, 0, 0, 50); } },
  ship: { name: 'Gemi', shapes: (c) => { contourPath(c, SHIP); rectP(c, -4, -84, 8, 90); c.moveTo(-48, -74); c.quadraticCurveTo(0, -86, 48, -74); c.lineTo(44, -14); c.quadraticCurveTo(0, -22, -44, -14); c.closePath(); }, details: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); for (const x of [-24, 0, 24]) { c.moveTo(x, -78); c.lineTo(x, -18); } for (let x = -56; x <= 56; x += 16) { c.moveTo(x, 18); c.arc(x, 24, 5, 0, TAU); } c.stroke(); } },
};
export const CHARGE_IDS = Object.keys(CHARGES);

// Gilt tooling on large charges. All strokes stay inside the existing arms,
// so a counterchanged device still reads as a single unbroken emblem.
function chase(c,id,base) {
  const dark=lum(base)<.23 ? '#eed3a298' : '#33190198';
  const light='#fff6d48a';
  c.save(); c.lineWidth=2.25; c.strokeStyle=dark;
  c.beginPath();
  const cut=(x,y,u,v,a,b)=>{
    c.moveTo(x,y);
    if(a===undefined) c.lineTo(u,v);
    else c.quadraticCurveTo(u,v,a,b);
  };
  switch(id) {
    case 'eagle': case 'eagle2':
      for(const side of [-1,1]) {
        for(let i=0;i<5;i++) {
          const x=side*(18+i*11), y=-43-i*5;
          cut(x,y,x+side*1,y+22,x+side*18,y+38);
          cut(x,y,x+side*14,y+6,x+side*18,y+38);
        }
        for(let i=-36;i<=26;i+=11) cut(0,i,side*9,i-1,side*14,i-8);
        cut(0,35,side*6,50,side*6,75);
      }
      break;
    case 'horse':
      cut(-80,-43,-58,-35,-58,-12); cut(-65,-28,-31,-12,-36,21);
      cut(-30,1,-22,16,19,16); cut(47,-7,20,-8,27,23);
      for(let i=0;i<5;i++) cut(-54+i*7,-53+i*6,-35+i*7,-24+i*5);
      break;
    case 'wolf': case 'lion':
      for(let i=0;i<7;i++) {
        const x=(id==='wolf'?-16:-32)+i*6;
        cut(x,-49,x+15,-31,x-2,-13); cut(x-2,-13,x+7,-17,x+10,-29);
      }
      if(id==='wolf') {
        cut(-46,-34,-30,-34,-26,-42);
        cut(-37,-12,-22,-19,-22,-28); cut(-52,-5,-27,-6);
        for(let i=0;i<4;i++) cut(i*16-10,8,i*16+3,22,i*16,38);
      } else {
        cut(24,12,42,24,19,42); cut(-42,-73,-25,-69,-34,-52);
        for(let i=0;i<4;i++) cut(-23+i*5,-72,-10+i*4,-56,-16+i*4,-45);
      }
      break;
    case 'stag':
      for(const d of [-1,1]) {
        cut(16*d,4,0,9,5*d,46); cut(20*d,16,8*d,23,8*d,48);
        cut(8*d,-12,16*d,-1,9*d,2);
        cut(35*d,6,51*d,0,56*d,-9); cut(11*d,10,23*d,2,27*d,9);
      }
      cut(-11,56,0,50,11,56); break;
    case 'bear': case 'boar':
      if (id==='bear') {
        cut(-44,-39,-48,-54,-51,-44); cut(-84,-13,-69,-8,-61,-16);
        cut(-58,-23,-32,-30,-29,-48); cut(-27,-45,-1,-19,0,-3);
        for (const x of [-43,-35,57,65]) cut(x,55,x+4,49);
      } else {
        cut(-89,9,-63,11,-63,-1); cut(-60,-25,-56,-15,-47,-12);
        cut(-90,-14,-81,4,-72,5);
      }
      cut(-54,-19,-31,-4,-41,19); cut(50,-11,19,-16,31,15);
      for(let i=-25;i<29;i+=10) {
        cut(i,-23,i-1,-13,i-7,-9); cut(i,-4,i-2,6,i-7,9);
      }
      break;
    case 'dragon':
      for(let i=0;i<3;i++) cut(-24+i*8,-28,-19+i*8,-68,11,-86+i*17);
      cut(-65,-49,-34,-15,-34,0); cut(-18,18,15,-14,47,10); break;
    case 'fish':
      for(let y of [-14,14]) for(let x=-30;x<24;x+=14) cut(x,y-5,x+10,y,x,y+5);
      cut(59,0,84,17); cut(59,0,84,-17); break;
    case 'tower':
      for(let i=0;i<8;i++) for(let x=-40+(i%2)*12;x<46;x+=24) cut(x,-46+i*16,x,-30+i*16);
      cut(-25,91,-25,54); cut(-25,54,0,11,25,54); cut(25,54,25,91); break;
    case 'crown':
      for(let x=-60;x<=60;x+=30) {
        cut(x,6,x+18,22,x,42); cut(x,6,x-18,22,x,42);
      }
      cut(-71,44,71,44); break;
    case 'tree':
      for(let d of [-1,1]) for(let i=0;i<3;i++) {
        const y=-54+i*27;
        cut(0,y+35,d*41,y+17,d*45,y-4); cut(0,y+36,d*19,y+46,d*34,y+35);
      }
      break;
    case 'star5': case 'star6': case 'star8': case 'sun': case 'rose': case 'wheel': {
      const n=({star5:5,star6:6,star8:8,sun:16,rose:5,wheel:8})[id];
      const r=id==='rose'?65:id==='wheel'?82:88;
      for(let i=0;i<n;i++) {
        const a=i*TAU/n-Math.PI/2;
        const x=r*Math.cos(a),y=r*Math.sin(a);
        const inner=id==='sun' ? .54 : id==='wheel' ? .87 : .28;
        cut(x*inner-y*.14,y*inner+x*.14,x,y);
        cut(x*inner+y*.14,y*inner-x*.14,x,y);
      }
      circ(c,0,0,id==='wheel'?13:22); break;
    }
    case 'hand':
      for(let i=-26;i<29;i+=17) for(let y of [-44,-25]) cut(i-5,y,i+4,y);
      cut(-26,6,-3,3,12,17); cut(-34,58,35,58); cut(-34,64,35,64); break;
    case 'crescent':
      cut(-65,10,-53,76,0,78); cut(65,10,53,76,0,78);
      cut(-54,19,-47,62,0,66); cut(54,19,47,62,0,66); break;
    default:
      for(let y=-88;y<120;y+=11) cut(-100,y,100,y-91);
      c.globalAlpha*=.32;
  }
  c.stroke();
  c.strokeStyle=light; c.lineWidth=1.18; c.stroke();
  c.restore();
}

// Draws a charge centred at (cx, cy) with the given overall size (diameter) and tincture.
function drawCharge(ctx, id, cx, cy, size, tinct, opts = {}) {
  const ch = CHARGES[id]; if (!ch) return;
  const base = tinctureHex(tinct);
  const isSable = lum(base) < 0.18;
  const ink = isSable ? 'rgba(232,222,200,0.55)' : 'rgba(20,14,10,0.9)';
  const detailInk = isSable ? 'rgba(232,222,200,0.45)' : rgba(shade(base, -0.65), 0.85);
  const k = size / 200;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  if (opts.flip) ctx.scale(-1, 1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const fillStyle = tinctureFill(ctx, tinct, 100);
  if (ch.strokes) {
    const w = ch.strokeW || 14;
    ctx.beginPath(); ch.strokes(ctx);
    ctx.strokeStyle = ink; ctx.lineWidth = w + 9; ctx.stroke();
    ctx.strokeStyle = fillStyle; ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = rgba(shade(base, 0.45), 0.5); ctx.lineWidth = w * 0.25; ctx.save(); ctx.translate(-w * 0.15, -w * 0.15); ctx.beginPath(); ch.strokes(ctx); ctx.stroke(); ctx.restore();
  } else {
    const rule = ch.rule || 'nonzero';
    // outline pass (wide ink stroke) then fill: unions show only their outer contour
    ctx.beginPath(); ch.shapes(ctx);
    ctx.strokeStyle = ink; ctx.lineWidth = 9; ctx.stroke();
    ctx.fillStyle = fillStyle;
    ctx.beginPath(); ch.shapes(ctx); ctx.fill(rule);
    if (tinctureType(tinct) === 'fur') { ctx.save(); ctx.beginPath(); ch.shapes(ctx); ctx.clip(rule); ermineSpots(ctx, -100, -100, 200, 200, 26); ctx.restore(); }
    // soft modelling: light from the upper left
    ctx.save(); ctx.beginPath(); ch.shapes(ctx); ctx.clip(rule);
    const g = ctx.createLinearGradient(-90, -90, 90, 90);
    g.addColorStop(0, 'rgba(255,248,230,0.28)'); g.addColorStop(0.5, 'rgba(255,248,230,0)'); g.addColorStop(1, 'rgba(10,6,4,0.28)');
    ctx.fillStyle = g; ctx.fillRect(-110, -110, 220, 220);
    if(size>=46) {
      const bevel=ctx.createLinearGradient(-65,-75,64,74);
      bevel.addColorStop(0,'#fff4c4b0'); bevel.addColorStop(.5,'#ffe6af35'); bevel.addColorStop(1,'#3b140686');
      ctx.beginPath(); ch.shapes(ctx); ctx.lineWidth=7; ctx.strokeStyle=bevel; ctx.stroke();
      chase(ctx,id,base);
    }
    ctx.restore();
    if (ch.details && size > 18) ch.details(ctx, detailInk, shade(base, 0.4), base);
  }
  ctx.restore();
}

function tinctureFill(ctx, t, box) {
  const hex = tinctureHex(t);
  if (t === 'or') { const g = ctx.createLinearGradient(-box, -box, box, box); g.addColorStop(0, '#e6c574'); g.addColorStop(0.45, '#c9a14a'); g.addColorStop(1, '#8e6a28'); return g; }
  if (t === 'argent') { const g = ctx.createLinearGradient(-box, -box, box, box); g.addColorStop(0, '#f4efe4'); g.addColorStop(0.5, '#e2dbca'); g.addColorStop(1, '#b9b1a0'); return g; }
  return heraldicShading(ctx, hex, box);
}
function ermineSpots(ctx, x, y, w, h, step) {
  ctx.fillStyle = '#1c1814';
  let row = 0;
  for (let yy = y + step * 0.5; yy < y + h; yy += step, row++) {
    for (let xx = x + step * 0.5 + (row % 2) * step * 0.5; xx < x + w; xx += step) {
      const s = step * 0.16;
      ctx.beginPath(); ctx.moveTo(xx, yy - s * 0.6); ctx.lineTo(xx + s * 0.9, yy + s * 2.2); ctx.lineTo(xx, yy + s * 1.6); ctx.lineTo(xx - s * 0.9, yy + s * 2.2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); circ(ctx, xx, yy - s * 1.2, s * 0.45); circ(ctx, xx - s * 0.9, yy - s * 0.4, s * 0.45); circ(ctx, xx + s * 0.9, yy - s * 0.4, s * 0.45); ctx.fill();
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Culture flavour
const CULT = {
  steppe: { charges: { tamga1: 4, tamga2: 4, tamga3: 4, horse: 3, wolf: 3, eagle: 2, crescent: 2, bow: 3, sun: 2, star8: 2, stag: 1 }, tinct: { azure: 4, or: 3, gules: 3, vert: 1, sable: 1, argent: 2, tenne: 1 }, div: { plain: 8, 'per fess': 2, 'per pale': 1, bordure: 1, chief: 1, chevron: 1 }, swallow: 0.6 },
  north: { charges: { wolf: 3, bear: 3, dragon: 3, axes: 3, knot: 3, ship: 3, boar: 2, stag: 2, horse: 1, sun: 1, eagle: 1 }, tinct: { azure: 3, sable: 3, gules: 2, argent: 3, or: 2, vert: 1 }, div: { plain: 6, 'per pale': 1, 'per bend': 2, bordure: 1, cross: 1, saltire: 1, paly: 1, gyronny: 1 }, swallow: 0.5 },
  west: { charges: { lion: 5, eagle: 3, tower: 3, key: 2, sword: 2, lily: 3, rose: 3, crown: 2, boar: 1, stag: 1, horseshoe: 1, star5: 1, fish: 1 }, tinct: { gules: 4, azure: 4, or: 3, argent: 3, sable: 2, vert: 2, purpure: 1, ermine: 1 }, div: { plain: 6, 'per pale': 2, 'per fess': 2, 'per bend': 2, quarterly: 2, chevron: 2, chief: 2, bordure: 1, cross: 1, saltire: 1, chequy: 1, paly: 1, bendy: 1, barry: 1, gyronny: 1, pall: 1 }, swallow: 0.12 },
  desert: { charges: { crescent: 5, star8: 3, star6: 2, sun: 3, sword: 2, horse: 3, tree: 2, knot: 2, eagle: 2, lion: 1, fish: 1 }, tinct: { vert: 4, or: 3, argent: 3, gules: 2, sable: 2, tenne: 2, azure: 1 }, div: { plain: 8, 'per fess': 2, bordure: 2, chief: 1, 'per pale': 1, barry: 1 }, swallow: 0.2 },
  empire: { charges: { eagle2: 7, eagle: 2, crown: 3, key: 2, star8: 2, sun: 2, tower: 2, wheel: 2, lion: 1, fish: 1 }, tinct: { purpure: 4, or: 4, gules: 3, azure: 2, argent: 2, murrey: 2, sable: 1 }, div: { plain: 6, cross: 2, quarterly: 2, 'per pale': 1, bordure: 2, saltire: 1, chief: 1 }, swallow: 0.1 },
  forest: { charges: { bear: 4, stag: 3, boar: 3, tree: 3, wolf: 2, axes: 2, sun: 1, rose: 1, knot: 1, horse: 1 }, tinct: { vert: 4, gules: 3, argent: 3, or: 2, sable: 2, azure: 1, tenne: 1 }, div: { plain: 6, 'per fess': 2, 'per pale': 1, chevron: 2, bordure: 1, chief: 1, barry: 1, 'per bend': 1 }, swallow: 0.3 },
  highland: { charges: { stag: 4, boar: 3, hand: 3, sword: 2, tree: 2, knot: 3, lion: 1, crown: 1, wolf: 2, star5: 1 }, tinct: { vert: 3, azure: 3, gules: 3, or: 3, argent: 3, sable: 1 }, div: { plain: 5, chequy: 2, 'per bend': 2, bendy: 1, chevron: 1, bordure: 1, chief: 1, saltire: 1, 'per fess': 1 }, swallow: 0.25 },
};
function wpick(rng, table) { const ks = Object.keys(table); return rng.weighted(ks, k => table[k]); }
function pickOpposite(rng, t, cult) {
  const type = tinctureType(t);
  if (type === 'metal') { const opts = COLOURS.filter(x => x !== t); return rng.weighted(opts, x => (cult.tinct[x] || 0.5)); }
  if (type === 'fur') return rng.weighted(COLOURS, x => (cult.tinct[x] || 0.5));
  return rng.weighted(METALS, x => (cult.tinct[x] || 1));
}

// ---------------------------------------------------------------------------------------------
// Spec creation / editing
export function makeBanner(rng, opts = {}) {
  if (!rng || typeof rng.next !== 'function') rng = new RNG(typeof rng === 'number' ? rng : 1);
  const culture = CULTURES[opts.culture] ? opts.culture : 'west';
  const C = CULT[culture], r = rng;
  const given = Array.isArray(opts.colors) ? opts.colors.filter(isHex) : [];
  let division = wpick(r, C.div);
  let field = given[0] || wpick(r, C.tinct);
  if (field === 'ermine' && division !== 'plain' && r.chance(0.5)) field = 'argent';
  let field2 = given[1] || (r.chance(0.9) ? pickOpposite(r, field, C) : wpick(r, C.tinct));
  if (field2 === field) field2 = pickOpposite(r, field, C);
  const busy = BUSY.has(division);
  let charge = r.chance(busy ? 0.4 : division === 'plain' ? 0 : 0.08) ? 'none' : wpick(r, C.charges);
  let chargeT = r.chance(0.94) ? pickOpposite(r, field, C) : wpick(r, C.tinct);
  if (chargeT === field) chargeT = pickOpposite(r, field, C);
  let arrange = 'single';
  const small = charge !== 'none' && CHARGES[charge].small;
  if (charge !== 'none' && !busy && division !== 'chief') {
    if (small && r.chance(0.55)) arrange = r.pick(['2-1', 'fess', 'pale', 'pair', 'quad', '2-1']);
    else if (!small && r.chance(0.12)) arrange = r.pick(['pair', '2-1']);
  }
  let ordinary = 'none', ordinaryT = pickOpposite(r, field, C);
  if (division === 'plain' && r.chance(0.3)) {
    ordinary = r.pick(['fess', 'pale', 'bend', 'bendSinister', 'fess', 'bend']);
    if (charge !== 'none') arrange = ordinary === 'fess' ? '2-1' : 'pair';
    if (charge !== 'none' && r.chance(0.35)) charge = 'none';
  }
  let counter = false;
  if (COUNTERABLE.has(division) && charge !== 'none' && contrasts(field, field2)) counter = true;
  const swallow = r.chance(C.swallow);
  return { v: 1, culture, field, field2, division, ordinary, ordinaryT, charge, chargeT, arrange, counter, swallow, seed: r.int(1, 999999) };
}

function normSpec(s) {
  s = (s && typeof s === 'object') ? s : {};
  const okT = (t, d) => (isHex(t) || TINCTURES[t]) ? t : d;
  return {
    v: 1, culture: CULTURES[s.culture] ? s.culture : 'west',
    field: okT(s.field, 'gules'), field2: okT(s.field2, 'or'),
    division: DIVISIONS.includes(s.division) ? s.division : 'plain',
    ordinary: ORDINARIES.includes(s.ordinary) ? s.ordinary : 'none', ordinaryT: okT(s.ordinaryT, 'argent'),
    charge: (s.charge === 'none' || CHARGES[s.charge]) ? s.charge : 'none', chargeT: okT(s.chargeT, 'or'),
    arrange: ARRANGE.includes(s.arrange) ? s.arrange : 'single',
    counter: !!s.counter && COUNTERABLE.has(s.division), swallow: !!s.swallow, seed: (s.seed | 0) >>> 0,
  };
}

export function bannerKey(spec) {
  const s = normSpec(spec);
  return [s.field, s.field2, s.division, s.ordinary, s.ordinaryT, s.charge, s.chargeT, s.arrange, s.counter ? 1 : 0, s.swallow ? 1 : 0].join('.');
}
export function bannerColors(spec) {
  const s = normSpec(spec);
  const primary = tinctureHex(s.field);
  let secondary = s.division !== 'plain' ? tinctureHex(s.field2) : s.ordinary !== 'none' ? tinctureHex(s.ordinaryT) : s.charge !== 'none' ? tinctureHex(s.chargeT) : tinctureHex(s.field2);
  if (secondary === primary) secondary = tinctureHex(s.chargeT);
  return { primary, secondary };
}
// true when the charge (or the ordinary, if no charge) obeys "metal on colour, colour on metal"
export function tinctureRuleOK(spec) {
  const s = normSpec(spec);
  if (s.charge === 'none') return s.ordinary === 'none' ? (s.division === 'plain' || contrasts(s.field, s.field2)) : contrasts(s.field, s.ordinaryT);
  if (s.counter) return true;
  if (BUSY.has(s.division)) return true; // sits on a contrasting roundel
  if (COUNTERABLE.has(s.division)) return contrasts(s.field, s.chargeT) && contrasts(s.field2, s.chargeT);
  return contrasts(s.field, s.chargeT);
}

export const BANNER_OPTIONS = {
  tinctures: Object.keys(TINCTURES).map(id => ({ id, name: TINCTURES[id].name, hex: TINCTURES[id].hex, type: TINCTURES[id].type })),
  divisions: DIVISIONS.map(id => ({ id, name: DIV_NAMES[id] })),
  ordinaries: ORDINARIES.map(id => ({ id, name: ORD_NAMES[id] })),
  charges: [{ id: 'none', name: 'Yok' }].concat(CHARGE_IDS.map(id => ({ id, name: CHARGES[id].name }))),
  arrangements: ARRANGE.map(id => ({ id, name: ARR_NAMES[id], count: ARR_COUNT[id] })),
  fields: ['field', 'field2', 'division', 'ordinary', 'ordinaryT', 'charge', 'chargeT', 'arrange', 'counter', 'swallow'],
};

export function mutateBanner(spec, field, value) {
  const s = normSpec(spec);
  const out = { ...s };
  switch (field) {
    case 'field': case 'field2': case 'ordinaryT': case 'chargeT':
      if (isHex(value) || TINCTURES[value]) out[field] = value; break;
    case 'division': if (DIVISIONS.includes(value)) { out.division = value; if (!COUNTERABLE.has(value)) out.counter = false; if (value !== 'plain') out.ordinary = 'none'; } break;
    case 'ordinary': if (ORDINARIES.includes(value)) { out.ordinary = value; if (value !== 'none') out.division = 'plain'; } break;
    case 'charge': if (value === 'none' || CHARGES[value]) out.charge = value; break;
    case 'arrange': if (ARRANGE.includes(value)) out.arrange = value; break;
    case 'count': { const n = value | 0; out.arrange = n <= 1 ? 'single' : n === 2 ? 'pair' : n === 3 ? '2-1' : 'quad'; break; }
    case 'counter': out.counter = !!value && COUNTERABLE.has(out.division); break;
    case 'swallow': out.swallow = !!value; break;
    case 'culture': if (CULTURES[value]) out.culture = value; break;
    case 'random': return makeBanner(new RNG(value | 0), { culture: out.culture });
  }
  if (out.field2 === out.field && out.division !== 'plain') out.field2 = tinctureType(out.field) === 'metal' ? 'gules' : 'or';
  return out;
}

// ---------------------------------------------------------------------------------------------
// Field painting in a box (x, y, w, h); clip region must already be set by the caller.
function paintTincture(ctx, t, pathFn, box, rule) {
  ctx.save(); ctx.beginPath(); pathFn(ctx); ctx.clip(rule || 'nonzero');
  const { x, y, w, h } = box;
  if (t === 'or' || t === 'argent') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    if (t === 'or') { g.addColorStop(0, '#e2c06e'); g.addColorStop(0.5, '#c49b45'); g.addColorStop(1, '#a07a34'); }
    else { g.addColorStop(0, '#f1ece0'); g.addColorStop(0.5, '#e0d9c8'); g.addColorStop(1, '#c4bcaa'); }
    ctx.fillStyle = g;
  } else ctx.fillStyle = tinctureHex(t);
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  if (t === 'ermine') ermineSpots(ctx, x, y, w, h, Math.min(w, h) / 5.5);
  ctx.restore();
}
function divisionRegion(div, b) {
  const { x, y, w, h } = b, cx = x + w / 2, cy = y + h * 0.45, m = Math.min(w, h);
  const band = m * 0.2;
  switch (div) {
    case 'per pale': return (c) => rectP(c, cx, y - 1, w, h + 2);
    case 'per fess': return (c) => rectP(c, x - 1, cy, w + 2, h);
    case 'per bend': return (c) => { c.moveTo(x - 1, y - 1); c.lineTo(x + w + 1, y + h + 1); c.lineTo(x - 1, y + h + 1); c.closePath(); };
    case 'quarterly': return (c) => { rectP(c, cx, y - 1, w, cy - y + 1); rectP(c, x - 1, cy, cx - x + 1, h); };
    case 'chevron': return (c) => { c.moveTo(x - 1, y + h * 0.78); c.lineTo(cx, y + h * 0.28); c.lineTo(x + w + 1, y + h * 0.78); c.lineTo(x + w + 1, y + h * 0.78 + band * 1.1); c.lineTo(cx, y + h * 0.28 + band * 1.1); c.lineTo(x - 1, y + h * 0.78 + band * 1.1); c.closePath(); };
    case 'saltire': return (c) => { const L = Math.hypot(w, h) * 1.2; rotRect(c, cx, cy, L, band, Math.atan2(h, w)); rotRect(c, cx, cy, L, band, -Math.atan2(h, w)); };
    case 'cross': return (c) => { rectP(c, cx - band / 2, y - 1, band, h + 2); rectP(c, x - 1, cy - band / 2, w + 2, band); };
    case 'chief': return (c) => rectP(c, x - 1, y - 1, w + 2, h * 0.3 + 1);
    case 'pall': return (c) => { const t = band * 0.5; c.moveTo(x - 1, y - 1); c.lineTo(x + t * 1.4, y - 1); c.lineTo(cx, cy - t * 0.6); c.lineTo(x + w - t * 1.4, y - 1); c.lineTo(x + w + 1, y - 1); c.lineTo(x + w + 1, y + t * 1.2); c.lineTo(cx + t, cy + t * 0.4); c.lineTo(cx + t, y + h + 1); c.lineTo(cx - t, y + h + 1); c.lineTo(cx - t, cy + t * 0.4); c.lineTo(x - 1, y + t * 1.2); c.closePath(); };
    case 'gyronny': return (c) => { const R = Math.hypot(w, h); for (let i = 0; i < 8; i += 2) { const a0 = -Math.PI / 2 + i * Math.PI / 4, a1 = a0 + Math.PI / 4; c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R); c.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R); c.closePath(); } };
    case 'paly': return (c) => { const n = 6, sw = w / n; for (let i = 1; i < n; i += 2) rectP(c, x + i * sw, y - 1, sw, h + 2); };
    case 'barry': return (c) => { const n = 6, sh = h / n; for (let i = 1; i < n; i += 2) rectP(c, x - 1, y + i * sh, w + 2, sh); };
    case 'bendy': return (c) => { const n = 7, L = Math.hypot(w, h) * 1.4, sw = (w + h) / n / 1.42; for (let i = -n; i <= n; i += 2) rotRect(c, cx + i * sw * 0.707, cy - i * sw * 0.707, L, sw, Math.PI / 4); };
    case 'chequy': return (c) => { const n = 6, s = w / n; for (let j = 0; j * s < h + s; j++) for (let i = 0; i < n; i++) if ((i + j) % 2) rectP(c, x + i * s, y + j * s, s, s); };
  }
  return null;
}
function ordinaryRegion(ord, b) {
  const { x, y, w, h } = b, cx = x + w / 2, cy = y + h * 0.45, m = Math.min(w, h), band = m * 0.26;
  switch (ord) {
    case 'fess': return (c) => rectP(c, x - 1, cy - band / 2, w + 2, band);
    case 'pale': return (c) => rectP(c, cx - band / 2, y - 1, band, h + 2);
    case 'bend': return (c) => rotRect(c, cx, cy, Math.hypot(w, h) * 1.3, band, Math.atan2(h, w));
    case 'bendSinister': return (c) => rotRect(c, cx, cy, Math.hypot(w, h) * 1.3, band, -Math.atan2(h, w));
  }
  return null;
}
function chargeSlots(s, b, shield) {
  const { x, y, w, h } = b, m = Math.min(w, h);
  const cy0 = shield ? 0.44 : 0.5;
  let slots;
  const arr = s.ordinary !== 'none' ? (s.ordinary === 'fess' ? '2-1o' : s.ordinary === 'pale' ? 'pairo' : s.ordinary === 'bend' ? 'bendo' : s.ordinary === 'bendSinister' ? 'bendso' : s.arrange) : s.arrange;
  switch (arr) {
    case 'pair': slots = [[0.3, cy0, 0.36], [0.7, cy0, 0.36]]; break;
    case '2-1': slots = [[0.3, cy0 - 0.17, 0.3], [0.7, cy0 - 0.17, 0.3], [0.5, cy0 + 0.2, 0.3]]; break;
    case 'fess': slots = [[0.2, cy0, 0.26], [0.5, cy0, 0.26], [0.8, cy0, 0.26]]; break;
    case 'pale': slots = [[0.5, cy0 - 0.27, 0.24], [0.5, cy0, 0.24], [0.5, cy0 + 0.27, 0.24]]; break;
    case 'quad': slots = [[0.3, cy0 - 0.17, 0.28], [0.7, cy0 - 0.17, 0.28], [0.3, cy0 + 0.2, 0.28], [0.7, cy0 + 0.2, 0.28]]; break;
    case '2-1o': slots = [[0.28, cy0 - 0.27, 0.26], [0.72, cy0 - 0.27, 0.26], [0.5, cy0 + 0.29, 0.26]]; break;
    case 'pairo': slots = [[0.2, cy0, 0.28], [0.8, cy0, 0.28]]; break;
    case 'bendo': slots = [[0.72, cy0 - 0.24, 0.3], [0.28, cy0 + 0.26, 0.3]]; break;
    case 'bendso': slots = [[0.28, cy0 - 0.24, 0.3], [0.72, cy0 + 0.26, 0.3]]; break;
    default: slots = [[0.5, cy0, 0.84]];
  }
  if (s.division === 'chief') slots = slots.map(([sx, sy, sz]) => [sx, sy * 0.7 + 0.24, sz * 0.82]);
  if (s.division === 'bordure') slots = slots.map(([sx, sy, sz]) => [sx, sy, sz * 0.84]);
  if (s.division === 'chevron') slots = arr === 'single' ? [[0.5, 0.76, 0.32]] : [[0.24, 0.3, 0.24], [0.76, 0.3, 0.24], [0.5, 0.8, 0.24]].slice(0, Math.max(2, ARR_COUNT[arr] || 3));
  return slots.map(([sx, sy, sz]) => [x + sx * w, y + sy * h, sz * m]);
}

function paintArms(ctx, spec, b, clipFn, shield) {
  const s = normSpec(spec);
  // field
  paintTincture(ctx, s.field, clipFn, b);
  let div2 = null;
  if (s.division === 'bordure') {
    const inset = Math.min(b.w, b.h) * 0.1;
    div2 = (c) => { clipFn(c); if (shield) shieldPath(c, b, inset); else rectP(c, b.x + inset, b.y + inset, b.w - inset * 2, b.h - inset * 2); };
    ctx.save(); ctx.beginPath(); clipFn(ctx); ctx.clip();
    paintTincture(ctx, s.field2, div2, b, 'evenodd');
    ctx.restore();
  } else if (s.division !== 'plain') {
    div2 = divisionRegion(s.division, b);
    if (div2) { ctx.save(); ctx.beginPath(); clipFn(ctx); ctx.clip(); paintTincture(ctx, s.field2, div2, b); ctx.restore(); }
  }
  // division lines engraved
  if (div2) { ctx.save(); ctx.beginPath(); clipFn(ctx); ctx.clip(); ctx.beginPath(); div2(ctx); ctx.strokeStyle = 'rgba(20,14,10,0.55)'; ctx.lineWidth = Math.max(0.6, Math.min(b.w, b.h) * 0.008); ctx.stroke(); ctx.restore(); }
  // ordinary
  if (s.ordinary !== 'none') {
    const o = ordinaryRegion(s.ordinary, b);
    ctx.save(); ctx.beginPath(); clipFn(ctx); ctx.clip();
    paintTincture(ctx, s.ordinaryT, o, b);
    ctx.beginPath(); o(ctx); ctx.strokeStyle = 'rgba(20,14,10,0.6)'; ctx.lineWidth = Math.max(0.6, Math.min(b.w, b.h) * 0.01); ctx.stroke();
    ctx.restore();
  }
  // charges
  if (s.charge !== 'none') {
    const slots = chargeSlots(s, b, shield);
    ctx.save(); ctx.beginPath(); clipFn(ctx); ctx.clip();
    if (BUSY.has(s.division) && s.arrange === 'single') {
      // a roundel of contrasting tincture keeps the charge legible over a busy field
      const [cx, cy, sz] = slots[0];
      const rt = tinctureType(s.chargeT) === 'metal' ? (tinctureType(s.field) === 'colour' ? s.field : 'sable') : (tinctureType(s.field) === 'metal' ? s.field : 'argent');
      ctx.beginPath(); circ(ctx, cx, cy, sz * 0.47); ctx.fillStyle = 'rgba(20,14,10,0.85)'; ctx.fill();
      paintTincture(ctx, rt, (c) => circ(c, cx, cy, sz * 0.44), b);
      drawCharge(ctx, s.charge, cx, cy, sz * 0.66, s.chargeT);
    } else if (s.counter && div2) {
      for (const [cx, cy, sz] of slots) {
        ctx.save(); ctx.beginPath(); rectP(ctx, b.x - 5, b.y - 5, b.w + 10, b.h + 10); div2(ctx); ctx.clip('evenodd'); drawCharge(ctx, s.charge, cx, cy, sz, s.field2); ctx.restore();
        ctx.save(); ctx.beginPath(); div2(ctx); ctx.clip(); drawCharge(ctx, s.charge, cx, cy, sz, s.field); ctx.restore();
      }
    } else {
      let t = s.chargeT;
      for (const [cx, cy, sz] of slots) drawCharge(ctx, s.charge, cx, cy, sz, t);
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------
// Shared grain tile
let _grain = null;
function grainTile() {
  if (_grain) return _grain;
  const N = 96, c = newCanvas(N, N), x = c.getContext('2d'); const im = x.createImageData(N, N); let s = 0x51a7c3;
  for (let i = 0; i < N * N; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const a = s / 4294967296; s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const v = Math.round(clamp(128 + (a + s / 4294967296 - 1) * 140, 0, 255)); im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); _grain = c; return c;
}
function grain(ctx, x, y, w, h, a) {
  ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = a;
  const t = grainTile(), step = 48;
  for (let yy = y; yy < y + h; yy += step) for (let xx = x; xx < x + w; xx += step) ctx.drawImage(t, xx, yy, step, step);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Shield
function shieldPath(ctx, b, inset = 0) {
  const l = b.x + inset, r = b.x + b.w - inset, t = b.y + inset, bt = b.y + b.h - inset, cx = b.x + b.w / 2;
  const sideY = t + (bt - t) * 0.42;
  ctx.moveTo(l, t + (bt - t) * 0.02);
  ctx.quadraticCurveTo(cx, t - (bt - t) * 0.03, r, t + (bt - t) * 0.02);
  ctx.lineTo(r, sideY);
  ctx.bezierCurveTo(r, t + (bt - t) * 0.74, cx + (r - cx) * 0.6, bt - (bt - t) * 0.1, cx, bt);
  ctx.bezierCurveTo(cx - (cx - l) * 0.6, bt - (bt - t) * 0.1, l, t + (bt - t) * 0.74, l, sideY);
  ctx.closePath();
}

const LRU = 300; const _cache = new Map();
function lruGet(k) { const v = _cache.get(k); if (v !== undefined) { _cache.delete(k); _cache.set(k, v); } return v; }
function lruSet(k, v) { _cache.set(k, v); while (_cache.size > LRU) _cache.delete(_cache.keys().next().value); }
export function clearHeraldryCache() { _cache.clear(); }

export function renderShield(spec, size = 128) {
  size = Math.round(clamp(+size || 128, 12, 1024));
  const key = 'S|' + bannerKey(spec) + '|' + size;
  const hit = lruGet(key); if (hit) return hit;
  const W = size, Hh = Math.round(size * 1.18);
  const cv = newCanvas(W, Hh); const ctx = cv.getContext('2d');
  try {
    ctx.save(); ctx.scale(W / 100, Hh / 118);
    const b = { x: 6, y: 5, w: 88, h: 108 };
    const outer = (c) => shieldPath(c, b, 0);
    // drop shadow
    ctx.save(); ctx.translate(1.2, 1.8); ctx.beginPath(); outer(ctx); ctx.fillStyle = 'rgba(10,8,6,0.35)'; ctx.fill(); ctx.restore();
    const inner = (c) => shieldPath(c, b, 3.2);
    paintArms(ctx, spec, { x: b.x + 3.2, y: b.y + 3.2, w: b.w - 6.4, h: b.h - 6.4 }, inner, true);
    // painted-surface modelling
    ctx.save(); ctx.beginPath(); inner(ctx); ctx.clip();
    const g = ctx.createRadialGradient(30, 26, 4, 46, 50, 78);
    g.addColorStop(0, 'rgba(255,250,235,0.32)'); g.addColorStop(0.45, 'rgba(255,250,235,0)'); g.addColorStop(1, 'rgba(12,8,6,0.42)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 100, 118);
    ctx.strokeStyle = 'rgba(255,250,235,0.05)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(10, 62); ctx.lineTo(62, 4); ctx.stroke();
    if(size>=80) {
      // Painted linen over the backing boards, with a narrow tooled margin.
      for(let x=22;x<92;x+=18) {
        ctx.fillStyle='rgba(29,15,11,.09)'; ctx.fillRect(x,0,.72,118);
        ctx.fillStyle='rgba(245,232,184,.08)'; ctx.fillRect(x+.72,0,.6,118);
      }
      ctx.beginPath(); shieldPath(ctx,b,5);
      ctx.strokeStyle='#200e0d61'; ctx.lineWidth=.62; ctx.stroke();
      ctx.beginPath(); shieldPath(ctx,b,6.5);
      ctx.save(); ctx.setLineDash([1.3,2]); ctx.strokeStyle='#ffe9ba78'; ctx.lineWidth=.81;
      ctx.stroke(); ctx.restore();
    }
    grain(ctx, 0, 0, 100, 118, 0.22);
    ctx.restore();
    // engraved gilt rim
    ctx.beginPath(); shieldPath(ctx, b, 1.6);
    const rim = ctx.createLinearGradient(0, 0, 100, 118); rim.addColorStop(0, '#ecd08a'); rim.addColorStop(0.35, '#b8903e'); rim.addColorStop(0.7, '#6e4f1c'); rim.addColorStop(1, '#a8823a');
    ctx.strokeStyle = rim; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); outer(ctx); ctx.strokeStyle = 'rgba(24,16,8,0.9)'; ctx.lineWidth = 0.7; ctx.stroke();
    ctx.beginPath(); inner(ctx); ctx.strokeStyle = 'rgba(24,16,8,0.75)'; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.beginPath(); shieldPath(ctx, b, 1.0); ctx.strokeStyle = 'rgba(255,240,200,0.35)'; ctx.lineWidth = 0.4; ctx.stroke();
    if (size >= 48) { ctx.fillStyle = '#f0d48c'; for (const [x, y] of [[9.5, 9], [90.5, 9], [9.5, 52], [90.5, 52], [50, 108.5]]) { ctx.beginPath(); circ(ctx, x, y, 0.95); ctx.fill(); ctx.fillStyle = 'rgba(40,24,8,0.6)'; ctx.beginPath(); circ(ctx, x + 0.3, y + 0.3, 0.4); ctx.fill(); ctx.fillStyle = '#f0d48c'; } }
    ctx.restore();
  } catch (e) { if (typeof console !== 'undefined') console.warn('shield failed', e); }
  lruSet(key, cv); return cv;
}

// ---------------------------------------------------------------------------------------------
// Banner (cloth): horizontal flag when w >= h (hoist left), hanging banner when h > w (hoist top)
export function renderBanner(spec, w = 256, h = 160) {
  w = Math.round(clamp(+w || 256, 8, 2048)); h = Math.round(clamp(+h || 160, 8, 2048));
  const s = normSpec(spec);
  const key = 'B|' + bannerKey(s) + '|' + w + 'x' + h;
  const hit = lruGet(key); if (hit) return hit;
  const cv = newCanvas(w, h); const ctx = cv.getContext('2d');
  try {
    const horiz = w >= h;
    const outline = (c) => clothOutline(c, w, h, horiz, s.swallow);
    ctx.save(); ctx.beginPath(); outline(ctx); ctx.clip();
    const b = horiz ? { x: 0, y: 0, w: w * (s.swallow ? 0.86 : 1), h } : { x: 0, y: 0, w, h: h * (s.swallow ? 0.86 : 1) };
    paintArms(ctx, s, b, (c) => rectP(c, -2, -2, w + 4, h + 4), false);
    clothShading(ctx, w, h, horiz, s.seed);
    grain(ctx, 0, 0, w, h, 0.28);
    // hem along the hoist
    ctx.fillStyle = 'rgba(20,14,10,0.35)';
    if (horiz) ctx.fillRect(0, 0, Math.max(2, w * 0.03), h); else ctx.fillRect(0, 0, w, Math.max(2, h * 0.03));
    if(Math.min(w,h)>=64) {
      ctx.lineWidth=Math.max(2,Math.min(w,h)*.052);
      ctx.strokeStyle='#27151660'; ctx.beginPath(); outline(ctx); ctx.stroke();
      ctx.setLineDash([ctx.lineWidth*.32,ctx.lineWidth*.25]);
      ctx.lineWidth*=.62; ctx.strokeStyle='#f3cd815e'; ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath(); outline(ctx); ctx.strokeStyle = 'rgba(20,14,10,0.6)'; ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.01); ctx.stroke();
  } catch (e) { if (typeof console !== 'undefined') console.warn('banner failed', e); }
  lruSet(key, cv); return cv;
}
function clothOutline(ctx, w, h, horiz, swallow) {
  if (horiz) {
    ctx.moveTo(0, 0); ctx.lineTo(w, 0);
    if (swallow) { ctx.lineTo(w * 0.72, h * 0.5); }
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
  } else {
    ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h);
    if (swallow) ctx.lineTo(w * 0.5, h * 0.76);
    ctx.lineTo(0, h); ctx.closePath();
  }
}
function clothShading(ctx, w, h, horiz, seed) {
  const r = new RNG(hash(seed | 0, 5));
  const L = horiz ? w : h;
  const g = horiz ? ctx.createLinearGradient(0, 0, w, 0) : ctx.createLinearGradient(0, 0, 0, h);
  // a few irregular folds: sum of two sines with random phase, sampled into gradient stops
  const f1 = 2.2 + r.float(0, 1.4), f2 = 4.5 + r.float(0, 2.5), p1 = r.float(0, TAU), p2 = r.float(0, TAU);
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const t = i / N, v = Math.sin(t * f1 * TAU * 0.5 + p1) * 0.7 + Math.sin(t * f2 * TAU * 0.5 + p2) * 0.3;
    const damp = 0.45 + 0.55 * t; // folds deepen toward the fly
    g.addColorStop(t, v >= 0 ? `rgba(255,248,230,${(v * 0.13 * damp).toFixed(3)})` : `rgba(10,6,4,${(-v * 0.24 * damp).toFixed(3)})`);
  }
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // weave
  ctx.strokeStyle = 'rgba(0,0,0,0.06)'; ctx.lineWidth = Math.max(0.5, L / 400); ctx.beginPath();
  const step = Math.max(2, L / 120);
  for (let v = 0; v < (horiz ? h : w); v += step) { if (horiz) { ctx.moveTo(0, v); ctx.lineTo(w, v); } else { ctx.moveTo(v, 0); ctx.lineTo(v, h); } }
  ctx.stroke();
  // light from upper left
  const lg = ctx.createLinearGradient(0, 0, w, h); lg.addColorStop(0, 'rgba(255,250,235,0.15)'); lg.addColorStop(1, 'rgba(10,6,4,0.25)');
  ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h);
}

// Pennant: tapering streamer from the hoist (left) to the fly
export function renderPennant(spec, w = 256, h = 64) {
  w = Math.round(clamp(+w || 256, 8, 2048)); h = Math.round(clamp(+h || 64, 4, 1024));
  const s = normSpec(spec);
  const key = 'P|' + bannerKey(s) + '|' + w + 'x' + h;
  const hit = lruGet(key); if (hit) return hit;
  const cv = newCanvas(w, h); const ctx = cv.getContext('2d');
  try {
    const outline = (c) => {
      c.moveTo(0, 0); c.quadraticCurveTo(w * 0.5, h * 0.18, w, h * 0.42);
      if (s.swallow) { c.lineTo(w * 0.86, h * 0.5); }
      c.lineTo(w, h * 0.58); c.quadraticCurveTo(w * 0.5, h * 0.82, 0, h); c.closePath();
    };
    ctx.save(); ctx.beginPath(); outline(ctx); ctx.clip();
    paintTincture(ctx, s.field, (c) => rectP(c, 0, 0, w, h), { x: 0, y: 0, w, h });
    // a stripe of the second tincture along the length
    const t2 = s.division !== 'plain' ? s.field2 : (s.charge !== 'none' ? s.chargeT : s.field2);
    paintTincture(ctx, t2, (c) => { c.moveTo(0, h * 0.62); c.quadraticCurveTo(w * 0.5, h * 0.66, w, h * 0.52); c.lineTo(w, h * 0.6); c.quadraticCurveTo(w * 0.5, h * 0.84, 0, h); c.closePath(); }, { x: 0, y: 0, w, h });
    if (s.charge !== 'none') {
      const sz = h * 0.62;
      const t = contrasts(s.field, s.chargeT) ? s.chargeT : (tinctureType(s.field) === 'metal' ? 'sable' : 'or');
      drawCharge(ctx, s.charge, h * 0.55, h * 0.42, sz, t);
    }
    clothShading(ctx, w, h, true, s.seed + 3);
    grain(ctx, 0, 0, w, h, 0.25);
    ctx.fillStyle = 'rgba(20,14,10,0.35)'; ctx.fillRect(0, 0, Math.max(2, h * 0.08), h);
    ctx.restore();
    ctx.beginPath(); outline(ctx); ctx.strokeStyle = 'rgba(20,14,10,0.55)'; ctx.lineWidth = Math.max(1, h * 0.02); ctx.stroke();
  } catch (e) { if (typeof console !== 'undefined') console.warn('pennant failed', e); }
  lruSet(key, cv); return cv;
}

// Render a single charge (for UI pickers)
export function renderCharge(id, size = 64, tinct = 'or') {
  size = Math.round(clamp(+size || 64, 8, 512));
  const key = 'C|' + id + '|' + size + '|' + tinct;
  const hit = lruGet(key); if (hit) return hit;
  const cv = newCanvas(size, size); const ctx = cv.getContext('2d');
  try { drawCharge(ctx, id, size / 2, size / 2, size * 0.9, tinct); } catch (e) { /* ignore */ }
  lruSet(key, cv); return cv;
}
