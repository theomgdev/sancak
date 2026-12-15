// Chunked, LOD'd, incrementally built terrain + water for the campaign map.
// Pure parts (node selection, sampling jobs, array assembly) are exported for Node tests.

import { SUN_LAYER } from './sunShadows.js';
import * as THREE from '../vendor/three.module.js';
import { BIOMES } from '../world/worldgen.js';
import { hexToLinear, srgbToLinear } from './meshBuilder.js';

export const HEIGHT_SCALE = 0.75;      // world units per height unit
export const NODE_BASE = 64;           // finest node size (world units)
export const NODE_SEG = 32;            // quads per node side, at every level
export const MAX_LEVEL = 7;            // root nodes are NODE_BASE << MAX_LEVEL = 8192 units
export const LOD_K = 1.1;              // subdivide when closest distance < size * LOD_K

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export const nodeKey = (L, i, j) => L + ':' + i + ':' + j;
export const nodeSize = (L) => NODE_BASE * (1 << L);

// --------------------------------------------------------------------------- selection
// Quadtree selection of leaf nodes around a camera. Returns [{L,i,j,key,size,x0,y0,dist}].
// cam: {x, y, z} in three.js space (z = world y); target: {x, y} world; range: world units.
export function selectNodes(cam, target, range, groundY = 0, opts = {}) {
  const K = opts.lodK ?? LOD_K;
  const minLevel = opts.minLevel ?? 0;
  const maxLevel = opts.maxLevel ?? MAX_LEVEL;
  const out = [];
  const rootSize = nodeSize(maxLevel);
  const i0 = Math.floor((target.x - range) / rootSize), i1 = Math.floor((target.x + range) / rootSize);
  const j0 = Math.floor((target.y - range) / rootSize), j1 = Math.floor((target.y + range) / rootSize);
  const r2 = range * range;
  const dy = Math.max(0, cam.y - groundY);
  const visit = (L, i, j) => {
    const size = nodeSize(L), x0 = i * size, y0 = j * size;
    // reject nodes outside the range circle around the target
    const tx = clamp(target.x, x0, x0 + size), ty = clamp(target.y, y0, y0 + size);
    if ((tx - target.x) ** 2 + (ty - target.y) ** 2 > r2) return;
    const cx = clamp(cam.x, x0, x0 + size), cz = clamp(cam.z, y0, y0 + size);
    const dxz = Math.hypot(cx - cam.x, cz - cam.z);
    const d = Math.hypot(dxz, dy);
    if (L > minLevel && d < size * K) {
      const L2 = L - 1;
      visit(L2, i * 2, j * 2); visit(L2, i * 2 + 1, j * 2); visit(L2, i * 2, j * 2 + 1); visit(L2, i * 2 + 1, j * 2 + 1);
      return;
    }
    out.push({ L, i, j, key: nodeKey(L, i, j), size, x0, y0, dist: d });
  };
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) visit(maxLevel, i, j);
  return out;
}
export function parentKey(L, i, j) { return L >= MAX_LEVEL ? null : nodeKey(L + 1, Math.floor(i / 2), Math.floor(j / 2)); }

// --------------------------------------------------------------------------- colours
const BIOME_LIN = {};
for (const [k, v] of Object.entries(BIOMES)) BIOME_LIN[k] = v.color.map(srgbToLinear);
const L_SAND = [0.80, 0.73, 0.54].map(srgbToLinear);
const L_SILT = [0.36, 0.38, 0.30].map(srgbToLinear);
const L_MUD = [0.42, 0.37, 0.27].map(srgbToLinear);
const L_HIGH = [0.50, 0.46, 0.38].map(srgbToLinear);
const L_DRY = [0.70, 0.64, 0.40].map(srgbToLinear);
const L_LUSH = [0.30, 0.48, 0.20].map(srgbToLinear);

