// Vegetation & rocks: deterministic per-block scattering (pure, testable) and a manager that
// packs visible blocks into one InstancedMesh per plant type (8 draw calls total).

import { SUN_LAYER } from './sunShadows.js';
import * as THREE from '../vendor/three.module.js';
import { hash01 } from '../core/rng.js';
import { MeshBuilder, hexToLinear } from './meshBuilder.js';
import { HEIGHT_SCALE } from './terrain.js';
import { createVegetationMaterial } from './shaders.js';

export const VEG_BLOCK = 128;
export const VEG_STEP = 3.0;
export const VEG_KINDS = ['conifer', 'broadleaf', 'palm', 'bush', 'dead', 'cactus', 'reeds', 'rock'];
const K = { conifer: 0, broadleaf: 1, palm: 2, bush: 3, dead: 4, cactus: 5, reeds: 6, rock: 7 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// biome -> [[kind, weight], ...] ; extra = density added on top of world.treeDensity
const MIX = {
  forest: [[1, 0.62], [0, 0.26], [3, 0.12]],
  taiga: [[0, 0.86], [4, 0.04], [3, 0.10]],
  snow: [[0, 0.55], [4, 0.45]],
  marsh: [[6, 0.62], [1, 0.18], [3, 0.20]],
  plains: [[1, 0.55], [3, 0.45]],
  hills: [[0, 0.32], [1, 0.34], [3, 0.2], [7, 0.14]],
  mountain: [[0, 0.35], [7, 0.65]],
  oasis: [[2, 0.8], [3, 0.2]],
  steppe: [[3, 0.75], [1, 0.12], [7, 0.13]],
  desert: [[5, 0.45], [7, 0.4], [3, 0.15]],
  beach: [[2, 1.0]],
};
const EXTRA = { plains: 0.05, steppe: 0.035, desert: 0.02, hills: 0.04, mountain: 0.06, beach: 0, marsh: 0.15 };

function pickKind(mix, r) {
  let t = 0; for (const [k, w] of mix) t += w;
  let x = r * t;
  for (const [k, w] of mix) { x -= w; if (x <= 0) return k; }
  return mix[mix.length - 1][0];
}

// Incremental scatter of one block. Result: per kind {x[],y[],z[],rot[],scale[],c0,c1,c2,rank[]}.
export class VegJob {
  constructor(world, bi, bj, opts = {}) {
    this.world = world; this.bi = bi; this.bj = bj;
    this.x0 = bi * VEG_BLOCK; this.y0 = bj * VEG_BLOCK;
    this.step = opts.step ?? VEG_STEP;
    this.n = Math.ceil(VEG_BLOCK / this.step);
    this.hs = opts.heightScale ?? HEIGHT_SCALE;
    this.exclude = opts.exclude || null;   // fn(x,y) -> true to skip
    this.seed = (world.seed ?? 1) >>> 0;
    this.row = 0;
    this.items = [];
    this.minY = Infinity; this.maxY = -Infinity;
    this.done = false; this.result = null;
  }
  run(deadline = Infinity) {
    if (this.done) return true;
    const { world, n, step, x0, y0, hs, seed } = this;
    while (this.row < n) {
      const gy = this.row;
      for (let gx = 0; gx < n; gx++) {
        const ci = Math.floor(x0 / step) + gx, cj = Math.floor(y0 / step) + gy;
        const r0 = hash01(ci, cj, seed, 901);
        const x = x0 + (gx + 0.15 + hash01(ci, cj, seed, 902) * 0.7) * step;
        const y = y0 + (gy + 0.15 + hash01(ci, cj, seed, 903) * 0.7) * step;
        // cheap early-out: most candidates in sparse biomes are rejected after the biome lookup
        const h = world.height(x, y);
        if (!(h > 0.35) || h > 60) continue;
        const b = world.biome(x, y, h);
        const mix = MIX[b]; if (!mix) continue;
        let dens = (b === 'beach' ? 0 : world.treeDensity(x, y, b)) + (EXTRA[b] || 0);
        if (b === 'beach') { const cl = world.climate(x, y); dens = cl.temp > 0.3 ? 0.06 : 0; }
        if (r0 >= dens) continue;
        if (this.exclude && this.exclude(x, y)) continue;
        const kind = pickKind(mix, hash01(ci, cj, seed, 904));
        const temp = world.climate(x, y).temp;
        let cold = clamp((0.12 - temp) / 0.4, 0, 1);
        if (b === 'snow' || h > 47) cold = 2.0;
        const sc = scaleFor(kind, hash01(ci, cj, seed, 905));
        const py = h * hs - 0.12;
        this.items.push({
          kind, x, y: py, z: y, rot: hash01(ci, cj, seed, 906) * Math.PI * 2, s: sc,
          c0: 0.82 + hash01(ci, cj, seed, 907) * 0.34, c1: hash01(ci, cj, seed, 908), c2: cold,
          rank: hash01(ci, cj, seed, 909),
        });
        if (py < this.minY) this.minY = py; if (py > this.maxY) this.maxY = py;
      }
      this.row++;
      if (now() > deadline) return false;
    }
    this.result = packItems(this.items);
    this.items = null;
    this.done = true;
    if (!Number.isFinite(this.minY)) { this.minY = 0; this.maxY = 0; }
    return true;
  }
}

function scaleFor(kind, r) {
  switch (kind) {
    case 0: return 0.75 + r * 0.65;
    case 1: return 0.7 + r * 0.6;
    case 2: return 0.8 + r * 0.45;
    case 3: return 0.6 + r * 0.8;
    case 4: return 0.7 + r * 0.5;
    case 5: return 0.7 + r * 0.6;
    case 6: return 0.7 + r * 0.6;
    case 7: return 0.45 + r * r * 1.6;
    default: return 1;
  }
}

// Sort per kind by rank (so truncating `count` is a density LOD) and bake instance matrices.
export function packItems(items) {
  const per = VEG_KINDS.map(() => []);
  for (const it of items) per[it.kind].push(it);
  return per.map((arr) => {
    arr.sort((a, b) => a.rank - b.rank);
    const n = arr.length;
    const mats = new Float32Array(n * 16), cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const it = arr[i]; const c = Math.cos(it.rot) * it.s, s = Math.sin(it.rot) * it.s, o = i * 16;
      mats[o] = c; mats[o + 1] = 0; mats[o + 2] = -s; mats[o + 3] = 0;
      mats[o + 4] = 0; mats[o + 5] = it.s; mats[o + 6] = 0; mats[o + 7] = 0;
      mats[o + 8] = s; mats[o + 9] = 0; mats[o + 10] = c; mats[o + 11] = 0;
      if (it.kind < 2) {
        const width = 1.14 - .26*it.c1;
        for (const j of [0,2,8,10]) mats[o+j] *= width;
        mats[o+5] *= .87 + .31*it.c1;
        mats[o+4] = (it.c1-.5)*it.s*.18;
      }
      mats[o + 12] = it.x; mats[o + 13] = it.y; mats[o + 14] = it.z; mats[o + 15] = 1;
      cols[i * 3] = it.c0; cols[i * 3 + 1] = it.c1; cols[i * 3 + 2] = it.c2;
    }
    return { n, mats, cols };
  });
}

