// Atlas view: a hand-inked parchment map of the infinite world, drawn with Canvas 2D.
// Same public API as MapRenderer, so the game can use it as a WebGL fallback or as the
// "strategic atlas" view (M key). Tiles are painted in module workers when possible.
import { LANG, t as T } from '../i18n/index.js';
import { LabelLayer } from './overlays.js';
import { featuresNear } from '../world/features.js';
import { paintTile, TILE_PX } from './atlasTiles.js';

// The 3D map's zoom is a camera distance; the atlas reads the same number through ZF so that the
// same game zoom shows a similar span of land.
const MIN_DIST = 40, MAX_DIST = 6000, ZF = 2.4;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const now = () => performance.now();

export class AtlasRenderer {
  constructor(srcCanvas, world, opts = {}) {
    this.world = world; this.opts = opts; this.isAtlas = true;
    this.onClick = null; this.onRightClick = null; this.onHover = null; this.onFollowBreak = null;
    // own canvas (the WebGL canvas may hold another context)
    const c = document.createElement('canvas');
    c.className = 'sk-atlas'; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
    srcCanvas.parentElement.insertBefore(c, srcCanvas.nextSibling);
    this.srcCanvas = srcCanvas; srcCanvas.style.visibility = 'hidden';
    this.canvas = c; this.g = c.getContext('2d');
    this.labels = new LabelLayer(c);
    this.cx = opts.x ?? 0; this.cy = opts.y ?? 0; this.dist = (opts.zoom ?? 160) * ZF; this.goalDist = this.dist;
    this.goal = null; this.followId = null;
    this.tiles = new Map(); this.queue = []; this.pending = new Set();
    this._sett = []; this._parties = []; this._path = null; this._hover = null;
    this.time = 0; this.hour = 10; this.season = 'summer'; this.weather = 'clear';
    this.keys = new Set();
    this._initWorkers();
    this._attach();
    this.resize();
    this._prepaintCoarse();
  }

  _prepaintCoarse() {
    // Synchronously paint coarse overview tiles covering the initial viewport so toggling 2D Atlas never flashes blank beige
    const s = this.ppu;
    const L = clamp(Math.round(Math.log2(1.6 / s)) + 2, 0, 7);
    const tw = TILE_PX * 2 ** L;
    const w0 = this.screenToWorld(0, 0), w1 = this.screenToWorld(this.width, this.height);
    const tx0 = Math.floor(w0.x / tw), ty0 = Math.floor(w0.y / tw), tx1 = Math.floor(w1.x / tw), ty1 = Math.floor(w1.y / tw);
    this.frame = 1;
    let count = 0;
    for (let ty = ty0; ty <= ty1 && count < 6; ty++) for (let tx = tx0; tx <= tx1 && count < 6; tx++, count++) {
      const key = L + ':' + tx + ':' + ty;
      if (this.tiles.has(key)) continue;
      const t = { key, L, tx, ty, ready: false, img: null, glyphs: null, used: 1, gen: this.tileGen || 0 };
      this.tiles.set(key, t);
      const { px, glyphs } = paintTile(this.world, tx, ty, L);
      this._onTile({ key, px, glyphs, gen: t.gen });
    }
  }