// Base albedo (linear) for a sample. Pure.
export function biomeColor(b, h, temp, moist, out) {
  const c = BIOME_LIN[b] || BIOME_LIN.plains;
  let r = c[0], g = c[1], bl = c[2];
  if (b === 'sea') {
    const t = clamp(-h / 6, 0, 1);
    r = L_SAND[0] + (L_SILT[0] - L_SAND[0]) * t; g = L_SAND[1] + (L_SILT[1] - L_SAND[1]) * t; bl = L_SAND[2] + (L_SILT[2] - L_SAND[2]) * t;
  } else if (b === 'river') { r = L_MUD[0]; g = L_MUD[1]; bl = L_MUD[2]; }
  else if (b === 'plains' || b === 'hills' || b === 'steppe') {
    // moisture swings plains between lush and dry
    const t = clamp((moist + 0.3) / 0.8, 0, 1) * 0.5;
    const d = 1 - t;
    r = r * 0.5 + (L_DRY[0] * d + L_LUSH[0] * t) * 0.5; g = g * 0.5 + (L_DRY[1] * d + L_LUSH[1] * t) * 0.5; bl = bl * 0.5 + (L_DRY[2] * d + L_LUSH[2] * t) * 0.5;
  }
  if (h > 26 && b !== 'snow' && b !== 'mountain') {
    const t = sstep(26, 44, h) * 0.6;
    r += (L_HIGH[0] - r) * t; g += (L_HIGH[1] - g) * t; bl += (L_HIGH[2] - bl) * t;
  }
  out[0] = r; out[1] = g; out[2] = bl;
  return out;
}

// Signed river field (for consistent flow direction). Falls back to abs value.
function signedRiver(world, x, y) {
  if (world.signedRiver) return world.signedRiver(x, y);
  return world.riverValue ? world.riverValue(x, y) : 0;
}

// --------------------------------------------------------------------------- tint cache
const _tintCache = new Map();
export function tintToLinear(hex) {
  if (!hex) return null;
  let v = _tintCache.get(hex);
  if (!v) { v = hexToLinear(hex); _tintCache.set(hex, v); if (_tintCache.size > 4096) _tintCache.clear(); }
  return v;
}

// --------------------------------------------------------------------------- build job
// Incremental sampler: call step(deadline) until it returns true; then .result holds arrays.
export class TerrainJob {
  constructor(world, L, i, j, ctx = {}) {
    this.world = world; this.L = L; this.i = i; this.j = j;
    this.size = nodeSize(L); this.seg = ctx.seg ?? NODE_SEG; this.cell = this.size / this.seg;
    this.x0 = i * this.size; this.y0 = j * this.size;
    this.hs = ctx.heightScale ?? HEIGHT_SCALE;
    this.ctx = ctx;
    const N = this.seg + 3; this.N = N;
    this.h = new Float32Array(N * N);
    this.col = new Float32Array(N * N * 3);
    this.temp = new Float32Array(N * N);
    this.river = new Uint8Array(N * N);
    this.row = 0;
    this.done = false;
    this.result = null;
  }
  step(deadline = Infinity) {
    if (this.done) return true;
    const { world, N, cell: step, x0, y0 } = this;
    const c3 = [0, 0, 0];
    while (this.row < N) {
      const gy = this.row;
      const y = y0 + (gy - 1) * step;
      for (let gx = 0; gx < N; gx++) {
        const x = x0 + (gx - 1) * step;
        const k = gy * N + gx;
        let h = world.height(x, y, step);
        if (!Number.isFinite(h)) h = 0;
        const b = world.biome(x, y, h);
        const cl = world.climate(x, y);
        this.h[k] = h;
        this.temp[k] = cl.temp;
        this.river[k] = b === 'river' || (b === 'sea' && h > -1.7 && world.rawHeight?.(x, y) > 0) ? 1 : 0;
        biomeColor(b, h, cl.temp, cl.moist, c3);
        this.col[k * 3] = c3[0]; this.col[k * 3 + 1] = c3[1]; this.col[k * 3 + 2] = c3[2];
      }
      this.row++;
      if (now() > deadline) return false;
    }
    this.result = assembleTerrain(this);
    this.done = true;
    // free sampling buffers we no longer need (keep h for aux updates? not needed)
    this.col = null;
    return true;
  }
}

