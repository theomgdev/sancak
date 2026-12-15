// Procedural canvas textures for the campaign map (generated once, deterministic).
// One 1024x1024 atlas of 4x4 tiles. Tiles are mostly light/grey detail maps that get
// multiplied by per-vertex colours, so one tile serves every culture's palette.
// Safe to import in Node: canvases are only created when getAtlasTexture() is called
// and a DOM exists; otherwise a 1x1 white DataTexture is returned.

import * as THREE from '../vendor/three.module.js';
import { RNG } from '../core/rng.js';

export const ATLAS_GRID = 4;
const TILE_NAMES = [
  'white', 'stone', 'plaster', 'wood',
  'tile', 'slate', 'thatch', 'felt',
  'turf', 'mud', 'cloth', 'cobble',
  'timber', 'copper', 'ashlar', 'logs',
];
const PAD = 6 / 1024; // keep sampling away from tile edges
export const ATLAS = {};
TILE_NAMES.forEach((n, i) => {
  const cx = i % ATLAS_GRID, cy = Math.floor(i / ATLAS_GRID);
  const s = 1 / ATLAS_GRID;
  // three flips canvas textures (flipY=true): v=0 is the bottom of the canvas.
  const y0 = 1 - (cy + 1) * s;
  ATLAS[n] = n === 'white' ? [0, 0, 0, 0] : [cx * s + PAD, y0 + PAD, s - 2 * PAD, s - 2 * PAD];
});

let _atlas = null;
let _whiteTex = null;

function whiteTexture() {
  if (_whiteTex) return _whiteTex;
  const d = new Uint8Array([255, 255, 255, 255]);
  _whiteTex = new THREE.DataTexture(d, 1, 1, THREE.RGBAFormat);
  _whiteTex.needsUpdate = true;
  return _whiteTex;
}

export function hasDOM() { return typeof document !== 'undefined' && typeof document.createElement === 'function'; }

function makeCanvas(w, h) {
  if (!hasDOM()) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c;
}