  // ---------------------------------------------------------------- tiles
  _initWorkers() {
    this.workers = [];
    // Some engines bypass the service worker for imports inside a module worker.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
      const abortWorkers = () => {
        const ws = this.workers;
        this.workers = [];
        for (const wk of ws) {
          if (wk._keys) {
            for (const k of wk._keys) {
              this.pending.delete(k);
              const t = this.tiles.get(k);
              if (t && !t.ready) this.queue.push(t);
            }
            wk._keys.clear();
          }
          try { wk.terminate(); } catch { /* ignore */ }
        }
      };
      for (let i = 0; i < n; i++) {
        const w = new Worker(new URL('./atlasWorker.js', import.meta.url), { type: 'module' });
        w.onmessage = (e) => this._onTile(e.data);
        w.onerror = event => {
          abortWorkers(); // requeue every outstanding tile for the main thread
          if (!event.error && /import|load|network/i.test(event.message)) event.preventDefault();
        };
        w.postMessage({ type: 'init', seed: this.world.seed });
        w.busy = 0;
        this.workers.push(w);
      }
    } catch (e) { for (const w of this.workers) w.terminate(); this.workers = []; }
  }
  _onTile(m) {
    this.pending.delete(m.key);
    const t = this.tiles.get(m.key); if (!t || (m.gen != null && m.gen !== t.gen)) return; // painted before a bridge fell
    const cv = document.createElement('canvas'); cv.width = cv.height = TILE_PX;
    cv.getContext('2d').putImageData(new ImageData(m.px, TILE_PX, TILE_PX), 0, 0);
    t.img = cv; t.glyphs = m.glyphs; t.ready = true;
    for (const w of this.workers) if (w.busy > 0 && w._keys?.has(m.key)) { w.busy--; w._keys.delete(m.key); }
  }
  _tile(L, tx, ty) {
    const key = L + ':' + tx + ':' + ty;
    let t = this.tiles.get(key);
    if (!t) { t = { key, L, tx, ty, ready: false, img: null, glyphs: null, used: 0, gen: this.tileGen || 0 }; this.tiles.set(key, t); this.queue.push(t); }
    t.used = this.frame;
    return t;
  }
  _pump(deadline) {
    // nearest-first
    if (!this.queue.length) return;
    const cx = this.cx, cy = this.cy;
    this.queue.sort((a, b) => {
      const sa = TILE_PX * 2 ** a.L, sb = TILE_PX * 2 ** b.L;
      return (b.L - a.L) * 1e9 + (Math.hypot((a.tx + 0.5) * sa - cx, (a.ty + 0.5) * sa - cy) - Math.hypot((b.tx + 0.5) * sb - cx, (b.ty + 0.5) * sb - cy));
    });
    if (this.workers.length) {
      for (const w of this.workers) {
        w._keys = w._keys || new Set();
        while (w.busy < 3 && this.queue.length) {
          const t = this.queue.shift();
          if (t.used < this.frame - 2) { this.tiles.delete(t.key); continue; }
          w.busy++; w._keys.add(t.key); this.pending.add(t.key);
          w.postMessage({ type: 'tile', key: t.key, tx: t.tx, ty: t.ty, L: t.L, gen: t.gen });
        }
      }
      return;
    }
    while (this.queue.length && now() < deadline) {
      const t = this.queue.shift();
      if (t.used < this.frame - 2) { this.tiles.delete(t.key); continue; }
      const { px, glyphs } = paintTile(this.world, t.tx, t.ty, t.L);
      this._onTile({ key: t.key, px, glyphs });
    }
  }
  _gc() {
    if (this.tiles.size < 900) return;
    for (const [k, t] of this.tiles) if (t.used < this.frame - 240 && !this.pending.has(k)) this.tiles.delete(k);
  }

  // ---------------------------------------------------------------- public API
  resize() {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = c.clientWidth || innerWidth; this.height = c.clientHeight || innerHeight;
    c.width = Math.round(this.width * dpr); c.height = Math.round(this.height * dpr); this.dpr = dpr;
    this.labels.resize();
  }
  get ppu() { return this.height / (this.dist * 1.25); }
  setTime(hours, season = 'summer', weather = 'clear') { this.hour = hours; this.season = season; this.weather = weather; }
  // fallen bridges: the workers' worlds learn it and every painted tile is redone (rare: a storm, a mending)
  setBridges(ids) {
    const list = [...(ids || [])];
    this.world.setBridgesOut?.(list);
    for (const w of this.workers) w.postMessage({ type: 'bridges', out: list });
    this.tileGen = (this.tileGen || 0) + 1;
    this.tiles.clear(); this.queue = []; this.pending.clear();
    for (const w of this.workers) { w.busy = 0; w._keys?.clear(); }
  }
  setSettlements(list) { this._sett = Array.isArray(list) ? list : []; }
  setParties(list) { this._parties = Array.isArray(list) ? list : []; }
  setPath(points) { this._path = points && points.length > 1 ? points : null; }
  setRoads() {}
  setRealmTint() {}
  focus(x, y, instant = false) { if (instant) { this.cx = +x; this.cy = +y; this.goal = null; } else this.goal = { x: +x, y: +y }; }
  follow(id) { this.followId = id == null ? null : id; }
  getCameraTarget() { return { x: this.cx, y: this.cy, zoom: this.dist / ZF }; }
  setZoom(d) { this.goalDist = clamp((+d || 160) * ZF, MIN_DIST, MAX_DIST); }
  worldToScreen(x, y) {
    const s = this.ppu;
    const sx = (x - this.cx) * s + this.width / 2, sy = (y - this.cy) * s + this.height / 2;
    return { x: sx, y: sy, visible: sx > -40 && sy > -40 && sx < this.width + 40 && sy < this.height + 40 };
  }
  screenToWorld(px, py) { const s = this.ppu; return { x: (px - this.width / 2) / s + this.cx, y: (py - this.height / 2) / s + this.cy }; }
  pick(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect(); const px = clientX - r.left, py = clientY - r.top;
    let best = null, bd = 1e9, bp = null;
    for (const p of this._parties) {
      if (!p || p.hidden) continue;
      const s = this.worldToScreen(p.x, p.y); const d = Math.hypot(s.x - px, s.y - py);
      if (d < 14 && d < bd) { bd = d; bp = p; best = { type: 'entity', id: p.id, kind: p.kind }; }
    }
    let sb = null, sd = 1e9;
    for (const st of this._sett) {
      if (st.hidden) continue;
      const s = this.worldToScreen(st.x, st.y); const d = Math.hypot(s.x - px, s.y - py);
      const rr = this._settR(st) + 6;
      if (d < rr && d < sd) { sd = d; sb = { type: 'entity', id: st.id, kind: st.kind }; }
      if (st.harbour) for (const mark of this._seaMarks(st)) {
        const distance = Math.hypot(mark.x-px,mark.y-py);
        if (distance < mark.r+4 && distance < sd) {
          sd = distance; sb = { type: 'entity', id: st.id, kind: st.kind };
        }
      }
    }
    // a friendly party idling on a town should not hide the town itself
    if (best && sb && !bp.hostile) return sb;
    if (best) return best;
    if (sb) return sb;
    const w = this.screenToWorld(px, py);
    return { type: 'ground', x: w.x, y: w.y };
  }
  hover(clientX, clientY) {
    const p = this.pick(clientX, clientY);
    const ent = p && p.type === 'entity' ? p : null;
    const key = ent ? ent.id : null;
    if (key !== (this._hover && this._hover.id)) {
      this._hover = ent; this.canvas.style.cursor = ent ? 'pointer' : '';
      if (this.onHover) try { this.onHover(ent); } catch (e) { console.error(e); }
    }
    return p;
  }
  dispose() {
    this._disposed = true;
    for (const [el, ev, fn, o] of this._ls || []) el.removeEventListener(ev, fn, o);
    for (const w of this.workers) { try { w.terminate(); } catch { /* ignore */ } }
    this.workers = [];
    this.queue = [];
    this.pending.clear();
    this.tiles.clear();
    this.labels.dispose(); this.canvas.remove(); this.srcCanvas.style.visibility = '';
  }

  // ---------------------------------------------------------------- input
  _attach() {
    this._ls = [];
    const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); this._ls.push([el, ev, fn, o]); };
    const c = this.canvas; let drag = null; const ptrs = new Map();
    on(c, 'contextmenu', e => e.preventDefault());
    on(c, 'pointerdown', e => {
      try { c.setPointerCapture(e.pointerId); } catch (_) { /* */ }
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { pinch: true, d0: Math.hypot(a.x - b.x, a.y - b.y), dist0: this.goalDist, moved: true }; return; }
      drag = { b: e.button, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
    });
    on(c, 'pointermove', e => {
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!drag) { this._hp = [e.clientX, e.clientY]; return; }
      if (drag.pinch) { if (ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; const dd = Math.hypot(a.x - b.x, a.y - b.y); if (dd > 10) this.goalDist = clamp(drag.dist0 * drag.d0 / dd, MIN_DIST, MAX_DIST); } return; }
      const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly; drag.lx = e.clientX; drag.ly = e.clientY;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 5) drag.moved = true;
      if (drag.moved && drag.b === 0) { this._breakFollow(); this.cx -= dx / this.ppu; this.cy -= dy / this.ppu; this.goal = null; }
    });
    const up = e => {
      ptrs.delete(e.pointerId);
      const d = drag; if (!d) return;
      if (d.pinch) { if (!ptrs.size) drag = null; return; }
      drag = null;
      if (!d.moved) {
        const p = this.pick(e.clientX, e.clientY);
        if (d.b === 0 && this.onClick) this.onClick(p, e);
        else if (d.b === 2 && this.onRightClick) this.onRightClick(p, e);
        if (p && p.type === 'ground') this._pulse = { x: p.x, y: p.y, t: 0, red: d.b === 2 };
      }
    };
    on(c, 'pointerup', up); on(c, 'pointercancel', e => { ptrs.delete(e.pointerId); drag = null; });
    on(c, 'pointerleave', () => { if (!drag && this._hover) { this._hover = null; this.onHover && this.onHover(null); } });
    on(c, 'wheel', e => {
      e.preventDefault();
      let dy = e.deltaY; if (e.deltaMode === 1) dy *= 16;
      const before = this.screenToWorld(e.clientX - c.getBoundingClientRect().left, e.clientY - c.getBoundingClientRect().top);
      this.goalDist = clamp(this.goalDist * Math.exp(clamp(dy, -300, 300) * 0.0015), MIN_DIST, MAX_DIST);
      this._zoomAnchor = before;
    }, { passive: false });
    on(window, 'keydown', e => { if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; this.keys.add(e.key.toLowerCase()); });
    on(window, 'keyup', e => this.keys.delete(e.key.toLowerCase()));
    on(window, 'blur', () => this.keys.clear());
  }
  _breakFollow() { if (this.followId != null) { this.followId = null; this.onFollowBreak && this.onFollowBreak(); } }

  // ---------------------------------------------------------------- frame
  update(dt) {
    if (this._disposed) return;
    dt = clamp(dt || 0.016, 0, 0.1); this.time += dt; this.frame = (this.frame || 0) + 1;
    // keyboard pan
    const k = this.keys; let mx = 0, my = 0;
    if (k.has('w') || k.has('arrowup')) my -= 1; if (k.has('s') || k.has('arrowdown')) my += 1;
    if (k.has('a') || k.has('arrowleft')) mx -= 1; if (k.has('d') || k.has('arrowright')) mx += 1;
    if ((mx || my) && !document.querySelector('.sk-panel,.sk-town,.sk-modal')) { this._breakFollow(); const sp = this.dist * 1.1 * dt; this.cx += mx * sp; this.cy += my * sp; this.goal = null; }
    // zoom with anchor
    const od = this.dist;
    this.dist += (this.goalDist - this.dist) * (1 - Math.exp(-dt * 10));
    if (this._zoomAnchor && Math.abs(od - this.dist) > 1e-3) {
      const a = this._zoomAnchor, f = this.dist / od;
      this.cx = a.x + (this.cx - a.x) * f; this.cy = a.y + (this.cy - a.y) * f;
    }
    if (Math.abs(this.goalDist - this.dist) < 0.05) this._zoomAnchor = null;
    if (this.followId != null) { const p = this._parties.find(q => q.id === this.followId); if (p) this.goal = { x: p.x, y: p.y }; }
    if (this.goal) {
      const t = 1 - Math.exp(-dt * 6);
      this.cx += (this.goal.x - this.cx) * t; this.cy += (this.goal.y - this.cy) * t;
      if (Math.hypot(this.goal.x - this.cx, this.goal.y - this.cy) < 0.05 && this.followId == null) this.goal = null;
    }
    if (this._hp) { const [x, y] = this._hp; this._hp = null; this.hover(x, y); }
    if (this._pulse) { this._pulse.t += dt; if (this._pulse.t > 0.8) this._pulse = null; }
    this._pump(now() + 6);
    this._gc();
  }

  render() {
    if (this._disposed) return;
    const g = this.g, W = this.width, Hh = this.height, s = this.ppu;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#cdb98e'; g.fillRect(0, 0, W, Hh);
    // pick tile level: one tile pixel ≈ 1.6 screen px
    const L = clamp(Math.round(Math.log2(1.6 / s)), -2, 7);
    const tw = TILE_PX * 2 ** L;
    const w0 = this.screenToWorld(0, 0), w1 = this.screenToWorld(W, Hh);
    const tx0 = Math.floor(w0.x / tw), ty0 = Math.floor(w0.y / tw), tx1 = Math.floor(w1.x / tw), ty1 = Math.floor(w1.y / tw);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const drawn = [];
    // Paint available coarse ancestor underlayer across viewport first so crisp tiles blend cleanly without harsh seams
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const t = this._tile(L, tx, ty);
      const sx = (tx * tw - this.cx) * s + W / 2, sy = (ty * tw - this.cy) * s + Hh / 2, sz = tw * s;
      if (t.ready) { g.drawImage(t.img, sx, sy, sz + 0.6, sz + 0.6); drawn.push(t); continue; }
      for (let up = 1; up <= 4; up++) {
        const L2 = L + up; if (L2 > 9) break;
        const tw2 = TILE_PX * 2 ** L2, ax = Math.floor(tx * tw / tw2), ay = Math.floor(ty * tw / tw2);
        const a = this.tiles.get(L2 + ':' + ax + ':' + ay);
        if (a && a.ready) {
          const f = TILE_PX / 2 ** up, ox = (tx * tw - ax * tw2) / tw2 * TILE_PX, oy = (ty * tw - ay * tw2) / tw2 * TILE_PX;
          g.drawImage(a.img, ox, oy, f, f, sx, sy, sz + 0.6, sz + 0.6);
          a.used = this.frame; break;
        }
        if (up === 2) this._tile(L2, ax, ay); // request a cheap coarse cover
      }
    }
    // glyphs
    if (L <= 3 && s > 0.35) for (const t of drawn) if (t.glyphs) this._glyphs(t.glyphs, s);
    // time of day / season wash
    this._wash();
    // roads of the path
    if (this._path) this._drawPath();
    // settlements
    for (const st of this._sett) if (!st.hidden) this._drawSettlement(st, s);
    // parties
    for (const p of this._parties) if (p && !p.hidden) this._drawParty(p, s);
    if (this._pulse) { const p = this._pulse, q = this.worldToScreen(p.x, p.y); g.strokeStyle = p.red ? 'rgba(150,40,30,' + (1 - p.t / 0.8) + ')' : 'rgba(60,40,20,' + (1 - p.t / 0.8) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, 6 + p.t * 30, 0, 7); g.stroke(); }
    this._frame(W, Hh, s);
    this._labels(s);
  }

  _glyphs(list, s) {
    const g = this.g; const k = clamp(s * 4.2, 4, 16);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [type, x, y, sc] of list) {
      const p = this.worldToScreen(x, y); if (!p.visible) continue;
      const r = k * sc;
      if (type === 1 || type === 2) { // mountain / hill
        const h = type === 1 ? r * 1.1 : r * 0.55, w = type === 1 ? r * 0.9 : r * 0.9;
        g.fillStyle = type === 1 ? 'rgba(236,226,200,.9)' : 'rgba(214,196,150,.7)';
        g.beginPath(); g.moveTo(p.x - w, p.y); g.quadraticCurveTo(p.x - w * 0.3, p.y - h * 0.6, p.x, p.y - h); g.quadraticCurveTo(p.x + w * 0.35, p.y - h * 0.55, p.x + w, p.y); g.closePath(); g.fill();
        g.fillStyle = 'rgba(80,60,38,.28)';
        g.beginPath(); g.moveTo(p.x, p.y - h); g.quadraticCurveTo(p.x + w * 0.35, p.y - h * 0.55, p.x + w, p.y); g.lineTo(p.x + w * 0.1, p.y); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(58,42,26,.85)'; g.lineWidth = Math.max(0.8, r * 0.09);
        g.beginPath(); g.moveTo(p.x - w, p.y); g.quadraticCurveTo(p.x - w * 0.3, p.y - h * 0.6, p.x, p.y - h); g.quadraticCurveTo(p.x + w * 0.35, p.y - h * 0.55, p.x + w, p.y); g.stroke();
        if (type === 1 && r > 7) { g.strokeStyle = 'rgba(58,42,26,.5)'; g.beginPath(); g.moveTo(p.x, p.y - h); g.lineTo(p.x + w * 0.15, p.y - h * 0.45); g.stroke(); }
      } else if (type === 3) { // broadleaf
        const rr = r * 0.42;
        g.fillStyle = 'rgba(78,98,52,.85)'; g.beginPath(); g.arc(p.x, p.y - rr, rr, 0, 7); g.fill();
        g.strokeStyle = 'rgba(40,46,24,.8)'; g.lineWidth = Math.max(0.6, rr * 0.18); g.stroke();
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.y - rr * 0.2); g.stroke();
      } else if (type === 4) { // conifer
        const hh = r * 0.95, ww = r * 0.32;
        g.fillStyle = 'rgba(58,80,56,.9)'; g.beginPath(); g.moveTo(p.x, p.y - hh); g.lineTo(p.x + ww, p.y); g.lineTo(p.x - ww, p.y); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(30,40,26,.8)'; g.lineWidth = Math.max(0.6, r * 0.07); g.stroke();
      } else if (type === 5) { // reeds
        g.strokeStyle = 'rgba(58,70,40,.75)'; g.lineWidth = Math.max(0.6, r * 0.07);
        g.beginPath(); for (let i = -1; i <= 1; i++) { g.moveTo(p.x + i * r * 0.18, p.y); g.lineTo(p.x + i * r * 0.28, p.y - r * 0.55); } g.stroke();
      } else if (type === 6) { // dune
        g.strokeStyle = 'rgba(120,90,50,.6)'; g.lineWidth = Math.max(0.6, r * 0.08);
        g.beginPath(); g.moveTo(p.x - r * 0.7, p.y); g.quadraticCurveTo(p.x, p.y - r * 0.45, p.x + r * 0.7, p.y); g.stroke();
      }
    }
  }
  _wash() {
    const g = this.g, h = ((this.hour % 24) + 24) % 24;
    const night = h < 5 || h > 21 ? 1 : h < 7 ? (7 - h) / 2 : h > 19 ? (h - 19) / 2 : 0;
    const dusk = h > 17 && h < 20.5 ? 1 - Math.abs(h - 19) / 1.5 : h > 5 && h < 8 ? 1 - Math.abs(h - 6.5) / 1.5 : 0;
    g.save(); g.globalCompositeOperation = 'multiply';
    if (night > 0) { g.fillStyle = `rgba(70,84,130,${0.55 * night})`; g.fillRect(0, 0, this.width, this.height); }
    if (dusk > 0) { g.fillStyle = `rgba(240,170,110,${0.25 * dusk})`; g.fillRect(0, 0, this.width, this.height); }
    if (this.season === 'winter') { g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(80,90,110,.16)'; g.fillRect(0, 0, this.width, this.height); }
    if (this.season === 'autumn') { g.fillStyle = 'rgba(230,170,110,.12)'; g.fillRect(0, 0, this.width, this.height); }
    if (this.weather === 'rain' || this.weather === 'storm') { g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(120,130,140,.22)'; g.fillRect(0, 0, this.width, this.height); }
    if (this.weather === 'fog') { g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(120,120,120,.22)'; g.fillRect(0, 0, this.width, this.height); }
    g.restore();
  }
  _drawPath() {
    const g = this.g; const pts = this._path;
    g.save(); g.lineWidth = 2.4; g.strokeStyle = 'rgba(128,32,26,.85)'; g.setLineDash([7, 6]); g.lineDashOffset = -this.time * 18;
    g.beginPath();
    pts.forEach((p, i) => { const q = this.worldToScreen(p[0], p[1]); i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); });
    g.stroke(); g.setLineDash([]);
    const e = pts[pts.length - 1], q = this.worldToScreen(e[0], e[1]);
    g.strokeStyle = 'rgba(128,32,26,.95)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(q.x - 6, q.y - 6); g.lineTo(q.x + 6, q.y + 6); g.moveTo(q.x + 6, q.y - 6); g.lineTo(q.x - 6, q.y + 6); g.stroke();
    g.restore();
  }
  _settR(st) {
    const s = this.ppu;
    const base = st.kind === 'town' ? 9 : st.kind === 'castle' ? 7 : st.kind === 'village' ? 4.2 : 4;
    return clamp(base * Math.pow(s * 2.2, 0.45), base * 0.55, base * 2.6);
  }
  // Piers and islands are reached through the same port town. Separate
  // screen anchors keep the offshore symbols visible when its walls scroll off.
  _seaMarks(st) {
    const h = st.harbour, s = this.ppu;
    const r = this._settR(st), d = clamp(r*.78,6,14);
    const port = this.worldToScreen(h.x+h.dx*5.35-h.dy*1.5,h.y+h.dy*5.35+h.dx*1.5);
    const town = this.worldToScreen(st.x,st.y);
    const a = h.island && this.worldToScreen(h.island.x,h.island.y);
    const dock = { ...port, r:d };
    if (Math.hypot(town.x-port.x,town.y-port.y) < r+d+1) {
      dock.x = town.x+h.dx*(r+d*.8);
      dock.y = town.y+h.dy*(r+d*.8);
    }
    const marks = [dock];
    if (a && s>.25 && Math.hypot(a.x-dock.x,a.y-dock.y)>d*2+4)
      marks.push({ ...a, r:d });
    return marks;
  }
  _drawHarbour(st) {
    const [p, a] = this._seaMarks(st), g = this.g;
    if (!p.visible && !a?.visible) return;
    const ink = '#312923', sail = '#fff0c5';
    g.save();
    if (a) {
      g.strokeStyle = '#f7e7beaa'; g.lineWidth = 1.2; g.setLineDash([3,5]);
      g.beginPath(); g.moveTo(p.x,p.y); g.lineTo(a.x,a.y); g.stroke(); g.setLineDash([]);
      if (a.visible) {
        g.save(); g.translate(a.x,a.y); g.scale(a.r,a.r);
        g.lineWidth=.13; g.lineJoin='round'; g.strokeStyle=ink;
        g.fillStyle='#b8aa76'; g.beginPath(); g.ellipse(0,.36,1,.42,0,0,7); g.fill(); g.stroke();
        g.fillStyle=sail; g.beginPath(); g.moveTo(-.32,.38); g.lineTo(-.21,-.5);
        g.lineTo(.21,-.5); g.lineTo(.32,.38); g.closePath(); g.fill(); g.stroke();
        g.fillStyle='#9f472c'; g.beginPath(); g.moveTo(-.38,-.5); g.lineTo(0,-1);
        g.lineTo(.38,-.5); g.closePath(); g.fill(); g.stroke();
        g.fillStyle=ink; g.fillRect(-.09,.04,.18,.34); g.restore();
      }
    }
    if (p.visible) {
      g.translate(p.x,p.y); g.scale(p.r,p.r);
      g.lineWidth=.13; g.strokeStyle=ink; g.lineJoin='round';
      g.beginPath(); g.moveTo(-.03,-1); g.lineTo(-.03,.52); g.stroke();
      g.fillStyle=sail; g.beginPath(); g.moveTo(-.03,-.94); g.lineTo(.86,.1);
      g.lineTo(-.03,.1); g.closePath(); g.fill(); g.stroke();
      g.fillStyle='#ecc484'; g.beginPath(); g.moveTo(-.22,-.68); g.lineTo(-.82,.15);
      g.lineTo(-.22,.15); g.closePath(); g.fill(); g.stroke();
      g.fillStyle='#965034'; g.beginPath(); g.moveTo(-1,.38); g.lineTo(.98,.38);
      g.lineTo(.59,.82); g.lineTo(-.62,.82); g.closePath(); g.fill(); g.stroke();
    }
    g.restore();
  }
  _drawSettlement(st, s) {
    if (st.harbour) this._drawHarbour(st);
    const p = this.worldToScreen(st.x, st.y); if (!p.visible) return;
    if (st.kind === 'village' && s < 0.12) return;
    if (st.kind === 'hideout' && s < 0.3) return;
    const g = this.g, r = this._settR(st), col = st.ownerColor || '#6a5a40';
    const hover = this._hover && String(this._hover.id) === String(st.id);
    g.save(); g.translate(p.x, p.y);
    g.lineWidth = Math.max(1, r * 0.14); g.strokeStyle = '#2a1e12';
    if (st.kind === 'ruin' || st.kind === 'cave' || st.kind === 'shrine') {
      g.fillStyle = col; g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8, d = r * (i%2 ? .73 : 1.38);
        g.lineTo(Math.cos(a)*d, Math.sin(a)*d);
      }
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#352319'; g.beginPath(); g.arc(0,0,r*.36,0,7); g.fill();
    } else if (st.kind === 'town') {
      // walled ring with towers
      g.fillStyle = '#e8dcbc'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(0, 0, r * 0.62, 0, 7); g.fill(); g.stroke();
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.fillStyle = '#e8dcbc'; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, r * 0.22, 0, 7); g.fill(); g.stroke(); }
      g.fillStyle = '#2a1e12'; g.fillRect(-r * 0.12, -r * 0.5, r * 0.24, r * 0.5);
    } else if (st.kind === 'castle') {
      g.fillStyle = '#e8dcbc'; g.fillRect(-r, -r * 0.7, r * 2, r * 1.4); g.strokeRect(-r, -r * 0.7, r * 2, r * 1.4);
      for (const sx of [-1, 1]) { g.fillRect(sx * r - r * 0.3, -r * 1.05, r * 0.6, r * 1.75); g.strokeRect(sx * r - r * 0.3, -r * 1.05, r * 0.6, r * 1.75); }
      g.fillStyle = col; g.fillRect(-r * 0.5, -r * 0.45, r, r * 0.9); g.strokeRect(-r * 0.5, -r * 0.45, r, r * 0.9);
    } else if (st.kind === 'village' && Number.isFinite(st.building)) {
      // a village being founded: one finished house per quarter of the work, the rest as open frames
      for (const [i, [dx, dy]] of [[-0.7, 0.2], [0.6, 0.35], [0, -0.5], [0.05, 0.75]].entries()) {
        g.beginPath(); g.moveTo(dx * r - r * 0.4, dy * r + r * 0.28); g.lineTo(dx * r - r * 0.4, dy * r - r * 0.08); g.lineTo(dx * r, dy * r - r * 0.45); g.lineTo(dx * r + r * 0.4, dy * r - r * 0.08); g.lineTo(dx * r + r * 0.4, dy * r + r * 0.28); g.closePath();
        if (i < Math.round(st.building * 4)) { g.fillStyle = '#e8dcbc'; g.fill(); }
        g.stroke();
      }
      g.fillStyle = col; g.beginPath(); g.moveTo(r * 0.9, -r * 0.9); g.lineTo(r * 0.9, r * 0.2); g.stroke(); g.fillRect(r * 0.9, -r * 0.9, r * 0.45, r * 0.3);
    } else if (st.kind === 'village') {
      g.fillStyle = '#e8dcbc'; for (const [dx, dy] of [[-0.7, 0.2], [0.6, 0.35], [0, -0.5]]) {
        g.beginPath(); g.moveTo(dx * r - r * 0.45, dy * r + r * 0.3); g.lineTo(dx * r - r * 0.45, dy * r - r * 0.1); g.lineTo(dx * r, dy * r - r * 0.5); g.lineTo(dx * r + r * 0.45, dy * r - r * 0.1); g.lineTo(dx * r + r * 0.45, dy * r + r * 0.3); g.closePath(); g.fill(); g.stroke();
      }
      g.fillStyle = col; g.beginPath(); g.arc(0, r * 0.15, r * 0.22, 0, 7); g.fill();
      if (st.raided) { g.strokeStyle = 'rgba(160,50,30,.9)'; g.beginPath(); g.moveTo(-r, -r); g.lineTo(r, r); g.stroke(); }
    } else {
      g.fillStyle = '#5a2a22'; g.beginPath(); g.moveTo(0, -r); g.lineTo(r, r * 0.7); g.lineTo(-r, r * 0.7); g.closePath(); g.fill(); g.stroke();
    }
    if(st.yurt){g.fillStyle='#ffcf76';g.beginPath();g.arc(r,-r,.56*r,0,Math.PI*2);g.fill();g.stroke();}
    if(st.waqf||st.saray){
      g.lineWidth=1;
      if(st.waqf){g.fillStyle='#4d9b94';g.beginPath();g.arc(-r,r*.8,r*.42,0,7);g.fill();g.stroke();}
      if(st.saray){g.fillStyle='#b76b3e';g.fillRect(.7*r,.5*r,.7*r,.7*r);g.strokeRect(.7*r,.5*r,.7*r,.7*r);}
    }
    if (st.underSiege) { g.strokeStyle = 'rgba(160,40,30,.9)'; g.lineWidth = 2; g.setLineDash([3, 3]); g.beginPath(); g.arc(0, 0, r * 1.7, 0, 7); g.stroke(); g.setLineDash([]); }
    if (hover) { g.strokeStyle = 'rgba(224,189,106,.95)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r * 1.5, 0, 7); g.stroke(); }
    g.restore();
  }
  _drawParty(p, s) {
    const q = this.worldToScreen(p.x, p.y); if (!q.visible) return;
    const g = this.g, isPlayer = p.kind === 'player';
    const hover = this._hover && String(this._hover.id) === String(p.id);
    const r = clamp(3 + Math.sqrt(p.size || 1) * 0.55, 4, 11) * clamp(Math.pow(s * 3, 0.25), 0.7, 1.4);
    g.save(); g.translate(q.x, q.y);
    // pennant on a pole
    const bob = p.moving ? Math.sin(this.time * 8 + (p.id?.length || 1)) * 0.8 : 0;
    g.strokeStyle = '#1e150c'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r * 2.2 + bob); g.stroke();
    g.fillStyle = p.color || '#7a6a50';
    g.beginPath(); g.moveTo(0, -r * 2.2 + bob); g.lineTo(r * 1.5, -r * 1.85 + bob); g.lineTo(0, -r * 1.5 + bob); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = isPlayer ? '#e0bd6a' : p.hostile ? '#a33a2a' : '#e8dcbc';
    g.beginPath(); g.arc(0, 0, r * 0.55, 0, 7); g.fill(); g.lineWidth = 1.2; g.stroke();
    if (isPlayer || hover) { g.strokeStyle = isPlayer ? 'rgba(224,189,106,.9)' : 'rgba(240,220,170,.9)'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, r * 1.2 + Math.sin(this.time * 3) * 1.2, 0, 7); g.stroke(); }
    g.restore();
  }
  _frame(W, H, s) {
    const g = this.g;
    // vignette
    const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(60,40,20,0)'); v.addColorStop(1, 'rgba(60,40,20,.45)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    // compass rose (bottom-right)
    const cx = W - 70, cy = H - 120, R = 34;
    g.save(); g.translate(cx, cy); g.globalAlpha = 0.85;
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 1;
    g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.8, 0, 7); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - Math.PI / 2, long = i % 2 === 0, l = long ? R * 1.05 : R * 0.6;
      g.fillStyle = i === 0 ? '#8a2a20' : long ? '#3a2a1a' : '#7a6a50';
      g.beginPath(); g.moveTo(Math.cos(a) * l, Math.sin(a) * l); g.lineTo(Math.cos(a + 0.35) * R * 0.18, Math.sin(a + 0.35) * R * 0.18); g.lineTo(0, 0); g.lineTo(Math.cos(a - 0.35) * R * 0.18, Math.sin(a - 0.35) * R * 0.18); g.closePath(); g.fill();
    }
    g.fillStyle = '#3a2a1a'; g.font = '600 12px "IM Fell English SC", Georgia, serif'; g.textAlign = 'center'; g.fillText(LANG === 'en' ? 'N' : 'K', 0, -R - 6);
    g.restore();
    // scale bar (bottom-left)
    const units = [10, 25, 50, 100, 250, 500, 1000, 2500];
    let u = units[0]; for (const x of units) if (x * s < 140) u = x;
    const bx = 24, by = H - 92, bw = u * s;
    g.save(); g.fillStyle = 'rgba(232,220,188,.85)'; g.fillRect(bx - 8, by - 20, bw + 16, 32);
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 1; g.strokeRect(bx - 8, by - 20, bw + 16, 32);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#e8dcbc' : '#3a2a1a'; g.fillRect(bx + i * bw / 4, by, bw / 4, 5); }
    g.strokeRect(bx, by, bw, 5);
    g.fillStyle = '#3a2a1a'; g.font = '12px "EB Garamond", Georgia, serif'; g.textAlign = 'left';
    g.fillText(T('{n} fersah', { n: u }), bx, by - 6);
    g.restore();
  }
  _labels(s) {
    const items = []; const hk = this._hover ? String(this._hover.id) : null;
    for (const st of this._sett) {
      if (st.hidden) continue;
      if (st.harbour?.island && s > .72) {
        const a = this._seaMarks(st)[1];
        if (a?.visible) items.push({ key:'isle:'+st.id, text:st.harbour.island.name, cls:'map-label--village',
          sx:a.x, sy:a.y-a.r-5, visible:true, z:12 });
      }
      const isH = hk === String(st.id);
      let show = st.kind === 'town' ? true : st.kind === 'castle' ? s > 0.18 : st.kind === 'village' ? s > 0.45 : s > 0.8;
      if (isH) show = true; if (!show) continue;
      const p = this.worldToScreen(st.x, st.y); if (!p.visible) continue;
      let cls = 'map-label--' + (st.kind || 'village'); if (isH) cls += ' is-hover'; if (st.underSiege) cls += ' is-siege'; if (st.raided) cls += ' is-raided';
      items.push({ key: 's:' + st.id, text: st.name || '', cls, sx: p.x, sy: p.y - this._settR(st) - 4, visible: true, z: st.kind === 'town' ? 30 : 20, color: st.ownerColor || null });
    }
    // named rivers, ranges and forests: only when the view is wide enough to hold them
    if (s < 0.55) {
      const r = Math.max(this.width, this.height) / 2 / s;
      for (const f of featuresNear(this.world, this.cx, this.cy, r, 2)) {
        const q = this.worldToScreen(f.x, f.y); if (!q.visible) continue;
        items.push({ key: 'f:' + f.id, text: f.name, cls: 'map-label--feature map-label--f-' + f.kind, sx: q.x, sy: q.y, visible: true, z: 5 });
      }
    }
    for (const p of this._parties) {
      if (!p || p.hidden) continue;
      const isP = p.kind === 'player', isH = hk === String(p.id);
      if (!(isH || isP || s > 0.9)) continue;
      const q = this.worldToScreen(p.x, p.y); if (!q.visible) continue;
      let cls = 'map-label--party'; if (p.hostile) cls += ' is-hostile'; if (isP) cls += ' is-player'; if (isH) cls += ' is-hover';
      items.push({ key: 'p:' + p.id, text: p.label || '', size: Number.isFinite(+p.size) ? Math.round(+p.size) : null, cls, sx: q.x, sy: q.y - 26, visible: true, z: isP ? 60 : isH ? 50 : p.hostile ? 45 : 25 });
    }
    // declutter: higher-priority labels win, the rest step aside (player and hover always show)
    // Reserve exclusion zones for bottom-right compass rose & bottom-left scale bar
    const placed = [
      { x0: this.width - 122, x1: this.width - 18, y0: this.height - 178, y1: this.height - 76 },
      { x0: 8, x1: 196, y0: this.height - 124, y1: this.height - 70 },
    ];
    for (const it of items.slice().sort((a, b) => b.z - a.z)) {
      const w = (it.text.length * 7 + (it.size != null ? 26 : 12)), h = 18;
      const r = { x0: it.sx - w / 2, x1: it.sx + w / 2, y0: it.sy - h, y1: it.sy };
      const must = it.cls.includes('is-player') || it.cls.includes('is-hover');
      const hit = placed.some(o => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0);
      const occluded = this.hudBounds && (r.y0 < this.hudBounds.top || r.y1 > this.hudBounds.bottom);
      if ((hit || occluded) && !must) { it.visible = false; continue; }
      placed.push(r);
    }
    this.labels.sync(items);
  }
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    return true;
  } catch (e) { return false; }
}