// Pure: turn sampled grid into terrain (+ water) vertex arrays.
export function assembleTerrain(job) {
  const { N, seg, cell: step, h, col, temp, river, x0, y0, hs, ctx } = job;
  const V = seg + 1;
  const nInner = V * V;
  const nSkirt = 4 * V;
  const nv = nInner + nSkirt;
  const position = new Float32Array(nv * 3);
  const normal = new Float32Array(nv * 3);
  const aColor = new Float32Array(nv * 3);
  const aMisc = new Float32Array(nv * 4);
  const aTint = new Float32Array(nv * 4);
  let minH = Infinity, maxH = -Infinity;
  const idx = (gx, gy) => (gy + 1) * N + (gx + 1); // grid coord (0..seg) -> sample index
  for (let gy = 0; gy <= seg; gy++) {
    for (let gx = 0; gx <= seg; gx++) {
      const v = gy * V + gx;
      const k = idx(gx, gy);
      const hh = h[k];
      if (hh < minH) minH = hh; if (hh > maxH) maxH = hh;
      position[v * 3] = gx * step; position[v * 3 + 1] = hh * hs; position[v * 3 + 2] = gy * step;
      const hl = h[k - 1], hr = h[k + 1], hu = h[k - N], hd = h[k + N];
      let nx = -(hr - hl) * hs / (2 * step), nz = -(hd - hu) * hs / (2 * step), ny = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      normal[v * 3] = nx; normal[v * 3 + 1] = ny; normal[v * 3 + 2] = nz;
      // 3x3 colour blur (soft painterly biome transitions)
      let r = 0, g = 0, b = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const kk = (k + oy * N + ox) * 3; const w = ox === 0 && oy === 0 ? 4 : (ox === 0 || oy === 0 ? 2 : 1);
        r += col[kk] * w; g += col[kk + 1] * w; b += col[kk + 2] * w;
      }
      aColor[v * 3] = r / 16; aColor[v * 3 + 1] = g / 16; aColor[v * 3 + 2] = b / 16;
      // curvature AO: valleys darker, ridges slightly brighter
      const lap = (hl + hr + hu + hd - 4 * hh) / (step * step);
      const ao = clamp(1 - Math.max(0, lap) * 6 + Math.max(0, -lap) * 1.5, 0.62, 1.06);
      aMisc[v * 4] = temp[k]; aMisc[v * 4 + 1] = 0; aMisc[v * 4 + 2] = ao; aMisc[v * 4 + 3] = river[k];
    }
  }
  // skirts: duplicate each edge's vertices, dropped down
  const drop = step * hs * 2.5 + 2;
  let sv = nInner;
  const skirtOf = { top: [], bottom: [], left: [], right: [] };
  const addSkirt = (v) => {
    position[sv * 3] = position[v * 3]; position[sv * 3 + 1] = position[v * 3 + 1] - drop; position[sv * 3 + 2] = position[v * 3 + 2];
    normal[sv * 3] = normal[v * 3]; normal[sv * 3 + 1] = normal[v * 3 + 1]; normal[sv * 3 + 2] = normal[v * 3 + 2];
    aColor.copyWithin(sv * 3, v * 3, v * 3 + 3);
    aMisc.copyWithin(sv * 4, v * 4, v * 4 + 4);
    return sv++;
  };
  for (let t = 0; t <= seg; t++) skirtOf.bottom.push(addSkirt(t));                // gy = 0
  for (let t = 0; t <= seg; t++) skirtOf.top.push(addSkirt(seg * V + t));         // gy = seg
  for (let t = 0; t <= seg; t++) skirtOf.left.push(addSkirt(t * V));              // gx = 0
  for (let t = 0; t <= seg; t++) skirtOf.right.push(addSkirt(t * V + seg));       // gx = seg

  const nIdx = seg * seg * 6 + 4 * seg * 6;
  const index = nv < 65535 ? new Uint16Array(nIdx) : new Uint32Array(nIdx);
  let ii = 0;
  for (let gy = 0; gy < seg; gy++) for (let gx = 0; gx < seg; gx++) {
    const a = gy * V + gx, b = a + 1, c = a + V, d = c + 1;
    // triangles CCW seen from +Y (y up, z "down" in grid): a(gx,gy) b(gx+1,gy) c(gx,gy+1)
    if ((gx + gy) & 1) { index[ii++] = a; index[ii++] = c; index[ii++] = b; index[ii++] = b; index[ii++] = c; index[ii++] = d; }
    else { index[ii++] = a; index[ii++] = c; index[ii++] = d; index[ii++] = a; index[ii++] = d; index[ii++] = b; }
  }
  // skirt quads (double-sided via both windings is unnecessary: emit facing outward)
  const quadStrip = (edge, skirt, flip) => {
    for (let t = 0; t < seg; t++) {
      const a = edge[t], b = edge[t + 1], c = skirt[t], d = skirt[t + 1];
      if (!flip) { index[ii++] = a; index[ii++] = b; index[ii++] = c; index[ii++] = b; index[ii++] = d; index[ii++] = c; }
      else { index[ii++] = a; index[ii++] = c; index[ii++] = b; index[ii++] = b; index[ii++] = c; index[ii++] = d; }
    }
  };
  const row = (gy) => { const r = []; for (let t = 0; t <= seg; t++) r.push(gy * V + t); return r; };
  const colm = (gx) => { const r = []; for (let t = 0; t <= seg; t++) r.push(t * V + gx); return r; };
  quadStrip(row(0), skirtOf.bottom, false);
  quadStrip(row(seg), skirtOf.top, true);
  quadStrip(colm(0), skirtOf.left, true);
  quadStrip(colm(seg), skirtOf.right, false);

  const res = { position, normal, aColor, aMisc, aTint, index, minH, maxH, nInner, V, x0, y0, step, hs, size: job.size, L: job.L };
  if (ctx && (ctx.tintFn || ctx.fieldFn)) applyAux(res, ctx.tintFn, ctx.fieldFn);

  // water
  if (minH < 0.6) res.water = assembleWater(job, minH);
  return res;
}