// --------------------------------------------------------------------------- geometry
const C = (h) => hexToLinear(h);
function vegArrays(build, height) {
  const b = new MeshBuilder(); build(b);
  const a = b.arrays();
  const n = a.count;
  const aVeg = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    aVeg[i * 2] = a.aAnim[i * 4];
    const y = a.position[i * 3 + 1];
    aVeg[i * 2 + 1] = Math.pow(clamp(y / height, 0, 1), 1.6) * (a.aAnim[i * 4 + 3] || 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(a.aColor, 3));
  g.setAttribute('aVeg', new THREE.BufferAttribute(aVeg, 2));
  if (a.index) g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeBoundingSphere();
  return g;
}
const TRUNK = 0, FOL = 1;
export function makeVegetationGeometries() {
  const bark = C('#5a4030'), barkD = C('#3e2c20');
  const g = [];
  // A broken outline at the ends of each whorl. The two planes of
  // each bough catch different amounts of light even at map distance.
  g[0] = vegArrays(b => {
    b.setColor(bark).setAnim(TRUNK, -1, 0, .3);
    b.cylinder(0,-.12,0,.116,.044,2.66,5,false);
    b.setAnim(FOL,-1,0,1);
    for (let k=0; k<5; k++) {
      const y = .57+k*.46, r=.94-k*.153;
      const n=11-k, tint=['#233f36','#2b513f','#355f46','#416e52','#56774d'][k];
      b.setColor(C(tint));
      for (let i=0;i<n;i++) {
        const a=i*2*Math.PI/n + k*1.62, h=hash01(k,i,71);
        const tip=[Math.cos(a)*r*(.75+h*.3),y-.14*h,Math.sin(a)*r*(.75+h*.3)];
        const root=[0,y+.78-.035*k,0];
        for (const dir of [-1,1]) {
          const ang=a+dir*Math.PI/n;
          const edge=[Math.cos(ang)*r*.52,y+.21,Math.sin(ang)*r*.52];
          if (dir<0) b.tri(root,tip,edge); else b.tri(root,edge,tip);
        }
      }
    }
  },3.0);
  // An asymmetric open crown. Tilted trunks meet the clusters even when
  // the winter shader has pulled the leaves in towards the heartwood.
  g[1] = vegArrays(b => {
    b.setColor(bark).setAnim(TRUNK,-1,0,.28);
    b.cylinder(0,-.13,0,.14,.066,1.91,5,false);
    for (let i=0;i<5;i+=1) {
      const ang=i*2.4, dy=hash01(i,6)*.32;
      b.setAnim(TRUNK,-1,0,.38).setColor(barkD);
      b.push().rotateY(ang).translate(0,.65+dy,0).rotateZ(-.62);
      b.cylinder(0,0,0,.068,.032,.94,4,false);
      b.pop();
      b.push().rotateY(ang);
      b.setAnim(FOL,-1,0,1);
      b.setColor(C(['#385c31','#5b782e','#486a35','#486736','#527835'][i]));
      b.blob(.58,1.33+dy,0,.60,.51,.55,0,i*6.1);
      b.setColor(C(i%2 ? '#678637':'#557b3d'));
      b.blob(.72,1.65+dy,-.16,.34,.35,.38,0,3+i);
      b.pop();
    }
    b.setColor(C('#52793c'));
    b.blob(.03,2.02,.11,.86,.72,.75,1,2.1);
    b.setColor(C('#63833b'));
    b.blob(-.32,2.44,-.11,.48,.38,.42,0,6.1);
  },2.8);
  // 2 palm: curved segmented trunk + fronds
  g[2] = vegArrays((b) => {
    b.setColor(C('#7a6040')).setAnim(TRUNK, -1, 0, 1);
    let x = 0, y = 0;
    for (let s = 0; s < 5; s++) { const nx = x + 0.08 + s * 0.03, ny = y + 0.62; b.push().translate(x, y, 0).rotateZ(-0.08 - s * 0.03); b.cylinder(0, 0, 0, 0.11 - s * 0.012, 0.1 - s * 0.012, 0.64, 5, true); b.pop(); x = nx; y = ny; }
    b.setColor(C('#4f7a2e')).setAnim(FOL, -1, 0, 1);
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2;
      b.push().translate(x, y, 0).rotateY(a);
      b.tri([0, 0.05, -0.12], [1.5, -0.35, 0], [0, 0.05, 0.12]);
      b.tri([0, 0.05, 0.12], [1.5, -0.35, 0], [0, 0.05, -0.12]);
      b.tri([0.7, 0.05, -0.28], [1.5, -0.35, 0], [0.7, 0.05, 0.28]);
      b.tri([0.7, 0.05, 0.28], [1.5, -0.35, 0], [0.7, 0.05, -0.28]);
      b.pop();
    }
  }, 3.3);
  // 3 bush
  g[3] = vegArrays((b) => {
    b.setAnim(FOL, -1, 0, 1);
    b.setColor(C('#4b6a30')); b.blob(0, 0.32, 0, 0.55, 0.38, 0.5, 1, 1.3);
    b.setColor(C('#587a38')); b.blob(0.3, 0.25, 0.15, 0.35, 0.28, 0.35, 1, 4.1);
  }, 0.75);
  // 4 dead / bare tree
  g[4] = vegArrays((b) => {
    b.setColor(barkD).setAnim(TRUNK, -1, 0, 1);
    b.cylinder(0, 0, 0, 0.12, 0.06, 2.1, 5, true);
    const br = [[0.9, 0.6, 0.7], [1.3, 2.4, 0.6], [1.6, 4.1, 0.5], [1.15, 5.3, 0.45]];
    for (const [y, a, l] of br) { b.push().translate(0, y, 0).rotateY(a).rotateZ(-0.9); b.cylinder(0, 0, 0, 0.05, 0.02, l, 4, true); b.pop(); }
  }, 2.2);
  // 5 cactus
  g[5] = vegArrays((b) => {
    b.setColor(C('#5c7a3e')).setAnim(TRUNK, -1, 0, 0.1);
    b.cylinder(0, 0, 0, 0.16, 0.14, 1.2, 6, true);
    b.push().translate(0.16, 0.5, 0); b.cylinder(0.12, 0, 0, 0.08, 0.08, 0.12, 5, false); b.cylinder(0.2, 0, 0, 0.08, 0.07, 0.45, 5, true); b.pop();
    b.push().translate(-0.16, 0.7, 0); b.cylinder(-0.12, 0, 0, 0.07, 0.07, 0.1, 5, false); b.cylinder(-0.2, 0, 0, 0.07, 0.06, 0.32, 5, true); b.pop();
  }, 1.2);
  // 6 reeds: crossed blade clusters
  g[6] = vegArrays((b) => {
    b.setAnim(FOL, -1, 0, 1);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05, r = 0.12 + (k % 3) * 0.08, h = 0.55 + (k % 2) * 0.25;
      b.setColor(k % 2 ? C('#6a7a3a') : C('#7d8a44'));
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      b.tri([x - 0.05, 0, z], [x + 0.05, 0, z], [x + Math.cos(a) * 0.12, h, z + Math.sin(a) * 0.12]);
    }
    b.setColor(C('#5a3c22')); b.box(0.05, 0.6, 0.0, 0.05, 0.14, 0.05);
  }, 0.8);
  // 7 rock
  g[7] = vegArrays((b) => {
    b.setColor(C('#7d7a72')).setAnim(TRUNK, -1, 0, 0);
    b.blob(0, 0.1, 0, 0.6, 0.42, 0.5, 1, 3.7);
    b.setColor(C('#6b6860')); b.blob(0.45, 0.02, 0.2, 0.3, 0.24, 0.3, 0, 7.3);
  }, 1);
  return g;
}

