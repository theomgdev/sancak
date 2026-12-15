// Map overlays: route ribbon + destination marker, dirt roads, click/hover rings,
// chimney smoke / fire particle field, and the DOM label layer.

import * as THREE from '../vendor/three.module.js';
import { createRibbonMaterial, createRingMaterial, createParticleMaterial } from './shaders.js';
import { hexToLinear } from './meshBuilder.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ ribbons (pure)
// points: [[x,y],...] world; heightFn(x,y)->three Y. Returns arrays for a strip (2 verts per sample).
export function buildRibbonArrays(points, heightFn, step = 1.0, startDist = 0) {
  const pts = (points || []).filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (pts.length < 2) return null;
  const samples = [];
  let acc = startDist;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) { const t = k / n; samples.push([ax + (bx - ax) * t, ay + (by - ay) * t, acc + len * t]); }
    acc += len;
  }
  const last = pts[pts.length - 1]; samples.push([last[0], last[1], acc]);
  const n = samples.length;
  if (n < 2) return null;
  const position = new Float32Array(n * 2 * 3), aSide = new Float32Array(n * 2), aDir = new Float32Array(n * 2 * 2), aDist = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [x, y, d] = samples[i];
    const p0 = samples[Math.max(0, i - 1)], p1 = samples[Math.min(n - 1, i + 1)];
    let dx = p1[0] - p0[0], dy = p1[1] - p0[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const h = heightFn(x, y);
    for (let s = 0; s < 2; s++) {
      const v = i * 2 + s;
      position[v * 3] = x; position[v * 3 + 1] = Number.isFinite(h) ? h : 0; position[v * 3 + 2] = y;
      aSide[v] = s ? 1 : -1; aDir[v * 2] = dx; aDir[v * 2 + 1] = dy; aDist[v] = d;
    }
  }
  const index = new (n * 2 > 65000 ? Uint32Array : Uint16Array)((n - 1) * 6);
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    // CCW from above: a(left) c(next left) b(right)
    index.set([a, b, c, b, d, c], i * 6);
  }
  return { position, aSide, aDir, aDist, index, length: acc };
}
function ribbonGeometry(r) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(r.position, 3));
  g.setAttribute('aSide', new THREE.BufferAttribute(r.aSide, 1));
  g.setAttribute('aDir', new THREE.BufferAttribute(r.aDir, 2));
  g.setAttribute('aDist', new THREE.BufferAttribute(r.aDist, 1));
  g.setIndex(new THREE.BufferAttribute(r.index, 1));
  g.computeBoundingSphere();
  if (g.boundingSphere) g.boundingSphere.radius += 4;
  return g;
}
function mergeRibbons(list) {
  const valid = list.filter(Boolean);
  if (!valid.length) return null;
  let nv = 0, ni = 0; for (const r of valid) { nv += r.aSide.length; ni += r.index.length; }
  const position = new Float32Array(nv * 3), aSide = new Float32Array(nv), aDir = new Float32Array(nv * 2), aDist = new Float32Array(nv);
  const index = new (nv > 65000 ? Uint32Array : Uint16Array)(ni);
  let ov = 0, oi = 0;
  for (const r of valid) {
    position.set(r.position, ov * 3); aSide.set(r.aSide, ov); aDir.set(r.aDir, ov * 2); aDist.set(r.aDist, ov);
    for (let k = 0; k < r.index.length; k++) index[oi + k] = r.index[k] + ov;
    ov += r.aSide.length; oi += r.index.length;
  }
  return { position, aSide, aDir, aDist, index };
}

// Orient a flat XY quad (PlaneGeometry) to the terrain at (x,y).
function placeOnGround(obj, x, y, heightFn, lift, size) {
  const e = Math.max(0.6, size * 0.35);
  const hx = heightFn(x + e, y) - heightFn(x - e, y), hz = heightFn(x, y + e) - heightFn(x, y - e);
  const n = new THREE.Vector3(-hx / (2 * e), 1, -hz / (2 * e)).normalize();
  obj.position.set(x, heightFn(x, y) + lift, y);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
}

