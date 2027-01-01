// Campaign-map camera: orbit around a ground target with damped pan / zoom / rotate / tilt.
// Input listeners attach to the canvas (pointer, wheel) and window (keys). Clicks are only
// reported when the pointer did not drag.

import * as THREE from '../vendor/three.module.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const MIN_DIST = 16, MAX_DIST = 1500;

// Pitch (radians above horizontal) for a zoom distance: tilted when close, steep when far.
export function pitchForDist(d) {
  const t = clamp(Math.log(d / 25) / Math.log(MAX_DIST / 25), 0, 1);
  return 0.58 + (1.18 - 0.58) * Math.pow(t, 0.8);
}

export class CameraRig {
  constructor(camera, canvas, opts = {}) {
    this.camera = camera; this.canvas = canvas;
    this.groundFn = opts.groundFn || (() => 0);      // (x, y) -> three.js Y of ground (>= water)
    this.target = new THREE.Vector2(0, 0); this.goal = new THREE.Vector2(0, 0);
    this.targetY = 0;
    this.dist = opts.dist ?? 120; this.goalDist = this.dist;
    this.yaw = opts.yaw ?? 0; this.goalYaw = this.yaw;
    this.tilt = 0; this.goalTilt = 0;
    this.keys = new Set();
    this.followFn = null;
    this.onClick = null; this.onRightClick = null; this.onFollowBreak = null; this.onHover = null;
    this._ptr = new Map();
    this._drag = null;
    this._ray = new THREE.Raycaster();
    this._v2 = new THREE.Vector2();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._tmp = new THREE.Vector3();
    this._listeners = [];
    this.enabled = true;
    if (canvas && canvas.addEventListener) this._attach();
  }
  _on(el, ev, fn, o) { if (!el || !el.addEventListener) return; el.addEventListener(ev, fn, o); this._listeners.push([el, ev, fn, o]); }
  _attach() {
    const c = this.canvas;
    if (c.style) { c.style.touchAction = 'none'; }
    this._on(c, 'contextmenu', (e) => e.preventDefault());
    this._on(c, 'pointerdown', (e) => this._down(e));
    this._on(c, 'pointermove', (e) => this._move(e));
    this._on(c, 'pointerup', (e) => this._up(e));
    // Wait for the browser's click before opening a window under a finger.
    this._on(c, 'click', () => {
      const tap = this._tap;
      this._tap = null;
      if (tap && this.enabled && this.onClick) this.onClick(tap);
    });
    this._on(c, 'pointercancel', (e) => this._cancel(e));
    this._on(c, 'pointerleave', (e) => { if (!this._drag && this.onHover) this.onHover(null); });
    this._on(c, 'wheel', (e) => this._wheel(e), { passive: false });
    if (typeof window !== 'undefined') {
      this._on(window, 'keydown', (e) => this._key(e, true));
      this._on(window, 'keyup', (e) => this._key(e, false));
      this._on(window, 'blur', () => this.keys.clear());
    }
  }
  detach() { for (const [el, ev, fn, o] of this._listeners) el.removeEventListener(ev, fn, o); this._listeners = []; }