// Recompute realm tint and field mask attributes in place. Pure (modifies arrays).
export function applyAux(res, tintFn, fieldFn, from = 0, to = Infinity) {
  const { V, x0, y0, step, aTint, aMisc, position, hs, nInner } = res;
  const end = Math.min(nInner, to);
  for (let v = from; v < end; v++) {
    const gx = v % V, gy = (v / V) | 0;
    const x = x0 + gx * step, y = y0 + gy * step;
    if (tintFn) {
      let t = null;
      try { t = tintToLinear(tintFn(x, y)); } catch (e) { t = null; }
      if (t) { aTint[v * 4] = t[0]; aTint[v * 4 + 1] = t[1]; aTint[v * 4 + 2] = t[2]; aTint[v * 4 + 3] = 1; }
      else aTint[v * 4 + 3] = 0;
    } else aTint[v * 4 + 3] = 0;
    if (fieldFn) {
      const hh = position[v * 3 + 1] / hs;
      aMisc[v * 4 + 1] = hh > 0.7 && hh < 40 ? fieldFn(x, y) : 0;
    } else aMisc[v * 4 + 1] = 0;
  }
  // skirt vertices copy their edge vertex's aux values
  const seg = V - 1;
  let sv = nInner;
  const copy = (v) => { aTint.copyWithin(sv * 4, v * 4, v * 4 + 4); aMisc[sv * 4 + 1] = aMisc[v * 4 + 1]; sv++; };
  if (end >= nInner) {
    for (let t = 0; t <= seg; t++) copy(t);
    for (let t = 0; t <= seg; t++) copy(seg * V + t);
    for (let t = 0; t <= seg; t++) copy(t * V);
    for (let t = 0; t <= seg; t++) copy(t * V + seg);
  }
  return end;
}

export function assembleWater(job) {
  const { N, seg, cell: step, h, river, x0, y0, world } = job;
  const V = seg + 1;
  const position = new Float32Array(V * V * 3);
  const aWater = new Float32Array(V * V * 4);
  const idx = (gx, gy) => (gy + 1) * N + (gx + 1);
  for (let gy = 0; gy <= seg; gy++) for (let gx = 0; gx <= seg; gx++) {
    const v = gy * V + gx, k = idx(gx, gy);
    position[v * 3] = gx * step; position[v * 3 + 1] = 0; position[v * 3 + 2] = gy * step;
    aWater[v * 4] = -h[k];
    if (river[k] || (h[k] < 0.5 && (river[k - 1] || river[k + 1] || river[k - N] || river[k + N]))) {
      const x = x0 + gx * step, y = y0 + gy * step, e = 2;
      const gxr = signedRiver(world, x + e, y) - signedRiver(world, x - e, y);
      const gyr = signedRiver(world, x, y + e) - signedRiver(world, x, y - e);
      const l = Math.hypot(gxr, gyr) || 1;
      aWater[v * 4 + 1] = -gyr / l; aWater[v * 4 + 2] = gxr / l; aWater[v * 4 + 3] = 1;
    }
  }
  const tmp = [];
  for (let gy = 0; gy < seg; gy++) for (let gx = 0; gx < seg; gx++) {
    const k00 = idx(gx, gy), k10 = idx(gx + 1, gy), k01 = idx(gx, gy + 1), k11 = idx(gx + 1, gy + 1);
    if (Math.min(h[k00], h[k10], h[k01], h[k11]) >= 0.05) continue;
    const a = gy * V + gx, b = a + 1, c = a + V, d = c + 1;
    if ((gx + gy) & 1) tmp.push(a, c, b, b, c, d);
    else tmp.push(a, c, d, a, d, b);
  }
  if (!tmp.length) return null;
  const index = V * V < 65535 ? new Uint16Array(tmp) : new Uint32Array(tmp);
  return { position, aWater, index };
}