// ------------------------------------------------------------------ path + marker
export class PathOverlay {
  constructor(scene, U, heightFn) {
    this.scene = scene; this.U = U; this.heightFn = heightFn;
    this.mat = createRibbonMaterial(U, hexToLinear('#e0bd6a'), 1.6, 0.6);
    this.mesh = null; this._sig = '';
    this.marker = new THREE.Group();
    const quad = new THREE.PlaneGeometry(1, 1);
    this.ringMat = createRingMaterial(hexToLinear('#e0bd6a'), 0);
    this.ringMat.uniforms.uRadius.value = 0.7; this.ringMat.uniforms.uWidthR.value = 0.12;
    this.pulseMat = createRingMaterial(hexToLinear('#e9dfc6'), 0);
    this.pulseMat.uniforms.uWidthR.value = 0.06;
    this.ring = new THREE.Mesh(quad, this.ringMat); this.pulse = new THREE.Mesh(quad, this.pulseMat);
    this.ring.renderOrder = 30; this.pulse.renderOrder = 31;
    this.marker.add(this.ring); this.marker.add(this.pulse);
    // pin: thin pole + diamond (unlit-ish ring material is fine for glow)
    this.pinMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...hexToLinear('#e0bd6a')), transparent: true, opacity: 0.9, depthWrite: false });
    this.pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), this.pinMat);
    this.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5), this.pinMat);
    this.pinGroup = new THREE.Group(); this.pinGroup.add(this.pin); this.pinGroup.add(this.pole);
    this.pole.position.y = 1.1; this.pin.position.y = 2.6; this.pin.scale.set(0.8, 1.4, 0.8);
    this.marker.visible = false; this.pinGroup.visible = false;
    scene.add(this.marker); scene.add(this.pinGroup);
    this.end = null;
  }
  set(points) {
    const pts = Array.isArray(points) ? points.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [];
    let sig = pts.length + ':';
    if (pts.length) { const a = pts[0], b = pts[pts.length - 1]; sig += a[0].toFixed(2) + ',' + a[1].toFixed(2) + ',' + b[0].toFixed(2) + ',' + b[1].toFixed(2); for (let i = 1; i < pts.length - 1; i += Math.max(1, (pts.length / 8) | 0)) sig += ';' + pts[i][0].toFixed(1) + ',' + pts[i][1].toFixed(1); }
    if (sig === this._sig) return;
    this._sig = sig;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
    if (pts.length < 2) { this.marker.visible = false; this.pinGroup.visible = false; this.end = null; return; }
    const r = buildRibbonArrays(pts, this.heightFn, 0.8);
    if (!r) return;
    this.mesh = new THREE.Mesh(ribbonGeometry(r), this.mat);
    this.mesh.renderOrder = 20; this.mesh.frustumCulled = false;
    this.mat.uniforms.uTotal.value = r.length;
    this.scene.add(this.mesh);
    this.end = pts[pts.length - 1];
    this.marker.visible = true; this.pinGroup.visible = true;
  }
  update(dt, t, camDist) {
    const w = clamp(0.45 + camDist * 0.0055, 0.45, 8);
    this.mat.uniforms.uWidth.value = w;
    this.mat.uniforms.uLift.value = 0.15 + camDist * 0.002;
    this.mat.uniforms.uDash.value = clamp(1.6 + camDist * 0.02, 1.6, 30);
    if (this.end) {
      const s = clamp(1.6 + camDist * 0.012, 1.6, 22);
      placeOnGround(this.marker, this.end[0], this.end[1], this.heightFn, 0.25 + camDist * 0.002, s);
      this.ring.scale.setScalar(s); this.pulse.scale.setScalar(s * 1.2);
      const p = (t * 0.8) % 1;
      this.pulseMat.uniforms.uRadius.value = 0.2 + p * 0.75; this.pulseMat.uniforms.uOpacity.value = 1 - p;
      this.ringMat.uniforms.uTimeR.value = t;
      this.pinGroup.position.set(this.end[0], this.heightFn(this.end[0], this.end[1]), this.end[1]);
      this.pinGroup.scale.setScalar(clamp(0.7 + camDist * 0.008, 0.7, 12));
      this.pin.rotation.y = t * 1.5; this.pin.position.y = 2.6 + Math.sin(t * 2.5) * 0.15;
    }
  }
  dispose() {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
    this.scene.remove(this.marker); this.scene.remove(this.pinGroup);
    this.ring.geometry.dispose(); this.mat.dispose(); this.ringMat.dispose(); this.pulseMat.dispose(); this.pinMat.dispose();
    this.pin.geometry.dispose(); this.pole.geometry.dispose();
  }
}