// --- tile painters (draw into ctx at 0..S) ------------------------------------
function speckle(ctx, rng, S, n, a0, a1, light = false, sz = 2) {
  for (let i = 0; i < n; i++) {
    const v = light ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${rng.float(a0, a1).toFixed(3)})`;
    const s = rng.float(0.5, sz);
    ctx.fillRect(rng.next() * S, rng.next() * S, s, s);
  }
}
function base(ctx, S, g) { ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(0, 0, S, S); }

const PAINTERS = {
  white(ctx, S) { base(ctx, S, 255); },
  stone(ctx, S, rng) { // rubble courses
    base(ctx, S, 210);
    let y = 0;
    while (y < S) {
      const h = rng.int(18, 30); let x = -rng.int(0, 30);
      while (x < S) {
        const w = rng.int(22, 48); const g = rng.int(175, 240);
        ctx.fillStyle = `rgb(${g},${g - 3},${g - 8})`;
        ctx.fillRect(x + 2, y + 2, w - 3, h - 3);
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x + 2, y + 2, w - 3, 2);
        x += w;
      }
      ctx.fillStyle = 'rgba(40,35,30,0.55)'; ctx.fillRect(0, y, S, 2);
      y += h;
    }
    speckle(ctx, rng, S, 2500, 0.05, 0.2);
  },
  ashlar(ctx, S, rng) { // regular cut blocks
    base(ctx, S, 225);
    const bh = 32, bw = 64;
    for (let r = 0; r < S / bh; r++) for (let c = -1; c < S / bw + 1; c++) {
      const g = rng.int(200, 245); const off = (r % 2) * bw / 2;
      ctx.fillStyle = `rgb(${g},${g - 2},${g - 6})`; ctx.fillRect(c * bw + off + 1, r * bh + 1, bw - 2, bh - 2);
    }
    ctx.fillStyle = 'rgba(60,50,40,0.5)';
    for (let r = 0; r <= S / bh; r++) ctx.fillRect(0, r * bh - 1, S, 2);
    speckle(ctx, rng, S, 1800, 0.04, 0.15);
  },
  plaster(ctx, S, rng) {
    base(ctx, S, 236);
    for (let i = 0; i < 90; i++) { // stains / patches
      ctx.fillStyle = `rgba(${rng.int(120, 180)},${rng.int(110, 160)},90,${rng.float(0.03, 0.08).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(rng.next() * S, rng.next() * S, rng.float(6, 40), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(70,55,40,0.12)'; ctx.fillRect(0, S - 26, S, 26); // damp base
    speckle(ctx, rng, S, 3000, 0.03, 0.12);
  },
  timber(ctx, S, rng) { // timber framing over plaster
    PAINTERS.plaster(ctx, S, rng);
    ctx.fillStyle = 'rgb(70,48,32)';
    ctx.fillRect(0, 0, S, 14); ctx.fillRect(0, S - 16, S, 16); ctx.fillRect(0, S / 2 - 6, S, 12);
    for (let x = 0; x < S; x += 64) ctx.fillRect(x, 0, 12, S);
    ctx.strokeStyle = 'rgb(70,48,32)'; ctx.lineWidth = 10;
    for (let x = 0; x < S; x += 128) { ctx.beginPath(); ctx.moveTo(x, S / 2); ctx.lineTo(x + 64, S); ctx.stroke(); }
  },
  wood(ctx, S, rng) { // vertical planks
    base(ctx, S, 200);
    for (let x = 0; x < S; x += 22) {
      const g = rng.int(160, 225); ctx.fillStyle = `rgb(${g},${g - 8},${g - 20})`; ctx.fillRect(x, 0, 20, S);
      for (let k = 0; k < 14; k++) { ctx.fillStyle = 'rgba(60,40,20,0.12)'; ctx.fillRect(x + rng.int(2, 17), 0, 1, S); }
      if (rng.chance(0.5)) { ctx.fillStyle = 'rgba(50,30,15,0.4)'; ctx.beginPath(); ctx.arc(x + 10, rng.next() * S, 2.5, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(30,20,10,0.6)'; ctx.fillRect(x + 20, 0, 2, S);
    }
  },
  logs(ctx, S, rng) { // horizontal logs
    base(ctx, S, 190);
    for (let y = 0; y < S; y += 21) {
      const g = rng.int(165, 215);
      const grd = ctx.createLinearGradient(0, y, 0, y + 21);
      grd.addColorStop(0, `rgb(${g - 50},${g - 60},${g - 70})`); grd.addColorStop(0.4, `rgb(${g},${g - 10},${g - 25})`); grd.addColorStop(1, `rgb(${g - 70},${g - 80},${g - 90})`);
      ctx.fillStyle = grd; ctx.fillRect(0, y, S, 21);
    }
    speckle(ctx, rng, S, 1200, 0.05, 0.15);
  },
  tile(ctx, S, rng) { // curved clay tiles, rows
    base(ctx, S, 200);
    const rw = 18, rh = 26;
    for (let r = 0; r < S / rh + 1; r++) for (let c = -1; c < S / rw + 1; c++) {
      const g = rng.int(195, 250); const x = c * rw + (r % 2) * rw / 2, y = r * rh;
      const grd = ctx.createLinearGradient(x, 0, x + rw, 0);
      grd.addColorStop(0, `rgb(${g - 60},${g - 65},${g - 70})`); grd.addColorStop(0.5, `rgb(${g},${g - 5},${g - 10})`); grd.addColorStop(1, `rgb(${g - 70},${g - 75},${g - 80})`);
      ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(x + rw / 2, y + rh / 2, rw / 2, rh * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
    speckle(ctx, rng, S, 1500, 0.05, 0.15);
  },
  slate(ctx, S, rng) {
    base(ctx, S, 170);
    const rh = 20;
    for (let r = 0; r < S / rh; r++) {
      let x = -rng.int(0, 20);
      while (x < S) { const w = rng.int(16, 30); const g = rng.int(150, 230); ctx.fillStyle = `rgb(${g - 6},${g},${g + 6})`; ctx.fillRect(x + 1, r * rh + 1, w - 2, rh - 1); x += w; }
      ctx.fillStyle = 'rgba(20,20,30,0.6)'; ctx.fillRect(0, r * rh + rh - 3, S, 3);
    }
    speckle(ctx, rng, S, 1500, 0.04, 0.12, true);
  },
  thatch(ctx, S, rng) { // straw strokes in courses
    base(ctx, S, 190);
    for (let i = 0; i < 5000; i++) {
      const x = rng.next() * S, y = rng.next() * S, l = rng.float(10, 26), g = rng.int(150, 250);
      ctx.strokeStyle = `rgba(${g},${g - 12},${g - 45},0.55)`; ctx.lineWidth = rng.float(0.8, 2);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rng.float(-2, 2), y + l); ctx.stroke();
    }
    for (let y = 0; y < S; y += 32) { ctx.fillStyle = 'rgba(60,45,20,0.25)'; ctx.fillRect(0, y, S, 3); }
  },
  felt(ctx, S, rng) { // felt with lattice bands and stitching
    base(ctx, S, 232);
    for (let i = 0; i < 4000; i++) { const g = rng.int(190, 255); ctx.fillStyle = `rgba(${g},${g - 6},${g - 16},0.25)`; ctx.fillRect(rng.next() * S, rng.next() * S, rng.float(2, 6), rng.float(1, 3)); }
    ctx.fillStyle = 'rgba(120,60,40,0.55)'; ctx.fillRect(0, S * 0.3, S, 10); ctx.fillRect(0, S * 0.72, S, 6);
    ctx.strokeStyle = 'rgba(60,40,30,0.4)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.5;
    for (let y = 18; y < S; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke(); }
    ctx.setLineDash([]);
  },
  turf(ctx, S, rng) { // grassy sod roof
    base(ctx, S, 150);
    for (let i = 0; i < 6000; i++) { const g = rng.int(110, 220); ctx.fillStyle = `rgba(${g - 40},${g},${g - 70},0.5)`; ctx.fillRect(rng.next() * S, rng.next() * S, 1.5, rng.float(2, 5)); }
    speckle(ctx, rng, S, 600, 0.1, 0.3);
  },
  mud(ctx, S, rng) { // mudbrick / sandstone render
    base(ctx, S, 228);
    for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(150,110,70,${rng.float(0.03, 0.09).toFixed(3)})`; ctx.beginPath(); ctx.arc(rng.next() * S, rng.next() * S, rng.float(5, 30), 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(120,90,60,0.18)'; ctx.lineWidth = 1;
    for (let y = 0; y < S; y += 16) { ctx.beginPath(); ctx.moveTo(0, y + rng.float(-1, 1)); ctx.lineTo(S, y + rng.float(-1, 1)); ctx.stroke(); }
    speckle(ctx, rng, S, 3000, 0.03, 0.1);
  },
  cloth(ctx, S, rng) { // tent canvas, weave + seams
    base(ctx, S, 238);
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for (let i = 0; i < S; i += 3) { ctx.fillRect(i, 0, 1, S); ctx.fillRect(0, i, S, 1); }
    ctx.fillStyle = 'rgba(80,60,40,0.18)';
    for (let x = 0; x < S; x += 64) ctx.fillRect(x, 0, 3, S);
    speckle(ctx, rng, S, 800, 0.04, 0.1);
  },
  cobble(ctx, S, rng) {
    base(ctx, S, 150);
    for (let i = 0; i < 700; i++) { const g = rng.int(160, 235); ctx.fillStyle = `rgb(${g},${g - 4},${g - 10})`; ctx.beginPath(); ctx.ellipse(rng.next() * S, rng.next() * S, rng.float(4, 9), rng.float(3, 7), rng.next() * 3, 0, 7); ctx.fill(); }
  },
  copper(ctx, S, rng) { // patinated metal / glazed dome tiles in bands
    base(ctx, S, 220);
    for (let y = 0; y < S; y += 16) { const g = rng.int(190, 250); ctx.fillStyle = `rgb(${g - 10},${g},${g - 4})`; ctx.fillRect(0, y, S, 14); }
    for (let x = 0; x < S; x += 32) { ctx.fillStyle = 'rgba(20,40,40,0.25)'; ctx.fillRect(x, 0, 2, S); }
    speckle(ctx, rng, S, 1500, 0.04, 0.14, true);
  },
};

function buildAtlasCanvas() {
  const S = 256, N = ATLAS_GRID;
  const c = makeCanvas(S * N, S * N); if (!c) return null;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  TILE_NAMES.forEach((name, i) => {
    const tx = (i % N) * S, ty = Math.floor(i / N) * S;
    ctx.save(); ctx.translate(tx, ty);
    ctx.beginPath(); ctx.rect(0, 0, S, S); ctx.clip();
    try { (PAINTERS[name] || PAINTERS.white)(ctx, S, new RNG(1000 + i * 7919)); } catch (e) { ctx.fillStyle = '#ccc'; ctx.fillRect(0, 0, S, S); }
    ctx.restore();
  });
  return c;
}

export function getAtlasTexture() {
  if (_atlas) return _atlas;
  const c = buildAtlasCanvas();
  if (!c) return whiteTexture();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  _atlas = t;
  return t;
}

// --- banners ---------------------------------------------------------------
const _bannerTexCache = new WeakMap();
const _colorBannerCache = new Map();
export function bannerTextureFromCanvas(canvas) {
  if (!canvas) return null;
  let t = _bannerTexCache.get(canvas);
  if (!t) {
    t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    _bannerTexCache.set(canvas, t);
  }
  return t;
}
// Fallback heraldic banner: a two-tone field with a simple charge, from a hex colour.
export function bannerTextureFromColor(hex = '#7a1f1f', seed = 1) {
  const key = hex + ':' + seed;
  if (_colorBannerCache.has(key)) return _colorBannerCache.get(key);
  const c = makeCanvas(64, 128);
  let t;
  if (!c) t = whiteTexture();
  else {
    const ctx = c.getContext('2d');
    const rng = new RNG(seed);
    ctx.fillStyle = hex; ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = 'rgba(233,223,198,0.9)';
    const kind = rng.int(0, 3);
    if (kind === 0) ctx.fillRect(26, 0, 12, 128);
    else if (kind === 1) { ctx.fillRect(0, 40, 64, 14); }
    else if (kind === 2) { ctx.beginPath(); ctx.moveTo(32, 30); ctx.lineTo(52, 62); ctx.lineTo(32, 94); ctx.lineTo(12, 62); ctx.closePath(); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(32, 58, 15, 0, 7); ctx.fill(); ctx.fillStyle = hex; ctx.beginPath(); ctx.arc(38, 54, 12, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(20,15,10,0.6)'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, 61, 125);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  }
  _colorBannerCache.set(key, t);
  return t;
}

// Soft round sprite (white, alpha falloff) used for particles/glows.
let _soft = null;
export function softSpriteTexture() {
  if (_soft) return _soft;
  const c = makeCanvas(64, 64);
  if (!c) { _soft = whiteTexture(); return _soft; }
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  _soft = new THREE.CanvasTexture(c);
  return _soft;
}

export function disposeTextures() {
  if (_atlas) { _atlas.dispose(); _atlas = null; }
  for (const t of _colorBannerCache.values()) t.dispose && t.dispose();
  _colorBannerCache.clear();
  if (_soft) { _soft.dispose(); _soft = null; }
}


// A seamless relief tile. Scatter short curved stalks in clumps and press
// pebbles into a second channel. Pack the two derivatives for raking light.
// Averaging the signed slopes through the mip chain prevents distant shimmer.
export function groundTexture(seed) {
  const size = 256, rng = new RNG(seed ^ 0x59637);
  const h = new Float32Array(size*size), stones = new Float32Array(h.length);
  const at = (x,y) => (x & 255) + ((y & 255) << 8);
  for (let i=0; i<h.length; i++) h[i] = rng.float(-.16,.16);
  for (let k=0; k<2300; k++) {
    const x = rng.int(0,255), y = rng.int(0,255), a = rng.float(-1.7,1.7);
    for (let j=0; j<4; j++) {
      const r = rng.float(2,8), angle = a + j*.54, z = rng.float(.12,.52);
      for (let t=0; t<=r; t++) {
        const u = x + Math.cos(angle)*t + t*t*.038, v = y + Math.sin(angle)*t;
        h[at(Math.round(u),Math.round(v))] += z * (.45 + t/r);
      }
    }
  }
  for (let k=0; k<570; k++) {
    const x = rng.int(0,255), y = rng.int(0,255), r = rng.float(.9,3.6);
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) {
      const d = 1 - (i*i + 1.6*j*j)/(r*r);
      if (d > 0) {
        stones[at(x+i,y+j)] = Math.sqrt(d);
        h[at(x+i,y+j)] += d * .8;
      }
    }
  }
  const data = new Uint8ClampedArray(h.length*4);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const i = at(x,y);
    data[i*4] = 128 + 125 * (h[at(x-1,y)] - h[at(x+1,y)]);
    data[i*4+1] = 128 + 125 * (h[at(x,y-1)] - h[at(x,y+1)]);
    data[i*4+2] = 100 + 125 * h[i];
    data[i*4+3] = 255 * stones[i];
  }
  const tex = new THREE.DataTexture(new Uint8Array(data.buffer),size,size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