// Field mask from a settlement spatial index. Returns fn(x,y)->0..1.
export function makeFieldFn(index) {
  if (!index) return null;
  return (x, y) => {
    let m = 0;
    const near = index.query(x, y, 60);
    for (const s of near) {
      if (s.kind === 'hideout' || s.hidden) continue;
      const d = Math.hypot(x - s.x, y - s.y);
      const sz = clamp(s.size ?? 0.5, 0, 1);
      let r0, r1;
      if (s.kind === 'village') { r0 = 4 + sz * 2; r1 = r0 + 12 + sz * 9; }
      else if (s.kind === 'town') { r0 = 8 + sz * 6; r1 = r0 + 18 + sz * 12; }
      else if (s.kind === 'castle') { r0 = 5 + sz * 2; r1 = r0 + 8; }
      else continue;
      if (s.culture === 'desert') r1 = r0 + (r1 - r0) * 0.55;
      if (s.culture === 'steppe') r1 = r0 + (r1 - r0) * 0.6;
      if (d > r1) continue;
      const wob = Math.sin(Math.atan2(y - s.y, x - s.x) * 3 + (s.x * 0.13)) * 0.12;
      const v = sstep(r1, r0 + (r1 - r0) * 0.25, d * (1 + wob));
      const inner = s.kind === 'village' ? sstep(r0 * 0.6, r0, d) : sstep(r0 - 1, r0 + 1, d);
      m = Math.max(m, v * inner);
    }
    return m;
  };
}

// Simple uniform-grid spatial index for points with radius queries.
export class SpatialIndex {
  constructor(cell = 128) { this.cell = cell; this.map = new Map(); this.count = 0; }
  clear() { this.map.clear(); this.count = 0; }
  _k(i, j) { return i + ',' + j; }
  insert(o) {
    const k = this._k(Math.floor(o.x / this.cell), Math.floor(o.y / this.cell));
    let a = this.map.get(k); if (!a) { a = []; this.map.set(k, a); } a.push(o); this.count++;
  }
  query(x, y, r) {
    const out = [];
    const c = this.cell;
    const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((y - r) / c), j1 = Math.floor((y + r) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.map.get(this._k(i, j)); if (!a) continue;
      for (const o of a) if ((o.x - x) ** 2 + (o.y - y) ** 2 <= (r + (o.r || 0)) ** 2) out.push(o);
    }
    return out;
  }
}

// --------------------------------------------------------------------------- three.js glue
export function terrainGeometry(res) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(res.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(res.normal, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(res.aColor, 3));
  g.setAttribute('aMisc', new THREE.BufferAttribute(res.aMisc, 4));
  g.setAttribute('aTint', new THREE.BufferAttribute(res.aTint, 4));
  g.setIndex(new THREE.BufferAttribute(res.index, 1));
  const s = res.size, hs = res.hs;
  const ymin = (Math.min(res.minH, 0) * hs) - 4, ymax = Math.max(res.maxH, 0) * hs + 2;
  g.boundingBox = new THREE.Box3(new THREE.Vector3(0, ymin, 0), new THREE.Vector3(s, ymax, s));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s / 2, (ymin + ymax) / 2, s / 2), Math.hypot(s / 2, s / 2, (ymax - ymin) / 2));
  return g;
}
export function waterGeometry(w, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(w.position, 3));
  g.setAttribute('aWater', new THREE.BufferAttribute(w.aWater, 4));
  g.setIndex(new THREE.BufferAttribute(w.index, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(0, -1, 0), new THREE.Vector3(size, 1, size));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, 0, size / 2), size * 0.7072);
  return g;
}