export class RoadsOverlay {
  constructor(scene, U, heightFn) {
    this.scene = scene; this.U = U; this.heightFn = heightFn;
    this.mat = null;
    this.mesh = null;
    this.index = null; // spatial grid of segments for vegetation exclusion
  }
  set(polylines) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
    const list = Array.isArray(polylines) ? polylines : [];
    const rs = [];
    const segs = new Map(); const cell = 32;
    for (const pl of list) {
      const pts = pl && Array.isArray(pl.points) ? pl.points : Array.isArray(pl) ? pl : null;
      if (!pts || pts.length < 2) continue;
      rs.push(buildRibbonArrays(pts, this.heightFn, 1.5));
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; if (!a || !b) continue;
        const x0 = Math.min(a[0], b[0]) - 2, x1 = Math.max(a[0], b[0]) + 2, y0 = Math.min(a[1], b[1]) - 2, y1 = Math.max(a[1], b[1]) + 2;
        for (let ci = Math.floor(x0 / cell); ci <= Math.floor(x1 / cell); ci++) for (let cj = Math.floor(y0 / cell); cj <= Math.floor(y1 / cell); cj++) {
          const k = ci + ',' + cj; let arr = segs.get(k); if (!arr) { arr = []; segs.set(k, arr); } arr.push([a[0], a[1], b[0], b[1]]);
        }
      }
    }
    this.index = segs.size ? { segs, cell } : null;
    const m = mergeRibbons(rs);
    if (!m) return;
    if (!this.mat) this.mat = createRibbonMaterial(this.U, hexToLinear('#8a7255'), 0, 1.3);
    this.mesh = new THREE.Mesh(ribbonGeometry(m), this.mat);
    this.mesh.renderOrder = 4;
    this.scene.add(this.mesh);
  }
  // distance from point to nearest road (or Infinity)
  distance(x, y) {
    if (!this.index) return Infinity;
    const { segs, cell } = this.index;
    const arr = segs.get(Math.floor(x / cell) + ',' + Math.floor(y / cell));
    if (!arr) return Infinity;
    let best = Infinity;
    for (const [ax, ay, bx, by] of arr) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1);
      best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
    }
    return best;
  }
  update(camDist) {
    if (!this.mat) return;
    this.mat.uniforms.uWidth.value = clamp(1.3 + Math.max(0, camDist - 400) * 0.002, 1.3, 4);
    this.mat.uniforms.uLift.value = 0.1 + camDist * 0.0015;
    this.mat.uniforms.uOpacity.value = 0.85;
  }
  dispose() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); } if (this.mat) this.mat.dispose(); }
}

// ------------------------------------------------------------------ rings (click pulse, hover, selection, shadows)
export class RingFX {
  constructor(scene, heightFn) {
    this.scene = scene; this.heightFn = heightFn;
    this.quad = new THREE.PlaneGeometry(1, 1);
    this.pulses = [];
  }
  makeRing(colorHex, mode = 0, radius = 0.8, width = 0.1) {
    const m = createRingMaterial(hexToLinear(colorHex), mode);
    m.uniforms.uRadius.value = radius; m.uniforms.uWidthR.value = width;
    const mesh = new THREE.Mesh(this.quad, m);
    mesh.renderOrder = mode === 1 ? 3 : 25;
    return mesh;
  }
  pulse(x, y, camDist, colorHex = '#e9dfc6') {
    const r = this.makeRing(colorHex, 0, 0.3, 0.09);
    r.userData.t = 0; r.userData.x = x; r.userData.y = y; r.userData.s = clamp(1.4 + camDist * 0.02, 1.4, 40);
    this.scene.add(r); this.pulses.push(r);
    if (this.pulses.length > 8) this._kill(this.pulses.shift());
  }
  _kill(r) { this.scene.remove(r); r.material.dispose(); }
  update(dt) {
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const r = this.pulses[i]; r.userData.t += dt;
      const p = r.userData.t / 0.7;
      if (p >= 1) { this._kill(r); this.pulses.splice(i, 1); continue; }
      placeOnGround(r, r.userData.x, r.userData.y, this.heightFn, 0.25, r.userData.s);
      r.scale.setScalar(r.userData.s);
      r.material.uniforms.uRadius.value = 0.2 + p * 0.75; r.material.uniforms.uOpacity.value = (1 - p) * (1 - p);
    }
  }
  place(obj, x, y, size, lift = 0.2) { placeOnGround(obj, x, y, this.heightFn, lift, size); obj.scale.setScalar(size); }
  dispose() { for (const r of this.pulses) this._kill(r); this.pulses = []; this.quad.dispose(); }
}

