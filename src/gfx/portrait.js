// Sancak — procedural painted portraits (Canvas 2D).
// Busts in an "illuminated chronicle / oil sketch" manner: soft form shading lit from the upper-left,
// a slight three-quarter turn, ink contour lines, parchment ground and grain.
// Everything is deterministic from the genes object; renders are cached by key (LRU).
import { RNG, hash, hashStr, clamp, lerp, smooth } from '../core/rng.js';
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
  throw new Error('portrait: no canvas available — call setCanvasFactory(fn)');
}

// ---------------------------------------------------------------------------------------------
// Colour helpers (hex in, hex/rgba out)
const _rgbCache = new Map();
function rgbOf(c) {
  let v = _rgbCache.get(c); if (v) return v;
  let h = String(c || '#000').trim().replace('#', '');
  if (h.length === 3 || h.length === 4) h = h.split('').map(x => x + x).join('');
  const n = parseInt(h.slice(0, 6), 16);
  v = isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
  if (_rgbCache.size > 4000) _rgbCache.clear();
  _rgbCache.set(c, v); return v;
}
const hx = (v) => { v = Math.round(clamp(v, 0, 255)); return (v < 16 ? '0' : '') + v.toString(16); };
function hexOf(r, g, b) { return '#' + hx(r) + hx(g) + hx(b); }
function mix(a, b, t) { const A = rgbOf(a), B = rgbOf(b); t = clamp(t, 0, 1); return hexOf(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
function shade(c, k) { return k >= 0 ? mix(c, '#fff8ec', k) : mix(c, '#120c08', -k); }
function rgba(c, a) { const v = rgbOf(c); return `rgba(${v[0]},${v[1]},${v[2]},${clamp(a, 0, 1).toFixed(3)})`; }
function lumOf(c) { const v = rgbOf(c); return (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255; }
function desat(c, k) { const L = lumOf(c) * 255; return mix(c, hexOf(L, L, L), k); }
const isHex = (s) => typeof s === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim());

// ---------------------------------------------------------------------------------------------
// Genes
const EYE = { darkBrown: '#2a1a10', brown: '#4d2e17', hazel: '#6b5427', amber: '#7e5a22', green: '#4b6a3d', grey: '#6f7c80', blue: '#45698f', pale: '#86a5bd' };
const EYE_W = {
  steppe: { darkBrown: 6, brown: 4, hazel: 1, green: 0.3 },
  north: { blue: 5, pale: 3, grey: 3, green: 1.5, hazel: 1, brown: 1 },
  west: { brown: 4, hazel: 2, blue: 2.5, green: 1.2, grey: 1, darkBrown: 1.5 },
  desert: { darkBrown: 7, brown: 3, hazel: 0.8, amber: 0.6, green: 0.2 },
  empire: { darkBrown: 3, brown: 4, hazel: 2, amber: 0.8, green: 0.8, grey: 0.4 },
  forest: { blue: 3, grey: 2.5, green: 2, hazel: 1.5, brown: 2, pale: 1 },
  highland: { blue: 3, green: 3, grey: 2, hazel: 1.5, brown: 1.5, pale: 0.8 },
};
const HAIR_M = {
  steppe: ['shaved', 'braids', 'short', 'long', 'queue', 'cropped'],
  north: ['long', 'braids', 'swept', 'short', 'shaggy'],
  west: ['bowl', 'short', 'swept', 'long', 'curly', 'cropped'],
  desert: ['short', 'curly', 'cropped', 'swept'],
  empire: ['curly', 'short', 'swept', 'cropped'],
  forest: ['bowl', 'long', 'swept', 'shaggy', 'short'],
  highland: ['shaggy', 'long', 'curly', 'swept', 'short'],
};
const HAIR_F = {
  steppe: ['twinbraids', 'braid', 'long', 'bun'],
  north: ['braid', 'long', 'crownbraid', 'twinbraids', 'wavy'],
  west: ['long', 'bun', 'braid', 'wavy', 'crownbraid'],
  desert: ['long', 'bun', 'wavy', 'braid'],
  empire: ['bun', 'wavy', 'curlyF', 'long'],
  forest: ['braid', 'twinbraids', 'long', 'crownbraid'],
  highland: ['wavy', 'long', 'braid', 'curlyF'],
};
const BEARDS = {
  steppe: ['moustache', 'droopy', 'goatee', 'short', 'droopy'],
  north: ['full', 'long', 'braided', 'forked', 'short', 'full'],
  west: ['short', 'goatee', 'moustache', 'full', 'stubble', 'chinstrap'],
  desert: ['full', 'short', 'full', 'goatee', 'moustache'],
  empire: ['short', 'full', 'stubble', 'goatee'],
  forest: ['full', 'long', 'short', 'moustache', 'full'],
  highland: ['full', 'short', 'long', 'moustache', 'stubble'],
};
const SKIN_HUE = { steppe: 0.35, north: -0.45, west: -0.15, desert: 0.4, empire: 0.25, forest: -0.25, highland: -0.35 };
const CURL = { steppe: 0.15, north: 0.25, west: 0.3, desert: 0.6, empire: 0.6, forest: 0.25, highland: 0.4 };
const EXTRA_HAIR = ['#8a3e1c', '#b0602a', '#d8b878', '#3a2416']; // rare outliers (auburn, ginger, flaxen, dark)

const NUM_KEYS = ['faceW', 'faceL', 'jaw', 'chin', 'cheek', 'cheekFull', 'brow', 'eyeSize', 'eyeGap', 'eyeTilt', 'eyeShape', 'lid',
  'browThick', 'browArch', 'noseLen', 'noseW', 'noseBridge', 'noseTip', 'noseUp', 'mouthW', 'lipU', 'lipL', 'mouthCurve',
  'earSize', 'earOut', 'skin', 'skinHue', 'blush', 'hairCurl', 'hairLine', 'bald', 'beardDensity', 'freckles', 'neckW'];

const r3 = (v) => Math.round(v * 1000) / 1000;
function pickW(rng, table) { const ks = Object.keys(table); return rng.weighted(ks, k => table[k]); }
function cultureOf(c) { return CULTURES[c] ? c : 'west'; }

export function makeGenes(rng, { culture = 'west', female = false } = {}) {
  if (!rng || typeof rng.next !== 'function') rng = new RNG(typeof rng === 'number' ? rng : 1);
  const _s = rng.s >>> 0;
  const cid = cultureOf(culture), C = CULTURES[cid], f = !!female, r = rng;
  const g01 = (m = 0.5, sd = 0.18) => r3(clamp(r.gauss(m, sd), 0, 1));
  const light = (r.next() + r.next()) / 2;
  let hair = r.chance(0.05) ? r.pick(EXTRA_HAIR) : r.pick(C.hair);
  hair = shade(hair, r.float(-0.12, 0.12));
  if (cid === 'steppe' || cid === 'desert') hair = mix(hair, '#140e0a', 0.3);
  const fair = light > 0.5 && ['north', 'forest', 'highland', 'west'].includes(cid);
  const g = {
    v: 1, _s, culture: cid, sex: f ? 'f' : 'm',
    faceW: g01(f ? 0.42 : 0.55), faceL: g01(0.5), jaw: g01(f ? 0.28 : 0.62), chin: g01(0.5),
    cheek: g01(cid === 'steppe' ? 0.7 : cid === 'north' ? 0.6 : 0.5), cheekFull: g01(f ? 0.55 : 0.42), brow: g01(f ? 0.25 : 0.62),
    eyeSize: g01(f ? 0.58 : 0.48), eyeGap: g01(0.5), eyeTilt: g01(cid === 'steppe' ? 0.72 : 0.5, 0.15),
    eyeShape: g01(cid === 'steppe' ? 0.72 : 0.42), lid: g01(cid === 'steppe' ? 0.72 : 0.4),
    browThick: g01(f ? 0.35 : 0.6), browArch: g01(f ? 0.62 : 0.45),
    noseLen: g01(0.5), noseW: g01(cid === 'steppe' ? 0.6 : 0.48), noseBridge: g01(cid === 'desert' || cid === 'empire' ? 0.62 : 0.45),
    noseTip: g01(0.5), noseUp: g01(f ? 0.42 : 0.3, 0.2),
    mouthW: g01(0.5), lipU: g01(f ? 0.55 : 0.4), lipL: g01(f ? 0.6 : 0.48), mouthCurve: g01(0.5, 0.2),
    earSize: g01(0.5), earOut: g01(0.4),
    skin: r3(lerp(C.skin[0], C.skin[1], light)), skinHue: r3(clamp(SKIN_HUE[cid] + r.gauss(0, 0.2), -1, 1)),
    blush: g01(f ? 0.55 : 0.4), eyeColor: EYE[pickW(r, EYE_W[cid])],
    hairColor: hair, hairCurl: r3(clamp(CURL[cid] + r.gauss(0, 0.18), 0, 1)), hairLine: g01(0.45),
    hairStyle: f ? r.pick(HAIR_F[cid]) : r.pick(HAIR_M[cid]),
    bald: f ? 0 : r3(Math.pow(r.next(), 1.6)), greyAge: Math.round(clamp(r.gauss(46, 7), 30, 68)),
    beard: f ? 'none' : (r.chance(C.beard) ? r.pick(BEARDS[cid]) : 'none'), beardDensity: g01(0.62),
    freckles: r3(fair && r.chance(0.32) ? r.float(0.25, 1) : r.chance(0.05) ? r.float(0.1, 0.5) : 0),
    neckW: g01(f ? 0.35 : 0.55),
    scar: r.chance(f ? 0.05 : 0.14) ? { k: r.pick(['cheek', 'brow', 'lip', 'chin', 'forehead', 'eye']), s: r.chance(0.5) ? 1 : -1, a: r3(r.float(-0.8, 0.8)), l: r3(r.float(0.5, 1)) } : null,
    mole: r.chance(0.22) ? { x: r3(r.float(-0.8, 0.8)), y: r3(r.float(0.1, 0.95)) } : null,
    yaw: r3(r.float(0.07, 0.25)), tilt: r3(clamp(r.gauss(0, 0.022), -0.05, 0.05)),
    wear: r.int(0, 999999), seed: r.int(1, 2147483646),
  };
  return g;
}

function normGenes(src) {
  const g = (src && typeof src === 'object') ? src : {};
  const out = { ...g };
  for (const k of NUM_KEYS) { const v = +out[k]; out[k] = isFinite(v) ? v : (k === 'bald' || k === 'freckles' ? 0 : k === 'skin' ? 0.85 : k === 'skinHue' ? 0 : 0.5); }
  out.culture = cultureOf(out.culture);
  out.sex = out.sex === 'f' ? 'f' : 'm';
  if (!isHex(out.eyeColor)) out.eyeColor = EYE.brown;
  if (!isHex(out.hairColor)) out.hairColor = CULTURES[out.culture].hair[0];
  if (typeof out.hairStyle !== 'string') out.hairStyle = 'short';
  if (typeof out.beard !== 'string') out.beard = 'none';
  out.greyAge = isFinite(+out.greyAge) ? +out.greyAge : 46;
  out.yaw = isFinite(+out.yaw) ? clamp(+out.yaw, -0.35, 0.35) : 0.15;
  out.tilt = isFinite(+out.tilt) ? clamp(+out.tilt, -0.08, 0.08) : 0;
  out.wear = (out.wear | 0) >>> 0; out.seed = ((out.seed | 0) >>> 0) || 1;
  return out;
}

export function inheritGenes(rng, mother, father, female) {
  if (!rng || typeof rng.next !== 'function') rng = new RNG(typeof rng === 'number' ? rng : 7);
  const f = !!female;
  if (!mother && !father) return makeGenes(rng, { culture: 'west', female: f });
  const M = normGenes(mother || father), F = normGenes(father || mother);
  const single = !mother || !father;
  const cid = cultureOf((father && father.culture) || (mother && mother.culture));
  const r = rng, base = makeGenes(r.fork('fresh'), { culture: cid, female: f });
  const g = { ...base };
  delete g._s;
  for (const k of NUM_KEYS) {
    let v;
    const roll = r.next();
    if (roll < 0.18) v = M[k]; else if (roll < 0.36) v = F[k];
    else v = lerp(M[k], F[k], r.next());
    v += r.gauss(0, single ? 0.1 : 0.065);
    if (k === 'skin') v = lerp(M.skin, F.skin, 0.3 + r.next() * 0.4) + r.gauss(0, 0.015);
    if (k === 'skinHue') v = clamp(v, -1, 1); else v = clamp(v, 0, 1);
    g[k] = r3(v);
  }
  // sex-typical tendencies pull a little toward the child's own sex
  g.jaw = r3(lerp(g.jaw, base.jaw, 0.3)); g.brow = r3(lerp(g.brow, base.brow, 0.3)); g.faceW = r3(lerp(g.faceW, base.faceW, 0.25));
  g.lipU = r3(lerp(g.lipU, base.lipU, 0.2)); g.browThick = r3(lerp(g.browThick, base.browThick, 0.25));
  // eye colour: darker tends to dominate
  const da = lumOf(M.eyeColor), db = lumOf(F.eyeColor);
  const dark = da < db ? M.eyeColor : F.eyeColor, lightE = da < db ? F.eyeColor : M.eyeColor;
  g.eyeColor = r.chance(0.66) ? dark : lightE;
  if (r.chance(0.08)) g.eyeColor = mix(M.eyeColor, F.eyeColor, 0.5);
  g.hairColor = shade(mix(M.hairColor, F.hairColor, r.next()), r.float(-0.06, 0.06));
  g.greyAge = Math.round(clamp(lerp(M.greyAge, F.greyAge, r.next()) + r.gauss(0, 3), 28, 72));
  g.bald = f ? 0 : r3(clamp(Math.max(M.bald, F.bald) * r.float(0.5, 1.1), 0, 1));
  const same = f ? M : F;
  const list = f ? HAIR_F[cid] : HAIR_M[cid];
  g.hairStyle = (same.sex === (f ? 'f' : 'm') && r.chance(0.55)) ? same.hairStyle : r.pick(list);
  if (!f && F.sex === 'm' && F.beard !== 'none' && r.chance(0.5)) g.beard = F.beard;
  if (f) g.beard = 'none';
  g.freckles = r3(r.chance(0.5) ? clamp((M.freckles + F.freckles) / 2 + r.gauss(0, 0.1), 0, 1) : 0);
  g.scar = null;
  g.mole = r.chance(0.3) ? (M.mole || F.mole || base.mole) : base.mole;
  g.culture = cid; g.sex = f ? 'f' : 'm';
  return g;
}

export function randomFaceForCreator(seed, culture = 'west', female = false) {
  const rng = new RNG(hash(seed | 0, hashStr(String(culture)), female ? 1 : 0));
  return makeGenes(rng, { culture, female });
}

// ---------------------------------------------------------------------------------------------
// Cache
const LRU_MAX = 300;
const _cache = new Map();
const _urlCache = new Map();
function lruGet(m, k) { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; }
function lruSet(m, k, v, max) { m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); }
export function clearPortraitCache() { _cache.clear(); _urlCache.clear(); }

function normOpts(g, o = {}) {
  const at = o.attire || {};
  const cul = cultureOf(o.culture || g.culture);
  const cols = (Array.isArray(at.colors) ? at.colors : []).filter(isHex);
  const C = CULTURES[cul];
  return {
    age: clamp(isFinite(+o.age) ? +o.age : 30, 0, 110),
    female: o.female === undefined ? g.sex === 'f' : !!o.female,
    culture: cul,
    size: Math.round(clamp(isFinite(+o.size) ? +o.size : 128, 16, 1024)),
    attire: { tier: Math.round(clamp(isFinite(+at.tier) ? +at.tier : 1, 0, 6)), colors: [cols[0] || C.colors[0], cols[1] || C.colors[1], cols[2] || C.colors[2], cols[3] || C.colors[3]], ruler: !!at.ruler },
    mood: ['neutral', 'happy', 'angry', 'sad'].includes(o.mood) ? o.mood : 'neutral',
    dead: !!o.dead, bareHead: !!o.bareHead,
    frame: ['none', 'round', 'shield'].includes(o.frame) ? o.frame : 'none',
  };
}
function keyOf(g, o) {
  const ks = Object.keys(g).sort();
  const parts = ks.map(k => k + ':' + (typeof g[k] === 'object' && g[k] ? JSON.stringify(g[k]) : g[k]));
  return parts.join('|') + '#' + [Math.floor(o.age), o.female ? 1 : 0, o.culture, o.size, o.attire.tier, o.attire.colors.join(','), o.attire.ruler ? 1 : 0, o.mood, o.dead ? 1 : 0, o.bareHead ? 1 : 0, o.frame].join('|');
}

// ---------------------------------------------------------------------------------------------
// Public render
export function renderPortrait(genes, opts = {}) {
  const g = normGenes(genes);
  const o = normOpts(g, opts);
  const key = keyOf(g, o);
  const hit = lruGet(_cache, key); if (hit) return hit;
  const S = o.size, R = S < 160 ? S * 2 : S;
  const work = newCanvas(R, R);
  const ctx = work.getContext('2d');
  ctx.save(); ctx.scale(R / 100, R / 100);
  try { paintPortrait(ctx, g, o); } catch (e) { if (typeof console !== 'undefined') console.warn('portrait failed', e); }
  ctx.restore();
  let out = work;
  if (R !== S) {
    out = newCanvas(S, S);
    const c2 = out.getContext('2d');
    c2.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in c2) c2.imageSmoothingQuality = 'high';
    c2.drawImage(work, 0, 0, S, S);
  }
  lruSet(_cache, key, out, LRU_MAX);
  return out;
}

export function portraitDataURL(genes, opts = {}) {
  const g = normGenes(genes), o = normOpts(g, opts), key = keyOf(g, o);
  const hit = lruGet(_urlCache, key); if (hit) return hit;
  const c = renderPortrait(genes, opts);
  let url = '';
  try { url = c.toDataURL ? c.toDataURL('image/png') : ''; } catch (e) { url = ''; }
  if (url) lruSet(_urlCache, key, url, 120);
  return url;
}

// ---------------------------------------------------------------------------------------------
// Drawing primitives
function spline(ctx, pts, closed = true, k = 1) {
  const n = pts.length; if (n < 2) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  const N = closed ? n : n - 1;
  for (let i = 0; i < N; i++) {
    const p0 = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6 * k, p1[1] + (p2[1] - p0[1]) / 6 * k, p2[0] - (p3[0] - p1[0]) / 6 * k, p2[1] - (p3[1] - p1[1]) / 6 * k, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}
// soft elliptical glow / shadow
function blob(ctx, x, y, rx, ry, col, a, rot = 0, core = 0) {
  if (!(a > 0.003) || !(rx > 0.01) || !(ry > 0.01)) return;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(rx, ry);
  const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, rgba(col, a));
  if (core > 0) gr.addColorStop(clamp(core, 0.01, 0.9), rgba(col, a));
  gr.addColorStop(lerp(core, 1, 0.5), rgba(col, a * 0.45));
  gr.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
}
function strokeLine(ctx, pts, col, a, w, cap = 'round') {
  if (a <= 0.003 || pts.length < 2) return;
  ctx.strokeStyle = rgba(col, a); ctx.lineWidth = w; ctx.lineCap = cap; ctx.lineJoin = 'round';
  ctx.beginPath(); spline(ctx, pts, false); ctx.stroke();
}
function linGrad(ctx, x0, y0, x1, y1, stops) {
  const gr = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(clamp(o, 0, 1), c);
  return gr;
}
function radGrad(ctx, x, y, r0, r1, stops, x1 = x, y1 = y) {
  const gr = ctx.createRadialGradient(x, y, Math.max(0, r0), x1, y1, Math.max(0.01, r1));
  for (const [o, c] of stops) gr.addColorStop(clamp(o, 0, 1), c);
  return gr;
}
function clipTo(ctx, pathFn, rule) { ctx.beginPath(); pathFn(ctx); ctx.clip(rule || 'nonzero'); }

let _grain = null;
function grainTile() {
  if (_grain) return _grain;
  const N = 128, c = newCanvas(N, N), x = c.getContext('2d');
  const im = x.createImageData(N, N); let s = 0x2f6e5a;
  for (let i = 0; i < N * N; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const a = s / 4294967296;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const b = s / 4294967296;
    const v = Math.round(clamp(128 + (a + b - 1) * 150, 0, 255));
    im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0); _grain = c; return c;
}

// ---------------------------------------------------------------------------------------------
// Skin
const SKIN_STOPS = [[0.38, '#3f271a'], [0.48, '#653f2a'], [0.58, '#87573a'], [0.68, '#a8714e'], [0.78, '#c48e6b'], [0.86, '#d6a684'], [0.93, '#e6bc9e'], [1.0, '#f2d3bd']];
export function skinColor(L, hue = 0) {
  let c = SKIN_STOPS[0][1];
  for (let i = 1; i < SKIN_STOPS.length; i++) {
    const [l0, c0] = SKIN_STOPS[i - 1], [l1, c1] = SKIN_STOPS[i];
    if (L <= l1) { c = mix(c0, c1, (L - l0) / (l1 - l0)); break; }
    c = c1;
  }
  if (hue > 0) c = mix(c, mix(c, '#b39a52', 0.6), hue * 0.22);
  else c = mix(c, mix(c, '#e08a86', 0.6), -hue * 0.2);
  return c;
}

// ---------------------------------------------------------------------------------------------
// Geometry (all coordinates in a 100×100 space)
// Pure landmark model, shared by the painter and pose checks.
export function portraitGeometry(g, o) {
  const age = o.age, female = o.female;
  const child = 1 - smooth(3, 16, age);
  const old = smooth(34, 80, age);
  const elder = smooth(58, 88, age);
  const yaw = g.yaw * (1 - child * 0.3);
  const sinT = Math.sin(yaw), cosT = Math.cos(yaw);
  const cx = 50;
  const Ha = 48 + g.faceL * 6 - (female ? 1.5 : 0);
  const H = lerp(Ha, 40.5, child);
  const T = lerp(15 - g.faceL * 1.5, 20.5, child);
  const C = T + H;
  let hw = H * (0.33 + g.faceW * 0.055) - (female ? 0.8 : 0);
  hw = lerp(hw, H * 0.39, child);
  const fr = (a, b) => T + H * lerp(a, b, child);
  const browY = fr(0.405 + (g.brow - 0.5) * 0.01, 0.5);
  const eyeY = fr(0.465, 0.548);
  const tipY = fr(0.648 + (g.noseLen - 0.5) * 0.06, 0.705) - (g.noseUp - 0.3) * 0.8;
  const mouthY = fr(0.772 + (g.noseLen - 0.5) * 0.018, 0.805) + old * 0.4;
  const hairlineY = fr(0.165 + g.hairLine * 0.06, 0.2);
  const jawY = T + H * lerp(0.79 + g.jaw * 0.04, 0.77, child) + old * 1.4;
  const jawW = hw * lerp(0.74 + g.jaw * 0.2 - (female ? 0.12 : 0), 0.84, child) + old * 0.8;
  const chinW = hw * (0.3 + g.jaw * 0.14 + g.chin * 0.06 - (female ? 0.08 : 0)) * (1 - child * 0.1) + elder * 0.6;
  const cheekY = eyeY + H * 0.1;
  const cheekW = hw * (1.0 + g.cheek * 0.05);
  const fx = (u, z) => { if (z === undefined) z = Math.sqrt(Math.max(0, 1 - u * u)); return cx + hw * (u * cosT + z * sinT); };
  // Rotate points in head space, not the finished drawing. Each pair of
  // landmarks lies on the same curved surface, at a different depth from
  // the crown. Widths are distances between projected endpoints.
  const surface = (u, depth = 1) => fx(u, depth * Math.sqrt(Math.max(0, 1 - u*u)));
  const ccx = fx(0, .1), ccy = T + H * .43, crx = hw, cry = H * .43;
  const cheekX = s => ccx + s * (cheekW - Math.max(0,s*sinT) * hw * .08);
  const jawX = s => fx(s * jawW / hw, .42);

  // Lower half joins the shared cranial ellipse at the temples.
  const midCheek = (s) => {
    const y = lerp(cheekY, jawY, 0.5);
    const xc = lerp(cheekX(s), jawX(s), .45);
    return [xc + s * (g.cheekFull - 0.45) * 1.4 * (1 - old * 0.6) + s * child * 0.8, y];
  };
  const sil = [
    [ccx + crx, ccy],
    [cheekX(1), cheekY - H * 0.03],
    midCheek(1),
    [jawX(1), jawY],
    [surface(chinW / hw, .89), C - H * .048],
    [fx(.09,.91), C],
    [fx(-.09,.91), C],
    [surface(-chinW / hw, .89), C - H * .048],
    [jawX(-1), jawY],
    midCheek(-1),
    [cheekX(-1), cheekY - H * .03],
    [ccx - crx, ccy],
  ];
  // eyes
  const eu = 0.38 + g.eyeGap * 0.09;
  const ew0 = hw * (0.19 + g.eyeSize * 0.05) * (1 + child * 0.18) * (1 - elder * 0.06);
  const eh0 = ew0 * (0.5 - g.eyeShape * 0.15 + child * 0.1 + (female ? 0.04 : 0));
  const eyes = [-1, 1].map(s => {
    const xi = surface(s*(eu-ew0/hw), .93), xo = surface(s*(eu+ew0/hw), .93);
    const w = Math.abs(xo-xi)*.5;
    return { s, x:(xi+xo)*.5, y:eyeY, w, h:eh0, tilt:(g.eyeTilt-.5)*.45*ew0,
      iris: surface(s*eu,.98), scale:w/ew0 };
  });
  // nose
  const nw = hw * (0.14 + g.noseW * 0.07) * (1 - child * 0.22) * (1 + elder * 0.08);
  const pTip = 0.24 + g.noseLen * 0.1 - child * 0.08 + elder * 0.02;
  const hump = (g.noseBridge - 0.5) * (1 - child);
  const noseTop = browY + H * 0.02;
  const ridge = t => fx(0, .97 + pTip * Math.pow(t, 1.25) + hump * .14 * Math.sin(Math.PI * clamp(t * 1.1, 0, 1)));
  const ala = s => fx(s*nw/hw, 1.015);
  // mouth
  const mw = hw * (0.25 + g.mouthW * 0.1) * (1 - child * 0.25);
  const mcx = fx(0, 1.035);
  const halfLip = s => s * (fx(s*mw/hw, 1.035 - .44*mw/hw) - mcx);
  const ncx = fx(0,.12);
  const neckW = hw * (female ? 0.42 + g.neckW * 0.06 : 0.55 + g.neckW * 0.14) * lerp(1, 0.78, child);
  const shY = C + lerp(21, 16, child), shW = lerp(female ? 37 : 41, 27, child) * (0.95 + g.faceW * 0.1);
  return {
    g, o, age, female, child, old, elder, yaw, sinT, cosT, cx, H, T, C, hw, browY, eyeY, tipY, mouthY, hairlineY, jawY, jawW, chinW,
    cheekY, cheekW, fx, surface, jawX, ccx, ccy, crx, cry, sil, eyes, nw, pTip, hump, noseTop, ridge, ala, mw, mcx, halfLip, ncx, neckW, shY, shW,
    baseY: C + 8.5 - child * 1.5,
  };
}