// Stateful manager: selection, build queue with time budget, display set, cache eviction.
export class TerrainManager {
  constructor(world, scene, terrainMat, waterMat, opts = {}) {
    this.world = world; this.scene = scene; this.mat = terrainMat; this.waterMat = waterMat;
    this.hs = opts.heightScale ?? HEIGHT_SCALE;
    this.nodes = new Map();       // key -> node
    this.jobs = new Map();        // key -> TerrainJob
    this.selected = [];
    this.displayed = new Set();
    this.tintFn = null; this.fieldFn = null;
    this.auxQueue = [];           // keys needing tint/field refresh
    this.maxCache = opts.maxCache ?? 420;
    this.group = new THREE.Group(); this.group.name = 'terrain';
    scene.add(this.group);
    this.frame = 0;
    this.coverageOk = false;
  }
  setAux(tintFn, fieldFn, which = 'both') {
    if (which === 'tint' || which === 'both') this.tintFn = tintFn;
    if (which === 'field' || which === 'both') this.fieldFn = fieldFn;
    // queue every built node; displayed first
    const keys = [...this.displayed, ...[...this.nodes.keys()].filter((k) => !this.displayed.has(k))];
    this.auxQueue = keys.map((k) => ({ key: k, pos: 0 }));
    for (const j of this.jobs.values()) j.ctx = this._ctx();
  }
  markAuxRect(x0, y0, x1, y1) {
    for (const [k, n] of this.nodes) {
      const r = n.res; if (!r) continue;
      if (r.x0 > x1 || r.x0 + r.size < x0 || r.y0 > y1 || r.y0 + r.size < y0) continue;
      if (!this.auxQueue.some((q) => q.key === k)) this.auxQueue.push({ key: k, pos: 0 });
    }
  }
  _ctx() { return { heightScale: this.hs, tintFn: this.tintFn, fieldFn: this.fieldFn }; }