// ------------------------------------------------------------------ particles
const PER_TYPE = [5, 7, 1, 4];        // particles per emitter: smoke, fire, glow, ember
const SPEED = [0.11, 1.3, 0.2, 0.45];
export function buildParticleArrays(emitters, additive) {
  let n = 0;
  for (const e of emitters) { const isAdd = e.type !== 0; if (isAdd === additive) n += PER_TYPE[e.type] || 1; }
  const position = new Float32Array(n * 3), aP = new Float32Array(n * 4);
  let o = 0;
  for (const e of emitters) {
    const isAdd = e.type !== 0; if (isAdd !== additive) continue;
    const k = PER_TYPE[e.type] || 1;
    const seed = Math.abs(Math.sin(e.x * 12.9898 + e.z * 78.233) * 43758.5453) % 1;
    for (let i = 0; i < k; i++) {
      position[o * 3] = e.x; position[o * 3 + 1] = e.y; position[o * 3 + 2] = e.z;
      aP[o * 4] = (i / k + seed) % 1; aP[o * 4 + 1] = SPEED[e.type] * (0.85 + ((seed * 7.3 + i * 0.37) % 1) * 0.3);
      aP[o * 4 + 2] = e.type; aP[o * 4 + 3] = (e.size || 1) * (e.type === 2 ? 2.4 : e.type === 1 ? 0.9 : 1);
      o++;
    }
  }
  return { position, aP, count: n };
}
export class ParticleField {
  constructor(scene, U) {
    this.scene = scene;
    this.smokeMat = createParticleMaterial(U, false);
    this.glowMat = createParticleMaterial(U, true);
    this.smoke = null; this.glow = null;
  }
  set(emitters) {
    for (const k of ['smoke', 'glow']) if (this[k]) { this.scene.remove(this[k]); this[k].geometry.dispose(); this[k] = null; }
    for (const [k, add, mat] of [['smoke', false, this.smokeMat], ['glow', true, this.glowMat]]) {
      const a = buildParticleArrays(emitters, add);
      if (!a.count) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
      g.setAttribute('aP', new THREE.BufferAttribute(a.aP, 4));
      const p = new THREE.Points(g, mat); p.frustumCulled = false; p.renderOrder = add ? 41 : 40;
      this.scene.add(p); this[k] = p;
    }
  }
  setPixelScale(s) { this.smokeMat.uniforms.uPixelScale.value = s; this.glowMat.uniforms.uPixelScale.value = s; }
  setVisible(v) { if (this.smoke) this.smoke.visible = v; if (this.glow) this.glow.visible = v; }
  dispose() { this.set([]); this.smokeMat.dispose(); this.glowMat.dispose(); }
}