function palette(g, o, G) {
  const C = CULTURES[o.culture];
  const L = g.skin, skin0 = skinColor(L, g.skinHue);
  const skin = mix(skin0, '#c7b29a', G.elder * 0.12);
  const P = { skin };
  P.skinL = mix(skin, '#fff1df', 0.32);
  P.skinS = mix(skin, '#5c2c22', 0.34 + (1 - L) * 0.1);
  P.skinD = mix(skin, '#2a140e', 0.6);
  P.blush = mix(skin, '#c4473f', 0.55);
  P.lip = mix(skin, o.female ? '#a8403e' : '#9a4a42', o.female ? 0.42 : 0.3);
  P.lipD = mix(P.lip, '#3a1612', 0.35);
  // hair & greying
  const grey = smooth(g.greyAge - 6, g.greyAge + 22, o.age);
  let hair = g.hairColor;
  if (G.child > 0.3 && lumOf(hair) > 0.25) hair = shade(hair, G.child * 0.15);
  const greyC = mix('#a49f96', '#e2ddd3', G.elder);
  P.grey = grey;
  P.hairBase = hair;
  P.hair = mix(hair, greyC, grey * 0.82);
  P.hairL = shade(P.hair, 0.28);
  P.hairD = shade(P.hair, -0.45);
  P.brow = mix(shade(hair, -0.12), greyC, grey * 0.6);
  P.lash = mix(shade(g.hairColor, -0.6), '#1a120c', 0.5);
  P.eye = g.eyeColor;
  P.ink = '#2a1a10';
  const c0 = o.attire.colors[0], c1 = o.attire.colors[1];
  P.c0 = c0; P.c1 = c1; P.c2 = o.attire.colors[2]; P.c3 = o.attire.colors[3];
  P.cult = C.colors;
  P.bg = mix('#d6c49c', C.colors[0], 0.2);
  P.gold = '#b8903e'; P.goldL = '#e8c877'; P.goldD = '#6e4f1c';
  P.steel = '#8a9396'; P.steelL = '#d6dcdb'; P.steelD = '#3b4245';
  return P;
}

// ---------------------------------------------------------------------------------------------
// Attire & headwear decisions (deterministic from genes.wear)
function wearPick(g, salt, n) { return hash(g.wear, hashStr(salt)) % n; }
function wearChance(g, salt, p) { return (hash(g.wear, hashStr(salt)) / 4294967296) < p; }

function chooseHeadwear(g, o, G) {
  const cul = o.culture, t = o.attire.tier, f = o.female, kid = G.child > 0.5;
  if (o.attire.ruler) {
    if (cul === 'empire') return 'diadem';
    if (cul === 'desert') return 'turbanRoyal';
    if (cul === 'steppe') return 'khanHat';
    return 'crown';
  }
  if (kid) {
    if (cul === 'desert' && f && wearChance(g, 'kidscarf', 0.4)) return 'scarf';
    return 'none';
  }
  const ch = (s, p) => wearChance(g, s, p);
  if (!f && t >= 3 && t <= 4) {
    const coifP = { west: 0.7, north: 0.55, forest: 0.55, highland: 0.45, empire: 0.45, steppe: 0.25, desert: 0.25 }[cul];
    if (ch('coif', coifP)) return 'coif';
  }
  switch (cul) {
    case 'desert':
      if (f) return ch('fscarf', 0.75) ? 'scarf' : (t >= 5 && ch('fcirc', 0.5) ? 'circlet' : 'none');
      if (ch('turban', 0.45)) return 'turban';
      if (ch('keff', 0.45)) return 'keffiyeh';
      return 'none';
    case 'steppe':
      if (f) return ch('fhat', 0.45) ? (t >= 4 ? 'feltHat' : 'scarf') : 'none';
      if (ch('felt', 0.35)) return 'feltHat';
      if (ch('furcap', 0.35)) return 'furCap';
      return 'none';
    case 'north':
      if (f) return t >= 5 && ch('nc', 0.45) ? 'circlet' : ch('nscarf', 0.15) ? 'scarf' : 'none';
      if (t <= 1 && ch('nhood', 0.25)) return 'hood';
      if (t >= 1 && ch('nfur', 0.25)) return 'furCap';
      return 'none';
    case 'west':
      if (f) return t >= 1 && ch('veil', 0.5) ? (ch('wimple', 0.45) ? 'wimple' : 'veil') : (t >= 5 && ch('wc', 0.5) ? 'circlet' : 'none');
      if (t <= 1 && ch('whood', 0.35)) return 'hood';
      if (t === 6 && ch('wcap', 0.3)) return 'chaperon';
      return 'none';
    case 'empire':
      if (f) return ch('maph', 0.5) ? 'veil' : (t >= 5 ? 'circlet' : 'none');
      if (t >= 5 && ch('ecirc', 0.3)) return 'circlet';
      return 'none';
    case 'forest':
      if (f) return ch('kerch', 0.5) ? 'scarf' : (t >= 5 ? 'headband' : 'none');
      if (t >= 1 && ch('kolpak', 0.38)) return 'furCap';
      if (t === 0 && ch('fhood', 0.25)) return 'hood';
      return 'none';
    case 'highland':
      if (f) return ch('hk', 0.3) ? 'scarf' : (t >= 5 ? 'headband' : 'none');
      if (ch('bonnet', 0.28)) return 'bonnet';
      return 'none';
  }
  return 'none';
}
const COVERS_HAIR = new Set(['hood', 'coif', 'keffiyeh', 'veil', 'wimple', 'scarf', 'chaperon']);
const COVERS_TOP = new Set(['turban', 'turbanRoyal', 'feltHat', 'furCap', 'khanHat', 'bonnet', 'diadem']);

function attireKind(o, G) {
  const t = o.attire.tier, cul = o.culture;
  if (t === 0) return 'tunic';
  if (t === 1) return 'tunicTrim';
  if (t === 2) return 'gambeson';
  if (t === 3) return 'mail';
  if (t === 4) return ['steppe', 'desert', 'empire', 'forest'].includes(cul) ? 'lamellar' : 'brigandine';
  if (t === 5) return ['west', 'north', 'highland', 'forest'].includes(cul) ? 'plate' : 'lamellarRich';
  return 'robe';
}

// ---------------------------------------------------------------------------------------------
// Main painter
// A linen hood, crossed swaddling bands and rounder proportions. Reuse the
// parents' palette, the manuscript ground, death wash and frame.
function cradle(ctx, P, age) {
  const oval = (x,y,w,h,col) => {
    ctx.fillStyle=col; ctx.beginPath(); ctx.ellipse(x,y,w,h,0,0,TAU); ctx.fill();
  };
  const sleeping = age < 1;
  const linen = linGrad(ctx,20,26,80,80,[[0,'#ffefd1'],[.57,'#d9c499'],[1,'#827158']]);
  ctx.save(); ctx.translate(50,49); ctx.rotate(sleeping ? -.14 : -.035); ctx.translate(-50,-49);
  oval(50,88,37,40,radGrad(ctx,30,76,3,55,[[0,shade(P.c0,.28)],[.55,P.c0],[1,shade(P.c0,-.55)]]));
  oval(50,44,32,36,linen);
  // A gathered hood. The outer stitches and inner cast shadow follow the same opening.
  for (let i = 0; i < 24; i++) {
    const a = (i + .5) * TAU / 24, x = Math.cos(a), y = Math.sin(a);
    blob(ctx,50+29*x,45+32*y,2.4,.75,P.goldD,.22,a+.32);
  }
  ctx.save();
  for (const [r,col,w] of [[.8,P.goldD,.38],[1.7,P.c0,.68],[2.6,P.goldD,.32]]) {
    ctx.beginPath(); ctx.ellipse(50,46,27+r,29+r,0,0,TAU);
    ctx.strokeStyle=rgba(col,.76); ctx.lineWidth=w; ctx.stroke();
  }
  ctx.setLineDash([.6,1.2]);
  ctx.beginPath(); ctx.ellipse(50,46,28.7,30.7,0,0,TAU);
  ctx.strokeStyle=rgba('#fff3d5',.9); ctx.lineWidth=.28; ctx.stroke(); ctx.restore();
  oval(50,46,27,29,P.skinD);
  oval(50,47,26,27,radGrad(ctx,43,39,3,36,[[0,P.skinL],[.65,P.skin],[1,P.skinS]]));
  ctx.save(); ctx.clip();
  oval(50,47,26,27,linGrad(ctx,46,20,46,36,[[0,rgba(P.skinD,.55)],[1,rgba(P.skinD,0)]]));
  for (let j=0; j<14; j++) {
    const x=29+j*3, y=20+Math.pow((x-50)/6,2), end=y+(sleeping?3.2:6.6)+Math.sin(j*1.8);
    ctx.beginPath(); ctx.moveTo(x+4,y-4);
    ctx.bezierCurveTo(x+4,y,x+2,end,x-3,end);
    ctx.bezierCurveTo(x+1,end-1,x+1,y+1,x,y-4);
    ctx.fillStyle=rgba(P.hair,sleeping ? .55 : .9); ctx.fill();
    strokeLine(ctx,[[x+2,y-3],[x+1.3,end-3],[x-2,end-.5]],P.hairL,.55,.33);
  }
  ctx.restore();
  for (const d of [-1,1]) {
    const x=50+d*10.4;
    blob(ctx,x+d*3,55,11,7,P.blush,.46);
    blob(ctx,x-1,50,7,3,'#fff1dd',.24);
    blob(ctx,x,44,8,4,P.skinD,.23);
    strokeLine(ctx,[[x-d*4,40],[x,38.8],[x+d*4.6,39.8]],P.brow,.53,.67);
    if (sleeping) {
      const lid=[[x-d*4.5,46.6],[x,47.7],[x+d*3.4,47.2],[x+d*5,46.2]];
      strokeLine(ctx,lid.map(([u,v])=>[u,v-.9]),P.skinL,.77,1.1);
      strokeLine(ctx,lid,P.lash,.88,.73);
    } else {
      // Clip both iris and glint to the eyelids, even on tiny dynasty badges.
      const lid=[[x-4.7,47.1],[x-2.8,45.1],[x,44.35],[x+2.9,45],[x+4.7,47.1]];
      ctx.save(); ctx.beginPath(); spline(ctx,[...lid,[x+2.2,48.65],[x-.5,49],[x-3,48.35]]);
      ctx.fillStyle='#f4dfc7'; ctx.fill(); ctx.clip();
      oval(x,46.6,3,3.1,radGrad(ctx,x,48,.2,3.4,[[0,shade(P.eye,.25)],[.55,P.eye],[1,P.lash]]));
      oval(x,46.5,1.8,2.2,'#221816'); oval(x-1,45.6,.62,.62,'#fff4e2');
      ctx.restore(); strokeLine(ctx,lid,P.lash,.92,.65);
    }
    blob(ctx,50+d*2.3,53.6,1.05,.58,P.skinD,.69,d*.33);
  }
  blob(ctx,51.5,51,3.1,4.7,P.skinS,.42,-.34);
  blob(ctx,49.4,52,3.4,2.4,'#fff5e6',.55);
  blob(ctx,50,54,2.5,1.1,P.skinD,.36);
  blob(ctx,50,62,5,1.7,P.skinD,.28);
  blob(ctx,49,65,6,3,P.skinL,.6);
  ctx.beginPath(); spline(ctx,[[44.9,59.4],[48.2,58.6],[50,58.9],[51.8,58.6],[55.1,59.4],[50,61.5]]);
  ctx.fillStyle=P.lip; ctx.fill();
  strokeLine(ctx,[[44.8,59.2],[50,59.9],[55.2,59.2]],P.lipD,.9,.52);
  strokeLine(ctx,[[48.1,60.5],[50,60.8],[51,60.7]],P.skinL,.62,.36);
  // Wrap each length around the shoulder and under the opposite hip.
  ctx.save();
  ctx.beginPath(); ctx.ellipse(50,88,37,40,0,0,TAU); ctx.clip();
  for (const d of [-1,1]) {
    const ribbon=[[50+d*33,59],[50+d*16,71.5],[50,81],[50-d*12,88],[50-d*26,97],[50-d*40,104]];
    strokeLine(ctx,ribbon.map(([x,y])=>[x,y+1]),'#301913',.33,12.6);
    ctx.beginPath(); spline(ctx,ribbon,false); ctx.strokeStyle=linen; ctx.lineWidth=12; ctx.stroke();
    for (const dy of [-4,4]) {
      const trim=ribbon.map(([x,y])=>[x,y+dy]);
      strokeLine(ctx,trim,P.goldD,.76,1.6);
      strokeLine(ctx,trim,P.c0,.85,.96);
      ctx.save(); ctx.setLineDash([.7,1.1]); strokeLine(ctx,trim,'#fff2cf',.74,.38); ctx.restore();
    }
    for (let i=1;i<ribbon.length;i++) {
      const [u,v]=ribbon[i-1], [x,y]=ribbon[i];
      for (let f=1;f<8;f+=2) {
        const a=lerp(u,x,f/8), b=lerp(v,y,f/8);
        strokeLine(ctx,[[a-1.3,b],[a,b-1.2],[a+1.3,b],[a,b+1.2],[a-1.3,b]],P.goldD,.65,.36);
      }
    }
  }
  ctx.restore();
  blob(ctx,50.6,82,5,5,P.ink,.65);
  jewel(ctx,50,81,2.9,P.c0,P,false);
  ctx.restore();
}

function paintPortrait(ctx, g, o) {
  const G = portraitGeometry(g, o), P = palette(g, o, G);
  const rng = new RNG(hash(g.seed, 77));
  G.head = o.bareHead ? 'none' : chooseHeadwear(g, o, G);
  G.kind = attireKind(o, G);
  G.hairMode = COVERS_HAIR.has(G.head) ? 'covered' : COVERS_TOP.has(G.head) ? 'top' : 'free';
  G.style = hairStyleFor(g, o, G);

  ctx.save();
  if (o.frame === 'round') { ctx.beginPath(); ctx.arc(50, 50, 48.5, 0, TAU); ctx.clip(); }
  else if (o.frame === 'shield') { ctx.beginPath(); shieldPath(ctx, 1.5); ctx.clip(); }

  drawBackground(ctx, G, P, o);

  if (o.age < 3) cradle(ctx, P, o.age);
  else {
    const headRot = (c, fn) => { c.save(); c.translate(G.ncx, G.C + 4); c.rotate(g.tilt); c.translate(-G.ncx, -(G.C + 4)); fn(); c.restore(); };

    headRot(ctx, () => { drawBackHair(ctx, G, P, rng.fork('bh')); drawHeadwearBack(ctx, G, P); });
    drawNeck(ctx, G, P);
    drawAttire(ctx, G, P, rng.fork('att'));
    headRot(ctx, () => {
      drawEars(ctx, G, P);
      drawSideHair(ctx, G, P, rng.fork('sh'));
      drawFace(ctx, G, P, rng.fork('face'));
      drawBeard(ctx, G, P, rng.fork('beard'));
      drawFrontHair(ctx, G, P, rng.fork('fh'));
      drawHeadwear(ctx, G, P, rng.fork('hw'));
    });
  }
  if (o.dead) drawDeath(ctx, G, P);
  finishing(ctx, G, P, o);
  ctx.restore();
  if (o.frame !== 'none') drawFrame(ctx, o.frame, P, o);
}

