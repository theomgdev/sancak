// Pure-JS low-poly mesh builder used by settlements, parties and vegetation.
// No DOM, no WebGL: produces typed arrays that are wrapped into THREE.BufferGeometry
// by toGeometry(). All triangles are flat-shaded (faceted, painterly low-poly look).
//
// Vertex streams:
//   position vec3, normal vec3, uv vec2 (unbounded, in "texture repeats"),
//   aColor  vec3  (linear rgb albedo multiplier)
//   aRect   vec4  (atlas sub-rect x,y,w,h; see textures.js ATLAS)
//   aAnim   vec4  (x: emissive amount, y: bob phase (<0 = none), z: spin speed, w: sway weight)
//   aHub    vec3  (pivot for spin animation, object space)

import * as THREE from '../vendor/three.module.js';

export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

// '#rrggbb' | '#rgb' | [r,g,b] (sRGB 0..1) -> linear [r,g,b]
export function hexToLinear(hex, out = [0, 0, 0]) {
  if (Array.isArray(hex)) { out[0] = srgbToLinear(hex[0]); out[1] = srgbToLinear(hex[1]); out[2] = srgbToLinear(hex[2]); return out; }
  let s = typeof hex === 'string' ? hex.trim() : '#888888';
  if (s[0] === '#') s = s.slice(1);
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  const v = parseInt(s.slice(0, 6), 16);
  if (!Number.isFinite(v)) { out[0] = out[1] = out[2] = 0.2; return out; }
  out[0] = srgbToLinear(((v >> 16) & 255) / 255);
  out[1] = srgbToLinear(((v >> 8) & 255) / 255);
  out[2] = srgbToLinear((v & 255) / 255);
  return out;
}
export const mulColor = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mixColor = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Grow {
  constructor(n = 1024) { this.a = new Float32Array(n); this.n = 0; }
  push1(x) { if (this.n + 1 > this.a.length) this._g(); this.a[this.n++] = x; }
  push2(x, y) { if (this.n + 2 > this.a.length) this._g(); this.a[this.n++] = x; this.a[this.n++] = y; }
  push3(x, y, z) { if (this.n + 3 > this.a.length) this._g(); const a = this.a; a[this.n++] = x; a[this.n++] = y; a[this.n++] = z; }
  push4(x, y, z, w) { if (this.n + 4 > this.a.length) this._g(); const a = this.a; a[this.n++] = x; a[this.n++] = y; a[this.n++] = z; a[this.n++] = w; }
  _g() { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
  out() { return this.a.slice(0, this.n); }
}

class GrowIdx {
  constructor(n = 2048) { this.a = new Uint32Array(n); this.n = 0; }
  push3(a, b, c) { if (this.n + 3 > this.a.length) this._g(); const arr = this.a; arr[this.n++] = a; arr[this.n++] = b; arr[this.n++] = c; }
  _g() { const b = new Uint32Array(this.a.length * 2); b.set(this.a); this.a = b; }
  out(vCount) { return vCount <= 65535 ? new Uint16Array(this.a.subarray(0, this.n)) : this.a.slice(0, this.n); }
}

export const WHITE_RECT = [0, 0, 0, 0]; // w=0 -> shader treats as untextured

export class MeshBuilder {
  constructor() {
    this.pos = new Grow(4096); this.nor = new Grow(4096); this.uv = new Grow(2048);
    this.col = new Grow(4096); this.rect = new Grow(4096); this.anim = new Grow(4096); this.hub = new Grow(4096);
    this.idx = new GrowIdx(4096);
    // state
    this.color = [0.8, 0.8, 0.8];
    this.rectV = WHITE_RECT;
    this.animV = [0, -1, 0, 0];
    this.hubV = [0, 0, 0];
    // affine transform: m = [a b c tx; d e f ty; g h i tz] row-major 12
    this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    this._stack = [];
    this.uvScale = 1;
    this.triCount = 0;
  }
  get vertexCount() { return this.pos.n / 3; }
  setColor(c) { this.color = c; return this; }
  setRect(r) { this.rectV = r || WHITE_RECT; return this; }
  setAnim(emit = 0, bob = -1, spin = 0, sway = 0) { this.animV = [emit, bob, spin, sway]; return this; }
  setHub(x, y, z) { this.hubV = [x, y, z]; return this; }
  push() { this._stack.push(this.m.slice()); return this; }
  pop() { if (this._stack.length) this.m = this._stack.pop(); return this; }
  identity() { this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; return this; }
  // post-multiply: m = m * T
  _mul(t) {
    const a = this.m, r = new Array(12);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) r[i * 4 + j] = a[i * 4] * t[j] + a[i * 4 + 1] * t[4 + j] + a[i * 4 + 2] * t[8 + j];
      r[i * 4 + 3] = a[i * 4] * t[3] + a[i * 4 + 1] * t[7] + a[i * 4 + 2] * t[11] + a[i * 4 + 3];
    }
    this.m = r; return this;
  }
  translate(x, y, z) { return this._mul([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); }
  rotateY(a) { const c = Math.cos(a), s = Math.sin(a); return this._mul([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); }
  rotateX(a) { const c = Math.cos(a), s = Math.sin(a); return this._mul([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); }
  rotateZ(a) { const c = Math.cos(a), s = Math.sin(a); return this._mul([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); }
  scale(x, y = x, z = x) { return this._mul([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]); }
  _tp(p) { const m = this.m; return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]]; }

  // Triangle in local coords, CCW when seen from outside. Normal computed after transform.
  tri(a, b, c, ua = [0, 0], ub = [1, 0], uc = [0, 1]) {
    const A = this._tp(a), B = this._tp(b), C = this._tp(c);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) return this; // degenerate
    nx /= l; ny /= l; nz /= l;
    const base = this.pos.n / 3;
    const col = this.color, r = this.rectV, an = this.animV, hb = this._tp(this.hubV);
    for (const [P, U] of [[A, ua], [B, ub], [C, uc]]) {
      this.pos.push3(P[0], P[1], P[2]); this.nor.push3(nx, ny, nz);
      this.uv.push2(U[0] * this.uvScale, U[1] * this.uvScale);
      this.col.push3(col[0], col[1], col[2]); this.rect.push4(r[0], r[1], r[2], r[3]);
      this.anim.push4(an[0], an[1], an[2], an[3]); this.hub.push3(hb[0], hb[1], hb[2]);
    }
    this.idx.push3(base, base + 1, base + 2);
    this.triCount++;
    return this;
  }
  quad(a, b, c, d, ua = [0, 0], ub = [1, 0], uc = [1, 1], ud = [0, 1]) { // a b c d CCW (4 indexed verts, 2 tris)
    const A = this._tp(a), B = this._tp(b), C = this._tp(c), D = this._tp(d);
    let ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    let vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) {
      ux = C[0] - A[0]; uy = C[1] - A[1]; uz = C[2] - A[2];
      vx = D[0] - A[0]; vy = D[1] - A[1]; vz = D[2] - A[2];
      nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
      l = Math.hypot(nx, ny, nz);
      if (l < 1e-12) return this;
    }
    nx /= l; ny /= l; nz /= l;
    const base = this.pos.n / 3;
    const col = this.color, r = this.rectV, an = this.animV, hb = this._tp(this.hubV);
    for (const [P, U] of [[A, ua], [B, ub], [C, uc], [D, ud]]) {
      this.pos.push3(P[0], P[1], P[2]); this.nor.push3(nx, ny, nz);
      this.uv.push2(U[0] * this.uvScale, U[1] * this.uvScale);
      this.col.push3(col[0], col[1], col[2]); this.rect.push4(r[0], r[1], r[2], r[3]);
      this.anim.push4(an[0], an[1], an[2], an[3]); this.hub.push3(hb[0], hb[1], hb[2]);
    }
    this.idx.push3(base, base + 1, base + 2);
    this.idx.push3(base, base + 2, base + 3);
    this.triCount += 2;
    return this;
  }

  // Axis-aligned (in current transform) box; base at y0. uv in world units * tex.
  box(cx, y0, cz, sx, sy, sz, tex = 1) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, y1 = y0 + sy;
    const t = tex;
    // +X
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [0, 0], [sz * t, 0], [sz * t, sy * t], [0, sy * t]);
    // -X
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [0, 0], [sz * t, 0], [sz * t, sy * t], [0, sy * t]);
    // +Z
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0], [sx * t, 0], [sx * t, sy * t], [0, sy * t]);
    // -Z
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0], [sx * t, 0], [sx * t, sy * t], [0, sy * t]);
    // top
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 0], [sx * t, 0], [sx * t, sz * t], [0, sz * t]);
    // bottom
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, 0], [sx * t, 0], [sx * t, sz * t], [0, sz * t]);
    return this;
  }
  // Frustum/cylinder along Y. r0 bottom radius, r1 top radius.
  cylinder(cx, y0, cz, r0, r1, h, seg = 8, capTop = true, capBottom = false, tex = 1, phase = 0) {
    const y1 = y0 + h; const circ = 2 * Math.PI * Math.max(r0, r1);
    for (let i = 0; i < seg; i++) {
      const a0 = phase + (i / seg) * Math.PI * 2, a1 = phase + ((i + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const u0 = (i / seg) * circ * tex, u1 = ((i + 1) / seg) * circ * tex;
      const p00 = [cx + c0 * r0, y0, cz + s0 * r0], p01 = [cx + c1 * r0, y0, cz + s1 * r0];
      const p10 = [cx + c0 * r1, y1, cz + s0 * r1], p11 = [cx + c1 * r1, y1, cz + s1 * r1];
      // outward CCW: going around +angle (x->z) viewed from outside: a0 -> a1 is clockwise when viewed from +Y...
      if (r1 > 1e-6) this.quad(p01, p00, p10, p11, [u1, 0], [u0, 0], [u0, h * tex], [u1, h * tex]);
      else this.tri(p01, p00, [cx, y1, cz], [u1, 0], [u0, 0], [(u0 + u1) / 2, h * tex]);
      if (capTop && r1 > 1e-6) this.tri([cx, y1, cz], p11, p10, [0, 0], [c1 * r1 * tex, s1 * r1 * tex], [c0 * r1 * tex, s0 * r1 * tex]);
      if (capBottom && r0 > 1e-6) this.tri([cx, y0, cz], p00, p01, [0, 0], [c0 * r0 * tex, s0 * r0 * tex], [c1 * r0 * tex, s1 * r0 * tex]);
    }
    return this;
  }
  cone(cx, y0, cz, r, h, seg = 8, tex = 1, phase = 0, capBottom = false) { return this.cylinder(cx, y0, cz, r, 0, h, seg, false, capBottom, tex, phase); }
  // Lathe a profile [[r,y],...] bottom->top around Y.
  lathe(cx, y0, cz, profile, seg = 10, tex = 1) {
    for (let k = 0; k < profile.length - 1; k++) {
      const [ra, ya] = profile[k], [rb, yb] = profile[k + 1];
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const p00 = [cx + c0 * ra, y0 + ya, cz + s0 * ra], p01 = [cx + c1 * ra, y0 + ya, cz + s1 * ra];
        const p10 = [cx + c0 * rb, y0 + yb, cz + s0 * rb], p11 = [cx + c1 * rb, y0 + yb, cz + s1 * rb];
        const u0 = i / seg * 4 * tex, u1 = (i + 1) / seg * 4 * tex, v0 = ya * tex, v1 = yb * tex;
        if (ra > 1e-6 && rb > 1e-6) this.quad(p01, p00, p10, p11, [u1, v0], [u0, v0], [u0, v1], [u1, v1]);
        else if (ra > 1e-6) this.tri(p01, p00, p10, [u1, v0], [u0, v0], [u0, v1]);
        else if (rb > 1e-6) this.tri(p00, p10, p11, [u0, v0], [u0, v1], [u1, v1]);
      }
    }
    return this;
  }
  dome(cx, y0, cz, r, seg = 10, rings = 4, tex = 1, squash = 1) {
    const prof = [];
    for (let k = 0; k <= rings; k++) { const a = (k / rings) * Math.PI / 2; prof.push([Math.cos(a) * r, Math.sin(a) * r * squash]); }
    prof[prof.length - 1][0] = 0;
    return this.lathe(cx, y0, cz, prof, seg, tex);
  }
  // Gable roof over rect (w along X, d along Z) whose eave line is at y0; ridge along X.
  gable(cx, y0, cz, w, d, h, over = 0.12, tex = 1) {
    const x0 = cx - w / 2 - over, x1 = cx + w / 2 + over, z0 = cz - d / 2 - over, z1 = cz + d / 2 + over, yr = y0 + h;
    const sl = Math.hypot(d / 2 + over, h) * tex, L = (x1 - x0) * tex;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, yr, cz], [x0, yr, cz], [0, 0], [L, 0], [L, sl], [0, sl]);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, yr, cz], [x1, yr, cz], [0, 0], [L, 0], [L, sl], [0, sl]);
    // gable ends (triangles) slightly inset
    const gx0 = cx - w / 2, gx1 = cx + w / 2;
    this.tri([gx1, y0, cz + d / 2], [gx1, y0, cz - d / 2], [gx1, yr - over * 0.5, cz], [0, 0], [d * tex, 0], [d * tex / 2, h * tex]);
    this.tri([gx0, y0, cz - d / 2], [gx0, y0, cz + d / 2], [gx0, yr - over * 0.5, cz], [0, 0], [d * tex, 0], [d * tex / 2, h * tex]);
    // underside (so eaves are not see-through from below)
    return this;
  }
  // Hip roof: ridge shortened by `hip` from both ends (hip=d/2 -> pyramid when w==d).
  hip(cx, y0, cz, w, d, h, over = 0.12, tex = 1) {
    const x0 = cx - w / 2 - over, x1 = cx + w / 2 + over, z0 = cz - d / 2 - over, z1 = cz + d / 2 + over, yr = y0 + h;
    const hw = Math.max(0, (w - d) / 2);
    const r0 = [cx - hw, yr, cz], r1 = [cx + hw, yr, cz];
    const sl = Math.hypot(d / 2 + over, h) * tex, L = (x1 - x0) * tex;
    if (hw > 1e-4) {
      this.quad([x0, y0, z1], [x1, y0, z1], r1, r0, [0, 0], [L, 0], [L - hw * tex, sl], [hw * tex, sl]);
      this.quad([x1, y0, z0], [x0, y0, z0], r0, r1, [0, 0], [L, 0], [L - hw * tex, sl], [hw * tex, sl]);
    } else {
      this.tri([x0, y0, z1], [x1, y0, z1], r1, [0, 0], [L, 0], [L / 2, sl]);
      this.tri([x1, y0, z0], [x0, y0, z0], r0, [0, 0], [L, 0], [L / 2, sl]);
    }
    const D = (z1 - z0) * tex;
    this.tri([x1, y0, z1], [x1, y0, z0], r1, [0, 0], [D, 0], [D / 2, sl]);
    this.tri([x0, y0, z0], [x0, y0, z1], r0, [0, 0], [D, 0], [D / 2, sl]);
    return this;
  }
  // Sloped flat-ish shed roof
  slab(cx, y0, cz, w, d, t = 0.08, tex = 1) { return this.box(cx, y0, cz, w, t, d, tex); }
  // Low-poly sphere-ish blob (octahedron subdivided once), centred.
  blob(cx, cy, cz, rx, ry = rx, rz = rx, detail = 1, jitterSeed = 0) {
    let tris = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
      [[1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 0, 1], [-1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, 0, -1], [0, -1, 0]], [[0, 0, -1], [1, 0, 0], [0, -1, 0]]];
    const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
    for (let d = 0; d < detail; d++) {
      const nt = [];
      for (const [a, b, c] of tris) {
        const ab = nrm([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
        const bc = nrm([(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, (b[2] + c[2]) / 2]);
        const ca = nrm([(c[0] + a[0]) / 2, (c[1] + a[1]) / 2, (c[2] + a[2]) / 2]);
        nt.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
      }
      tris = nt;
    }
    const jit = (v) => {
      if (!jitterSeed) return v;
      const h = Math.sin(v[0] * 12.9898 + v[1] * 78.233 + v[2] * 37.719 + jitterSeed) * 43758.5453;
      const k = 1 + ((h - Math.floor(h)) - 0.5) * 0.28; return [v[0] * k, v[1] * k, v[2] * k];
    };
    for (const [a, b, c] of tris) {
      const A = jit(a), B = jit(b), C = jit(c);
      this.tri([cx + A[0] * rx, cy + A[1] * ry, cz + A[2] * rz], [cx + B[0] * rx, cy + B[1] * ry, cz + B[2] * rz], [cx + C[0] * rx, cy + C[1] * ry, cz + C[2] * rz],
        [A[0], A[1]], [B[0], B[1]], [C[0], C[1]]);
    }
    return this;
  }

  // Raw buffers (for tests / custom merging)
  arrays() {
    const count = this.pos.n / 3;
    return {
      position: this.pos.out(), normal: this.nor.out(), uv: this.uv.out(), aColor: this.col.out(),
      aRect: this.rect.out(), aAnim: this.anim.out(), aHub: this.hub.out(), index: this.idx.out(count), count,
    };
  }
  toGeometry(attrs = ['uv', 'aColor', 'aRect', 'aAnim', 'aHub']) {
    return arraysToGeometry(this.arrays(), attrs);
  }
}

const ATTR_SIZE = { position: 3, normal: 3, uv: 2, aColor: 3, aRect: 4, aAnim: 4, aHub: 3 };
export function arraysToGeometry(a, attrs = ['uv', 'aColor', 'aRect', 'aAnim', 'aHub']) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  for (const k of attrs) if (a[k]) g.setAttribute(k, new THREE.BufferAttribute(a[k], ATTR_SIZE[k]));
  if (a.index) g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}