// ------------------------------------------------------------------ DOM labels
const LABEL_CSS = `
.map-label-layer{position:absolute;pointer-events:none;overflow:hidden;z-index:2;contain:layout style;}
.map-label{position:absolute;left:0;top:0;white-space:nowrap;transform-origin:50% 100%;will-change:transform;
 font-family:"Cormorant SC","EB Garamond",Georgia,serif;font-variant:small-caps;letter-spacing:.06em;
 font-size:12px;line-height:1;color:var(--vellum,#e9dfc6);padding:3px 7px 4px;
 background:linear-gradient(rgba(21,19,15,.82),rgba(34,30,24,.78));border:1px solid rgba(184,144,62,.55);
 box-shadow:0 1px 0 rgba(0,0,0,.5),inset 0 0 0 1px rgba(21,19,15,.6);text-shadow:0 1px 1px #000;transition:opacity .25s;}
.map-label .ml-size{font-family:"EB Garamond",Georgia,serif;font-variant:normal;font-variant-numeric:tabular-nums;
 color:var(--gold-hi,#e0bd6a);margin-left:6px;font-size:11px;letter-spacing:0;}
.map-label .ml-mark{display:inline-block;width:7px;height:7px;margin-right:5px;vertical-align:0;border:1px solid rgba(233,223,198,.6);}
.map-label--town{font-size:15px;padding:4px 9px 5px;border-color:rgba(224,189,106,.8);}
.map-label--castle{font-size:13px;}
.map-label--village{font-size:11px;background:rgba(21,19,15,.62);border-color:rgba(168,154,122,.45);}
.map-label--ruin,.map-label--cave,.map-label--shrine{font-style:italic;color:#f5d990;border-color:#a8844b;background:#241d13cf;}
.map-label--hideout{font-size:11px;color:#d8cba9;background:rgba(40,20,18,.72);border-color:rgba(122,31,31,.7);}
.map-label--party{font-size:11px;background:rgba(21,19,15,.7);border-color:rgba(125,138,143,.5);}
.map-label--feature{background:none;border:none;box-shadow:none;padding:0;font-family:"EB Garamond",Georgia,serif;font-style:italic;font-variant:normal;
 font-size:15px;letter-spacing:.22em;color:rgba(58,42,26,.78);text-shadow:0 0 3px rgba(232,220,188,.95),0 0 6px rgba(232,220,188,.7);}
.map-label--f-river,.map-label--f-marsh{color:rgba(34,64,82,.85);}
.map-label--f-bridge{font-size:12px;letter-spacing:.08em;}
.map-label--f-mountain{letter-spacing:.38em;font-size:16px;}
.map-label--3d.map-label--feature{color:rgba(240,230,205,.88);text-shadow:0 1px 2px #000,0 0 6px rgba(0,0,0,.8);}
.map-label.is-hostile{border-color:rgba(163,58,42,.9);color:#f0d6c6;}
.map-label.is-player{border-color:rgba(224,189,106,.95);color:#f3e7c4;}
.map-label.is-hover{border-color:var(--gold-hi,#e0bd6a);background:rgba(47,42,34,.92);}
.map-label.is-siege::after{content:" \\2694";color:#a33a2a;}
.map-label.is-raided{color:#e6a58a;}
@media (prefers-reduced-motion: reduce){.map-label{transition:none}}
`;
export class LabelLayer {
  constructor(canvas) {
    this.canvas = canvas; this.el = null; this.items = new Map();
    if (typeof document === 'undefined' || !canvas || !canvas.parentElement) return;
    if (!document.getElementById('sancak-map-label-style')) {
      const st = document.createElement('style'); st.id = 'sancak-map-label-style'; st.textContent = LABEL_CSS; document.head.appendChild(st);
    }
    const el = document.createElement('div'); el.className = 'map-label-layer';
    canvas.parentElement.insertBefore(el, canvas.nextSibling);
    this.el = el;
    this.resize();
  }
  resize() {
    if (!this.el || !this.canvas) return;
    const c = this.canvas;
    this.el.style.left = (c.offsetLeft || 0) + 'px'; this.el.style.top = (c.offsetTop || 0) + 'px';
    this.el.style.width = (c.clientWidth || 0) + 'px'; this.el.style.height = (c.clientHeight || 0) + 'px';
  }
  // list: [{key, text, size?, cls, sx, sy, visible, z, color?}]
  sync(list) {
    if (!this.el) return;
    const seen = new Set();
    for (const it of list) {
      seen.add(it.key);
      let e = this.items.get(it.key);
      if (!e) {
        const d = document.createElement('div'); d.className = 'map-label';
        e = { d, text: null, size: null, cls: null, x: -1e9, y: -1e9, vis: null, color: null, z: null };
        this.el.appendChild(d); this.items.set(it.key, e);
      }
      if (e.text !== it.text || e.size !== it.size || e.color !== it.color) {
        e.text = it.text; e.size = it.size; e.color = it.color;
        e.d.textContent = '';
        if (it.color) { const m = document.createElement('span'); m.className = 'ml-mark'; m.style.background = it.color; e.d.appendChild(m); }
        e.d.appendChild(document.createTextNode(it.text || ''));
        if (it.size != null) { const s = document.createElement('span'); s.className = 'ml-size'; s.textContent = String(it.size); e.d.appendChild(s); }
      }
      const cls = 'map-label ' + (it.cls || '');
      if (e.cls !== cls) { e.d.className = cls; e.cls = cls; }
      if (e.vis !== it.visible) { e.d.style.opacity = it.visible ? '1' : '0'; e.vis = it.visible; e.d.style.visibility = it.visible ? 'visible' : 'hidden'; }
      if (it.visible && (Math.abs(e.x - it.sx) > 0.4 || Math.abs(e.y - it.sy) > 0.4)) {
        e.x = it.sx; e.y = it.sy;
        e.d.style.transform = `translate(${it.sx.toFixed(1)}px,${it.sy.toFixed(1)}px) translate(-50%,-100%)`;
      }
      if (e.z !== it.z) { e.d.style.zIndex = String(it.z | 0); e.z = it.z; }
    }
    for (const [k, e] of this.items) if (!seen.has(k)) { e.d.remove(); this.items.delete(k); }
  }
  dispose() { if (this.el) this.el.remove(); this.items.clear(); this.el = null; }
}