  _rect() { return this.canvas && this.canvas.getBoundingClientRect ? this.canvas.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 }; }
  ndc(clientX, clientY, out = new THREE.Vector2()) {
    const r = this._rect();
    out.set(((clientX - r.left) / Math.max(1, r.width)) * 2 - 1, -((clientY - r.top) / Math.max(1, r.height)) * 2 + 1);
    return out;
  }
  // Intersect the view ray with the horizontal plane at height y (three space). Returns Vector3|null.
  planeHit(clientX, clientY, y, out = new THREE.Vector3()) {
    this._ray.setFromCamera(this.ndc(clientX, clientY, this._v2), this.camera);
    this._plane.constant = -y;
    const hit = this._ray.ray.intersectPlane(this._plane, out);
    if (!hit) return null;
    // reject absurdly far hits (near-horizon rays)
    if (hit.distanceTo(this.camera.position) > this.dist * 12 + 400) return null;
    return hit;
  }

  _down(e) {
    this._tap = null;
    if (!this.enabled) return;
    try { this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    this._ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this._ptr.size >= 2) { // pinch
      const [a, b] = [...this._ptr.values()];
      this._drag = { pinch: true, d0: Math.hypot(a.x - b.x, a.y - b.y), dist0: this.goalDist, moved: true };
      return;
    }
    const grab = this.planeHit(e.clientX, e.clientY, this.targetY);
    this._drag = { button: e.button, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, grab: grab ? grab.clone() : null, pointerType: e.pointerType };
  }
  _move(e) {
    if (!this.enabled) return;
    if (this._ptr.has(e.pointerId)) this._ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = this._drag;
    if (!d) { if (this.onHover) this.onHover(e); return; }
    if (d.pinch) {
      if (this._ptr.size >= 2) {
        const [a, b] = [...this._ptr.values()];
        const dd = Math.hypot(a.x - b.x, a.y - b.y);
        if (d.d0 > 10 && dd > 10) this.goalDist = clamp(d.dist0 * d.d0 / dd, MIN_DIST, MAX_DIST);
      }
      return;
    }
    const dx = e.clientX - d.lx, dy = e.clientY - d.ly;
    d.lx = e.clientX; d.ly = e.clientY;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 5) d.moved = true;
    if (!d.moved) return;
    if (d.button === 0) {
      this._breakFollow();
      if (!d.grab) { d.grab = this.planeHit(e.clientX, e.clientY, this.targetY); return; }
      const q = this.planeHit(e.clientX, e.clientY, d.grab.y, this._tmp);
      if (!q) return;
      let mx = d.grab.x - q.x, mz = d.grab.z - q.z;
      // The ground intersection approaches infinity near the horizon.
      // Limit motion per screen pixel and re-anchor a clipped drag.
      const lim = this.dist * Math.min(.28, 3 * Math.hypot(dx, dy) / Math.max(1,this.canvas.clientHeight));
      const l = Math.hypot(mx, mz); if (l > lim) { mx *= lim / l; mz *= lim / l; d.grab.set(q.x+mx,q.y,q.z+mz); }
      this.target.x += mx; this.target.y += mz; this.goal.copy(this.target);
      this.apply();
    } else if (d.button === 2) {
      this.goalYaw -= dx * 0.006;
      this.goalTilt = clamp(this.goalTilt + dy * 0.003, -0.32, 0.3);
    } else if (d.button === 1) {
      this.goalTilt = clamp(this.goalTilt + dy * 0.004, -0.32, 0.3);
    }
  }
  _up(e) {
    const d = this._drag;
    if (!this._ptr.delete(e.pointerId)) return;
    try { this.canvas.releasePointerCapture && this.canvas.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    if (!d) return;
    if (d.pinch) { if (this._ptr.size === 0) this._drag = null; return; }
    this._drag = null;
    if (!d.moved && this.enabled && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= 5) {
      if (d.button === 0) this._tap = e;
      else if (d.button === 2 && this.onRightClick) this.onRightClick(e);
    }
  }
  _cancel(e) { this._ptr.delete(e.pointerId); this._drag = this._tap = null; }
  _wheel(e) {
    if (!this.enabled) return;
    e.preventDefault();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 400;
    dy = clamp(dy, -300, 300);
    const old = this.goalDist;
    const nd = clamp(old * Math.exp(dy * 0.0013), MIN_DIST, MAX_DIST);
    if (nd === old) return;
    // zoom towards the cursor's ground point
    if (!this.followFn) {
      const p = this.planeHit(e.clientX, e.clientY, this.targetY);
      if (p && nd < old) {
        const radius = Math.hypot(p.x-this.goal.x,p.z-this.goal.y);
        const k = (1 - nd / old) * Math.min(.78, .62*nd / Math.max(1,radius));
        this.goal.x += (p.x - this.goal.x) * k; this.goal.y += (p.z - this.goal.y) * k;
      }
    }
    this.goalDist = nd;
  }
  _key(e, down) {
    if (!this.enabled) { if (this.keys.size) this.keys.clear(); return; }
    // Release keys even if focus or modifiers changed while panning.
    const t = e.target;
    if (down && t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
    if (down && (e.ctrlKey || e.metaKey || e.altKey)) return;
    const k = (e.key || '').toLowerCase();
    const map = { w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right', z: 'rotl', e: 'rotr' };
    const a = map[k]; if (!a) return;
    if (down) this.keys.add(a); else this.keys.delete(a);
  }
  _breakFollow() { if (this.followFn) { this.followFn = null; if (this.onFollowBreak) this.onFollowBreak(); } }

  focus(x, y, instant = false) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    this.goal.set(x, y);
    if (instant) { this.target.set(x, y); this.targetY = this.groundFn(x, y); this.apply(); }
  }

  update(dt) {
    dt = clamp(dt || 0, 0, 0.1);
    if (this.keys.size && this.enabled) {
      const sp = this.dist * 1.1 * dt;
      let fx = 0, fz = 0;
      if (this.keys.has('up')) fz -= 1; if (this.keys.has('down')) fz += 1;
      if (this.keys.has('left')) fx -= 1; if (this.keys.has('right')) fx += 1;
      if (fx || fz) {
        this._breakFollow();
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        // screen-forward on ground = (-sin yaw, -cos yaw)
        this.goal.x += (fx * c + fz * s) * sp; this.goal.y += (-fx * s + fz * c) * sp;
      }
      if (this.keys.has('rotl')) this.goalYaw += 1.7 * dt;
      if (this.keys.has('rotr')) this.goalYaw -= 1.7 * dt;
    }
    if (this.followFn) { const p = this.followFn(); if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) this.goal.set(p.x, p.y); }
    const kT = 1 - Math.exp(-dt * (this.followFn ? 6 : 10));
    const kZ = 1 - Math.exp(-dt * 7), kR = 1 - Math.exp(-dt * 10);
    this.target.x += (this.goal.x - this.target.x) * kT; this.target.y += (this.goal.y - this.target.y) * kT;
    this.dist += (this.goalDist - this.dist) * kZ;
    this.yaw += (this.goalYaw - this.yaw) * kR;
    this.tilt += (this.goalTilt - this.tilt) * kR;
    const gy = this.groundFn(this.target.x, this.target.y);
    this.targetY += (gy - this.targetY) * (1 - Math.exp(-dt * 6));
    if (!Number.isFinite(this.targetY)) this.targetY = 0;
    this.apply();
  }
  pitch() { return clamp(pitchForDist(this.dist) + this.tilt, 0.25, 1.45); }
  apply() {
    const p = this.pitch(), d = this.dist;
    const cx = this.target.x + Math.sin(this.yaw) * Math.cos(p) * d;
    const cz = this.target.y + Math.cos(this.yaw) * Math.cos(p) * d;
    let cy = this.targetY + Math.sin(p) * d;
    const g = this.groundFn(cx, cz);
    const minY = g + 2.5 + d * 0.03;
    if (cy < minY) cy = minY;
    this.camera.position.set(cx, cy, cz);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.target.x, this.targetY + d * 0.02, this.target.y);
    this.camera.near = clamp(d * 0.02, 0.3, 20);
    this.camera.far = Math.max(2000, d * 3 + 5200);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
  get isDragging() { return !!(this._drag && this._drag.moved); }
}
