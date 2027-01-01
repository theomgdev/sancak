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
const partyRadius = (p, s) => Math.max(p.kind === 'player' ? 8 : 0,
  clamp(3 + Math.sqrt(p.size || 1) * .55, 4, 11) * clamp((s * 3) ** .25, .7, 1.4));
const INK = '#302116', PAPER = '#fff0c9', LIME = '#e7d3aa', SHADE = '#ae8760';

// Tiny illuminated miniatures. One unit is 1/20th of the marker radius.
// Keep ownership dyes on the roofs and reserve dark strokes for silhouettes.
function shape(g, colour, outline, xy) {
  g.beginPath(); g.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) g.lineTo(xy[i], xy[i+1]);
  g.closePath();
  if (colour) { g.fillStyle = colour; g.fill(); }
  if (outline) g.stroke();
}

function citadel(g, st, r, dye) {
  const town = st.kind === 'town';
  g.save(); g.scale(r / 20, r / 20);
  g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = Math.max(1.45, 21 / r);
  g.fillStyle = '#462a195e';
  g.beginPath(); g.ellipse(1, 13, town ? 23 : 25, 5.5, 0, 0, 7); g.fill();
  if (town) {
    // Round enclosure, a dome in the south, steep roofs in the north.
    g.fillStyle = SHADE; g.beginPath(); g.ellipse(0, 1, 20, 15, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = PAPER; g.beginPath(); g.ellipse(0, -2, 20, 13, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = dye; g.beginPath(); g.ellipse(0, -2, 16, 10, 0, 0, 7); g.fill();
    shape(g, LIME, true, [-8,5,-8,-10,8,-10,8,5]);
    g.fillStyle = SHADE; g.fillRect(3, -9, 4.5, 13);
    if (st.culture === 'desert' || st.culture === 'empire') {
      g.beginPath(); g.moveTo(-10,-10); g.quadraticCurveTo(-9,-18,0,-20);
      g.quadraticCurveTo(9,-18,10,-10); g.closePath(); g.fillStyle=dye; g.fill(); g.stroke();
    } else shape(g, dye, true, [-11,-10,0,-21,11,-10]);
    shape(g, '#ffffff59', false, [-8,-11,-1,-19,-3,-11]);
    g.fillStyle = INK; for (const x of [-5,0,5]) g.fillRect(x-1,-7,2,4);
  } else {
    shape(g, LIME, true, [-17,13,-17,-7,17,-7,17,13]);
    g.fillStyle = PAPER; g.fillRect(-16,-6,32,2);
    shape(g, dye, true, [-9,-7,-9,-17,9,-17,9,-7,0,-3]);
    shape(g, PAPER, false, [-3,-11,0,-15,3,-11,0,-8]);
  }
  for (const s of [-1,1]) {
    g.save(); g.scale(s,1); g.translate(town ? 16 : 18,0);
    if (town) {
      shape(g, LIME, true, [-5,11,-5,-4,5,-4,5,9]);
      shape(g, dye, true, [-7,-4,0,-13,7,-4]);
      shape(g, '#ffffff63', false, [-5,-5,0,-11,-2,-5]);
    } else {
      shape(g, LIME, true, [-6,14,-6,-10,-8,-11,-8,-20,-4,-20,-4,-16,-2,-16,-2,-20,2,-20,2,-16,4,-16,4,-20,8,-20,8,-11,6,-10,6,14]);
      g.fillStyle=SHADE; g.fillRect(-5,-12,10,3);
      g.fillStyle=dye; g.fillRect(-5,4,10,3);
    }
    g.fillStyle = '#56331a65'; g.fillRect(s === 1 ? 2 : -4, town ? -3 : -9, 2.5, town ? 12 : 22);
    g.fillStyle = INK; g.fillRect(-1.25,town ? -1 : -6,2.5,6);
    g.restore();
  }
  const bottom = town ? 17 : 14;
  if (town) shape(g, LIME, true, [-12,12,-12,0,-8,0,-8,3,-4,3,-4,0,4,0,4,3,8,3,8,0,12,0,12,12,7,16,-7,16]);
  g.fillStyle=INK; g.beginPath(); g.moveTo(-5,bottom); g.lineTo(-5,bottom-8);
  g.quadraticCurveTo(0,bottom-15,5,bottom-8); g.lineTo(5,bottom); g.fill();
  g.fillStyle=SHADE; g.fillRect(-2.7,bottom-7,1,6); g.fillRect(1.6,bottom-7,1,6);
  g.restore();
}

function hamlet(g, r, dye) {
  g.save(); g.scale(r / 20,r / 20);
  g.lineJoin = 'round'; g.lineWidth = 19 / r; g.strokeStyle = INK;
  g.fillStyle = '#482a185e'; g.beginPath(); g.ellipse(1,11,23,6,0,0,7); g.fill();
  for (const [x,y] of [[0,-8],[-12,5],[11,7]]) {
    g.save(); g.translate(x,y);
    shape(g, LIME, true, [-9,7,-9,-3,9,-3,9,7]);
    g.fillStyle = SHADE; g.fillRect(2,-2,6,8);
    shape(g, dye, true, [-12,-2,0,-13,12,-2]);
    shape(g, '#ffffff5e', false, [-7,-3,0,-10,-3,-3]);
    g.fillStyle = INK; g.fillRect(-3,0,4,7);
    g.restore();
  }
  g.restore();
}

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
    this._miniatures = new Map();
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
  setTime(hours, season = 'summer', weather = 'clear', light) { this.light=light; this.hour = hours; this.season = season; this.weather = weather; }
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
    this._miniatures.clear();
    this.labels.dispose(); this.canvas.remove(); this.srcCanvas.style.visibility = '';
  }

  // ---------------------------------------------------------------- input
  _attach() {
    this._ls = [];
    const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); this._ls.push([el, ev, fn, o]); };
    const c = this.canvas; let drag = null, tap = null; const ptrs = new Map();
    on(c, 'contextmenu', e => e.preventDefault());
    on(c, 'pointerdown', e => {
      tap = null;
      try { c.setPointerCapture(e.pointerId); } catch (_) { /* */ }
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; drag = { pinch: true, d0: Math.hypot(a.x - b.x, a.y - b.y), dist0: this.goalDist, moved: true }; return; }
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
    const activate = (e, red) => {
      const p = this.pick(e.clientX, e.clientY);
      if (red) this.onRightClick?.(p, e);
      else this.onClick?.(p, e);
      if (p && p.type === 'ground') this._pulse = { x: p.x, y: p.y, t: 0, red };
    };
    const up = e => {
      if (!ptrs.delete(e.pointerId)) return;
      const d = drag; if (!d) return;
      if (d.pinch) { if (!ptrs.size) drag = null; return; }
      drag = null;
      if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= 5) {
        if (d.b === 0) tap = e;
        else if (d.b === 2) activate(e, true);
      }
    };
    on(c, 'pointerup', up); on(c, 'pointercancel', e => { ptrs.delete(e.pointerId); drag = tap = null; });
    // As in CameraRig, a map tap must consume its click before opening a panel.
    on(c, 'click', () => { const e = tap; tap = null; if (e) activate(e, false); });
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
    // Keep the player's standard legible in a crowd at the city gates.
    let player;
    for (const p of this._parties) if (p && !p.hidden) {
      if (p.kind === 'player') player = p;
      else this._drawParty(p, s);
    }
    if (player) this._drawParty(player, s);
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
    const {rise,set,weights}=this.light || {rise:6,set:20};
    const night=clamp(Math.max(rise+1-h,h-set+1)/2,0,1);
    const dusk=Math.max(0,1-Math.min(Math.abs(h-set+.5),Math.abs(h-rise-.5))/1.5);
    const winter=weights?.[3] ?? Number(this.season==='winter');
    const autumn=weights?.[2] ?? Number(this.season==='autumn');
    g.save(); g.globalCompositeOperation = 'multiply';
    if (night > 0) { g.fillStyle = `rgba(70,84,130,${0.55 * night})`; g.fillRect(0, 0, this.width, this.height); }
    if (dusk > 0) { g.fillStyle = `rgba(240,170,110,${0.25 * dusk})`; g.fillRect(0, 0, this.width, this.height); }
    if (winter) { g.globalCompositeOperation = 'screen'; g.fillStyle = `rgba(80,90,110,${.16*winter})`; g.fillRect(0, 0, this.width, this.height); }
    if (autumn) { g.globalCompositeOperation='multiply'; g.fillStyle = `rgba(230,170,110,${.12*autumn})`; g.fillRect(0, 0, this.width, this.height); }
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
  // Cache only the static ink. Raid, hover and siege marks stay live.
  // Fixed source sizes cover every zoom without growing or regenerating
  // the cache while scrolling through the world or changing display scale.
  _miniature(st, r, dye) {
    const village = st.kind === 'village';
    const dome = st.kind === 'town' && (st.culture === 'desert' || st.culture === 'empire');
    const key = (dome ? 'dome' : st.kind) + ':' + dye;
    let icon = this._miniatures.get(key);
    if (!icon) {
      const unit = village ? 11 : st.kind === 'castle' ? 19 : 24;
      icon = document.createElement('canvas');
      icon.width = icon.height = unit * 6;
      const ctx = icon.getContext('2d');
      ctx.translate(unit * 3, unit * 3); ctx.scale(2, 2);
      if (village) hamlet(ctx,unit,dye);
      else citadel(ctx,st,unit,dye);
      if (this._miniatures.size >= 64) this._miniatures.delete(this._miniatures.keys().next().value);
      this._miniatures.set(key,icon);
    }
    this.g.drawImage(icon,-1.5*r,-1.5*r,3*r,3*r);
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
    } else if (r >= 11 && (st.kind === 'town' || st.kind === 'castle')) {
      this._miniature(st,r,col);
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
    } else if (st.kind === 'village' && r >= 7) {
      this._miniature(st,r,col);
      if (st.raided) { g.strokeStyle = '#a0321e'; g.lineWidth = 2; g.beginPath(); g.moveTo(-r, -r); g.lineTo(r, r); g.stroke(); }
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
    const r = partyRadius(p, s);
    g.save(); g.translate(q.x, q.y);
    // pennant on a pole
    const bob = p.moving ? Math.sin(this.time * 8 + (p.id?.length || 1)) * 0.8 : 0;
    const y = -r * 2.2 + bob, dye = p.color || '#7a6a50', detailed = isPlayer || r >= 7;
    g.strokeStyle = '#1e150c'; g.lineWidth = 1.4; g.lineJoin='round';
    g.beginPath(); g.moveTo(0,0); g.lineTo(0,y); g.stroke();
    if (detailed) {
      g.save(); g.translate(0,y); g.scale(r,r); g.lineWidth = 1.25/r;
      shape(g,dye,true,[0,0,.5,-.1,1,.07,1.56,.02,1.16,.42,1.47,.8,.94,.87,.47,.72,0,.86]);
      shape(g,'#ffe8bc65',false,[.14,.1,.47,.02,.79,.15,.48,.15,.37,.69,.14,.71]);
      shape(g,'#21161a66',false,[.83,.1,1.03,.13,1.11,.78,.83,.75]);
      shape(g,isPlayer?'#ffe3a0':PAPER,false,[.27,.39,.48,.17,.72,.4,.48,.61]);
      g.beginPath(); g.arc(0,-.1,.16,0,7); g.fill(); g.stroke();
      g.restore();
    } else shape(g,dye,true,[0,y,r*1.5,y+r*.35,0,y+r*.7]);
    g.fillStyle = isPlayer ? '#e0bd6a' : p.hostile ? '#a33a2a' : '#e8dcbc';
    g.beginPath(); g.arc(0, 0, r * 0.55, 0, 7); g.fill(); g.lineWidth = 1.2; g.stroke();
    if (detailed) {
      g.lineWidth=1; g.strokeStyle='#fff0c4c7';
      g.beginPath(); g.arc(0,0,r*.38,3,5.4); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(0,0,r*.18,0,7); g.fill();
    }
    if (isPlayer || hover) {
      g.beginPath(); g.arc(0, 0, r * 1.2 + Math.sin(this.time * 3) * 1.2, 0, 7);
      g.strokeStyle = '#302116c9'; g.lineWidth = 3.2; g.stroke();
      g.strokeStyle = isPlayer ? '#ffe08a' : '#f0dcaa'; g.lineWidth = 1.6; g.stroke();
    }
    g.restore();
  }
  _atlasKey(s) {
    // In the narrow HUD the portrait moves just above the navigation.
    // Short landscape screens hide it. No DOM measurement in the frame loop.
    const compact = this.width <= 760, portrait = compact && this.height > 480;
    const bottom = this.hudBounds?.bottom ?? this.height - 74;
    const R = compact ? 24 : 34, cx = this.width - (compact ? 44 : 70), cy = bottom - R - 12;
    const bx = compact ? 16 : 24, by = bottom - 21 - (portrait ? 72 : 0);
    let u = 1;
    for (const n of [2,5,10,25,50,100,250,500,1000,2500,5000]) if (n*s < 140) u=n;
    const bw = u*s, paper = Math.max(74,bw);
    return { R,cx,cy,bx,by,u,bw,paper,portrait,bottom };
  }
  _frame(W, H, s) {
    const g = this.g;
    // vignette
    const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(60,40,20,0)'); v.addColorStop(1, 'rgba(60,40,20,.45)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    // compass rose (bottom-right)
    const {cx,cy,R,bx,by,u,bw,paper} = this._atlasKey(s);
    g.save(); g.translate(cx, cy); g.globalAlpha = 0.85;
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 1;
    g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle='#ead7acb8'; g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.8, 0, 7); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - Math.PI / 2, long = i % 2 === 0, l = long ? R * 1.05 : R * 0.6;
      g.fillStyle = i === 0 ? '#8a2a20' : long ? '#3a2a1a' : '#7a6a50';
      g.beginPath(); g.moveTo(Math.cos(a) * l, Math.sin(a) * l); g.lineTo(Math.cos(a + 0.35) * R * 0.18, Math.sin(a + 0.35) * R * 0.18); g.lineTo(0, 0); g.lineTo(Math.cos(a - 0.35) * R * 0.18, Math.sin(a - 0.35) * R * 0.18); g.closePath(); g.fill();
      shape(g,'#ffdea563',false,[0,0,Math.cos(a)*l,Math.sin(a)*l,Math.cos(a+.35)*R*.18,Math.sin(a+.35)*R*.18]);
    }
    g.fillStyle='#c69442'; g.beginPath(); g.arc(0,0,R*.09,0,7); g.fill(); g.stroke();
    g.fillStyle = '#3a2a1a'; g.font = '600 12px "IM Fell English SC", Georgia, serif'; g.textAlign = 'center'; g.fillText(LANG === 'en' ? 'N' : 'K', 0, -R - 6);
    g.restore();
    // scale bar (bottom-left)
    g.save(); g.fillStyle = 'rgba(232,220,188,.85)'; g.fillRect(bx - 8, by - 20, paper + 16, 32);
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 1; g.strokeRect(bx - 8, by - 20, paper + 16, 32);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#e8dcbc' : '#3a2a1a'; g.fillRect(bx + i * bw / 4, by, bw / 4, 5); }
    g.strokeRect(bx, by, bw, 5);
    g.fillStyle = '#3a2a1a'; g.font = '12px "EB Garamond", Georgia, serif'; g.textAlign = 'left';
    g.fillText(T('{n} fersah', { n: u }), bx, by - 6);
    g.restore();
  }
  _labels(s) {
    const items = [], walls = [], rows = []; const hk = this._hover ? String(this._hover.id) : null;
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
      const r = this._settR(st);
      const fortified = st.kind === 'town' || st.kind === 'castle';
      const rise = st.underSiege ? 1.7 : st.yurt ? 1.56 : isH ? 1.5 : fortified ? 1.13 : 1;
      const item = { key: 's:' + st.id, text: st.name || '', cls, sx: p.x, sy: p.y - r * rise - 4, visible: true, z: st.kind === 'town' ? 30 : 20, color: st.ownerColor || null };
      items.push(item);
      if (fortified) walls.push({ x:p.x, y:p.y, r, item });
      // Only check neighbouring rows for labels covering other markers.
      // Distant overview names take precedence over tiny dots.
      if (s > .9) (rows[Math.floor(p.y/48)] ??= []).push({x:p.x,y:p.y,r,item});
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
      // A large moving pennant reaches above the old constant 26px offset.
      // At a city gate put the player's name below both seals, keeping the city visible.
      const r = partyRadius(p, s);
      const above = q.y - Math.max(21, r * 2.46 + 5);
      let sy = above;
      for (const wall of walls) {
        if (Math.abs(wall.x-q.x) > wall.r+34 || Math.abs(wall.y-q.y) > wall.r+25) continue;
        wall.item.sy = Math.min(wall.item.sy,above);
        if (!isP && !isH) continue;
        const below = Math.max(wall.y + wall.r + 27, q.y + r*1.2 + 26);
        if (below < (this.hudBounds?.bottom ?? this.height)) sy = below;
      }
      items.push({ key: 'p:' + p.id, text: p.label || '', size: Number.isFinite(+p.size) ? Math.round(+p.size) : null, cls, sx: q.x, sy, visible: true, z: isP ? 60 : isH ? 50 : p.hostile ? 45 : 25 });
    }
    // declutter: higher-priority labels win, the rest step aside (player and hover always show)
    // Reserve exclusion zones for bottom-right compass rose & bottom-left scale bar
    const {cx,cy,R,bx,by,paper,portrait,bottom} = this._atlasKey(s);
    const placed = [
      { x0:cx-R-5, x1:cx+R+5, y0:cy-R-22, y1:cy+R+5 },
      { x0:bx-12, x1:bx+paper+12, y0:by-25, y1:by+16 },
    ];
    if (portrait) placed.push({x0:0,x1:216,y0:bottom-72,y1:bottom});
    const coversMarker = (it, box) => {
      for(let row=Math.floor((box.y0-26)/48);row<=Math.floor((box.y1+26)/48);row++) {
        if(!rows[row]) continue;
        for(const m of rows[row]) {
          if (m.item!==it && m.x+m.r>box.x0 && m.x-m.r<box.x1 &&
            m.y+m.r*.8>box.y0 && m.y-m.r<box.y1) return true;
        }
      }
      return false;
    };
    for (const it of items.slice().sort((a, b) => b.z - a.z)) {
      const town = it.cls.startsWith('map-label--town');
      const w = it.text.length * (town ? 9 : 7) + (it.size != null ? 44 : it.color ? 34 : town ? 24 : 18), h = town ? 28 : 23;
      const must = it.cls.includes('is-player') || it.cls.includes('is-hover');
      if (must) {
        const inset = Math.min(w/2+3,this.width/2);
        it.sx = clamp(it.sx, inset, this.width-inset);
        it.sy = clamp(it.sy, (this.hudBounds?.top ?? 0)+h, (this.hudBounds?.bottom ?? this.height)-2);
      }
      const r = { x0: it.sx - w / 2, x1: it.sx + w / 2, y0: it.sy - h, y1: it.sy };
      const hit = placed.some(o => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0);
      const occluded = r.x0 < 0 || r.x1 > this.width || r.y0 < (this.hudBounds?.top ?? 0) || r.y1 > (this.hudBounds?.bottom ?? this.height);
      if (!must && (hit || occluded || (s > .9 && coversMarker(it,r)))) { it.visible = false; continue; }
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