// ---------------------------------------------------------------------------------------------
function drawBackground(ctx, G, P, o) {
  const base = P.bg;
  ctx.fillStyle = linGrad(ctx, 0, 0, 100, 100, [[0, shade(base, 0.22)], [0.5, base], [1, shade(base, -0.32)]]);
  ctx.fillRect(0, 0, 100, 100);
  // tinted band of culture colour toward the lower right
  blob(ctx, 88, 92, 70, 60, P.cult[1], 0.22);
  blob(ctx, 38, 34, 55, 55, '#f4e9cf', 0.6);
  // manuscript hatching, lower right
  ctx.save();
  ctx.strokeStyle = rgba(P.ink, 0.045); ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (let i = -100; i < 100; i += 2.4) { ctx.moveTo(i + 55, 100); ctx.lineTo(i + 155, 0); }
  ctx.stroke();
  ctx.restore();
  // faint gilt arch (illumination) behind the head
  ctx.strokeStyle = rgba(P.gold, 0.18); ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.arc(G.ccx, G.T + G.H * 0.42, G.H * 0.78, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  ctx.strokeStyle = rgba(P.gold, 0.1); ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(G.ccx, G.T + G.H * 0.42, G.H * 0.74, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
}

function finishing(ctx, G, P, o) {
  // vignette
  ctx.fillStyle = radGrad(ctx, 46, 44, 30, 80, [[0, rgba(P.ink, 0)], [0.55, rgba(P.ink, 0.14)], [1, rgba(P.ink, 0.62)]]);
  ctx.fillRect(0, 0, 100, 100);
  // warm varnish
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = linGrad(ctx, 0, 0, 100, 100, [[0, 'rgba(255,248,232,1)'], [1, 'rgba(222,196,160,1)']]);
  ctx.globalAlpha = 0.35; ctx.fillRect(0, 0, 100, 100);
  ctx.restore();
  // grain
  ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = o.size >= 160 ? .11 : .16;
  const t = grainTile();
  ctx.drawImage(t, 0, 0, 50, 50); ctx.drawImage(t, 50, 0, 50, 50); ctx.drawImage(t, 0, 50, 50, 50); ctx.drawImage(t, 50, 50, 50, 50);
  ctx.restore();
}

function shieldPath(ctx, inset = 0) {
  const l = 4 + inset, r = 96 - inset, t = 2 + inset, b = 99 - inset;
  ctx.moveTo(l, t); ctx.lineTo(r, t);
  ctx.lineTo(r, t + (b - t) * 0.42);
  ctx.bezierCurveTo(r, t + (b - t) * 0.75, 50 + (r - 50) * 0.55, b - (b - t) * 0.08, 50, b);
  ctx.bezierCurveTo(50 - (50 - l) * 0.55, b - (b - t) * 0.08, l, t + (b - t) * 0.75, l, t + (b - t) * 0.42);
  ctx.closePath();
}

function drawFrame(ctx, kind, P, o) {
  ctx.save();
  const gold = linGrad(ctx, 0, 0, 100, 100, [[0, P.goldL], [0.45, P.gold], [0.7, P.goldD], [1, P.gold]]);
  ctx.beginPath();
  if (kind === 'round') ctx.arc(50, 50, 47.6, 0, TAU); else shieldPath(ctx, 2.4);
  ctx.strokeStyle = gold; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = rgba('#1a120a', 0.75); ctx.lineWidth = 0.55;
  ctx.beginPath(); if (kind === 'round') ctx.arc(50, 50, 49.2, 0, TAU); else shieldPath(ctx, 0.9); ctx.stroke();
  ctx.beginPath(); if (kind === 'round') ctx.arc(50, 50, 45.9, 0, TAU); else shieldPath(ctx, 3.95); ctx.stroke();
  ctx.strokeStyle = rgba(P.goldL, 0.55); ctx.lineWidth = 0.35;
  ctx.beginPath(); if (kind === 'round') ctx.arc(50, 50, 48.2, Math.PI * 1.0, Math.PI * 1.6); else { ctx.moveTo(6, 4); ctx.lineTo(60, 4); } ctx.stroke();
  // small rivets
  ctx.fillStyle = P.goldL;
  const pts = kind === 'round' ? [0, 1, 2, 3].map(i => [50 + Math.cos(i * Math.PI / 2 - Math.PI / 4) * 47.6, 50 + Math.sin(i * Math.PI / 2 - Math.PI / 4) * 47.6]) : [[6.4, 4.4], [93.6, 4.4], [50, 96.5]];
  for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x, y, 0.9, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Neck & attire
function facePath(ctx, G) {
  spline(ctx, G.sil, false);
  ctx.ellipse(G.ccx, G.ccy, G.crx, G.cry, 0, Math.PI, TAU);
  ctx.closePath();
}

function drawNeck(ctx, G, P) {
  const { ncx, neckW: nw, C, jawY, baseY } = G;
  const top = jawY - 4;
  ctx.beginPath();
  ctx.moveTo(ncx - nw, top);
  ctx.bezierCurveTo(ncx - nw * 1.02, C - 2, ncx - nw * 1.05, C + 3, ncx - nw * 1.25, baseY + 1);
  ctx.bezierCurveTo(ncx - nw * 2.2, baseY + 5, ncx - nw * 3, baseY + 7, ncx - nw * 3.2, baseY + 24);
  ctx.lineTo(ncx + nw * 3.2, baseY + 24);
  ctx.bezierCurveTo(ncx + nw * 3, baseY + 7, ncx + nw * 2.2, baseY + 5, ncx + nw * 1.25, baseY + 1);
  ctx.bezierCurveTo(ncx + nw * 1.05, C + 3, ncx + nw * 1.02, C - 2, ncx + nw, top);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, ncx - nw * 2, 0, ncx + nw * 2, 0, [[0, P.skin], [0.55, mix(P.skin, P.skinS, 0.3)], [1, P.skinS]]);
  ctx.fill();
  ctx.save(); ctx.clip();
  // shadow cast by the jaw
  ctx.fillStyle = linGrad(ctx, 0, C - 4, 0, C + 6, [[0, rgba(P.skinD, 0.55)], [0.6, rgba(P.skinD, 0.18)], [1, rgba(P.skinD, 0)]]);
  ctx.fillRect(ncx - nw * 3, top, nw * 6, C + 6 - top);
  blob(ctx, G.fx(0,.72), C-1, nw*1.36, 5.7, P.skinD,.46);
  blob(ctx, ncx + nw * 0.7, C + 2, nw * 1.2, 5, P.skinD, 0.3);
  if (!G.female && G.child < 0.4) { // throat & cords
    blob(ctx, ncx - nw * 0.05, C + 3.6, 1.3, 2, P.skinL, 0.35);
    strokeLine(ctx, [[ncx - nw * 0.85, C - 1], [ncx - nw * 0.45, C + 5], [ncx - nw * 0.15, baseY + 2]], P.skinS, 0.22, 0.5);
  }
  if (G.old > 0.3) for (let i = 0; i < 2; i++) strokeLine(ctx, [[ncx - nw * 0.7, C + 2 + i * 2.2], [ncx, C + 2.8 + i * 2.2], [ncx + nw * 0.7, C + 2 + i * 2.2]], P.skinS, G.old * 0.25, 0.35);
  // collarbones
  strokeLine(ctx, [[ncx - nw * 2.6, baseY + 6], [ncx - nw * 1.4, baseY + 5.5], [ncx - nw * 0.4, baseY + 7]], P.skinS, 0.25, 0.5);
  strokeLine(ctx, [[ncx + nw * 0.4, baseY + 7], [ncx + nw * 1.4, baseY + 5.5], [ncx + nw * 2.6, baseY + 6]], P.skinS, 0.25, 0.5);
  ctx.restore();
}

// Torso silhouette with a neckline; returns nothing, builds the path.
function torsoPath(ctx, G, nl = {}) {
  const { ncx, neckW: nw, shY, shW, baseY, sinT } = G;
  const depth = nl.depth ?? 4, wid = nl.w ?? 1.35, kind = nl.kind || 'round', grow = nl.grow || 0, lift = nl.lift || 0;
  const Lx = ncx - shW * (1 + sinT * 0.15) - grow, Rx = ncx + shW * (1 - sinT * 0.25) + grow;
  const y0 = baseY - lift;
  const a = ncx - nw * wid, b = ncx + nw * wid;
  ctx.moveTo(Lx - 9, 103);
  ctx.bezierCurveTo(Lx - 9, shY + 12, Lx - 7, shY + 2 - grow * 0.5, Lx + 2, shY - 2.5 - grow * 0.7);
  ctx.bezierCurveTo(Lx + 11, shY - 7 - grow * 0.6, a - 7, y0 + 1, a, y0);
  if (kind === 'v') { ctx.lineTo(ncx + 0.3, y0 + depth); ctx.lineTo(b, y0); }
  else if (kind === 'square') { ctx.lineTo(a + 1, y0 + depth); ctx.lineTo(b - 1, y0 + depth); ctx.lineTo(b, y0); }
  else if (kind === 'high') { ctx.bezierCurveTo(a, y0 - depth, b, y0 - depth, b, y0); }
  else { ctx.bezierCurveTo(a + 1, y0 + depth * 0.95, ncx - nw * 0.6, y0 + depth, ncx, y0 + depth); ctx.bezierCurveTo(ncx + nw * 0.6, y0 + depth, b - 1, y0 + depth * 0.95, b, y0); }
  ctx.bezierCurveTo(b + 7, y0 + 1, Rx - 11, shY - 7 - grow * 0.6, Rx - 2, shY - 2.5 - grow * 0.7);
  ctx.bezierCurveTo(Rx + 7, shY + 2 - grow * 0.5, Rx + 9, shY + 12, Rx + 9, 103);
  ctx.closePath();
}
function necklinePts(G, nl) {
  const { ncx, neckW: nw, baseY } = G; const depth = nl.depth ?? 4, wid = nl.w ?? 1.35, kind = nl.kind || 'round', y0 = baseY - (nl.lift || 0);
  const a = ncx - nw * wid, b = ncx + nw * wid;
  if (kind === 'v') return [[a - 2, y0 - 0.6], [a, y0], [ncx + 0.3, y0 + depth], [b, y0], [b + 2, y0 - 0.6]];
  if (kind === 'square') return [[a, y0], [a + 1, y0 + depth], [b - 1, y0 + depth], [b, y0]];
  return [[a - 2, y0 - 0.7], [a, y0], [ncx - nw * 0.5, y0 + depth * 0.9], [ncx, y0 + depth], [ncx + nw * 0.5, y0 + depth * 0.9], [b, y0], [b + 2, y0 - 0.7]];
}

function clothShade(ctx, G, P, base, opts = {}) {
  const { ncx, shY, shW, baseY } = G;
  ctx.fillStyle = linGrad(ctx, ncx - shW, 0, ncx + shW, 0, [[0, rgba(shade(base, 0.35), 0.45)], [0.4, rgba(base, 0)], [0.75, rgba(shade(base, -0.5), 0.25)], [1, rgba(shade(base, -0.6), 0.6)]]);
  ctx.fillRect(0, 50, 100, 55);
  blob(ctx, ncx - shW * 0.72, shY + 1, 14, 9, shade(base, 0.5), 0.35);
  blob(ctx, ncx + 1.5, baseY + 3, 13, 7, shade(base, -0.7), 0.4);
  if (opts.folds !== false) {
    const fold = (pts, a) => { strokeLine(ctx, pts, shade(base, -0.6), a, 1.6); strokeLine(ctx, pts.map(([x, y]) => [x - 1.1, y]), shade(base, 0.4), a * 0.6, 0.8); };
    fold([[ncx - shW * 0.55, shY + 2], [ncx - shW * 0.45, shY + 9], [ncx - shW * 0.4, 103]], 0.22);
    fold([[ncx + shW * 0.5, shY + 1], [ncx + shW * 0.42, shY + 10], [ncx + shW * 0.36, 103]], 0.25);
    for (const s of [-1,1]) {
      const x=ncx+s*shW*.28;
      fold([[x,baseY],[x+s*2,baseY+5],[x-s*1.9,baseY+13],[x-s*7,103]],.12);
      fold([[x+s*5,baseY+1],[x+s*11,shY+1],[x+s*13,shY+9]],.13);
      blob(ctx,x+s*8,shY+3,9,2,shade(base,.58),.18,s*1.05);
    }
  }
}
function inkOutline(ctx, pathFn, a = 0.55, w = 0.55) { ctx.beginPath(); pathFn(ctx); ctx.strokeStyle = rgba('#24160d', a); ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke(); }

function trim(ctx, G, P, nl, col, w = 2.2, rng) {
  const pts = necklinePts(G, nl);
  strokeLine(ctx, pts, shade(col, -0.5), 0.9, w + 0.6);
  strokeLine(ctx, pts, col, 1, w);
  strokeLine(ctx, pts.map(([x, y]) => [x - 0.2, y - w * 0.22]), shade(col, 0.45), 0.6, w * 0.3);
  // embroidery: small diamonds along the band
  ctx.fillStyle = rgba(shade(col, 0.55), 0.85);
  const n = 12;
  for (let i = 1; i < n; i++) {
    const t = i / n, k = t * (pts.length - 1), j = Math.min(pts.length - 2, Math.floor(k)), f = k - j;
    const x = lerp(pts[j][0], pts[j + 1][0], f), y = lerp(pts[j][1], pts[j + 1][1], f);
    ctx.beginPath(); ctx.moveTo(x, y - w * 0.3); ctx.lineTo(x + w * 0.22, y); ctx.lineTo(x, y + w * 0.3); ctx.lineTo(x - w * 0.22, y); ctx.closePath(); ctx.fill();
  }
}

function drawAttire(ctx, G, P, rng) {
  const o = G.o, k = G.kind, t = o.attire.tier, f = G.female;
  const c0 = P.c0, c1 = P.c1;
  switch (k) {
    case 'tunic': {
      const cloth = mix(desat(c0, 0.6), ['#7a6a52', '#6a5a48', '#8a7a5e', '#5d5a4c'][wearPick(G.g, 'tun', 4)], 0.55);
      const nl = f ? { kind: 'round', depth: 4.5, w: 1.7 } : { kind: wearChance(G.g, 'vn', 0.5) ? 'v' : 'round', depth: 5, w: 1.4 };
      garment(ctx, G, P, cloth, nl);
      // lacing / drawstring
      if (!f && nl.kind === 'v') { const y = G.baseY; ctx.strokeStyle = rgba('#3a2a1a', 0.8); ctx.lineWidth = 0.35; ctx.beginPath(); for (let i = 0; i < 3; i++) { ctx.moveTo(G.ncx - 1.4 + i * 0.25, y + 1 + i * 1.3); ctx.lineTo(G.ncx + 1.4 - i * 0.25, y + 1.8 + i * 1.3); } ctx.stroke(); }
      else strokeLine(ctx, necklinePts(G, nl), shade(cloth, -0.4), 0.7, 0.9);
      if (G.head !== 'hood' && ['west', 'forest', 'highland', 'north'].includes(o.culture) && wearChance(G.g, 'cowl', 0.4)) cowl(ctx, G, P, shade(cloth, wearChance(G.g, 'cowlc', 0.5) ? -0.2 : 0.12));
      if (o.culture === 'highland' && !f) plaid(ctx, G, P, c0, c1);
      break;
    }
    case 'tunicTrim': {
      const cloth = mix(c0, '#6e604c', 0.25);
      const nl = f ? { kind: wearChance(G.g, 'sq', 0.5) ? 'square' : 'round', depth: 5, w: 1.8 } : { kind: 'round', depth: 3.6, w: 1.4 };
      garment(ctx, G, P, cloth, nl);
      trim(ctx, G, P, nl, c1, 1.8, rng);
      // A narrow woven placket and paired loop fastenings, stitched into the tunic.
      const x = G.ncx, y = G.baseY + nl.depth;
      ctx.save(); ctx.beginPath(); torsoPath(ctx, G, nl); ctx.clip();
      ctx.fillStyle = linGrad(ctx, x - 2.3, 0, x + 2.3, 0, [
        [0, shade(cloth, -.38)], [.14, shade(cloth, .18)], [.63, cloth], [1, shade(cloth, -.4)],
      ]);
      ctx.fillRect(x - 2.3, y + .85, 4.6, 30);
      ctx.setLineDash([.45, .55]);
      for (const s of [-1,1]) strokeLine(ctx, [[x + 1.6 * s, y + 1], [x + 1.6 * s, 103]], P.goldL, .72, .22);
      ctx.setLineDash([]);
      for (let i = 0; i < 3; i++) {
        const cy = y + 3.6 + i * 5.6;
        for (const s of [-1,1]) {
          const end = x + s * 4.5;
          strokeLine(ctx, [[x, cy - .4], [end, cy], [x, cy + .4]], shade(c1, -.5), .9, .7);
          strokeLine(ctx, [[x, cy - .4], [end, cy], [x, cy + .4]], c1, .95, .35);
        }
        jewel(ctx, x, cy, .94, c1, P, false, rng);
      }
      ctx.restore();
      if (o.culture === 'highland') plaid(ctx, G, P, c0, c1);
      else if (wearChance(G.g, 'cloak', 0.55)) cloak(ctx, G, P, shade(mix(c1, '#4a3a2a', 0.45), -0.1), o.culture === 'north' || o.culture === 'forest');
      break;
    }
    case 'gambeson': gambeson(ctx, G, P, mix(c0, '#b8a47c', wearChance(G.g, 'gc', 0.5) ? 0.75 : 0.3)); break;
    case 'mail': {
      mailShirt(ctx, G, P);
      if (['west', 'highland', 'north'].includes(o.culture) && wearChance(G.g, 'sur', 0.6)) surcoat(ctx, G, P, c0, c1);
      break;
    }
    case 'brigandine': brigandine(ctx, G, P, c0, c1); break;
    case 'lamellar': lamellar(ctx, G, P, false); break;
    case 'lamellarRich': lamellar(ctx, G, P, true); break;
    case 'plate': plate(ctx, G, P, c0, c1); break;
    case 'robe': robe(ctx, G, P, c0, c1, rng); break;
  }
  void t;
}

function garment(ctx, G, P, cloth, nl) {
  ctx.save();
  ctx.beginPath(); torsoPath(ctx, G, nl);
  ctx.fillStyle = cloth; ctx.fill();
  ctx.clip();
  clothShade(ctx, G, P, cloth);
  // weave texture
  ctx.strokeStyle = rgba(shade(cloth, -0.5), 0.07); ctx.lineWidth = 0.25; ctx.beginPath();
  for (let y = G.baseY; y < 103; y += 0.9) { ctx.moveTo(0, y); ctx.lineTo(100, y + 0.4); }
  ctx.stroke();
  ctx.restore();
  inkOutline(ctx, c => torsoPath(c, G, nl), 0.5, 0.5);
}

function cowl(ctx, G, P, col) {
  const { ncx, neckW: nw, baseY } = G;
  const path = (c) => {
    c.moveTo(ncx - nw * 3.4, baseY + 3);
    c.bezierCurveTo(ncx - nw * 3, baseY - 3, ncx - nw * 1.4, baseY - 2.5, ncx, baseY + 0.5);
    c.bezierCurveTo(ncx + nw * 1.4, baseY - 2.5, ncx + nw * 3, baseY - 3, ncx + nw * 3.4, baseY + 3);
    c.bezierCurveTo(ncx + nw * 3.3, baseY + 10, ncx + nw * 1.5, baseY + 11, ncx, baseY + 9);
    c.bezierCurveTo(ncx - nw * 1.5, baseY + 11, ncx - nw * 3.3, baseY + 10, ncx - nw * 3.4, baseY + 3);
    c.closePath();
  };
  ctx.save(); ctx.beginPath(); path(ctx); ctx.fillStyle = col; ctx.fill(); ctx.clip();
  blob(ctx, ncx - nw * 2, baseY + 1, 6, 4, shade(col, 0.4), 0.4);
  blob(ctx, ncx + nw * 1.2, baseY + 6, 7, 4, shade(col, -0.6), 0.45);
  strokeLine(ctx, [[ncx - nw * 2.6, baseY + 3], [ncx - nw * 1, baseY + 5.5], [ncx + nw * 1, baseY + 5.5], [ncx + nw * 2.6, baseY + 3]], shade(col, -0.55), 0.4, 0.8);
  ctx.restore();
  inkOutline(ctx, path, 0.45, 0.45);
}

function cloak(ctx, G, P, col, fur) {
  const { ncx, neckW: nw, shY, shW, baseY, sinT } = G;
  const Lx = ncx - shW * (1 + sinT * 0.15), Rx = ncx + shW * (1 - sinT * 0.25);
  const side = (s, X) => (c) => {
    c.moveTo(ncx + s * nw * 1.5, baseY + 0.5);
    c.bezierCurveTo(ncx + s * nw * 2.6, baseY - 1, X - s * 9, shY - 8.5, X - s * 1, shY - 3.6);
    c.bezierCurveTo(X + s * 8, shY + 1, X + s * 10.5, shY + 12, X + s * 10.5, 103);
    c.lineTo(X - s * 6, 103);
    c.bezierCurveTo(X - s * 6, shY + 14, ncx + s * nw * 4, baseY + 8, ncx + s * nw * 2.2, baseY + 4.5);
    c.closePath();
  };
  for (const [s, X] of [[-1, Lx], [1, Rx]]) {
    const p = side(s, X);
    ctx.save(); ctx.beginPath(); p(ctx); ctx.fillStyle = col; ctx.fill(); ctx.clip();
    ctx.fillStyle = linGrad(ctx, X - 10, 0, X + 10, 0, s < 0 ? [[0, rgba(shade(col, 0.35), 0.5)], [1, rgba(col, 0)]] : [[0, rgba(col, 0)], [1, rgba(shade(col, -0.6), 0.6)]]);
    ctx.fillRect(0, 50, 100, 55);
    strokeLine(ctx, [[X - s * 2, shY + 2], [X + s * 1, shY + 12], [X + s * 2, 103]], shade(col, -0.55), 0.3, 1.2);
    ctx.restore();
    inkOutline(ctx, p, 0.5, 0.5);
    if (fur) furBand(ctx, [[ncx + s * nw * 1.5, baseY + 0.5], [ncx + s * nw * 3.2, baseY - 1.5], [X - s * 2, shY - 3.5], [X + s * 3, shY - 1]], 3.2, '#6b5038', new RNG(hash(G.g.seed, s + 5)));
  }
  // brooch
  const bx = ncx - nw * 2.1, by = baseY + 3.2;
  ctx.fillStyle = radGrad(ctx, bx - 0.6, by - 0.6, 0, 2.4, [[0, P.goldL], [0.6, P.gold], [1, P.goldD]]);
  ctx.beginPath(); ctx.arc(bx, by, 2.1, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(P.goldD, 0.9); ctx.lineWidth = 0.35; ctx.stroke();
  ctx.fillStyle = P.c1 && lumOf(P.c1) < 0.5 ? P.c1 : '#7a1f1f'; ctx.beginPath(); ctx.arc(bx, by, 0.8, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba('#ffffff', 0.7); ctx.beginPath(); ctx.arc(bx - 0.3, by - 0.3, 0.25, 0, TAU); ctx.fill();
}

function furBand(ctx, pts, w, col, rng) {
  // soft fur band along a polyline: shaded body, then layered tufts pointing outward from the band's spine
  strokeLine(ctx, pts.map(([x, y]) => [x + 0.3, y + 0.5]), shade(col, -0.55), 0.55, w * 2.0);
  strokeLine(ctx, pts, shade(col, -0.15), 1, w * 1.7);
  strokeLine(ctx, pts.map(([x, y]) => [x - 0.2, y - w * 0.25]), shade(col, 0.15), 0.8, w * 1.0);
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
  const layers = [[shade(col, -0.5), 0.5, 1.15, 0.45], [shade(col, -0.1), 0.6, 0.95, 0.4], [shade(col, 0.3), 0.55, 0.7, 0.32], [shade(col, 0.55), 0.45, 0.45, 0.25]];
  for (let li = 0; li < layers.length; li++) {
    const [c, a, reach, lw] = layers[li];
    ctx.strokeStyle = rgba(c, a); ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath();
    for (const [p0, p1] of segs) {
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1, n = Math.ceil(L * 3.2);
      const tx = (p1[0] - p0[0]) / L, ty = (p1[1] - p0[1]) / L, nx = -ty, ny = tx;
      for (let i = 0; i < n; i++) {
        const t = rng.next(), x = lerp(p0[0], p1[0], t), y = lerp(p0[1], p1[1], t);
        const side = rng.chance(0.5) ? 1 : -1;
        const along = rng.float(-0.5, 0.5);
        const len = w * reach * rng.float(0.5, 1.0);
        const off = rng.float(0, w * 0.55) * side * (li < 2 ? 1 : 0.6);
        const sx = x + nx * off - (li > 1 ? 0.2 : 0), sy = y + ny * off - (li > 1 ? 0.35 : 0);
        const dx = nx * side + tx * along, dy = ny * side + ty * along + 0.25;
        ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + dx * len * 0.5 + tx * 0.3, sy + dy * len * 0.5, sx + dx * len, sy + dy * len);
      }
    }
    ctx.stroke();
  }
}

function plaid(ctx, G, P, c0, c1) {
  // highland shoulder wrap: diagonal sash across the near shoulder with a woven check
  const { ncx, neckW: nw, shY, shW, baseY, sinT } = G;
  const Lx = ncx - shW * (1 + sinT * 0.15);
  const base = mix(c0, '#3a3a2a', 0.15);
  const path = (c) => {
    c.moveTo(Lx - 9, shY + 6); c.bezierCurveTo(Lx - 4, shY - 6, ncx - nw * 2.5, baseY - 2, ncx - nw * 1.2, baseY + 0.8);
    c.lineTo(ncx + nw * 0.8, baseY + 3); c.bezierCurveTo(ncx + 6, baseY + 14, ncx + 14, 98, ncx + 20, 103);
    c.lineTo(ncx + 4, 103); c.bezierCurveTo(ncx - 4, 92, Lx + 2, shY + 12, Lx - 9, shY + 22); c.closePath();
  };
  ctx.save(); ctx.beginPath(); path(ctx); ctx.fillStyle = base; ctx.fill(); ctx.clip();
  ctx.save(); ctx.translate(ncx - 8, shY); ctx.rotate(0.75);
  for (let i = -30; i < 30; i += 3.6) {
    ctx.fillStyle = rgba(c1, 0.35); ctx.fillRect(i, -40, 1.1, 80);
    ctx.fillStyle = rgba(shade(c0, -0.6), 0.35); ctx.fillRect(i + 1.8, -40, 0.5, 80);
    ctx.fillStyle = rgba(c1, 0.28); ctx.fillRect(-40, i, 80, 1.1);
    ctx.fillStyle = rgba(shade(c0, -0.6), 0.3); ctx.fillRect(-40, i + 1.8, 80, 0.5);
  }
  ctx.restore();
  clothShade(ctx, G, P, base, { folds: false });
  strokeLine(ctx, [[Lx - 4, shY + 4], [ncx - 6, shY + 6], [ncx + 4, 100]], '#000', 0.18, 1.5);
  ctx.restore();
  inkOutline(ctx, path, 0.5, 0.5);
  // round brooch on the shoulder
  const bx = Lx + 9, by = shY - 2;
  ctx.fillStyle = radGrad(ctx, bx - 0.6, by - 0.6, 0, 2.8, [[0, '#e9e6dc'], [0.6, '#a8a9a2'], [1, '#55585a']]);
  ctx.beginPath(); ctx.arc(bx, by, 2.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba('#2a2a2a', 0.7); ctx.lineWidth = 0.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(bx, by, 1.3, 0, TAU); ctx.stroke();
}

function gambeson(ctx, G, P, col) {
  const nl = { kind: 'high', depth: 4.5, w: 1.25, lift: 1 };
  garment(ctx, G, P, col, { kind: 'round', depth: 1.5, w: 1.3 });
  const { ncx, baseY } = G;
  ctx.save(); ctx.beginPath(); torsoPath(ctx, G, { kind: 'round', depth: 1.5, w: 1.3 }); ctx.clip();
  // quilting channels
  for (let x = ncx - 60; x < ncx + 60; x += 3.2) {
    const bend = (x - ncx) * 0.12;
    strokeLine(ctx, [[x, baseY - 2], [x + bend * 0.5, baseY + 12], [x + bend, 104]], shade(col, -0.55), 0.45, 0.4);
    strokeLine(ctx, [[x + 1.5, baseY - 2], [x + 1.5 + bend * 0.5, baseY + 12], [x + 1.5 + bend, 104]], shade(col, 0.4), 0.25, 1.1);
  }
  for (let y = baseY + 6; y < 104; y += 9) strokeLine(ctx, [[0, y], [50, y + 1], [100, y]], shade(col, -0.5), 0.18, 0.35);
  ctx.restore();
  // standing collar
  const { neckW: nw } = G;
  const coll = (c) => {
    c.moveTo(ncx - nw * 1.35, baseY + 1.5); c.bezierCurveTo(ncx - nw * 1.3, baseY - 3.5, ncx - nw * 1.1, G.C - 1, ncx - nw * 1.05, G.C);
    c.bezierCurveTo(ncx - nw * 0.4, G.C + 2.5, ncx + nw * 0.4, G.C + 2.5, ncx + nw * 1.05, G.C);
    c.bezierCurveTo(ncx + nw * 1.1, G.C - 1, ncx + nw * 1.3, baseY - 3.5, ncx + nw * 1.35, baseY + 1.5);
    c.bezierCurveTo(ncx + nw * 0.6, baseY + 4.5, ncx - nw * 0.6, baseY + 4.5, ncx - nw * 1.35, baseY + 1.5); c.closePath();
  };
  ctx.save(); ctx.beginPath(); coll(ctx); ctx.fillStyle = shade(col, -0.05); ctx.fill(); ctx.clip();
  ctx.fillStyle = linGrad(ctx, ncx - nw * 1.4, 0, ncx + nw * 1.4, 0, [[0, rgba(shade(col, 0.4), 0.6)], [0.5, rgba(col, 0)], [1, rgba(shade(col, -0.6), 0.6)]]); ctx.fillRect(0, 40, 100, 40);
  for (let i = -3; i <= 3; i++) strokeLine(ctx, [[ncx + i * nw * 0.38, G.C], [ncx + i * nw * 0.42, baseY + 4]], shade(col, -0.55), 0.5, 0.35);
  ctx.restore();
  inkOutline(ctx, coll, 0.55, 0.5);
  void nl;
}

function mailTexture(ctx, x0, y0, x1, y1, base, s = 1.25) {
  ctx.lineWidth = s * 0.3; ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(shade(base, -0.65), 0.75); ctx.beginPath();
  let row = 0;
  for (let y = y0; y < y1; y += s * 0.82, row++) {
    for (let x = x0 + (row % 2) * s * 0.5; x < x1; x += s) { ctx.moveTo(x - s * 0.42, y); ctx.arc(x, y, s * 0.42, Math.PI, 0, true); }
  }
  ctx.stroke();
  ctx.strokeStyle = rgba(shade(base, 0.55), 0.55); ctx.lineWidth = s * 0.18; ctx.beginPath(); row = 0;
  for (let y = y0; y < y1; y += s * 0.82, row++) {
    for (let x = x0 + (row % 2) * s * 0.5; x < x1; x += s) { ctx.moveTo(x - s * 0.3, y - s * 0.12); ctx.arc(x, y - s * 0.12, s * 0.3, Math.PI * 1.1, Math.PI * 1.6); }
  }
  ctx.stroke();
}

function mailShirt(ctx, G, P) {
  const nl = { kind: 'round', depth: 2, w: 1.35 };
  const base = '#6f777a';
  ctx.save(); ctx.beginPath(); torsoPath(ctx, G, nl); ctx.fillStyle = base; ctx.fill(); ctx.clip();
  mailTexture(ctx, 0, G.baseY - 3, 100, 104, base, 1.3);
  clothShade(ctx, G, P, base, { folds: false });
  blob(ctx, G.ncx - G.shW * 0.7, G.shY, 10, 6, '#e8eef0', 0.3);
  ctx.restore();
  inkOutline(ctx, c => torsoPath(c, G, nl), 0.6, 0.5);
  // leather neck edge
  strokeLine(ctx, necklinePts(G, nl), '#4a3322', 0.95, 1.3);
}

function surcoat(ctx, G, P, c0, c1) {
  const { ncx, neckW: nw, shY, shW, baseY } = G;
  const path = (c) => {
    c.moveTo(ncx - shW * 0.62, 103); c.bezierCurveTo(ncx - shW * 0.6, shY + 10, ncx - shW * 0.52, shY + 1, ncx - shW * 0.46, shY - 1);
    c.bezierCurveTo(ncx - shW * 0.3, shY - 3.5, ncx - nw * 1.5, baseY + 2, ncx - nw * 1.3, baseY + 3);
    c.bezierCurveTo(ncx - nw * 0.7, baseY + 8.5, ncx + nw * 0.7, baseY + 8.5, ncx + nw * 1.3, baseY + 3);
    c.bezierCurveTo(ncx + nw * 1.5, baseY + 2, ncx + shW * 0.3, shY - 3.5, ncx + shW * 0.46, shY - 1);
    c.bezierCurveTo(ncx + shW * 0.52, shY + 1, ncx + shW * 0.58, shY + 10, ncx + shW * 0.6, 103); c.closePath();
  };
  ctx.save(); ctx.beginPath(); path(ctx); ctx.fillStyle = c0; ctx.fill(); ctx.clip();
  // simple charge stripe of the secondary colour (heraldic pale)
  ctx.fillStyle = rgba(c1, 0.9); ctx.fillRect(ncx - 2.4, baseY + 4, 4.8, 40);
  clothShade(ctx, G, P, c0);
  ctx.restore();
  inkOutline(ctx, path, 0.55, 0.5);
}

function brigandine(ctx, G, P, c0, c1) {
  const cloth = mix(c0, '#3a2a22', 0.25);
  mailShirt(ctx, G, P);
  const { ncx, neckW: nw, shY, shW, baseY } = G;
  const path = (c) => {
    c.moveTo(ncx - shW * 0.78, 103); c.bezierCurveTo(ncx - shW * 0.76, shY + 8, ncx - shW * 0.66, shY, ncx - shW * 0.55, shY - 2);
    c.bezierCurveTo(ncx - shW * 0.35, shY - 4.5, ncx - nw * 1.6, baseY + 1, ncx - nw * 1.35, baseY + 2.5);
    c.bezierCurveTo(ncx - nw * 0.7, baseY + 6, ncx + nw * 0.7, baseY + 6, ncx + nw * 1.35, baseY + 2.5);
    c.bezierCurveTo(ncx + nw * 1.6, baseY + 1, ncx + shW * 0.35, shY - 4.5, ncx + shW * 0.55, shY - 2);
    c.bezierCurveTo(ncx + shW * 0.66, shY, ncx + shW * 0.74, shY + 8, ncx + shW * 0.76, 103); c.closePath();
  };
  ctx.save(); ctx.beginPath(); path(ctx); ctx.fillStyle = cloth; ctx.fill(); ctx.clip();
  clothShade(ctx, G, P, cloth, { folds: false });
  // rivet rows
  for (let y = baseY + 6; y < 103; y += 3.4) {
    for (let x = ncx - shW; x < ncx + shW; x += 2.6) {
      const xx = x + ((y / 3.4) % 2) * 1.3;
      ctx.fillStyle = rgba('#2a1a0a', 0.5); ctx.beginPath(); ctx.arc(xx + 0.15, y + 0.15, 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(P.goldL, 0.95); ctx.beginPath(); ctx.arc(xx, y, 0.42, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  inkOutline(ctx, path, 0.6, 0.5);
  // leather pauldron straps
  strokeLine(ctx, [[ncx - shW * 0.55, shY - 1.6], [ncx - nw * 1.6, baseY + 1.5]], c1, 0.9, 1.2);
}

function lamellar(ctx, G, P, rich) {
  const cul = G.o.culture;
  const lacq = cul === 'steppe' ? '#6a2a1c' : cul === 'empire' ? '#8a8f8c' : cul === 'forest' ? '#7c8486' : '#9a9a8e';
  const plateC = rich ? (cul === 'steppe' ? '#7a3424' : '#a3a49a') : lacq;
  const lace = rich ? P.gold : P.c1;
  const nl = { kind: 'round', depth: 2.4, w: 1.35 };
  ctx.save(); ctx.beginPath(); torsoPath(ctx, G, nl); ctx.fillStyle = shade(plateC, -0.4); ctx.fill(); ctx.clip();
  const { ncx, baseY, shW } = G;
  const rowH = 4.4, pw = 2.7;
  for (let y = baseY - 2, r = 0; y < 104; y += rowH, r++) {
    for (let x = ncx - shW - 12 + (r % 2) * pw * 0.5; x < ncx + shW + 12; x += pw) {
      const lit = clamp(1 - (x - (ncx - shW)) / (shW * 2), 0, 1);
      ctx.fillStyle = mix(shade(plateC, -0.35), shade(plateC, 0.25), lit);
      ctx.beginPath(); ctx.moveTo(x, y + rowH + 0.6); ctx.lineTo(x, y + 0.7); ctx.quadraticCurveTo(x + pw * 0.5, y - 0.3, x + pw, y + 0.7); ctx.lineTo(x + pw, y + rowH + 0.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.18 + lit * 0.2); ctx.fillRect(x + 0.15, y + 0.7, 0.3, rowH - 0.6);
    }
    strokeLine(ctx, [[0, y + rowH * 0.62], [100, y + rowH * 0.62]], lace, 0.75, 0.5);
    if (rich) strokeLine(ctx, [[0, y + 0.15], [100, y + 0.15]], P.goldL, 0.35, 0.3);
  }
  clothShade(ctx, G, P, plateC, { folds: false });
  ctx.restore();
  inkOutline(ctx, c => torsoPath(c, G, nl), 0.6, 0.5);
  // collar band
  const pts = necklinePts(G, nl);
  strokeLine(ctx, pts, rich ? P.goldD : '#3a2418', 1, 2.6);
  strokeLine(ctx, pts, rich ? P.gold : '#5a3a26', 1, 1.8);
  if (rich) {
    // gilded shoulder guards
    const { shY, sinT } = G;
    for (const s of [-1, 1]) {
      const X = ncx + s * shW * (s < 0 ? 1 + sinT * 0.15 : 1 - sinT * 0.25);
      const p = (c) => { c.moveTo(X - s * 9, shY - 4.5); c.bezierCurveTo(X - s * 2, shY - 7, X + s * 6, shY - 2, X + s * 8, shY + 8); c.lineTo(X - s * 1, shY + 10); c.bezierCurveTo(X - s * 3, shY + 4, X - s * 7, shY - 1, X - s * 9, shY - 4.5); c.closePath(); };
      ctx.save(); ctx.beginPath(); p(ctx); ctx.fillStyle = shade(plateC, -0.1); ctx.fill(); ctx.clip();
      for (let i = 0; i < 4; i++) strokeLine(ctx, [[X - s * 9, shY - 3 + i * 3.2], [X + s * 8, shY + 1 + i * 3.4]], P.goldL, 0.7, 0.45);
      blob(ctx, X - s * 2, shY - 2, 5, 3, '#fff6dc', s < 0 ? 0.4 : 0.15);
      ctx.restore();
      inkOutline(ctx, p, 0.6, 0.5);
      ctx.beginPath(); p(ctx); ctx.strokeStyle = rgba(P.gold, 0.9); ctx.lineWidth = 0.6; ctx.stroke();
    }
    if (cul === 'steppe') furBand(ctx, necklinePts(G, nl), 2.2, '#5a4430', new RNG(hash(G.g.seed, 91)));
  }
}

function plate(ctx, G, P, c0, c1) {
  mailShirt(ctx, G, P);
  const { ncx, neckW: nw, shY, shW, baseY, sinT, C } = G;
  const steel = P.steel;
  // breastplate under a surcoat
  surcoat(ctx, G, P, c0, c1);
  // pauldrons
  for (const s of [-1, 1]) {
    const X = ncx + s * shW * (s < 0 ? 1 + sinT * 0.15 : 1 - sinT * 0.25);
    for (let lame = 2; lame >= 0; lame--) {
      const dy = lame * 3.2, k = 1 - lame * 0.08;
      const p = (c) => { c.moveTo(X - s * 10 * k, shY - 3 + dy); c.bezierCurveTo(X - s * 3, shY - 9 + dy, X + s * 8, shY - 5 + dy, X + s * 10, shY + 6 + dy); c.bezierCurveTo(X + s * 4, shY + 4.5 + dy, X - s * 4, shY + 2 + dy, X - s * 10 * k, shY - 3 + dy); c.closePath(); };
      ctx.save(); ctx.beginPath(); p(ctx);
      ctx.fillStyle = linGrad(ctx, X - 10, shY - 8 + dy, X + 10, shY + 6 + dy, [[0, P.steelL], [0.35, steel], [0.7, P.steelD], [1, '#1d2224']]);
      ctx.fill(); ctx.clip();
      strokeLine(ctx, [[X - s * 6, shY - 3.5 + dy], [X, shY - 5.5 + dy], [X + s * 6, shY - 2.5 + dy]], '#ffffff', 0.55, 0.6);
      ctx.restore();
      inkOutline(ctx, p, 0.7, 0.45);
      ctx.fillStyle = P.goldL; ctx.beginPath(); ctx.arc(X - s * 6.5 * k, shY - 3.2 + dy, 0.45, 0, TAU); ctx.fill();
    }
  }
  // gorget: stacked lames around the neck
  for (let i = 2; i >= 0; i--) {
    const y = baseY - 1 - i * 2.3, w = nw * (2.1 - i * 0.28);
    const p = (c) => { c.moveTo(ncx - w, y); c.bezierCurveTo(ncx - w * 0.9, y - 3.5 + i * 0.2, ncx + w * 0.9, y - 3.5 + i * 0.2, ncx + w, y); c.bezierCurveTo(ncx + w * 0.95, y + 3.4, ncx - w * 0.95, y + 3.4, ncx - w, y); c.closePath(); };
    ctx.save(); ctx.beginPath(); p(ctx);
    ctx.fillStyle = linGrad(ctx, ncx - w, y - 2, ncx + w, y + 2, [[0, P.steelL], [0.3, steel], [0.75, P.steelD], [1, '#20262a']]);
    ctx.fill(); ctx.clip();
    strokeLine(ctx, [[ncx - w * 0.8, y - 0.9], [ncx - w * 0.2, y - 1.6], [ncx + w * 0.3, y - 1.3]], '#ffffff', 0.5, 0.5);
    ctx.restore();
    inkOutline(ctx, p, 0.7, 0.45);
    if (i === 0) for (const s of [-1, 1]) { ctx.fillStyle = P.goldL; ctx.beginPath(); ctx.arc(ncx + s * w * 0.78, y + 0.7, 0.45, 0, TAU); ctx.fill(); }
  }
  void C;
}

function robe(ctx, G, P, c0, c1, rng) {
  const o = G.o, cul = o.culture, f = G.female;
  const rich = shade(c0, -0.08);
  const nl = cul === 'steppe' ? { kind: 'v', depth: 9, w: 1.3 } : f ? { kind: cul === 'west' || cul === 'empire' ? 'square' : 'round', depth: 6.5, w: 2.1 } : { kind: 'round', depth: 3.2, w: 1.35 };
  ctx.save(); ctx.beginPath(); torsoPath(ctx, G, nl); ctx.fillStyle = rich; ctx.fill(); ctx.clip();
  // brocade lattice
  const motif = shade(mix(c0, P.gold, 0.55), 0.1);
  ctx.fillStyle = rgba(motif, 0.5);
  for (let y = G.baseY - 2, r = 0; y < 104; y += 4.2, r++) for (let x = -2 + (r % 2) * 2.4; x < 102; x += 4.8) {
    ctx.beginPath(); ctx.moveTo(x, y - 1); ctx.quadraticCurveTo(x + 0.9, y, x, y + 1); ctx.quadraticCurveTo(x - 0.9, y, x, y - 1); ctx.fill();
    ctx.fillRect(x - 0.12, y - 1.6, 0.24, 0.4);
  }
  clothShade(ctx, G, P, rich);
  if (cul === 'steppe') { // kaftan crossover edge
    strokeLine(ctx, [[G.ncx + 0.3, G.baseY + 9], [G.ncx + 6, G.baseY + 18], [G.ncx + 12, 103]], P.gold, 0.9, 1.8);
  }
  ctx.restore();
  inkOutline(ctx, c => torsoPath(c, G, nl), 0.55, 0.5);
  trim(ctx, G, P, nl, cul === 'empire' || cul === 'desert' ? P.gold : c1, 2.1, rng);
  const furry = ['north', 'forest', 'steppe', 'west', 'highland'].includes(cul) && (cul !== 'west' || wearChance(G.g, 'wfur', 0.6));
  const { ncx, neckW: nw, shY, shW, baseY, sinT } = G;
  if (furry && !(f && cul === 'west')) {
    const furC = o.attire.ruler && cul === 'west' ? '#ece6da' : ['#6b5038', '#8a7258', '#4a3a2c', '#a09a8e'][wearPick(G.g, 'fur', 4)];
    const Lx = ncx - shW * (1 + sinT * 0.15), Rx = ncx + shW * (1 - sinT * 0.25);
    const fr = new RNG(hash(G.g.seed, 33));
    furBand(ctx, [[Lx - 6, shY + 5], [Lx + 1, shY - 3], [ncx - nw * 2.6, baseY], [ncx - nw * 1.4, baseY + 2.2]], 4.2, furC, fr);
    furBand(ctx, [[ncx + nw * 1.4, baseY + 2.2], [ncx + nw * 2.6, baseY], [Rx - 1, shY - 3], [Rx + 6, shY + 5]], 4.2, furC, fr);
    if (o.attire.ruler && cul === 'west') { // ermine tails
      ctx.fillStyle = '#161210';
      for (let i = 0; i < 9; i++) { const x = lerp(Lx - 3, Rx + 3, i / 8), y = shY - 2 + Math.abs(i - 4) * -0.6 + 1.5; if (Math.abs(x - ncx) < nw * 1.6) continue; ctx.beginPath(); ctx.moveTo(x, y - 0.8); ctx.lineTo(x + 0.5, y + 0.8); ctx.lineTo(x - 0.5, y + 0.8); ctx.closePath(); ctx.fill(); }
    }
  }
  if (cul === 'empire') { // jewelled collar (loros-like band)
    const pts = [[ncx - shW * 0.85, shY + 1], [ncx - nw * 2.2, baseY + 2], [ncx, baseY + 4.6], [ncx + nw * 2.2, baseY + 2], [ncx + shW * 0.8, shY + 1]];
    strokeLine(ctx, pts, P.goldD, 1, 4.6); strokeLine(ctx, pts, P.gold, 1, 3.8);
    strokeLine(ctx, pts.map(([x, y]) => [x, y - 1.2]), P.goldL, 0.6, 0.4);
    const gems = ['#7a1f1f', '#2e4a6b', '#3f6f63', '#efe6d2'];
    for (let i = 0; i < 11; i++) {
      const t = i / 10, k = t * (pts.length - 1), j = Math.min(pts.length - 2, Math.floor(k)), u = k - j;
      const x = lerp(pts[j][0], pts[j + 1][0], u), y = lerp(pts[j][1], pts[j + 1][1], u);
      ctx.fillStyle = gems[i % 4]; ctx.beginPath(); ctx.arc(x, y, i % 2 ? 0.75 : 1.05, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#fff', 0.6); ctx.beginPath(); ctx.arc(x - 0.25, y - 0.3, 0.25, 0, TAU); ctx.fill();
    }
  } else if (!f && ['west', 'north', 'forest', 'highland'].includes(cul)) { // chain of office
    const pts = [[ncx - nw * 3.4, baseY + 1], [ncx - nw * 1.8, baseY + 9], [ncx, baseY + 13], [ncx + nw * 1.8, baseY + 9], [ncx + nw * 3.4, baseY + 1]];
    ctx.save(); ctx.setLineDash ? ctx.setLineDash([0.9, 0.6]) : 0;
    strokeLine(ctx, pts, P.goldD, 1, 1.3); strokeLine(ctx, pts, P.goldL, 1, 0.8);
    ctx.setLineDash ? ctx.setLineDash([]) : 0; ctx.restore();
    const mx = ncx, my = baseY + 15;
    ctx.fillStyle = radGrad(ctx, mx - 0.8, my - 0.8, 0, 3, [[0, P.goldL], [0.6, P.gold], [1, P.goldD]]);
    ctx.beginPath(); ctx.arc(mx, my, 2.5, 0, TAU); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(mx, my, 1.1, 0, TAU); ctx.fill();
  } else if (f) { // necklace
    const pts = [[ncx - nw * 1.6, baseY + 0.5], [ncx - nw * 0.8, baseY + 4], [ncx, baseY + 5], [ncx + nw * 0.8, baseY + 4], [ncx + nw * 1.6, baseY + 0.5]];
    strokeLine(ctx, pts, P.goldD, 0.9, 0.7);
    ctx.fillStyle = cul === 'desert' ? '#2f6e5a' : '#7a1f1f'; ctx.beginPath(); ctx.arc(ncx, baseY + 6.2, 1.1, 0, TAU); ctx.fill();
    ctx.strokeStyle = P.gold; ctx.lineWidth = 0.4; ctx.stroke();
  }
}

// ---------------------------------------------------------------------------------------------
// Ears
function drawEars(ctx, G, P) {
  const { g, eyeY, tipY, browY, H, sinT, ccx, crx, old } = G;
  if (G.hairMode === 'covered' && G.head !== 'scarf') return;
  const eh = H * 0.24 * (0.88 + g.earSize * 0.25) * (1 + old * 0.1);
  for (const s of [-1, 1]) {
    const far = s * sinT;
    const out = (2.6 + g.earOut * 2.2) * (.88 - .85 * far);
    const x0 = ccx + s * crx * (.93 - .18 * far);
    const y0 = browY + H * 0.03, y1 = y0 + eh;
    const p = (c) => {
      c.moveTo(x0 - s * 0.5, y0 + 1);
      c.bezierCurveTo(x0 + s * out * 0.6, y0 - 1.2, x0 + s * out * 1.1, y0 + eh * 0.2, x0 + s * out * 0.95, y0 + eh * 0.45);
      c.bezierCurveTo(x0 + s * out * 0.8, y0 + eh * 0.7, x0 + s * out * 0.55, y1 - 1.5, x0 + s * out * 0.25, y1);
      c.bezierCurveTo(x0 - s * 0.2, y1 + 0.6, x0 - s * 0.8, y1 - 1, x0 - s * 1, y1 - 2.5);
      c.lineTo(x0 - s * 1.5, y0 + 2); c.closePath();
    };
    ctx.save(); ctx.beginPath(); p(ctx);
    ctx.fillStyle = mix(P.skin, P.blush, 0.18 + g.blush * 0.15);
    ctx.fill(); ctx.clip();
    if (far > 0) { ctx.fillStyle = rgba(P.skinS, far); ctx.fillRect(x0 - 5, y0 - 3, 12, eh + 6); }
    // helix rim and concha
    strokeLine(ctx, [[x0 + s * out * 0.15, y0 + 1.4], [x0 + s * out * 0.65, y0 + eh * 0.2], [x0 + s * out * 0.62, y0 + eh * 0.55], [x0 + s * out * 0.3, y1 - 2.2]], P.skinD, 0.45, 0.55);
    blob(ctx, x0 + s * out * 0.3, y0 + eh * 0.45, out * 0.32, eh * 0.2, P.skinD, 0.5);
    strokeLine(ctx, [[x0 + s * out * 0.85, y0 + eh * 0.25], [x0 + s * out * 0.85, y0 + eh * 0.5]], P.skinL, 0.35, 0.5);
    ctx.restore();
    inkOutline(ctx, p, 0.5, 0.45);
  }
  void eyeY; void tipY;
}

// ---------------------------------------------------------------------------------------------
// Face
function drawFace(ctx, G, P, rng) {
  const { g, o } = G;
  const { cx, hw, H, T, C, eyeY, browY, mouthY, sinT, fx } = G;
  // base fill
  ctx.save();
  ctx.beginPath(); facePath(ctx, G);
  ctx.fillStyle = radGrad(ctx, cx - hw * 0.35, eyeY - H * 0.12, hw * 0.1, hw * 2.1, [[0, P.skinL], [0.35, P.skin], [0.8, mix(P.skin, P.skinS, 0.45)], [1, P.skinS]]);
  ctx.fill();
  ctx.clip();
  // Keep the key light in the room while the cheek planes turn underneath.
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = linGrad(ctx, fx(-.23,.65), eyeY, cx+hw*1.05, eyeY+H*.11, [[0,rgba(P.skinS,0)],[.56,rgba(P.skinS,.33)],[1,rgba(P.skinS,.73)]]);
  ctx.fillRect(0, 0, 100, 100);
  ctx.fillStyle = linGrad(ctx,G.ccx-hw,0,G.ccx+hw,0,
    [[0,rgba(P.skinS,.43)],[.21,rgba(P.skinS,0)],[.77,rgba(P.skinS,0)],[1,rgba(P.skinS,.36)]]);
  ctx.fillRect(0,0,100,100);
  for (const E of G.eyes) {
    const x = G.surface(E.s*.69);
    blob(ctx,x,G.cheekY+H*.13,hw*.31*E.scale,H*.14,P.skinS,.21,-E.s*.48);
    blob(ctx,E.x,E.y-E.h*.72,E.w*1.55,E.h*2.12,P.skinS,.42);
    blob(ctx,E.x+E.s*E.w*1.37,browY,E.w*.91,E.h*3,P.skinS,.24);
  }
  // under-cheekbone planes and the jaw side on both sides
  blob(ctx, fx(0.62, 0.7), G.cheekY + H * 0.09, hw * 0.3, H * 0.12, P.skinS, 0.45, 0.2);
  blob(ctx, fx(-0.7, 0.6), G.cheekY + H * 0.1, hw * 0.22, H * 0.1, P.skinS, 0.28, -0.2);
  blob(ctx, fx(0, 1), G.C + H * 0.02, hw * 0.9, H * 0.07, P.skinS, 0.4);
  ctx.restore();
  // near-side cheek plane catches the light
  blob(ctx, fx(-0.55, 0.85), G.cheekY - H * 0.01, hw * 0.32, H * 0.1, P.skinL, 0.38);
  // jaw underside & chin
  ctx.fillStyle = linGrad(ctx, 0, G.jawY - 4, 0, C + 0.5, [[0, rgba(P.skinS, 0)], [1, rgba(P.skinS, 0.35)]]);
  ctx.fillRect(0, G.jawY - 4, 100, C - G.jawY + 5);
  blob(ctx, fx(-0.05, 1), C - H * 0.05, hw * 0.18, H * 0.035, P.skinL, 0.35);
  // forehead light
  blob(ctx, cx - hw * 0.2 + sinT * 3, T + H * 0.27, hw * 0.55, H * 0.12, P.skinL, 0.45);
  // eye sockets
  for (const E of G.eyes) {
    blob(ctx, E.x + E.s * 0.3, E.y - E.h * 0.9, E.w * 1.55, E.h * 2.8, P.skinS, E.s > 0 ? 0.42 : 0.3);
    blob(ctx, E.x - E.s * E.w * 0.9, E.y + E.h * 0.5, E.w * 0.6, E.h * 1.6, P.skinS, 0.18); // inner corner hollow
  }
  // brow ridge light
  for (const E of G.eyes) blob(ctx, E.x - 0.5, browY - H * 0.02, E.w * 1.3, H * 0.03, P.skinL, E.s < 0 ? 0.35 : 0.15);
  // cheekbones
  for (const E of G.eyes) {
    blob(ctx,G.surface(E.s*.54),eyeY+H*.107,hw*.34*E.scale,H*.082,P.skinL,E.s < 0 ? .62 : .4,-E.s*.31);
    blob(ctx,E.x+E.s*E.w*.58,eyeY+H*.18,hw*.235*E.scale,H*.08,P.skinD,
      .07+g.cheek*.1+G.old*.13,-E.s*.32);
  }
  blob(ctx,G.mcx,mouthY+.8,hw*.55,H*.13,P.skinL,.21);
  blob(ctx,fx(0,.95),C-H*.072,hw*.35,H*.051,P.skinL,.53);
  // blush
  const bl = (0.12 + g.blush * 0.22) * (1 + G.child * 0.6) * (o.female ? 1.25 : 1) * (1 - G.elder * 0.4);
  for (const E of G.eyes) blob(ctx, E.x + E.s*.85, eyeY+H*.14, hw*.39*E.scale, H*.094, P.blush, bl+.1);
  if (o.mood === 'happy') for (const E of G.eyes) blob(ctx, E.x + E.s * 0.2, eyeY + H * 0.125, hw * 0.2, H * 0.045, P.skinL, 0.35);
  if (o.mood === 'angry') blob(ctx, cx + sinT * 4, eyeY + H * 0.1, hw * 0.8, H * 0.15, P.blush, 0.12);
  // temples
  blob(ctx, cx + hw * 0.95, browY - H * 0.04, hw * 0.25, H * 0.12, P.skinD, 0.22);
  // shaving shadow on men: soft, strongest along the jaw and upper lip
  if (!o.female && G.child < 0.25 && (g.beard === 'none' || g.beard === 'moustache')) {
    const a = (0.1 + (1 - lumOf(P.hair)) * 0.16) * smooth(15, 22, G.age);
    const sc = mix(P.skin, '#3e4650', 0.6);
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = linGrad(ctx, 0, G.tipY + H * 0.02, 0, G.C, [[0, rgba(sc, 0)], [0.3, rgba(sc, a * 0.8)], [1, rgba(sc, a)]]);
    ctx.fillRect(0, G.tipY, 100, G.C - G.tipY + 2);
    for (const s of [-1, 1]) blob(ctx, fx(s * 0.85, 0.4), G.eyeY + H * 0.12, hw * 0.16, H * 0.12, sc, a * 0.9);
    ctx.restore();
  }
  ctx.restore(); // face clip
  // ink contour
  inkOutline(ctx, c => facePath(c, G), 0.32, 0.45);
  ctx.save(); ctx.beginPath(); facePath(ctx, G); ctx.clip();
  drawAging(ctx, G, P, rng);
  drawFreckles(ctx, G, P);
  drawNose(ctx, G, P);
  for (const E of G.eyes) drawEye(ctx, G, P, E);
  for (const E of G.eyes) drawBrow(ctx, G, P, E, rng);
  drawMouth(ctx, G, P);
  drawMarks(ctx, G, P);
  ctx.restore();
}

function drawAging(ctx, G, P, rng) {
  const { o, old, elder, H, hw, browY, tipY, mouthY, T, mcx } = G;
  const happy = o.mood === 'happy' ? 1 : 0, angry = o.mood === 'angry' ? 1 : 0;
  const line = (pts, a, w = 0.42) => { if (a < 0.02) return; strokeLine(ctx, pts, P.skinD, a, w); strokeLine(ctx, pts.map(([x, y]) => [x - 0.15, y + w * 0.9]), P.skinL, a * 0.7, w * 0.8); };
  // nasolabial folds
  const nf = clamp(0.1 + old * 0.4 + happy * 0.25 - G.child * 0.3, 0, 0.6);
  for (const s of [-1, 1]) {
    const x0 = G.ala(s) + s * .33, x1 = mcx + s * G.halfLip(s) * 1.15;
    line([[x0, tipY-.45], [lerp(x0,x1,.5) + s*.95, (tipY+mouthY)/2], [x1+s*.65,mouthY+old]], nf*.69, .32+old*.14);
  }
  if (old < 0.08 && !angry) return;
  // forehead lines
  const n = old > 0.55 ? 3 : old > 0.25 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const y = browY - H * (0.055 + i * 0.04), w = hw * (0.55 - i * 0.06);
    const at = u => G.surface(u*w/hw, .89-i*.045);
    line([[at(-1),y+.85],[at(-.36),y-.17],[at(.31),y-.1],[at(1),y+.9]], old*.25,.34);
  }
  // glabella furrow
  const fur = clamp(old * 0.35 + angry * 0.4, 0, 0.6);
  line([[G.ridge(0)-.8,browY+1],[G.fx(0,.93)-.6,browY-2.4]],fur,.35);
  line([[G.ridge(0)+.9,browY+1],[G.fx(0,.93)+.8,browY-2.2]],fur*.8,.35);
  // crow's feet & eye bags
  for (const E of G.eyes) {
    const xo = E.x + E.s * E.w * 1.1;
    for (let i = -1; i <= 1; i++) line([[xo, E.y + i * 0.9], [xo + E.s * 2.4, E.y + i * 1.9 - 0.2]], old * 0.3 + happy * 0.08, 0.3);
    line([[E.x-E.s*E.w*.81,E.y+E.h*1.42],[E.x,E.y+E.h*1.86+old*.2],
      [E.x+E.s*E.w*.82,E.y+E.h*1.39]],old*.24,.31);
  }
  // marionette lines, jowls
  for (const s of [-1,1]) {
    const dx = s*G.halfLip(s);
    line([[mcx+dx*1.1,mouthY+1.5],[mcx+dx*1.25,mouthY+4],[mcx+dx*1.15,mouthY+6.5]],elder*.29,.36);
  }
  // age spots
  if (elder > 0.3) {
    const r = rng.fork('spots');
    for (let i = 0; i < 5; i++) blob(ctx, G.surface(r.float(-.7,.6),.87), T + H * r.float(0.12, 0.35), r.float(0.4, 0.9), r.float(0.3, 0.7), '#7a4a2a', elder * 0.3);
  }
}

function drawNose(ctx, G, P) {
  const { noseTop, tipY, nw, ridge, ala, sinT, g } = G;
  const tipX = ridge(1), root = ridge(0);
  const yAt = t => lerp(noseTop, tipY, t);
  const tipR = nw * (.44 + g.noseTip * .24);
  // The light stays on the upper left. The nearer wing changes with yaw.
  const left = ala(-1), right = ala(1);
  const base = (left+right)*.5;
  const blush = mix(P.skin, P.blush, .25);
  blob(ctx, base + .55,tipY + 1.37,nw*1.2,1.55,P.skinD,.44);
  blob(ctx, base + nw*.54,tipY-.85,nw*1.07,nw*1.6,P.skinS,.44);
  for (const s of [-1,1]) {
    const side = ala(s), visibility = clamp(1-s*sinT*1.75,.25,1);
    const edge = lerp(side,tipX,.18);
    const mid = lerp(root,edge,.54);
    const shadow = s > 0 ? .51 : .20;
    // Model the plane between bridge and cheek with soft, overlapping washes.
    for (let i=0; i<6; i++) {
      const t = (i+1)/7, width = lerp(.34,.84,t);
      const x = lerp(ridge(t),lerp(root+s*nw*.66,side,t),.56);
      blob(ctx,x,yAt(t),nw*width,(tipY-noseTop)*.25,P.skinD,shadow*.47);
    }
    strokeLine(ctx,[[root+s*nw*.36,noseTop+.5],[mid,yAt(.56)],[edge,tipY-1.25]], P.skinD,shadow*.43,.33);
    blob(ctx,edge,tipY,nw*.46,1.3,blush,.75);
    blob(ctx,edge-.25,tipY-.35,nw*.31,.78,P.skinL,.38*visibility);
    strokeLine(ctx,[[side-s*.45,tipY-1.23],[side,tipY-.21],[edge,tipY+.69],
      [lerp(edge,base,.41),tipY+1.06]],P.skinD,.55*visibility,.33);
    const nx = lerp(base,side,.53), ny = tipY + .81 - (g.noseUp-.3)*.36;
    const rx = nw * (G.o.mood === 'angry' ? .27 : .23) * visibility;
    ctx.fillStyle=rgba(mix(P.skinD,'#321c1b',.56),.92);
    ctx.beginPath(); ctx.ellipse(nx,ny,rx,.3+g.noseUp*.24,s*.31,0,TAU); ctx.fill();
  }
  // The tip stands proud of both wings and masks the far nostril as it turns.
  blob(ctx,tipX,tipY-.25,tipR*1.25,tipR*1.08,blush,1,0,.42);
  strokeLine(ctx,[[ridge(.12)-.28,yAt(.12)],[ridge(.53)-.4,yAt(.53)],
    [ridge(.89)-.47,yAt(.89)]],P.skinL,.52,.72);
  strokeLine(ctx,[[ridge(.16)+.6,yAt(.16)],[ridge(.64)+.81,yAt(.64)],
    [tipX+tipR*.86,tipY-.23],[tipX+tipR*.58,tipY+.45]],P.skinD,.26,.33);
  blob(ctx,tipX-tipR*.3,tipY-tipR*.36,tipR*.68,tipR*.57,P.skinL,.85);
  strokeLine(ctx,[[tipX-.57,tipY+.7],[tipX,tipY+.96],[tipX+.57,tipY+.7]],P.skinD,.46,.35);
}

function drawEye(ctx, G, P, E) {
  const { o, g, old } = G;
  const { x, y, w, h, s, tilt } = E;
  const xi = x - s * w, xo = x + s * w;
  const yi = y + h * 0.15, yo = y - tilt;
  let up = h, lo = h * 0.8;
  if (o.mood === 'happy') { lo *= 0.5; up *= 0.88; }
  if (o.mood === 'angry') up *= 0.72;
  if (o.mood === 'sad') up *= 0.82;
  up *= 1 - old * 0.18 - (g.lid - 0.4) * 0.15;
  const closed = o.dead;
  const innerY = y-up*1.05+(o.mood === 'angry' ? h*.4 : 0);
  const outerY = y-up*1.18+(o.mood === 'sad' ? h*.35 : 0);
  const upperPath = c => {
    c.moveTo(xi,yi);
    c.bezierCurveTo(lerp(xi,xo,.21),innerY,lerp(xi,xo,.66),outerY,xo,yo);
  };
  const almond = (c) => { upperPath(c); c.bezierCurveTo(lerp(xi, xo, 0.7), y + lo * 1.05, lerp(xi, xo, 0.3), y + lo * 1.15, xi, yi); c.closePath(); };
  // lid crease
  const mono = g.lid > 0.62 ? 1 : 0;
  strokeLine(ctx, [[lerp(xi,xo,.06),yi-up*.47],[lerp(xi,xo,.28),y-up*1.31],
    [lerp(xi,xo,.63),y-up*1.43],[lerp(xi,xo,.98),yo-up*.48]],P.skinD,mono ? .12 : .39,.3);
  blob(ctx, x, y - up * 1.2, w * 1.0, h * 0.9, P.skinL, s < 0 ? 0.25 : 0.12); // lid highlight
  if (closed) {
    strokeLine(ctx, [[xi, yi], [lerp(xi, xo, 0.3), y + lo * 0.55], [lerp(xi, xo, 0.7), y + lo * 0.5], [xo, yo]], P.lash, 0.85, 0.5);
    for (let i = 0; i < 4; i++) { const t = 0.35 + i * 0.17; strokeLine(ctx, [[lerp(xi, xo, t), y + lo * 0.5], [lerp(xi, xo, t) + s * 0.4, y + lo * 0.5 + 0.7]], P.lash, 0.5, 0.25); }
    return;
  }
  // sclera
  ctx.save(); ctx.beginPath(); almond(ctx);
  ctx.fillStyle = linGrad(ctx, 0, y - up, 0, y + lo, [[0, mix('#d9cbb7', P.skinS, 0.35)], [0.5, mix('#ece2d2', P.skin, 0.15)], [1, mix('#e0d3c0', P.skin, 0.25)]]);
  ctx.fill(); ctx.clip();
  blob(ctx, xo, yo, w * 0.6, h, P.skinS, 0.3); // corner shading
  blob(ctx, xi, yi, w * 0.4, h, '#b0605a', 0.25); // caruncle
  // iris
  // Keep the pupil centred between the actual lids as expressions change.
  const ir = h * 1.02 * (1 + G.child * .08), ix = E.iris, iy = y + (lo - up) * .31 - tilt * .12;
  ctx.save(); ctx.translate(ix,iy); ctx.scale(G.cosT,1); ctx.translate(-ix,-iy);
  ctx.fillStyle = radGrad(ctx, ix, iy, 0, ir, [[0, shade(P.eye, 0.25)], [0.4, mix(P.eye, '#c8a058', 0.15)], [0.75, P.eye], [1, shade(P.eye, -0.65)]]);
  ctx.beginPath(); ctx.arc(ix, iy, ir, 0, TAU); ctx.fill();
  // iris fibres
  ctx.strokeStyle = rgba(shade(P.eye, 0.4), 0.35); ctx.lineWidth = 0.12; ctx.beginPath();
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; ctx.moveTo(ix + Math.cos(a) * ir * 0.45, iy + Math.sin(a) * ir * 0.45); ctx.lineTo(ix + Math.cos(a) * ir * 0.85, iy + Math.sin(a) * ir * 0.85); }
  ctx.stroke();
  ctx.fillStyle = '#0b0705'; ctx.beginPath(); ctx.arc(ix, iy, ir * 0.42, 0, TAU); ctx.fill();
  ctx.restore();
  // upper lid shadow over the eye
  ctx.fillStyle = linGrad(ctx, 0, y - up * 1.2, 0, y + h * 0.2, [[0, rgba(P.skinD, 0.55)], [0.55, rgba(P.skinD, 0.12)], [1, rgba(P.skinD, 0)]]);
  ctx.fillRect(x - w * 1.2, y - up * 1.5, w * 2.4, up * 1.5 + h * 0.5);
  // catchlight
  ctx.fillStyle = rgba('#fffaf0', 0.92); ctx.beginPath(); ctx.ellipse(ix - ir * 0.38, iy - ir * 0.35, ir * 0.2, ir * 0.17, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba('#fffaf0', 0.35); ctx.beginPath(); ctx.arc(ix + ir * 0.35, iy + ir * 0.35, ir * 0.09, 0, TAU); ctx.fill();
  ctx.restore();
  // lid line (lash line), heavier toward the outer corner
  ctx.beginPath(); upperPath(ctx);
  const weight = o.female ? .66 : .38;
  ctx.quadraticCurveTo(xo+s*.25,yo-.01,xo+s*(o.female ? .68 : .33),yo-.26);
  ctx.bezierCurveTo(lerp(xi,xo,.72),outerY-weight,lerp(xi,xo,.2),innerY-weight*.67,xi,yi);
  ctx.fillStyle = rgba(P.lash,.94); ctx.fill();
  ctx.beginPath(); upperPath(ctx); ctx.strokeStyle = rgba(P.lash,.76); ctx.lineWidth = .22; ctx.stroke();
  // lower lid
  strokeLine(ctx, [[lerp(xi,xo,.12), y+lo*.59],[lerp(xi,xo,.53),y+lo*.89],
    [lerp(xi,xo,.83),y+lo*.58],[xo,yo+.12]],P.skinD,.54,.28);
  strokeLine(ctx, [[lerp(xi, xo, 0.25), y + lo * 1.12], [lerp(xi, xo, 0.65), y + lo * 1.18]], P.skinL, 0.35, 0.35);
}

function drawBrow(ctx, G, P, E, rng) {
  const { g, o, browY } = G;
  const s = E.s;
  const len = E.w * 1.32;
  const bx = E.x + s * E.w * 0.12;
  const th = (.68 + g.browThick * 1.05) * (o.female ? .73 : 1) * (1 - G.child * .2) * (1 - G.elder * .15);
  let innerDy = 0, all = 0;
  if (o.mood === 'angry') innerDy = 1.5; if (o.mood === 'sad') innerDy = -1.3; if (o.mood === 'happy') all = -0.4;
  const arch = .48 + g.browArch * .92;
  const by = browY + all - (g.brow - 0.5) * 0.3;
  const inner = [bx - s*len*.88, by+.08+innerDy];
  const peak = [bx + s*len*.2, by-arch+innerDy*.22];
  const tail = [bx + s*len, by+.71-E.tilt*.35];
  const p = (c) => {
    c.moveTo(inner[0], inner[1] + th * 0.5);
    c.bezierCurveTo(inner[0],inner[1]-th*.57,bx-s*len*.39,peak[1]-th*.41,peak[0],peak[1]-th*.41);
    c.quadraticCurveTo(bx+s*len*.62,peak[1]-th*.41,...tail);
    c.quadraticCurveTo(bx+s*len*.65,peak[1]+th*.42,peak[0],peak[1]+th*.42);
    c.bezierCurveTo(bx-s*len*.33,peak[1]+th*.42,inner[0]+s*len*.25,inner[1]+th*.68,inner[0],inner[1]+th*.5);
    c.closePath();
  };
  ctx.beginPath(); p(ctx); ctx.fillStyle = rgba(mix(P.brow,P.lash,.21),.8); ctx.fill();
  // hairs
  const r = rng.fork(s > 0 ? 'bR' : 'bL');
  ctx.strokeStyle = rgba(shade(P.brow, -0.2), 0.6); ctx.lineWidth = 0.22; ctx.lineCap = 'round'; ctx.beginPath();
  const n = 16;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = t < 0.5 ? [lerp(inner[0], peak[0], t * 2), lerp(inner[1], peak[1], t * 2)] : [lerp(peak[0], tail[0], (t - 0.5) * 2), lerp(peak[1], tail[1], (t - 0.5) * 2)];
    const ang = t < .2 ? -Math.PI / 2 + s * .55 : Math.atan2(t < .5 ? peak[1] - inner[1] : tail[1] - peak[1], s * len) - s * .22;
    const L = th * (.76 - t * .36) * r.float(.8, 1.2);
    const ox = a[0] + r.float(-0.3, 0.3), oy = a[1] + th * r.float(0.1, 0.45);
    ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(ang) * L, oy + Math.sin(ang) * L);
  }
  ctx.stroke();
}

function drawMouth(ctx, G, P) {
  const { g, o, mcx, mouthY: my, elder } = G;
  const wl = G.halfLip(-1), wr = G.halfLip(1);
  let curve = (g.mouthCurve - 0.5) * 0.6;
  if (o.mood === 'happy') curve = 1.0; else if (o.mood === 'sad') curve = -0.85; else if (o.mood === 'angry') curve = -0.45;
  if (o.dead) curve = -0.2;
  const thin = 1 - elder * 0.35 - (o.mood === 'angry' ? 0.25 : 0);
  const ul = (0.75 + g.lipU * 0.9 + (o.female ? 0.25 : 0)) * thin * (1 - G.child * 0.2);
  const ll = (1.0 + g.lipL * 1.15 + (o.female ? 0.25 : 0)) * thin * (1 - G.child * 0.2);
  const L = [mcx - wl, my - curve], R = [mcx + wr, my - curve];
  const mid = my + 0.15 + (o.mood === 'happy' ? 0.35 : 0);
  // mouth surroundings
  blob(ctx, mcx + 0.4, my + ll + 1.3, wl * 0.6, 1.1, P.skinD, 0.32); // under-lip shadow
  blob(ctx, mcx - 0.3, my - ul - 1.4, 1.0, 1.4, P.skinS, 0.25); // philtrum
  strokeLine(ctx, [[mcx - 0.7, my - ul - 0.2], [mcx - 0.55, my - ul - 2.2]], P.skinL, 0.25, 0.35);
  strokeLine(ctx, [[mcx + 0.7, my - ul - 0.2], [mcx + 0.6, my - ul - 2.2]], P.skinS, 0.3, 0.35);
  const lineMid = (c, back) => { if (!back) c.bezierCurveTo(lerp(L[0], R[0], 0.3), mid, lerp(L[0], R[0], 0.7), mid, R[0], R[1]); else c.bezierCurveTo(lerp(L[0], R[0], 0.7), mid, lerp(L[0], R[0], 0.3), mid, L[0], L[1]); };
  // upper lip
  ctx.beginPath(); ctx.moveTo(L[0], L[1]);
  ctx.bezierCurveTo(L[0] + wl * 0.35, my - ul * 0.55 - curve * 0.3, mcx - 1.4, my - ul * 1.05, mcx - 0.75, my - ul);
  ctx.quadraticCurveTo(mcx - 0.1, my - ul * 0.75, mcx, my - ul * 0.78);
  ctx.quadraticCurveTo(mcx + 0.15, my - ul * 0.75, mcx + 0.7, my - ul);
  ctx.bezierCurveTo(mcx + 1.3, my - ul * 1.0, R[0] - wr * 0.35, my - ul * 0.5 - curve * 0.3, R[0], R[1]);
  lineMid(ctx, true); ctx.closePath();
  ctx.fillStyle = linGrad(ctx, mcx - wl, 0, mcx + wr, 0, [[0, P.lipD], [0.4, mix(P.lip, P.lipD, 0.4)], [1, shade(P.lipD, -0.25)]]); ctx.fill();
  // lower lip
  ctx.beginPath(); ctx.moveTo(L[0], L[1]); lineMid(ctx, false);
  ctx.bezierCurveTo(R[0] - wr * 0.25, my + ll * 0.85, mcx + wr * 0.35, my + ll * 1.08, mcx, my + ll);
  ctx.bezierCurveTo(mcx - wl * 0.4, my + ll * 1.06, L[0] + wl * 0.25, my + ll * 0.8, L[0], L[1]); ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 0, my, 0, my + ll, [[0, mix(P.lip, P.lipD, 0.35)], [0.5, P.lip], [1, mix(P.lip, P.skin, 0.45)]]); ctx.fill();
  blob(ctx, mcx - wl * 0.25, my + ll * 0.45, wl * 0.35, ll * 0.25, '#fff0e6', 0.35);
  // the parting line
  ctx.beginPath(); ctx.moveTo(L[0] - 0.2, L[1] + 0.1); lineMid(ctx, false);
  ctx.strokeStyle = rgba(shade(P.lipD, -0.55), 0.85); ctx.lineWidth = 0.45; ctx.lineCap = 'round'; ctx.stroke();
  // corners
  for (const [p, s] of [[L, -1], [R, 1]]) { blob(ctx, p[0] + s * 0.2, p[1] + 0.1, 0.9, 0.7, P.skinD, 0.45); if (curve > 0.4) strokeLine(ctx, [[p[0] + s * 0.1, p[1]], [p[0] + s * 0.8, p[1] - 0.2 + curve * 0.4]], P.skinD, 0.35, 0.35); }
}

function drawFreckles(ctx, G, P) {
  const { g, H, eyeY } = G;
  if (g.freckles > 0.02) {
    const r = new RNG(hash(g.seed, 404)); const n = Math.round(g.freckles * 70);
    const fc = mix(P.skin, '#7a3a1e', 0.55);
    for (let i = 0; i < n; i++) {
      const ang = r.float(0, TAU), rad = Math.sqrt(r.next());
      const u = Math.cos(ang)*rad*.75, x = G.surface(u), y = eyeY+H*.12+Math.sin(ang)*rad*H*.1;
      ctx.fillStyle = rgba(fc,r.float(.18,.47)); ctx.beginPath(); ctx.arc(x,y,r.float(.1,.29),0,TAU); ctx.fill();
    }
  }
}
function drawMarks(ctx, G, P) {
  const { g, H, T, eyeY, browY, mouthY, mcx } = G;
  if (g.mole) {
    const x = G.surface(g.mole.x*.75), y = T + H * (0.35 + g.mole.y * 0.55);
    ctx.fillStyle = rgba('#3a2216', 0.75); ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill();
  }
  if (g.scar && G.age >= 14) {
    const sc = g.scar, s = sc.s, L = (3 + sc.l * 6);
    let x = G.surface(s*.5), y = eyeY + H * 0.14, a = sc.a;
    if (sc.k === 'brow') { const E = G.eyes[s > 0 ? 1 : 0]; x = E.x + s * 0.5; y = browY - 0.5; a = 1.3 + sc.a * 0.3; }
    else if (sc.k === 'eye') { const E = G.eyes[s > 0 ? 1 : 0]; x = E.x + s * E.w * 0.4; y = E.y; a = 1.45 + sc.a * 0.2; }
    else if (sc.k === 'lip') { x = mcx + s * 1.4; y = mouthY; a = 1.4 + sc.a * 0.3; }
    else if (sc.k === 'chin') { x = G.fx(0,.91) + s * 1.5; y = G.C - H * 0.06; a = sc.a; }
    else if (sc.k === 'forehead') { x = G.surface(s*.3,.88); y = T + H * 0.26; a = sc.a * 0.6; }
    const dx = Math.cos(a) * L / 2, dy = Math.sin(a) * L / 2;
    const pts = [[x - dx, y - dy], [x + dx * 0.1 + dy * 0.08, y + dy * 0.1 - dx * 0.08], [x + dx, y + dy]];
    if (sc.k === 'brow' || sc.k === 'eye') strokeLine(ctx, pts, P.skin, 0.95, 1.1);
    strokeLine(ctx, pts, P.skinD, 0.35, 1.0);
    strokeLine(ctx, pts, mix(P.skinL, '#e8b0a8', 0.4), 0.9, 0.55);
    for (let i = 1; i < 4; i++) { const t = i / 4, px = lerp(x - dx, x + dx, t), py = lerp(y - dy, y + dy, t); strokeLine(ctx, [[px - dy * 0.12, py + dx * 0.12], [px + dy * 0.12, py - dx * 0.12]], P.skinD, 0.25, 0.25); }
  }
}

// ---------------------------------------------------------------------------------------------
// Beard
// One contour drives both the beard silhouette and the strand roots.
// A parabolic approximation used to leave tufts floating below the jaw.
function beardContour(G, len, side) {
  const { fx, hw, chinW, jawY, C } = G;
  return [
    [fx(0, 1.02), C + len],
    [fx(side * .15, 1) + side, C + len],
    [fx(side * chinW / hw * 1.3, .9) + side, C + len * .5],
    [G.jawX(side) + side * .9, jawY + len * .2],
  ];
}

function beardRegion(ctx, G, len, withMoustacheGap) {
  const { fx, jawY, C, H, eyeY, tipY, mouthY, mcx, ccx, crx } = G;
  const topY = eyeY + H * 0.04;
  ctx.beginPath();
  const Lx = ccx - crx * .98, Rx = ccx + crx * .98;
  const wl = G.halfLip(-1), wr = G.halfLip(1);
  const cheekL = G.sil[G.sil.length-3][0], cheekR = G.sil[2][0];
  ctx.moveTo(Lx, topY);
  ctx.bezierCurveTo(Lx-.75,topY+4,cheekL-1.35,jawY-3,G.jawX(-1)-.9,jawY+len*.2);
  const left = beardContour(G, len, -1), right = beardContour(G, len, 1);
  if (G.g.beard === 'forked' && len > 4) {
    // Draw a single outline. Overlapping contours left even-odd holes in the fork.
    const bx = fx(0, 1.02);
    ctx.bezierCurveTo(...left[2], bx - 4.2, C + len * .87, bx - 2.2, C + len);
    ctx.quadraticCurveTo(bx - .6, C + len * .7, bx, C + len * .5);
    ctx.quadraticCurveTo(bx + .6, C + len * .7, bx + 2.2, C + len);
    ctx.bezierCurveTo(bx + 4.2, C + len * .87, ...right[2], ...right[3]);
  } else {
    ctx.bezierCurveTo(...left[2], ...left[1], ...left[0]);
    ctx.bezierCurveTo(...right[1], ...right[2], ...right[3]);
  }
  ctx.bezierCurveTo(cheekR+1.35,jawY-3,Rx+.75,topY+4,Rx,topY);
  // inner (cheek) edge back over the face
  const cheekLineY = tipY + H * 0.02;
  ctx.bezierCurveTo(Rx-1,cheekLineY-1,mcx+wr*1.7,cheekLineY-2,mcx+wr*1.24,tipY+H*.045);
  if (withMoustacheGap) {
    ctx.lineTo(mcx+wr*1.07,mouthY-.21); ctx.lineTo(mcx-wl*1.07,mouthY-.21);
  } else ctx.quadraticCurveTo(mcx,tipY+H*.022,mcx-wl*1.24,tipY+H*.045);
  ctx.lineTo(mcx-wl*1.24,tipY+H*.045);
  ctx.bezierCurveTo(mcx-wl*1.7,cheekLineY-2,Lx+1,cheekLineY-1,Lx,topY);
  ctx.closePath();
}

function hairStrands(ctx, list, col, a, w) {
  if (!list.length) return;
  ctx.strokeStyle = rgba(col, a); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath();
  for (const s of list) { ctx.moveTo(s[0], s[1]); if (s.length === 6) ctx.quadraticCurveTo(s[2], s[3], s[4], s[5]); else ctx.lineTo(s[2], s[3]); }
  ctx.stroke();
}

function drawBeard(ctx, G, P, rng) {
  const { g, o, C, H, mcx, mw, mouthY, tipY, fx, hw } = G;
  if (o.female || G.child > 0.35 || g.beard === 'none') return;
  const youth = smooth(14, 22, G.age);
  let style = g.beard;
  if (youth < 0.6 && !['moustache', 'stubble'].includes(style)) style = youth < 0.3 ? 'stubble' : 'short';
  const dens = (0.55 + g.beardDensity * 0.45) * (0.4 + youth * 0.6);
  const hc = P.hair, hl = P.hairL, hd = P.hairD;
  const lenMap = { short: 2.2, full: 5.5, long: 13, forked: 13, braided: 6, chinstrap: 0.6, goatee: 0, droopy: 0, moustache: 0, stubble: 0.6 };
  const len = (lenMap[style] ?? 3) * (0.6 + g.beardDensity * 0.5) * youth;
  const r = rng;
  if (style === 'stubble') {
    ctx.save(); beardRegion(ctx, G, len, false); ctx.clip();
    ctx.fillStyle = rgba(mix(hc, '#2a2a2a', 0.3), 0.22 * dens); ctx.fillRect(0, 40, 100, 50);
    ctx.fillStyle = rgba(hd, 0.45 * dens);
    for (let i = 0; i < 500; i++) { ctx.beginPath(); ctx.arc(r.float(20, 80), r.float(G.eyeY, C + 2), 0.13, 0, TAU); ctx.fill(); }
    ctx.restore();
    // keep lips visible
    return;
  }
  const full = ['short', 'full', 'long', 'forked', 'braided'].includes(style);
  if (full || style === 'chinstrap') {
    const path = (c) => {
      beardRegion(c, G, len, true);
      // opening around the lower lip
      const wl = G.halfLip(-1), wr = G.halfLip(1);
      c.moveTo(mcx-wl*.99,mouthY+.15);
      c.bezierCurveTo(mcx-wl*.69,mouthY+3.5,mcx+wr*.69,mouthY+3.5,mcx+wr*.99,mouthY+.15); c.closePath();
    };
    ctx.save(); ctx.beginPath(); path(ctx);
    const fadeTop = G.eyeY + H * 0.05, fadeBot = tipY + H * 0.05;
    // base colour, feathered toward the cheeks so the beard grows out of the skin
    ctx.fillStyle = linGrad(ctx, 0, fadeTop, 0, fadeBot, [[0, rgba(hc, 0)], [0.55, rgba(hc, 0.55 * dens)], [1, rgba(hc, 0.95 * dens)]]);
    ctx.fill('evenodd'); ctx.clip('evenodd');
    ctx.fillStyle = radGrad(ctx, mcx - hw * 0.4, mouthY - 2, 1, hw * 1.3 + len, [[0, rgba(hl, 0.55)], [0.5, rgba(hc, 0)], [1, rgba(hd, 0.6)]]);
    ctx.fillRect(0, 0, 100, 105);
    const strands = [[], [], [], []];
    // Layer longer locks over the underpaint, curling towards the chin.
    const n = Math.round(480 + len * 22);
    for (let i = 0; i < n; i++) {
      const x = r.float(fx(-1, 0) - 2, fx(1, 0) + 2), y = r.float(fadeTop, C + len + 1);
      const toC = (x - fx(0, 1)) / hw; const dir = -toC * 0.5;
      const L = r.float(1.7, 4.3) + len * .13;
      const curl = g.hairCurl * r.float(-1.2, 1.2);
      const k = y < fadeBot ? 3 : r.int(0, 2);
      strands[k].push([x, y, x + dir * L * 0.5 + curl, y + L * 0.6, x + dir * L, y + L]);
    }
    hairStrands(ctx, strands[0], hd, .67*dens, .32);
    hairStrands(ctx, strands[1], hc, 0.65 * dens, 0.35);
    hairStrands(ctx, strands[2], hl, .74*dens, .27);
    hairStrands(ctx, strands[3], hd, 0.3 * dens, 0.22);
    ctx.fillStyle = linGrad(ctx, G.ccx-hw, 0, G.ccx+hw, 0,
      [[0,rgba(hd,.38)],[.28,rgba(hl,.16)],[.61,rgba(hd,.08)],[1,rgba(hd,.64)]]);
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = linGrad(ctx,0,mouthY,0,C+len,[[0,rgba(hd,.12)],[.46,rgba(hl,.09)],[1,rgba(hd,.59)]]);
    ctx.fillRect(0,0,100,100);
    blob(ctx, mcx + 0.5, mouthY + 3.5, mw * 0.9, 1.4, hd, 0.4); // shadow under lower lip
    ctx.restore();
    // Break up the edge along the cheek with fine hairs rooted on its curve.
    const whiskers = [];
    for (const s of [-1,1]) {
      const x = G.ccx+s*G.crx*.98, y = G.eyeY+H*.04;
      const w = G.halfLip(s), lineY = tipY+H*.02;
      for (let i=0; i<45; i++) {
        const t = (i+r.next())/45, u=1-t;
        const bx = u**3*x + 3*u*u*t*(x-s) + 3*u*t*t*(mcx+s*w*1.7) + t**3*(mcx+s*w*1.24);
        const by = u**3*y + 3*u*u*t*(lineY-1) + 3*u*t*t*(lineY-2) + t**3*(tipY+H*.045);
        whiskers.push([bx+s*.35,by+r.float(.8,2),bx,by,bx-s*r.float(.08,.46),by-r.float(0,.72)]);
      }
    }
    hairStrands(ctx,whiskers,hc,.48*dens,.22);
    // wispy edge on the bottom
    const tips = [];
    if (len > 1 && style !== 'forked') {
      for (const side of [-1, 1]) {
        const edge = beardContour(G, len, side);
        for (let i = 0; i < 32; i++) {
          const t = r.float(.03, .96), u = 1 - t;
          const at = j => u ** 3 * edge[0][j] + 3 * u * u * t * edge[1][j]
            + 3 * u * t * t * edge[2][j] + t ** 3 * edge[3][j];
          const x = at(0), y = at(1);
          tips.push([x - side * .12, y - .55, x + side * .12, y, x + r.float(-.25, .25), y + r.float(.18, .95)]);
        }
      }
      hairStrands(ctx, tips, hc, .6 * dens, .22);
    }
    if (style === 'braided') {
      const bx = fx(0, 1.02);
      braid(ctx, [[bx, C + len * 0.6], [bx + 0.5, C + len + 4], [bx + 0.2, C + len + 10]], 2.2, P, rng, P.c1);
    }
  }
  // moustache
  if (style !== 'chinstrap') {
    const droop = style === 'droopy' ? 7 : style === 'long' || style === 'forked' ? 2.5 : 0.8;
    const thick = (1.1 + g.beardDensity * 0.9) * youth;
    const top = Math.max(tipY + H * .03, mouthY - 3.4);
    const wing = (s) => (c) => {
      const w = G.halfLip(s);
      c.moveTo(mcx, top + .45);
      c.bezierCurveTo(mcx + s * w * 0.53, top - .85, mcx + s * w * 1.15, mouthY - thick, mcx + s * (w + 1.3), mouthY + droop * 0.5);
      if (droop > 3) c.quadraticCurveTo(mcx + s * (w + 1.6), mouthY + droop, mcx + s * (w + 0.8), mouthY + droop + 1.2);
      c.bezierCurveTo(mcx + s * w * 1.05, mouthY + droop * 0.3, mcx + s * w * 0.6, mouthY - 0.5, mcx, mouthY - 0.9);
      c.closePath();
    };
    for (const s of [-1, 1]) {
      const p = wing(s);
      ctx.save(); ctx.beginPath(); p(ctx);
      ctx.fillStyle = linGrad(ctx, 0, top, 0, mouthY + droop, [[0, rgba(hc, 0.9 * dens)], [1, rgba(hd, 0.95 * dens)]]); ctx.fill(); ctx.clip();
      const st = [];
      for (let i = 0; i < 40; i++) { const t = r.next(); const x = mcx + s * t * G.halfLip(s) * 1.1, y = top + r.float(0, 2.5) + t * 1.5; st.push([x, y, x + s * 1.2, y + 0.6 + t * droop * 0.3, x + s * 2, y + 1.6 + t * droop * 0.4]); }
      hairStrands(ctx, st, hl, 0.5, 0.25); hairStrands(ctx, st.map(a => a.map((v, j) => v + (j % 2 ? 0.4 : 0.2))), hd, 0.5, 0.25);
      if (s > 0) { ctx.fillStyle = rgba(hd, 0.35); ctx.fillRect(mcx, top - 2, 10, 12); }
      ctx.restore();
    }
    if (style === 'goatee' || style === 'droopy') {
      const bx = fx(0, 1.02), gl = style === 'goatee' ? 2.2 + g.beardDensity * 2 : 1.5;
      const p = (c) => { c.moveTo(mcx - mw * 0.45, mouthY + G.H * 0.04); c.bezierCurveTo(mcx - mw * 0.6, C, bx - 1.5, C + gl, bx, C + gl); c.bezierCurveTo(bx + 1.5, C + gl, mcx + mw * 0.6, C, mcx + mw * 0.45, mouthY + G.H * 0.04); c.quadraticCurveTo(mcx, mouthY + G.H * 0.06, mcx - mw * 0.45, mouthY + G.H * 0.04); c.closePath(); };
      ctx.save(); ctx.beginPath(); p(ctx); ctx.fillStyle = rgba(hc, 0.92 * dens); ctx.fill(); ctx.clip();
      const st = []; for (let i = 0; i < 60; i++) { const x = r.float(mcx - mw, mcx + mw), y = r.float(mouthY + 2, C + gl); st.push([x, y, x, y + 1, x + (x - mcx) * 0.1, y + 2]); }
      hairStrands(ctx, st, hl, 0.45, 0.25); hairStrands(ctx, st.map(a => a.map((v, j) => v + (j % 2 ? 0.5 : 0.3))), hd, 0.5, 0.25);
      ctx.restore();
    }
  }
}

// braid along a polyline
function braid(ctx, pts, w, P, rng, tie) {
  const seg = []; let tot = 0;
  for (let i = 0; i < pts.length - 1; i++) { const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(L); tot += L; }
  const at = (d) => { let i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; } const t = clamp(d / (seg[i] || 1), 0, 1); const a = pts[i], b = pts[i + 1]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  // A continuous plait core joins the tapering knots right up to the tie.
  strokeLine(ctx, pts, P.hairD, .95, w * .52);
  const step = w * .55; let k = 0;
  for (let d = 0; d < tot - w * 0.4; d += step, k++) {
    const [x, y, ang] = at(d); const taper = 1 - (d / tot) * 0.35; const side = (k % 2 ? 1 : -1) * w * 0.22 * taper;
    ctx.save(); ctx.translate(x - Math.sin(ang) * side, y + Math.cos(ang) * side); ctx.rotate(ang + (k % 2 ? 0.5 : -0.5));
    ctx.fillStyle = radGrad(ctx, -w * 0.15, -w * 0.2, 0, w * 0.7 * taper, [[0, P.hairL], [0.6, P.hair], [1, P.hairD]]);
    const a=w*taper;
    ctx.beginPath(); ctx.moveTo(-a*.69,0);
    ctx.bezierCurveTo(-a*.18,-a*.56,a*.4,-a*.47,a*.71,0);
    ctx.bezierCurveTo(a*.22,a*.47,-a*.3,a*.5,-a*.69,0); ctx.fill();
    ctx.strokeStyle = rgba(P.hairD,.57); ctx.lineWidth = .16; ctx.stroke();
    strokeLine(ctx,[[-a*.5,0],[0,-a*.18],[a*.38,-a*.09]],P.hairL,.52,.15);
    ctx.restore();
  }
  const [ex, ey, ea] = at(tot);
  if (tie) { ctx.fillStyle = tie; ctx.beginPath(); ctx.ellipse(ex - Math.cos(ea) * w * 0.3, ey - Math.sin(ea) * w * 0.3, w * 0.5, w * 0.3, ea + Math.PI / 2, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#1a1008', 0.5); ctx.lineWidth = 0.25; ctx.stroke(); }
  const tuft = []; for (let i = 0; i < 9; i++) { const a = ea + rng.float(-0.5, 0.5), L = w * rng.float(0.8, 1.5); tuft.push([ex, ey, ex + Math.cos(a) * L * 0.6, ey + Math.sin(a) * L * 0.6, ex + Math.cos(a) * L, ey + Math.sin(a) * L]); }
  hairStrands(ctx, tuft, P.hair, 0.85, 0.35);
}

// ---------------------------------------------------------------------------------------------
// Hair
function hairStyleFor(g, o, G) {
  let st = g.hairStyle;
  const fem = o.female;
  const okF = Object.values(HAIR_F).flat(), okM = Object.values(HAIR_M).flat();
  if (fem && !okF.includes(st)) st = HAIR_F[o.culture][hash(g.seed, 3) % HAIR_F[o.culture].length];
  if (!fem && !okM.includes(st)) st = HAIR_M[o.culture][hash(g.seed, 3) % HAIR_M[o.culture].length];
  if (!fem && G.child > 0.5 && ['long', 'braids', 'queue', 'shaved'].includes(st)) st = G.o.culture === 'steppe' ? 'cropped' : 'short';
  return st;
}
function hairParams(G) {
  const st = G.style, g = G.g;
  const curly = st === 'curly' || st === 'curlyF' || (g.hairCurl > 0.75 && !['shaved', 'bowl', 'braids', 'braid', 'twinbraids', 'bun', 'crownbraid', 'queue'].includes(st));
  const recede = G.female ? 0 : clamp(g.bald * smooth(22, 70, G.age) * 1.35 - 0.05, 0, 1) * (1 - G.child);
  let vol = { short: 1.6, cropped: 0.9, swept: 2.4, long: 2.2, curly: 3.4, bowl: 2.0, shaggy: 2.8, braids: 1.5, queue: 0.8, shaved: 0, wavy: 2.6, curlyF: 3.6, braid: 1.6, twinbraids: 1.5, bun: 1.2, crownbraid: 1.3 }[st] ?? 2;
  if (curly) vol = Math.max(vol, 3);
  const longF = ['long', 'wavy', 'curlyF'].includes(st);
  const sideY = { short: G.eyeY + G.H * 0.02, cropped: G.browY + G.H * 0.02, swept: G.eyeY + G.H * 0.03, curly: G.eyeY + G.H * 0.05, bowl: G.eyeY + G.H * 0.03, shaggy: G.eyeY + G.H * 0.08 }[st] ?? G.eyeY + G.H * 0.04;
  return { st, curly, recede, vol: vol * (1 - G.elder * 0.25), longF, sideY, part:G.fx(0,.72) };
}
function capPath(ctx, G, hp, opts = {}) {
  const { ccx, ccy, crx, cry, hairlineY, H, browY } = G;
  const vol = hp.vol, rx = crx + vol, ry = cry + vol;
  const sideY = opts.sideY ?? hp.sideY;
  const aR = Math.asin(clamp((sideY - ccy) / ry, -1, 1)), aL = Math.PI - aR;
  const rec = hp.recede;
  const tY = hairlineY + H * 0.05 + rec * H * 0.16, cY = hairlineY - 0.3 + rec * H * 0.09;
  const fringe = opts.fringe || hp.st;
  ctx.moveTo(ccx + Math.cos(aL) * rx, ccy + Math.sin(aL) * ry);
  ctx.ellipse(ccx, ccy, rx, ry, 0, aL, aR + TAU, false);
  // right side inner edge up to temple
  const faceX = (y, s) => ccx + s * crx * Math.sqrt(Math.max(0, 1 - ((y - ccy) / cry) ** 2)) - s * 0.4;
  ctx.quadraticCurveTo(faceX(sideY, 1) + vol * .6, sideY + 2.2, faceX(sideY, 1) - 0.8, sideY - 1.6);
  ctx.quadraticCurveTo(faceX(tY + 3, 1) - 0.6, (sideY + tY) / 2, faceX(tY, 1) - 1.6, tY);
  const mx = hp.part;
  if (fringe === 'bowl') {
    const fy = browY - H * 0.035;
    ctx.lineTo(faceX(fy, 1) - 0.8, fy); ctx.quadraticCurveTo(mx, fy + 0.8, faceX(fy, -1) + 0.8, fy);
  } else if (fringe === 'swept' || fringe === 'shaggy') {
    ctx.bezierCurveTo(mx + crx * 0.4, cY + 1, mx + 2, cY + H * 0.03, mx - crx * 0.25, cY + H * 0.075);
    ctx.quadraticCurveTo(mx - crx * 0.6, cY + H * 0.1, faceX(tY + 3, -1) + 1.2, tY + 2.5);
  } else if (fringe === 'curly' || fringe === 'curlyF') {
    ctx.bezierCurveTo(mx + crx * 0.5, cY + 1.5, mx + crx * 0.2, cY + 2.5, mx, cY + 2);
    ctx.bezierCurveTo(mx - crx * 0.25, cY + 2.5, mx - crx * 0.55, cY + 1.5, faceX(tY, -1) + 1.6, tY);
  } else if (fringe === 'part') {
    ctx.bezierCurveTo(mx + crx * 0.55, cY + 2.4, mx + crx * 0.15, cY - 0.4, mx, cY - 1);
    ctx.bezierCurveTo(mx - crx * 0.15, cY - 0.4, mx - crx * 0.55, cY + 2.4, faceX(tY, -1) + 1.6, tY);
  } else {
    ctx.bezierCurveTo(mx + crx * 0.55, cY + 0.8 - rec * 2, mx + crx * 0.2, cY + 0.6, mx, cY + (rec > 0.3 ? 1.2 : 0.6));
    ctx.bezierCurveTo(mx - crx * 0.2, cY + 0.6, mx - crx * 0.55, cY + 0.8 - rec * 2, faceX(tY, -1) + 1.6, tY);
  }
  ctx.quadraticCurveTo(faceX(tY + 3, -1) + 0.6, (sideY + tY) / 2, faceX(sideY, -1) + 0.8, sideY - 1.6);
  ctx.quadraticCurveTo(faceX(sideY, -1) - vol * .6, sideY + 2.2, ccx + Math.cos(aL) * rx, sideY);
  ctx.closePath();
}

function hairFill(ctx, G, P) {
  ctx.fillStyle = radGrad(ctx, G.ccx - G.crx * 0.45, G.T + G.H * 0.1, 0.5, G.crx * 2.4, [[0, mix(P.hair, P.hairL, 0.4)], [0.35, shade(P.hair, -0.12)], [1, P.hairD]]);
  ctx.fill();
}

// A tapered, shaded lock of hair along a quadratic spine (optionally wavy).
function lock(ctx, x0, y0, qx, qy, x1, y1, w0, w1, base, hi, dark, hiAmt = 0.6, wave = 0, phase = 0) {
  const N = 14, Lp = [], Rp = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    let x = u * u * x0 + 2 * u * t * qx + t * t * x1, y = u * u * y0 + 2 * u * t * qy + t * t * y1;
    let dx = 2 * u * (qx - x0) + 2 * t * (x1 - qx), dy = 2 * u * (qy - y0) + 2 * t * (y1 - qy);
    const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    if (wave) { const o = Math.sin(t * Math.PI * 2.2 + phase) * wave * Math.min(1, t * 3); x += -dy * o; y += dx * o; }
    const w = lerp(w0,w1,Math.pow(t,.85))*.5 * Math.min(1,.12+t*4,.08+(1-t)*6);
    Lp.push([x - dy * w, y + dx * w]); Rp.push([x + dy * w, y - dx * w]);
  }
  ctx.beginPath(); ctx.moveTo(Lp[0][0], Lp[0][1]);
  for (let i = 1; i <= N; i++) ctx.lineTo(Lp[i][0], Lp[i][1]);
  for (let i = N; i >= 0; i--) ctx.lineTo(Rp[i][0], Rp[i][1]);
  ctx.closePath();
  const m = Math.round(N * 0.35), A = Lp[m], B = Rp[m];
  if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 0.05) { ctx.fillStyle = base; ctx.fill(); return; }
  const gr = ctx.createLinearGradient(A[0], A[1], B[0], B[1]);
  gr.addColorStop(0, dark); gr.addColorStop(0.28, base); gr.addColorStop(0.42, mix(base, hi, hiAmt)); gr.addColorStop(0.6, base); gr.addColorStop(1, dark);
  ctx.fillStyle = gr; ctx.fill();
}
function lockTones(P, rng, lit) {
  const base = mix(P.hair, P.hairD, rng.float(0, 0.35));
  return { base, hi: mix(P.hairL, '#fff8ec', 0.15), dark: mix(P.hairD, '#000', 0.2), amt: clamp(0.25 + lit * 0.55 + rng.float(-0.1, 0.1), 0, 0.85) };
}

function capLocks(ctx, G, P, hp, rng, fringe, sideY) {
  const { ccx, ccy, crx, cry, T, H, hairlineY, browY } = G;
  const vol = hp.vol, rx = crx + vol, ry = cry + vol, rec = hp.recede;
  const tY = hairlineY + H * 0.05 + rec * H * 0.16, cY = hairlineY - 0.3 + rec * H * 0.09;
  const mx = hp.part;
  const faceX = (y, s) => ccx + s * crx * Math.sqrt(Math.max(0, 1 - ((y - ccy) / cry) ** 2)) - s * 0.4;
  const topAt = (x) => ccy - ry * Math.sqrt(Math.max(0, 1 - ((x - ccx) / rx) ** 2));
  const tl = faceX(tY, -1) + 1.6, tr = faceX(tY, 1) - 1.6;
  const hairY = (x) => {
    const u = x<mx ? .5*clamp((x-tl)/(mx-tl),0,1) : .5+.5*clamp((x-mx)/(tr-mx),0,1);
    const par = 1 - (2 * u - 1) ** 2;
    if (fringe === 'bowl') return browY - H * 0.035 + par * 0.6;
    if (fringe === 'swept' || fringe === 'shaggy') return lerp(tY, cY + H * 0.09 * (1 - u) + 0.5, par) + (1 - u) * 1.5;
    if (fringe === 'part') return tY - (tY - (cY - 1)) * par + (1 - Math.abs(2 * u - 1)) * -0.5;
    if (fringe === 'curly' || fringe === 'curlyF') return tY - (tY - cY - 2) * par;
    return tY - (tY - cY) * par;
  };
  const partX = fringe === 'swept' ? mx + crx * 0.35 : mx;
  const wScale = 0.75 + vol * 0.18;
  const list = [];
  // side locks
  for (const s of [-1, 1]) {
    const n = 6;
    const outX = ccx + s * rx * Math.cos(Math.asin(clamp((sideY - ccy) / ry, -1, 1)));
    for (let i = 0; i < n; i++) {
      const k = (i + rng.float(0.15, 0.85)) / n;
      const tipx = lerp(faceX(sideY, s), outX, k), tipy = sideY - rng.float(-0.8, 2) - (1 - k) * 1.5;
      const rootx = lerp(partX, ccx + s * rx * 0.75, rng.float(0.25, 0.85)), rooty = topAt(rootx) + 1.4;
      const qx = (rootx + tipx) / 2 + s * (vol + 3.2) * (0.6 + k * 0.4), qy = (rooty + tipy) / 2 - 2.5;
      list.push({ z: 0, x0: rootx, y0: rooty, qx, qy, x1: tipx, y1: tipy, w0: rng.float(3, 4.6) * wScale, w1: rng.float(0.4, 1.2), lit: s < 0 ? 0.9 : 0.25 });
    }
  }
  // front locks toward the hairline / fringe
  const nF = fringe === 'bowl' ? 11 : 9;
  for (let i = 0; i < nF; i++) {
    const u = (i + rng.float(0.2, 0.8)) / nF;
    let tipx = lerp(tl - 0.5, tr + 0.5, u);
    if (fringe === 'swept') tipx -= (1 - u) * 1.5;
    const tipy = hairY(tipx) + rng.float(-0.3, 0.9);
    let rootx, rooty;
    if (fringe === 'part') { rootx = partX + Math.sign(tipx - partX || 1) * rng.float(0.2, 1.2); rooty = T - vol * 0.2 + 1.2; }
    else { rootx = lerp(partX, tipx, rng.float(0.15, 0.45)); rooty = topAt(rootx) + 1.3; }
    const dx = tipx - rootx;
    const qx = fringe === 'part' ? rootx + dx * 0.85 : (rootx + tipx) / 2 + dx * 0.2, qy = fringe === 'part' ? rooty - 0.5 : (rooty + tipy) / 2 - 1.5;
    const w0 = rng.float(3.2, 4.8) * wScale, w1 = fringe === 'bowl' ? w0 * 0.75 : rng.float(0.3, 1.1);
    list.push({ z: 1 + (1 - Math.abs(u - 0.5)), x0: rootx, y0: rooty, qx, qy, x1: tipx, y1: tipy, w0, w1, lit: clamp(1 - u * 1.1, 0.15, 1) });
  }
  list.sort((a, b) => a.z - b.z);
  const shag = fringe === 'shaggy' ? 1 : 0;
  for (const L of list) {
    const t = lockTones(P, rng, L.lit);
    lock(ctx, L.x0, L.y0, L.qx, L.qy, L.x1 + (shag ? rng.float(-1, 1) : 0), L.y1 + (shag ? rng.float(0, 1.5) : 0), L.w0, L.w1, t.base, t.hi, t.dark, t.amt);
  }
}

function strandsInCap(ctx, G, P, hp, rng, area) {
  const { ccx, ccy, crx, cry, T, H } = G;
  const px = hp.part + (hp.st === 'swept' ? crx * 0.35 : 0);
  const py = T - hp.vol * 0.5 + 1.5;
  const groups = [[], [], [], []];
  const n = Math.round(area * 0.9);
  for (let i = 0; i < n; i++) {
    const t = rng.next();
    const theta = lerp(Math.PI * 0.95, Math.PI * 2.05, t); // around the skull
    const rr = rng.float(0.92, 1.12);
    const ex = ccx + Math.cos(theta) * (crx + hp.vol) * rr, ey = ccy + Math.sin(theta) * (cry + hp.vol) * rr;
    const tx = ex, ty = Math.max(ey, hp.sideY - rng.float(0, 8));
    const sx = lerp(px, ex, rng.float(0, 0.25)), sy = lerp(py, ey, rng.float(0, 0.2));
    const nx = (sx + tx) / 2 + (tx - px) * 0.25, ny = (sy + ty) / 2 - Math.abs(tx - px) * 0.25 - 1;
    const tone = (Math.cos(theta) < -0.2 ? 2 : 0) + rng.int(0, 1);
    groups[tone].push([sx, sy, nx, ny, tx, ty]);
  }
  hairStrands(ctx, groups[0], P.hairD, 0.45, 0.32);
  hairStrands(ctx, groups[1], shade(P.hair, -0.2), 0.5, 0.3);
  hairStrands(ctx, groups[2], P.hairL, 0.45, 0.28);
  hairStrands(ctx, groups[3], shade(P.hairL, 0.25), 0.35, 0.22);
  // fringe strands toward the hairline
  const fr = [];
  for (let i = 0; i < 40; i++) {
    const x = ccx + rng.float(-crx, crx), y0 = T + rng.float(0, 2);
    const ty = G.hairlineY + rng.float(-1, 3) + (hp.st === 'bowl' ? H * 0.2 : 0) + (hp.st === 'swept' ? H * 0.05 : 0);
    const dx = hp.st === 'swept' ? -rng.float(2, 6) : (x - ccx) * 0.15;
    fr.push([x, y0, x + dx * 0.4, (y0 + ty) / 2, x + dx, ty]);
  }
  hairStrands(ctx, fr, P.hairD, 0.35, 0.3);
  hairStrands(ctx, fr.map(s => s.map((v, j) => j % 2 ? v : v - 0.5)), P.hairL, 0.3, 0.22);
  // sheen
  ctx.strokeStyle = rgba(P.hairL, 0.3 + (1 - lumOf(P.hair)) * 0.2); ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(ccx - 0.5, ccy, crx + hp.vol * 0.6, cry + hp.vol * 0.6, 0, Math.PI * 1.18, Math.PI * 1.42); ctx.stroke();
}

function curlyEdge(ctx, G, hp, rng) {
  // irregular clumps around the outer edge for curly hair
  const { ccx, ccy, crx, cry } = G;
  const rx = crx + hp.vol, ry = cry + hp.vol;
  const aR = Math.asin(clamp((hp.sideY - ccy) / ry, -1, 1)), aL = Math.PI - aR;
  for (let a = aL; a < aR + TAU; a += rng.float(0.2, 0.34)) {
    const k = rng.float(0.88, 0.98);
    const x = ccx + Math.cos(a) * rx * k, y = ccy + Math.sin(a) * ry * k, r = rng.float(1.2, 2.3);
    ctx.moveTo(x + r, y); ctx.ellipse(x, y, r, r * rng.float(0.75, 1), a, 0, TAU);
  }
}

function drawBackHair(ctx, G, P, rng) {
  if (G.hairMode === 'covered') return;
  const hp = hairParams(G); G.hp = hp;
  const { ccx, ccy, crx, cry, T, C, eyeY, H, female } = G;
  const st = hp.st;
  if (st === 'bun') {
    const bx = ccx + crx * 0.15, by = T - 1.5, br = 5.5;
    ctx.fillStyle = radGrad(ctx, bx - 2, by - 2, 0.3, br * 1.2, [[0, P.hairL], [0.5, P.hair], [1, P.hairD]]);
    ctx.beginPath(); ctx.ellipse(bx, by, br * 1.15, br * 0.9, 0, 0, TAU); ctx.fill();
    const s = []; for (let i = 0; i < 26; i++) { const a = rng.float(0, TAU); s.push([bx + Math.cos(a) * br * 0.9, by + Math.sin(a) * br * 0.7, bx + Math.cos(a + 1) * br * 0.5, by + Math.sin(a + 1) * br * 0.4, bx + Math.cos(a + 2) * br * 0.9, by + Math.sin(a + 2) * br * 0.7]); }
    hairStrands(ctx, s, P.hairD, 0.4, 0.3);
    inkOutline(ctx, c => c.ellipse(bx, by, br * 1.15, br * 0.9, 0, 0, TAU), 0.4, 0.4);
  }
  const longM = !female && st === 'long';
  if (hp.longF || longM || (female && st === 'braid')) {
    if (G.hairMode === 'top' && G.head === 'turban') return;
    const vol = hp.vol + 1.5, endY = female ? C + 26 : C + 14;
    const p = (c) => {
      // Start under the crown so the back layer only emerges by the ears.
      const root = T - hp.vol + 2;
      c.moveTo(ccx, root);
      c.bezierCurveTo(ccx + crx + vol, root, ccx + crx + vol + 3, eyeY, ccx + crx + vol + 2, C);
      c.bezierCurveTo(ccx + crx + vol + 2, C + 10, ccx + crx + 6, endY - 4, ccx + crx + 3, endY);
      c.lineTo(ccx - crx - 4, endY);
      c.bezierCurveTo(ccx - crx - 7, endY - 4, ccx - crx - vol - 3, C + 10, ccx - crx - vol - 3, C);
      c.bezierCurveTo(ccx - crx - vol - 4, eyeY, ccx - crx - vol, root, ccx, root);
      c.closePath();
    };
    ctx.beginPath(); p(ctx);
    ctx.fillStyle = linGrad(ctx, ccx - crx - 6, 0, ccx + crx + 6, 0, [[0, shade(P.hair, -0.25)], [0.5, shade(P.hair, -0.6)], [1, shade(P.hair, -0.5)]]);
    ctx.fill();
    const wavy = st === 'wavy' || hp.curly;
    for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) {
      const k = (i + rng.float(0.2, 0.8)) / 6;
      const x0 = ccx + sd * lerp(crx * 0.4, crx + vol, k), y0 = T + 2 + k * k * Math.max(6, (eyeY - T) * 0.8);
      const x1 = ccx + sd * lerp(crx * 0.6, crx + vol + 3, k) + rng.float(-1, 1), y1 = endY - rng.float(0, 5);
      const t = lockTones({ hair: shade(P.hair, -0.35), hairD: P.hairD, hairL: P.hair }, rng, sd < 0 ? 0.5 : 0.1);
      lock(ctx, x0, y0, x0 + sd * (vol + 3), (y0 + y1) / 2, x1, y1, rng.float(3.5, 5.5), rng.float(0.8, 2), t.base, t.hi, t.dark, t.amt, wavy ? 1.3 : 0, rng.float(0, 6));
    }
  }
  void ccy; void cry; void H;
}

function drawSideHair(ctx, G, P, rng) {
  if (G.hairMode === 'covered') return;
  const hp = G.hp || hairParams(G); G.hp = hp;
  const { ccx, crx, C, eyeY, T, H, female, hairlineY } = G;
  const st = hp.st;
  // long front curtains framing the face
  if (hp.longF || (!female && st === 'long')) {
    const endY = female ? C + 22 : C + 10;
    for (const s of [-1, 1]) {
      const far = s * G.sinT;
      const ox = ccx + s * (crx + hp.vol + 1 - 1.2*far);
      const p = (c) => {
        c.moveTo(ccx + s * crx * 0.55, hairlineY);
        c.bezierCurveTo(ox, hairlineY + 1, ox + s * 0.6, eyeY, ox, C - 4);
        if (st === 'wavy' || hp.curly) { c.quadraticCurveTo(ox + s * 2, C + 2, ox - s * 0.5, C + 6); c.quadraticCurveTo(ox - s * 3, C + 11, ox + s * 0.5, endY - 2); }
        else c.bezierCurveTo(ox + s * 0.5, C + 4, ox + s * 1.5, endY - 6, ox - s * 0.6, endY);
        c.bezierCurveTo(ox - s * 3, endY - 2, ox - s * 5, C + 6, ox - s * 5.2, C - 2);
        c.bezierCurveTo(ox - s * 5.5, eyeY + 4, ccx + s * crx * 0.8, eyeY - 2, ccx + s * crx * 0.55, hairlineY);
        c.closePath();
      };
      ctx.beginPath(); p(ctx); ctx.fillStyle = mix(P.hair, P.hairD, .5 + .6*Math.max(0,far)); ctx.fill();
      const wavy = st === 'wavy' || hp.curly;
      const n = 7;
      for (let i = 0; i < n; i++) {
        const k = (i + rng.float(0.2, 0.8)) / n; // 0 = inner (near face), 1 = outer
        const x0 = ccx + s * lerp(crx * 0.6, crx + hp.vol * 0.6, k), y0 = hairlineY + rng.float(-1, 2) + (1 - k) * 2 + k * k * Math.max(0, eyeY - hairlineY) * 0.7;
        const x1 = ox - s * lerp(4.5, 0, k) + rng.float(-0.8, 0.8), y1 = endY - rng.float(0, 4) - (1 - k) * 3;
        const qx = ox + s * (0.6 + k * 0.8), qy = lerp(y0, y1, 0.35);
        const t = lockTones(P, rng, s > 0 ? 0.15 : 0.55 + k * 0.3);
        lock(ctx, x0, y0, qx, qy, x1, y1, rng.float(2.6, 3.8), rng.float(0.5, 1.4), t.base, t.hi, t.dark, t.amt, wavy ? 1.2 : 0, rng.float(0, 6));
      }
      if (far > 0) { ctx.save(); ctx.beginPath(); p(ctx); ctx.clip(); ctx.fillStyle = rgba(P.hairD, far*.8); ctx.fillRect(0, 0, 100, 100); ctx.restore(); }
    }
  }
  // braids hanging in front of the shoulders
  const tie = P.c1;
  if (st === 'twinbraids' || st === 'braids') {
    for (const s of [-1, 1]) {
      const far = Math.max(0,s*G.sinT);
      const x = ccx + s*(crx + .5 - far*1.6);
      braid(ctx, [[x,eyeY], [x+s*1.5,C+2], [x+s*1.2,C+(female ? 22 : 16)]],
        (female ? 2.6 : 2.4)*(1-.52*far), P, rng.fork('b'+s), tie);
    }
  } else if (st === 'braid') {
    const x = ccx - crx - 0.5; braid(ctx, [[x, eyeY], [x - 1.2, C + 4], [x + 2.5, C + 24]], 3.2, P, rng.fork('b1'), tie);
  } else if (st === 'queue') {
    const x = ccx - crx - 1.2; braid(ctx, [[x, eyeY - 3], [x - 1.5, C], [x - 1, C + 14]], 2.4, P, rng.fork('q'), tie);
  }
  void T; void H;
}

function drawFrontHair(ctx, G, P, rng) {
  const hp = G.hp || hairParams(G); G.hp = hp;
  const { ccx, ccy, crx, cry, T, H, hairlineY } = G;
  if (G.hairMode === 'covered') return;
  const st = hp.st;
  if (st === 'shaved' || (hp.recede > 0.75 && !G.female)) {
    // shaved scalp or a bald crown with a fringe of hair over the ears
    ctx.save(); ctx.beginPath(); ctx.ellipse(ccx, ccy, crx + 0.2, cry + 0.2, 0, Math.PI, TAU); ctx.lineTo(ccx + crx, hairlineY + H * 0.12); ctx.lineTo(ccx - crx, hairlineY + H * 0.12); ctx.closePath(); ctx.clip();
    if (st === 'shaved') {
      const tint = mix(P.hair, '#556066', .4);
      ctx.fillStyle = linGrad(ctx,ccx,T,ccx,hairlineY+2,[[0,rgba(tint,.42)],[.72,rgba(tint,.25)],[1,rgba(tint,0)]]);
      ctx.fillRect(0, 0, 100, hairlineY + 2);
    }
    blob(ctx, ccx - crx * 0.35, T + H * 0.1, crx * 0.4, H * 0.06, '#ffffff', 0.25);
    ctx.restore();
    if (st !== 'shaved') {
      for (const s of [-1, 1]) {
        const p = (c) => {
          const x = ccx+s*crx, y = G.eyeY, w = hp.vol+.6;
          c.moveTo(x-s*2.4,G.browY-H*.11);
          c.bezierCurveTo(x+s*w,G.browY-H*.04,x+s*(w+.4),y-1,x+s*w,y+1.4);
          c.quadraticCurveTo(x+s*.4,y,x-s*1.7,y+3.6);
          c.bezierCurveTo(x-s*.8,y-1,x-s*.7,G.browY-2,x-s*2.4,G.browY-H*.11);
          c.closePath();
        };
        ctx.save(); ctx.beginPath(); p(ctx); ctx.fillStyle = P.hair; ctx.fill(); ctx.clip();
        const s2 = []; for (let i = 0; i < 25; i++) { const x = ccx + s * (crx + rng.float(-1, hp.vol)), y = rng.float(G.browY - H * 0.06, G.eyeY + H * 0.03); s2.push([x, y, x + s * 0.4, y + 1, x + s * 0.2, y + 2.2]); }
        hairStrands(ctx, s2, P.hairL, 0.5, 0.25); hairStrands(ctx, s2.map(a => a.map((v, j) => v + 0.3)), P.hairD, 0.5, 0.25);
        ctx.restore();
      }
    }
    return;
  }
  const fringe = G.female && ['long', 'wavy', 'braid', 'twinbraids', 'bun', 'crownbraid'].includes(st) ? 'part' : st === 'long' && !G.female ? 'part' : st === 'braids' || st === 'queue' ? 'plain' : st;
  const sideY = st === 'bun' || st === 'crownbraid' ? G.browY + 1 : hp.longF ? G.eyeY : hp.sideY;
  const path = (c) => capPath(c, G, hp, { fringe, sideY });
  // Cast onto skin before painting hair, following the actual recession and part.
  ctx.save(); ctx.beginPath(); facePath(ctx,G); ctx.clip();
  for (const offset of [1.55,.82,.36]) {
    ctx.save(); ctx.translate(.22*offset,offset); ctx.beginPath(); path(ctx);
    ctx.fillStyle = rgba(P.skinD,.12); ctx.fill(); ctx.restore();
  }
  ctx.restore();
  if (!hp.curly) {
    // base mass, then tapered locks (allowed to spill a little past the hairline for a soft edge)
    ctx.beginPath(); path(ctx); ctx.fillStyle = mix(P.hair, P.hairD, 0.55); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.ellipse(ccx, ccy, crx + hp.vol + 0.9, cry + hp.vol + 0.9, 0, 0, TAU); ctx.rect(0, ccy, 100, 60); ctx.clip();
    capLocks(ctx, G, P, hp, rng.fork('locks'), fringe, sideY);
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath(); path(ctx);
  if (hp.curly) { curlyEdge(ctx, G, hp, new RNG(hash(G.g.seed, 9))); hairFill(ctx, G, P); }
  ctx.clip();
  if (hp.curly) {
    // Keep the sweep from crown to temples visible under the curls.
    ctx.save(); ctx.globalAlpha = .45;
    capLocks(ctx, G, P, hp, rng.fork('locks'), fringe, sideY);
    ctx.restore();
    const r = rng.fork('curls'); const tones = [P.hairD, shade(P.hair, -0.15), P.hairL];
    for (let i = 0; i < 60; i++) {
      const x = r.float(ccx - crx - 4, ccx + crx + 4), y = r.float(T - 4, hp.sideY), rr = r.float(1.3, 2.4);
      ctx.fillStyle = radGrad(ctx, x - rr * 0.35, y - rr * 0.4, 0, rr * 1.1, [[0, rgba(P.hairL,.35)], [.42, rgba(P.hair,.22)], [.72, rgba(P.hairD,.32)], [1, rgba(P.hairD,0)]]);
      ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
    }
    for (let ti = 0; ti < 3; ti++) {
      ctx.strokeStyle = rgba(tones[ti], ti === 2 ? 0.45 : 0.6); ctx.lineWidth = 0.35; ctx.beginPath();
      for (let i = 0; i < 70; i++) {
        const x = r.float(ccx-crx-4,ccx+crx+4), y = r.float(T-4,hp.sideY);
        const rr = r.float(.7,1.6), a = r.float(0,TAU);
        ctx.moveTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);
        ctx.arc(x,y,rr,a,a+Math.PI*r.float(.55,1.1));
      }
      ctx.stroke();
    }
    blob(ctx, ccx - crx * 0.4, T + H * 0.06, crx * 0.5, H * 0.08, P.hairL, 0.3);
  } else strandsInCap(ctx, G, P, hp, rng, 70);
  // shade the far side and the crown edge
  ctx.fillStyle = linGrad(ctx, ccx - crx, 0, ccx + crx + hp.vol, 0, [[0, rgba(P.hairD, 0)], [0.6, rgba(P.hairD, 0.15)], [1, rgba(P.hairD, 0.55)]]);
  ctx.fillRect(0, 0, 100, 70);
  if (fringe === 'part') strokeLine(ctx, [[hp.part,hairlineY-1],[lerp(hp.part,ccx,.4),T+2],[ccx,T-1]],P.hairD,.5,.45);
  ctx.restore();
  if (hp.curly) inkOutline(ctx, path, .17, .28);
  if (st === 'crownbraid') {
    const pts = []; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.08 + i * 0.105); pts.push([ccx + Math.cos(a) * (crx + 0.8), ccy + Math.sin(a) * (cry * 0.82)]); }
    braid(ctx, pts, 3.2, P, rng.fork('cb'), null);
  }
}

// ---------------------------------------------------------------------------------------------
// Headwear
function clothBlock(ctx, path, base, G, rule) {
  ctx.save(); ctx.beginPath(); path(ctx);
  ctx.fillStyle = base; ctx.fill(rule || 'nonzero'); ctx.clip(rule || 'nonzero');
  ctx.fillStyle = linGrad(ctx, G.ccx - G.crx - 8, 0, G.ccx + G.crx + 8, 0, [[0, rgba(shade(base, 0.35), 0.55)], [0.45, rgba(base, 0)], [1, rgba(shade(base, -0.6), 0.6)]]);
  ctx.fillRect(0, 0, 100, 100);
  const light = shade(base,.66), shadow = shade(base,-.67);
  blob(ctx,G.ccx-G.crx*.48,G.T+2,G.crx*.65,7,light,.27,-.58);
  if (rule === 'evenodd' || G.head === 'keffiyeh') {
    // The veil gathers at the temples, then fans out over the shoulder.
    for (const s of [-1,1]) {
      for (let i=0;i<3;i++) {
        const pts = [[G.ccx+s*G.crx*(.38+.12*i),G.T-5],
          [G.ccx+s*(G.crx+.9*i),G.eyeY-5],
          [G.ccx+s*(G.crx-3+i*2.3),G.C-4],
          [G.ncx+s*G.shW*(.25+i*.18),G.C+29]];
        strokeLine(ctx,pts,shadow,.13,2.6);
        strokeLine(ctx,pts.map(([x,y])=>[x-.94,y]),light,.2,.82);
      }
    }
    for (let j=0;j<3;j++) {
      const y=G.C+5+j*3.4;
      const pts=[[G.ccx-G.crx,y-6],[G.ccx-4,y+1.5],[G.ccx+8,y+.5],[G.ccx+G.crx,y-5]];
      strokeLine(ctx,pts,shadow,.1,1.7);
      strokeLine(ctx,pts.map(([x,y])=>[x,y+1]),light,.13,.83);
    }
  } else if (['furCap','feltHat','khanHat','bonnet'].includes(G.head)) {
    for (const s of [-1,1]) {
      const pts=[[G.ccx+1,G.T-11],[G.ccx+s*G.crx*.46,G.T-3],[G.ccx+s*G.crx*.66,G.hairlineY]];
      strokeLine(ctx,pts,shadow,.33,.78);
      strokeLine(ctx,pts.map(([x,y])=>[x-.45,y]),light,.34,.32);
      ctx.save(); ctx.setLineDash([.62,1.1]); strokeLine(ctx,pts,light,.52,.24); ctx.restore();
    }
  }
}
// Both the dark lining and the opening must travel with a turning face.
// Leave room for the binding at the far temple even at maximum yaw.
function hoodOpening(G) {
  const { head, browY, H, C, hairlineY, hw } = G;
  if (head === 'coif') return [browY-H*.07,C+1.8,hw*.93];
  if (head === 'hood' || head === 'chaperon') return [hairlineY-1.5,C+2.5,hw*1.05];
  if (head === 'scarf') return [hairlineY+.5,C+3,hw];
  return [hairlineY+1.5,C+6,hw*1.06];
}
function hoodShape(G, top, side, drape, peak = 0) {
  const { ccx, crx, T, eyeY, C, ncx, shW, fx } = G;
  const [oTop,oBot,oW] = hoodOpening(G);
  const ocx = fx(0,.55), ocy = (oTop+oBot)/2, ory = (oBot-oTop)/2;
  const right = Math.max(ccx+crx+side,ocx+oW+2.8);
  const left = Math.min(ccx-crx-side,ocx-oW-2.8);
  return (c) => {
    c.moveTo(ccx + peak, T - top - peak * .5);
    c.bezierCurveTo(right+1, T-top, right+1.5, eyeY-6, right, eyeY+2);
    c.bezierCurveTo(right-.5, C-4, ncx+shW*.45, C+6, ncx+shW*.78, drape);
    c.bezierCurveTo(ncx+shW*.4, drape+5, ncx-shW*.4, drape+5, ncx-shW*.82, drape);
    c.bezierCurveTo(ncx-shW*.5, C+6, left+.5, C-4, left, eyeY+2);
    c.bezierCurveTo(left-1.5, eyeY-6, left-1, T-top, ccx+peak, T-top-peak*.5);
    c.closePath();
    c.moveTo(ocx+oW, ocy); c.ellipse(ocx, ocy, oW, ory, 0, 0, TAU); c.closePath();
  };
}
function drawHeadwearBack(ctx, G, P) {
  // A closed hood needs a lining, including the wedges between the jaw and neck.
  if (['scarf', 'veil', 'wimple', 'hood', 'chaperon', 'coif'].includes(G.head)) {
    const [top,bottom,width] = hoodOpening(G);
    const col = ['scarf','veil','wimple'].includes(G.head) ? veilColor(G, P) : G.head === 'coif' ? '#676868' : P.c0;
    ctx.fillStyle = radGrad(ctx, G.ncx, G.C, 0, G.hw, [[0, shade(col, -.85)], [1, shade(col, -.52)]]);
    ctx.beginPath();
    ctx.ellipse(G.fx(0,.55), (top+bottom)/2, width+.4, (bottom-top)/2+.4, 0, 0, TAU);
    ctx.fill();
  }
  if (G.head === 'veil' || G.head === 'wimple' || G.head === 'keffiyeh') {
    // fall of cloth behind the shoulders
    const { ccx, crx, T, C } = G;
    const col = G.head === 'keffiyeh' ? '#e6e0d2' : veilColor(G, P);
    ctx.beginPath(); ctx.moveTo(ccx - crx - 4, G.eyeY); ctx.bezierCurveTo(ccx - crx - 9, C + 6, ccx - crx - 12, C + 20, ccx - crx - 14, 103); ctx.lineTo(ccx + crx + 14, 103); ctx.bezierCurveTo(ccx + crx + 12, C + 20, ccx + crx + 9, C + 6, ccx + crx + 4, G.eyeY); ctx.closePath();
    ctx.fillStyle = shade(col, -0.35); ctx.fill();
    void T;
  }
}
function veilColor(G, P) {
  const c = G.o.culture;
  const opts = c === 'empire' ? ['#3a2a4a', '#5a2a5e', '#2b3b5c'] : c === 'west' ? ['#ece6d8', '#e7e1d4', '#c9c2b0'] : c === 'desert' ? ['#d8c39a', '#2f6e5a', '#a8452a', '#3b2a4a'] : ['#c8b27a', '#e3d6b4', '#b8442c'];
  return opts[wearPick(G.g, 'veilc', opts.length)];
}

function drawHeadwear(ctx, G, P, rng) {
  const h = G.head; if (h === 'none') return;
  const { ccx, ccy, crx, cry, T, H, hairlineY, browY, C, eyeY, fx, sinT } = G;
  const o = G.o;
  switch (h) {
    case 'hood': case 'chaperon': {
      const col = h === 'chaperon' ? shade(P.c0, -0.1) : mix(desat(P.c1, 0.5), '#5a4a3a', 0.45);
      const path = hoodShape(G, 3.5, 4.5, C + 20, h === 'hood' && ['west', 'forest'].includes(o.culture) ? 4 : 0);
      clothBlock(ctx, path, col, G, 'evenodd');
      const rimY=(hairlineY + C + 1) / 2;
      ctx.beginPath(); ctx.ellipse(fx(0,.55),rimY,G.hw*1.05+1.3,rimY-hairlineY+2.8,0,0,TAU);
      ctx.strokeStyle=rgba(shade(col,-.6),.55); ctx.lineWidth=1.3; ctx.stroke();
      ctx.setLineDash([.75,1.15]); ctx.strokeStyle=rgba(P.goldL,.65); ctx.lineWidth=.4; ctx.stroke();
      ctx.restore();
      inkOutline(ctx, path, 0.55, 0.5);
      // inner rim shadow on the face
      ctx.save(); ctx.beginPath(); ctx.ellipse(fx(0, 0.55), (hairlineY - 1.5 + C + 2.5) / 2, G.hw * 1.05, (C + 2.5 - hairlineY + 1.5) / 2, 0, 0, TAU);
      ctx.strokeStyle = rgba(P.skinD, 0.45); ctx.lineWidth = 2.6; ctx.stroke(); ctx.restore();
      break;
    }
    case 'coif': {
      const base = '#767e80';
      const path = hoodShape(G, 2.6, 2.8, C + 18);
      ctx.save(); ctx.beginPath(); path(ctx); ctx.fillStyle = base; ctx.fill('evenodd'); ctx.clip('evenodd');
      mailTexture(ctx, 10, T - 5, 92, 100, base, 1.15);
      ctx.fillStyle = linGrad(ctx, ccx - crx - 6, 0, ccx + crx + 6, 0, [[0, rgba('#eef2f2', 0.35)], [0.45, rgba(base, 0)], [1, rgba('#101416', 0.6)]]); ctx.fillRect(0, 0, 100, 100);
      blob(ctx, ccx - crx * 0.5, T + 3, crx * 0.6, 5, '#ffffff', 0.25);
      ctx.restore();
      inkOutline(ctx, path, 0.6, 0.5);
      ctx.save(); ctx.beginPath(); ctx.ellipse(fx(0, 0.55), (browY - H * 0.07 + C + 1.8) / 2, G.hw * 0.93, (C + 1.8 - browY + H * 0.07) / 2, 0, 0, TAU);
      ctx.strokeStyle = '#4a3322'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = rgba(P.skinD, 0.35); ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
      break;
    }
    case 'veil': case 'wimple': case 'scarf': {
      const col = veilColor(G, P);
      if (h === 'wimple') {
        const p = (c) => { const jl = fx(-G.jawW / G.hw * 1.02, 0.5), jr = fx(G.jawW / G.hw * 1.02, 0.5); c.moveTo(jl - 1, eyeY + 3); c.bezierCurveTo(jl - 0.5, G.jawY, fx(-0.4, 0.95), C + 0.8, fx(0, 1.02), C + 0.8); c.bezierCurveTo(fx(0.4, 0.95), C + 0.8, jr + 0.5, G.jawY, jr + 1, eyeY + 3); c.lineTo(G.ncx + G.neckW * 3.4, G.baseY + 10); c.lineTo(G.ncx - G.neckW * 3.4, G.baseY + 10); c.closePath(); };
        clothBlock(ctx, p, '#ece6da', G); ctx.restore(); inkOutline(ctx, p, 0.45, 0.45);
      }
      const isScarf = h === 'scarf';
      const [openTop,openBottom,openW] = hoodOpening(G), openH = (openBottom-openTop)/2;
      const path = hoodShape(G, isScarf ? 2.6 : 3.4, isScarf ? 3 : 4.2, isScarf ? C + 12 : C + 24);
      clothBlock(ctx, path, col, G, 'evenodd');
      // embroidered edge
      const thread = o.culture === 'desert' || o.culture === 'empire' ? P.gold : P.c1;
      ctx.beginPath(); ctx.ellipse(fx(0, 0.55), openTop + openH, openW + 1.1, openH + 1.1, 0, 0, TAU);
      ctx.strokeStyle = rgba(thread, .9); ctx.lineWidth = 1.1; ctx.stroke();
      ctx.setLineDash([.55, 1.1]); ctx.strokeStyle = rgba(shade(thread, .84), .8); ctx.lineWidth = .32; ctx.stroke();
      ctx.restore();
      inkOutline(ctx, path, 0.5, 0.45);
      if (o.culture === 'forest' && isScarf) { const kx = fx(0.1, 1), ky = C + 3.5; ctx.fillStyle = shade(col, -0.15); ctx.beginPath(); ctx.ellipse(kx, ky, 2, 1.4, 0.3, 0, TAU); ctx.fill(); inkOutline(ctx, c => c.ellipse(kx, ky, 2, 1.4, 0.3, 0, TAU), 0.5, 0.35); }
      if (o.attire.tier >= 5 && !isScarf) circlet(ctx, G, P, hairlineY + 1.8, false);
      break;
    }
    case 'keffiyeh': {
      const red = wearChance(G.g, 'kred', 0.5);
      const col = '#ebe5d6';
      const ocx = fx(0, 0.55);
      const path = (c) => {
        c.moveTo(ccx, T - 3.5);
        c.bezierCurveTo(ccx + crx + 5, T - 3.5, ccx + crx + 6, eyeY - 4, ccx + crx + 5, eyeY + 3);
        c.bezierCurveTo(ccx + crx + 6, C, G.ncx + G.shW * 0.55, C + 10, G.ncx + G.shW * 0.72, C + 24);
        c.lineTo(G.ncx + G.neckW * 1.6, C + 24); c.bezierCurveTo(G.ncx + G.neckW * 1.2, C + 10, ocx + G.hw * 1.0, C - 2, ocx + G.hw * 1.0, eyeY);
        c.bezierCurveTo(ocx + G.hw * 0.95, hairlineY + 1, ocx - G.hw * 0.95, hairlineY + 1, ocx - G.hw * 1.05, eyeY);
        c.bezierCurveTo(ocx - G.hw * 1.05, C - 2, G.ncx - G.neckW * 1.2, C + 10, G.ncx - G.neckW * 1.6, C + 24);
        c.lineTo(G.ncx - G.shW * 0.76, C + 24); c.bezierCurveTo(G.ncx - G.shW * 0.6, C + 10, ccx - crx - 6, C, ccx - crx - 5, eyeY + 3);
        c.bezierCurveTo(ccx - crx - 6, eyeY - 4, ccx - crx - 5, T - 3.5, ccx, T - 3.5); c.closePath();
      };
      clothBlock(ctx, path, col, G);
      if (red) { ctx.save(); ctx.translate(50, 50); ctx.rotate(Math.PI / 4); ctx.strokeStyle = rgba('#8a2f22', 0.5); ctx.lineWidth = 0.35; ctx.beginPath(); for (let i = -70; i < 70; i += 1.8) { ctx.moveTo(i, -70); ctx.lineTo(i, 70); ctx.moveTo(-70, i); ctx.lineTo(70, i); } ctx.stroke(); ctx.restore(); }
      ctx.restore();
      inkOutline(ctx, path, 0.5, 0.45);
      // agal cords
      for (const dy of [0, 1.7]) { ctx.beginPath(); ctx.ellipse(ccx + sinT * 2, hairlineY - 2.2 - dy, crx + 4.2, 2.6, 0, Math.PI * 0.98, Math.PI * 2.02); ctx.strokeStyle = '#17120f'; ctx.lineWidth = 1.25; ctx.stroke(); ctx.strokeStyle = rgba('#7a7068', 0.6); ctx.lineWidth = 0.3; ctx.stroke(); }
      break;
    }
    case 'turban': case 'turbanRoyal': {
      const col = h === 'turbanRoyal' ? '#efe6d2' : ['#e9e1cf', '#d8c39a', P.c0, '#ece6da', '#2f6e5a'][wearPick(G.g, 'turc', 5)];
      const bY = hairlineY + 2.6, top = Math.max(4.6, T - H * (h === 'turbanRoyal' ? .3 : .24));
      const path = (c) => {
        c.moveTo(ccx - crx - 2.6, bY + 1.5);
        c.bezierCurveTo(ccx - crx - 7, bY - H * 0.14, ccx - crx * 0.95, top, ccx + 1, top - 0.5);
        c.bezierCurveTo(ccx + crx * 1.05, top, ccx + crx + 7, bY - H * 0.14, ccx + crx + 2.6, bY + 1.5);
        c.bezierCurveTo(ccx + crx * 0.4, bY - 2.4, ccx - crx * 0.4, bY - 2.4, ccx - crx - 2.6, bY + 1.5); c.closePath();
      };
      clothBlock(ctx, path, col, G);
      // wraps
      for (let i = 0; i < 6; i++) {
        const y = bY - 1 - i * (bY - top) / 6.2, w = crx + 6 - Math.abs(i - 2) * 1.1;
        const pts = [[ccx - w, y + 1.5 + i * 0.3], [ccx - w * 0.2, y - 2.2], [ccx + w * 0.6, y - 2.6 + i * 0.4], [ccx + w, y - 4 + i * 0.6]];
        strokeLine(ctx, pts, shade(col, -0.5), 0.45, 1.1);
        strokeLine(ctx, pts.map(([x, yy]) => [x, yy - 1]), shade(col, 0.35), 0.5, 0.6);
      }
      ctx.restore();
      inkOutline(ctx, path, 0.5, 0.45);
      if (h === 'turbanRoyal' || o.attire.tier >= 5) jewel(ctx, ccx + sinT * 4, bY - H * 0.1, h === 'turbanRoyal' ? 2.4 : 1.6, '#7a1f1f', P, h === 'turbanRoyal', rng);
      break;
    }
    case 'feltHat': case 'khanHat': {
      const royal = h === 'khanHat';
      const felt = royal ? P.c0 : ['#e3d9c2', '#c8b48a', P.c1, '#7a3424'][wearPick(G.g, 'feltc', 4)];
      const bY = hairlineY + 0.5, top = Math.max(royal ? 6.8 : 4.6, T - H * (royal ? .24 : .28));
      const crown = (c) => { c.moveTo(ccx - crx - 1, bY - 1); c.bezierCurveTo(ccx - crx - 1.5, bY - H * 0.2, ccx - crx * 0.5, top + 1, ccx + 2, top); c.bezierCurveTo(ccx + crx * 0.6, top + 1, ccx + crx + 1.5, bY - H * 0.2, ccx + crx + 1, bY - 1); c.closePath(); };
      clothBlock(ctx, crown, felt, G);
      if (royal) for (let i = -2; i <= 2; i++) strokeLine(ctx, [[ccx + i * crx * 0.4, bY], [ccx + i * crx * 0.18 + 1, top + 2]], P.gold, 0.8, 0.6);
      ctx.restore(); inkOutline(ctx, crown, 0.5, 0.45);
      const brimC = royal ? '#5a4430' : ['#4a3a2a', '#6b5038', shade(felt, -0.3)][wearPick(G.g, 'brim', 3)];
      if (royal || wearChance(G.g, 'furbrim', 0.6)) furBand(ctx, [[ccx - crx - 3, bY - 0.5], [ccx - crx * 0.3, bY - 2.6], [ccx + crx * 0.5, bY - 2.6], [ccx + crx + 3, bY - 0.5]], 3.3, brimC, rng.fork('brim'));
      else {
        const brim = (c) => { c.moveTo(ccx - crx - 3.5, bY + 0.5); c.lineTo(ccx - crx - 2.5, bY - 5); c.quadraticCurveTo(ccx, bY - 6.5, ccx + crx + 2.5, bY - 5); c.lineTo(ccx + crx + 3.5, bY + 0.5); c.quadraticCurveTo(ccx, bY - 1.5, ccx - crx - 3.5, bY + 0.5); c.closePath(); };
        clothBlock(ctx, brim, brimC, G); ctx.restore(); inkOutline(ctx, brim, 0.5, 0.45);
        strokeLine(ctx, [[ccx + 1, bY - 6], [ccx + 1.2, bY - 1]], shade(brimC, -0.5), 0.8, 0.5);
      }
      if (royal) jewel(ctx, ccx + 2, top - 0.5, 1.6, '#2e4a6b', P, true, rng);
      else { ctx.fillStyle = P.c1; ctx.beginPath(); ctx.arc(ccx + 2, top - 0.6, 1.1, 0, TAU); ctx.fill(); }
      break;
    }
    case 'furCap': {
      const cloth = ['#7a1f1f', P.c0, '#3f5a2e', '#2e4a6b'][wearPick(G.g, 'capc', 4)];
      const bY = hairlineY + 0.6, top = Math.max(4.6, T - H * .13);
      const dome = (c) => { c.moveTo(ccx - crx - 1, bY - 2); c.bezierCurveTo(ccx - crx - 1, top + 2, ccx - crx * 0.3, top, ccx + 1, top); c.bezierCurveTo(ccx + crx * 0.5, top, ccx + crx + 1, top + 3, ccx + crx + 1, bY - 2); c.closePath(); };
      clothBlock(ctx, dome, cloth, G); ctx.restore(); inkOutline(ctx, dome, 0.5, 0.45);
      const furC = ['#5a4430', '#7a6450', '#3a2e24', '#9a8a74'][wearPick(G.g, 'furc', 4)];
      furBand(ctx, [[ccx - crx - 2.6, bY - 0.6], [ccx - crx * 0.4, bY - 2.4], [ccx + crx * 0.5, bY - 2.4], [ccx + crx + 2.6, bY - 0.6]], 3.8, furC, rng.fork('fur'));
      break;
    }
    case 'bonnet': {
      const col = ['#2e3a5a', '#2f5e3a', '#3a3a3a', '#6b2a2a'][wearPick(G.g, 'bonc', 4)];
      const bY = hairlineY + 0.3;
      const p = (c) => { c.ellipse(ccx + 3, T + 1.5, crx + 5.5, 5.5, -0.1, 0, TAU); };
      clothBlock(ctx, p, col, G); blob(ctx, ccx - 3, T - 1, crx * 0.6, 2.6, '#ffffff', 0.15); ctx.restore(); inkOutline(ctx, p, 0.55, 0.45);
      const band = (c) => { c.moveTo(ccx - crx - 0.5, bY); c.quadraticCurveTo(ccx, bY - 3.5, ccx + crx + 0.5, bY); c.lineTo(ccx + crx + 0.3, bY - 2.4); c.quadraticCurveTo(ccx, bY - 5.8, ccx - crx - 0.3, bY - 2.4); c.closePath(); };
      clothBlock(ctx, band, shade(col, -0.25), G);
      for (let x = ccx - crx; x < ccx + crx; x += 2.4) { ctx.fillStyle = rgba(P.c1, 0.7); ctx.fillRect(x, bY - 4.5, 1.2, 1.2); }
      ctx.restore(); inkOutline(ctx, band, 0.5, 0.4);
      // feather
      strokeLine(ctx, [[ccx + crx * 0.6, bY - 4], [ccx + crx + 3, T - 4], [ccx + crx + 5, T - 10]], '#e9e3d6', 0.9, 1.4);
      strokeLine(ctx, [[ccx + crx * 0.6, bY - 4], [ccx + crx + 3, T - 4], [ccx + crx + 5, T - 10]], '#6b6358', 0.6, 0.3);
      break;
    }
    case 'circlet': circlet(ctx, G, P, hairlineY + 1.4, false); break;
    case 'headband': {
      const y = hairlineY + 1.2, w = crx + 0.6;
      ctx.save(); ctx.beginPath(); ctx.ellipse(ccx + sinT * 2, y, w, 2.4, 0, Math.PI * 1.0, Math.PI * 2.0); ctx.strokeStyle = P.c1; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = rgba(P.goldL, 0.8); ctx.lineWidth = 0.35; ctx.setLineDash && ctx.setLineDash([0.8, 0.8]); ctx.stroke(); ctx.setLineDash && ctx.setLineDash([]);
      ctx.restore();
      for (const s of [-1, 1]) { const x = ccx + s * crx * 0.98, yy = y + 2; ctx.strokeStyle = rgba(P.goldD, 0.9); ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(x, yy - 1); ctx.lineTo(x, yy + 4); ctx.stroke(); ctx.fillStyle = P.goldL; ctx.beginPath(); ctx.arc(x, yy + 4.5, 0.9, 0, TAU); ctx.fill(); }
      break;
    }
    case 'crown': crown(ctx, G, P, rng); break;
    case 'diadem': {
      // domed imperial cap with a jewelled band and hanging pearl strings
      const bY = hairlineY + 0.8, top = T - H * 0.16;
      const dome = (c) => { c.moveTo(ccx - crx - 0.5, bY - 1); c.bezierCurveTo(ccx - crx - 0.5, top + 3, ccx - crx * 0.4, top, ccx + 1, top); c.bezierCurveTo(ccx + crx * 0.5, top, ccx + crx + 0.5, top + 3, ccx + crx + 0.5, bY - 1); c.closePath(); };
      clothBlock(ctx, dome, '#5a2a5e', G); ctx.restore(); inkOutline(ctx, dome, 0.5, 0.45);
      strokeLine(ctx, [[ccx + 1, top], [ccx + 1, bY - 2]], P.gold, 0.9, 1.2);
      circlet(ctx, G, P, bY, true);
      for (const s of [-1, 1]) {
        const x = ccx + s * crx * 0.96;
        for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#efe6d2' : P.goldL; ctx.beginPath(); ctx.arc(x + s * 0.2, bY + 1.5 + i * 1.6, 0.65, 0, TAU); ctx.fill(); }
        jewel(ctx, x + s * 0.2, bY + 11.5, 1.1, s < 0 ? '#7a1f1f' : '#2e4a6b', P, false, rng);
      }
      ctx.beginPath(); ctx.moveTo(ccx + 1, top - 3.2); ctx.lineTo(ccx + 1, top - 0.6); ctx.moveTo(ccx - 0.3, top - 2); ctx.lineTo(ccx + 2.3, top - 2); ctx.strokeStyle = P.goldL; ctx.lineWidth = 0.7; ctx.stroke();
      break;
    }
  }
  void ccy; void cry;
}

function jewel(ctx, x, y, r, col, P, plume, rng) {
  if (plume) {
    const st = [];
    for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + 0.35 + rng.float(-0.35, 0.35); const L = Math.min(y - 2.2, r * 5) * rng.float(.6, 1); st.push([x, y - r * 0.5, x + Math.cos(a) * L * 0.5 - 0.6, y + Math.sin(a) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L]); }
    hairStrands(ctx, st, '#f2eee4', 0.85, 0.45); hairStrands(ctx, st, '#8a8478', 0.3, 0.15);
  }
  ctx.fillStyle = radGrad(ctx, x - r * 0.3, y - r * 0.3, 0, r * 1.5, [[0, P.goldL], [0.6, P.gold], [1, P.goldD]]);
  ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, TAU); ctx.fill();
  ctx.fillStyle = radGrad(ctx, x - r * 0.25, y - r * 0.3, 0, r, [[0, shade(col, 0.5)], [0.6, col], [1, shade(col, -0.5)]]);
  ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba('#fff', 0.8); ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.22, 0, TAU); ctx.fill();
}