  // cam: THREE camera position (x,y,z); target {x,y}; range world units.
  update(camPos, target, range, groundY, deadline, camDir) {
    this.frame++;
    const sel = selectNodes({ x: camPos.x, y: camPos.y, z: camPos.z }, target, range, groundY);
    this.selected = sel;
    // schedule jobs: coarse cover ancestors first so holes never linger, then nearest selected nodes
    const need = [];
    const coverAdded = new Set();
    for (const s of sel) {
      const n = this.nodes.get(s.key);
      if (n) { n.lastUsed = this.frame; continue; }
      const hasAnc = !!this._builtAncestor(s.L, s.i, s.j);
      if (!hasAnc && s.L < MAX_LEVEL) {
        const cL = Math.min(MAX_LEVEL, s.L < 3 ? 3 : s.L + 1);
        const shift = 1 << (cL - s.L);
        const ci = Math.floor(s.i / shift), cj = Math.floor(s.j / shift);
        const ck = nodeKey(cL, ci, cj);
        if (!this.nodes.has(ck) && !coverAdded.has(ck)) {
          coverAdded.add(ck);
          const cSize = nodeSize(cL);
          const cx0 = ci * cSize, cy0 = cj * cSize;
          const cd = Math.hypot(cx0 + cSize / 2 - target.x, cy0 + cSize / 2 - target.y);
          need.push([-10 + cd / cSize, { key: ck, L: cL, i: ci, j: cj, x0: cx0, y0: cy0, size: cSize, dist: cd }]);
        }
      }
      let pri = s.dist / s.size;
      if (camDir) {
        const cx = s.x0 + s.size / 2 - camPos.x, cz = s.y0 + s.size / 2 - camPos.z;
        const l = Math.hypot(cx, cz) || 1;
        const dot = (cx * camDir.x + cz * camDir.z) / l;
        if (dot < -0.2 && s.dist > s.size) pri += 3;
      }
      // nodes with no built ancestor cover holes -> urgent
      if (!hasAnc) pri -= 2;
      need.push([pri, s]);
    }
    need.sort((a, b) => a[0] - b[0]);
    // drop jobs for nodes no longer needed (keep the in-progress nearest ones)
    const needKeys = new Set(need.map((n) => n[1].key));
    for (const k of this.jobs.keys()) if (!needKeys.has(k)) this.jobs.delete(k);
    let built = 0;
    for (const [, s] of need) {
      if (now() > deadline) break;
      let job = this.jobs.get(s.key);
      if (!job) { job = new TerrainJob(this.world, s.L, s.i, s.j, this._ctx()); this.jobs.set(s.key, job); }
      if (job.step(deadline)) {
        this.jobs.delete(s.key);
        this._addNode(s, job.result);
        built++;
      } else break;
    }
    // aux refreshes (tint / fields)
    while (this.auxQueue.length && now() < deadline) {
      const q = this.auxQueue[0];
      const n = this.nodes.get(q.key);
      if (!n || !n.res) { this.auxQueue.shift(); continue; }
      q.pos = applyAux(n.res, this.tintFn, this.fieldFn, q.pos, q.pos + 400);
      if (q.pos >= n.res.nInner) {
        const g = n.mesh.geometry;
        g.attributes.aTint.needsUpdate = true; g.attributes.aMisc.needsUpdate = true;
        this.auxQueue.shift();
      }
    }
    this._updateDisplay();
    this._evict();
    return built;
  }
  _builtAncestor(L, i, j) {
    for (let l = L + 1, a = i, b = j; l <= MAX_LEVEL; l++) {
      a = Math.floor(a / 2); b = Math.floor(b / 2);
      if (this.nodes.has(nodeKey(l, a, b))) return nodeKey(l, a, b);
    }
    return null;
  }
  _addNode(s, res) {
    const g = terrainGeometry(res);
    const mesh = new THREE.Mesh(g, this.mat);
    mesh.position.set(res.x0, 0, res.y0);
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    mesh.visible = false;
    mesh.layers.enable(SUN_LAYER);
    mesh.userData.terrainKey = s.key;
    this.group.add(mesh);
    let water = null;
    if (res.water) {
      water = new THREE.Mesh(waterGeometry(res.water, res.size), this.waterMat);
      water.position.set(res.x0, 0, res.y0);
      water.matrixAutoUpdate = false; water.updateMatrix();
      water.visible = false; water.renderOrder = 5;
      this.group.add(water);
    }
    this.nodes.set(s.key, { key: s.key, L: s.L, i: s.i, j: s.j, mesh, water, res, lastUsed: this.frame });
  }
  _updateDisplay() {
    const want = new Set();
    for (const s of this.selected) {
      if (this.nodes.has(s.key)) want.add(s.key);
      else { const a = this._builtAncestor(s.L, s.i, s.j); if (a) want.add(a); }
    }
    // remove nodes that have a displayed ancestor
    const final = new Set();
    for (const k of want) {
      const [L, i, j] = k.split(':').map(Number);
      let covered = false;
      for (let l = L + 1, a = i, b = j; l <= MAX_LEVEL; l++) {
        a = Math.floor(a / 2); b = Math.floor(b / 2);
        if (want.has(nodeKey(l, a, b))) { covered = true; break; }
      }
      if (!covered) final.add(k);
    }
    for (const k of this.displayed) if (!final.has(k)) { const n = this.nodes.get(k); if (n) { n.mesh.visible = false; if (n.water) n.water.visible = false; } }
    for (const k of final) { const n = this.nodes.get(k); if (n) { n.mesh.visible = true; if (n.water) n.water.visible = true; n.lastUsed = this.frame; } }
    if (this.displayed.size !== final.size || [...final].some(k => !this.displayed.has(k))) this.revision = (this.revision || 0) + 1;
    this.displayed = final;
    this.coverageOk = this.selected.every((s) => final.has(s.key));
  }
  _evict() {
    if (this.nodes.size <= this.maxCache) return;
    const keep = new Set(this.displayed);
    for (const s of this.selected) {
      keep.add(s.key);
      for (let l = s.L + 1, a = s.i, b = s.j; l <= MAX_LEVEL; l++) {
        a = Math.floor(a / 2); b = Math.floor(b / 2);
        if (l >= 3) keep.add(nodeKey(l, a, b));
      }
    }
    const cand = [...this.nodes.values()].filter((n) => !keep.has(n.key)).sort((a, b) => a.lastUsed - b.lastUsed);
    let extra = this.nodes.size - this.maxCache;
    for (const n of cand) {
      if (extra-- <= 0) break;
      // never evict coarse roots that still back the display
      this._disposeNode(n);
    }
  }
  _disposeNode(n) {
    this.group.remove(n.mesh); n.mesh.geometry.dispose();
    if (n.water) { this.group.remove(n.water); n.water.geometry.dispose(); }
    this.nodes.delete(n.key);
  }
  meshes() { const out = []; for (const k of this.displayed) { const n = this.nodes.get(k); if (n) out.push(n.mesh); } return out; }
  pendingCount() { return this.selected.length - this.selected.filter((s) => this.nodes.has(s.key)).length; }
  dispose() {
    for (const n of [...this.nodes.values()]) this._disposeNode(n);
    this.scene.remove(this.group);
    this.jobs.clear();
  }
}