// --------------------------------------------------------------------------- manager
export class VegetationManager {
  constructor(world, scene, U, opts = {}) {
    this.world = world; this.scene = scene;
    this.hs = opts.heightScale ?? HEIGHT_SCALE;
    this.geoms = makeVegetationGeometries();
    this.mats = VEG_KINDS.map((_, k) => createVegetationMaterial(U, k));
    this.meshes = [];
    this.cap = VEG_KINDS.map(() => 0);
    this.blocks = new Map();
    this.jobs = new Map();
    this.exclude = null;
    this.group = new THREE.Group(); this.group.name = 'vegetation';
    scene.add(this.group);
    for (let k = 0; k < VEG_KINDS.length; k++) this._alloc(k, 2048);
    this._sig = '';
    this._rev = 0;
    this._frustum = new THREE.Frustum();
    this._m = new THREE.Matrix4();
    this._box = new THREE.Box3();
    this.enabled = true;
    this.densityMul = opts.density ?? 1;
  }
  _alloc(k, cap) {
    const old = this.meshes[k];
    const mesh = new THREE.InstancedMesh(this.geoms[k], this.mats[k], cap);
    mesh.layers.enable(SUN_LAYER);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false;
    if (old) { this.group.remove(old); old.dispose(); }
    this.group.add(mesh);
    this.meshes[k] = mesh; this.cap[k] = cap;
  }
  setExclude(fn) {
    this.exclude = fn;
    // rebuild everything lazily, nearest first; the old scatter stays on screen until its successor is ready
    for (const b of this.blocks.values()) b.stale = true;
    this.jobs.clear();
  }
  invalidateRect(x0, y0, x1, y1) {
    for (const [k, b] of this.blocks) {
      const bx = b.bi * VEG_BLOCK, by = b.bj * VEG_BLOCK;
      if (bx > x1 || bx + VEG_BLOCK < x0 || by > y1 || by + VEG_BLOCK < y0) continue;
      b.stale = true; this.jobs.delete(k);
    }
  }
  // camera: THREE camera; target {x,y}; camDist zoom
  update(camera, target, camDist, deadline) {
    const show = this.enabled && camDist < 760;
    if (!show) { for (const m of this.meshes) m.count = 0; this._sig = 'off'; return; }
    const R = clamp(150 + camDist * 1.05, 190, 560);
    const near = 60 + camDist * 0.35, far = R;
    const i0 = Math.floor((target.x - R) / VEG_BLOCK), i1 = Math.floor((target.x + R) / VEG_BLOCK);
    const j0 = Math.floor((target.y - R) / VEG_BLOCK), j1 = Math.floor((target.y + R) / VEG_BLOCK);
    this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._m);
    const want = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cx = clamp(target.x, i * VEG_BLOCK, (i + 1) * VEG_BLOCK), cy = clamp(target.y, j * VEG_BLOCK, (j + 1) * VEG_BLOCK);
      const d = Math.hypot(cx - target.x, cy - target.y);
      if (d > R) continue;
      want.push({ key: i + ',' + j, i, j, d });
    }
    want.sort((a, b) => a.d - b.d);
    // build missing blocks within budget, then refresh outdated ones
    const missing = want.filter((w) => !this.blocks.has(w.key)), stale = want.filter((w) => this.blocks.get(w.key)?.stale);
    for (const w of missing.concat(stale)) {
      if (now() > deadline) break;
      let job = this.jobs.get(w.key);
      if (!job) { job = new VegJob(this.world, w.i, w.j, { heightScale: this.hs, exclude: this.exclude }); this.jobs.set(w.key, job); }
      if (job.run(deadline)) { this.jobs.delete(w.key); this.blocks.set(w.key, { bi: w.i, bj: w.j, data: job.result, minY: job.minY, maxY: job.maxY, rev: ++this._rev }); }
      else break;
    }
    // desired counts per block (frustum culled, distance-thinned, quantised to 1/8)
    const plan = [];
    let sig = '';
    for (const w of want) {
      const b = this.blocks.get(w.key); if (!b) continue;
      this._box.min.set(w.i * VEG_BLOCK, b.minY - 1, w.j * VEG_BLOCK);
      this._box.max.set((w.i + 1) * VEG_BLOCK, b.maxY + 4, (w.j + 1) * VEG_BLOCK);
      if (!this._frustum.intersectsBox(this._box)) continue;
      const f = w.d <= near ? 1 : clamp(1 - (w.d - near) / Math.max(1, far - near), 0, 1);
      const q = Math.max(1, Math.ceil(f * f * 8 * this.densityMul)) / 8;
      plan.push([b, q]);
      sig += w.key + ':' + q + ':' + b.rev + ';';
    }
    for (const k of this.jobs.keys()) if (!want.some((w) => w.key === k)) this.jobs.delete(k);
    if (sig !== this._sig) { this._sig = sig; this._repack(plan); }
    // evict far blocks
    if (this.blocks.size > 160) {
      for (const [k, b] of this.blocks) {
        const cx = (b.bi + 0.5) * VEG_BLOCK, cy = (b.bj + 0.5) * VEG_BLOCK;
        if (Math.hypot(cx - target.x, cy - target.y) > R + 400) this.blocks.delete(k);
      }
    }
  }
  _repack(plan) {
    for (let k = 0; k < VEG_KINDS.length; k++) {
      let total = 0;
      for (const [b, q] of plan) total += Math.ceil(b.data[k].n * q);
      if (total > this.cap[k]) this._alloc(k, Math.ceil(total * 1.3) + 256);
      const mesh = this.meshes[k];
      const M = mesh.instanceMatrix.array, Cc = mesh.instanceColor.array;
      let o = 0;
      for (const [b, q] of plan) {
        const d = b.data[k]; const n = Math.ceil(d.n * q);
        if (!n) continue;
        M.set(d.mats.subarray(0, n * 16), o * 16);
        Cc.set(d.cols.subarray(0, n * 3), o * 3);
        o += n;
      }
      mesh.count = o;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      if (mesh.instanceMatrix.clearUpdateRanges) { mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, o * 16); }
      if (mesh.instanceColor.clearUpdateRanges) { mesh.instanceColor.clearUpdateRanges(); mesh.instanceColor.addUpdateRange(0, o * 3); }
    }
  }
  instanceCount() { return this.meshes.reduce((s, m) => s + m.count, 0); }
  dispose() {
    for (const m of this.meshes) { this.group.remove(m); m.dispose(); }
    for (const g of this.geoms) g.dispose();
    for (const m of this.mats) m.dispose();
    this.scene.remove(this.group);
  }
}