function circlet(ctx, G, P, y, heavy) {
  const { ccx, crx, sinT } = G;
  const w = crx + (heavy ? 1.2 : 0.4), bh = heavy ? 2.2 : 0.9;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(ccx + sinT * 2, y, w, 2.6, 0, Math.PI * 0.98, Math.PI * 2.02);
  ctx.strokeStyle = P.goldD; ctx.lineWidth = bh + 0.6; ctx.stroke();
  ctx.strokeStyle = linGrad(ctx, ccx - w, 0, ccx + w, 0, [[0, P.goldL], [0.4, P.gold], [1, P.goldD]]); ctx.lineWidth = bh; ctx.stroke();
  ctx.restore();
  const gx = ccx + sinT * 4, gy = y - 2.6;
  const gems = heavy ? [-0.6, -0.3, 0, 0.3, 0.6] : [0];
  for (const t of gems) { const x = gx + t * w, yy = gy + Math.abs(t) * 1.6 + 0.2; ctx.fillStyle = Math.abs(t) < 0.1 ? '#7a1f1f' : '#2e4a6b'; ctx.beginPath(); ctx.arc(x, yy, heavy ? 0.85 : 0.75, 0, TAU); ctx.fill(); ctx.fillStyle = rgba('#fff', 0.7); ctx.beginPath(); ctx.arc(x - 0.2, yy - 0.25, 0.22, 0, TAU); ctx.fill(); }
}

function crown(ctx, G, P, rng) {
  const { ccx, crx, hairlineY, H, sinT } = G;
  const y = hairlineY + 0.4, w = crx + 1.6, bandH = 3.2;
  const cx = ccx + sinT * 2;
  const ptsY = (t) => y - 2.4 * Math.sqrt(Math.max(0, 1 - t * t)); // top edge of band follows head curvature
  const body = (c) => {
    c.moveTo(cx - w, y + 0.5);
    const tips = [-0.92, -0.5, 0, 0.5, 0.92];
    let prev = -1;
    for (const t of tips) {
      const mid = (prev + t) / 2;
      c.lineTo(cx + mid * w, ptsY(mid) - bandH);
      const tipH = (t === 0 ? 7 : Math.abs(t) > 0.8 ? 4 : 5.6) * (H / 50);
      c.lineTo(cx + (t - 0.08) * w, ptsY(t) - bandH - tipH * 0.55);
      c.quadraticCurveTo(cx + t * w, ptsY(t) - bandH - tipH * 1.15, cx + (t + 0.08) * w, ptsY(t) - bandH - tipH * 0.55);
      prev = t;
    }
    c.lineTo(cx + w, ptsY(1) - bandH); c.lineTo(cx + w, y + 0.5);
    c.quadraticCurveTo(cx, y - 2.2, cx - w, y + 0.5); c.closePath();
  };
  ctx.save(); ctx.beginPath(); body(ctx);
  ctx.fillStyle = linGrad(ctx, cx - w, y - 8, cx + w, y, [[0, P.goldL], [0.35, P.gold], [0.75, P.goldD], [1, '#4a3410']]);
  ctx.fill(); ctx.clip();
  strokeLine(ctx, [[cx - w, y - bandH * 0.15], [cx, y - 2.6], [cx + w, y - bandH * 0.15]], '#4a3410', 0.6, 0.4);
  strokeLine(ctx, [[cx - w, y - bandH - 0.6], [cx, y - bandH - 2.6], [cx + w, y - bandH - 0.6]], P.goldD, 0.7, 0.45);
  blob(ctx, cx - w * 0.5, y - bandH - 1, w * 0.4, 2, '#fff6d0', 0.4);
  ctx.restore();
  inkOutline(ctx, body, 0.6, 0.45);
  for (const t of [-0.92, -0.5, 0, 0.5, 0.92]) { const tipH = (t === 0 ? 7 : Math.abs(t) > 0.8 ? 4 : 5.6) * (H / 50); ctx.fillStyle = '#efe6d2'; ctx.beginPath(); ctx.arc(cx + t * w, ptsY(t) - bandH - tipH * 1.05, 0.6, 0, TAU); ctx.fill(); }
  const gems = ['#7a1f1f', '#2e4a6b', '#3f6f63'];
  [-0.62, -0.2, 0.2, 0.62].forEach((t, i) => jewel(ctx, cx + t * w, y - 1.4 - Math.sqrt(1 - t * t) * 1.2, 0.7, gems[i % 3], P, false, rng));
}

// ---------------------------------------------------------------------------------------------

function drawDeath(ctx, G, P) {
  ctx.save();
  ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.globalAlpha = 0.85; ctx.fillRect(0, 0, 100, 100);
  ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 1; ctx.fillStyle = '#b8aa92'; ctx.fillRect(0, 0, 100, 100);
  ctx.restore();
  // black mourning ribbon across the corner
  ctx.save(); ctx.translate(79, 11); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#15130f'; ctx.fillRect(-30, -3.2, 60, 6.4);
  ctx.strokeStyle = rgba('#5a5048', 0.6); ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(-30, -2.4); ctx.lineTo(30, -2.4); ctx.moveTo(-30, 2.4); ctx.lineTo(30, 2.4); ctx.stroke();
  ctx.restore();
}

export const PORTRAIT_INFO = { hairStylesMale: HAIR_M, hairStylesFemale: HAIR_F, beards: BEARDS, eyeColors: EYE };
