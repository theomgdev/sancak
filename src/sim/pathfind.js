// Coarse-grid A* over the infinite terrain, with a cached speed field.
const CELL = 8;
export class PathFinder {
  constructor(world) { this.world = world; this.cache = new Map(); this.banks = new Set(); this.hcache = new Map(); this.bcache = new Map(); }
  // biome on the same coarse grid, cached
  biomeAt(x, y) {
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), k = ci * 1000003 + cj;
    let v = this.bcache.get(k);
    if (v === undefined) { const X = (ci + 0.5) * CELL, Y = (cj + 0.5) * CELL, h = this.world.height(X, Y); v = h < 0 ? (this.world.isRiver(X, Y) ? 'river' : 'sea') : this.world.biome(X, Y, h); if (this.bcache.size > 400000) this.bcache.clear(); this.bcache.set(k, v); }
    return v;
  }
  // terrain height on the same coarse grid, cached (for slopes)
  heightAt(x, y) {
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), k = ci * 1000003 + cj;
    let v = this.hcache.get(k);
    if (v === undefined) { v = this.world.height((ci + 0.5) * CELL, (cj + 0.5) * CELL); if (this.hcache.size > 400000) this.hcache.clear(); this.hcache.set(k, v); }
    return v;
  }
  // grade along a heading, one grid cell ahead
  gradeAt(x, y, heading) {
    const h0 = this.heightAt(x, y), h1 = this.heightAt(x + Math.cos(heading) * CELL, y + Math.sin(heading) * CELL);
    if (h0 < 0 || h1 < 0) return 0;
    return (h1 - h0) / CELL;
  }
  cellSpeed(ci, cj) {
    if (this._bv !== this.world.bridgeVersion) { this._bv = this.world.bridgeVersion; this.cache.clear(); this.banks.clear(); } // a bridge fell or was mended
    const k = ci * 1000003 + cj;
    let v = this.cache.get(k);
    if (v === undefined) {
      const x = (ci + 0.5) * CELL, y = (cj + 0.5) * CELL;
      v = this.world.speedAt(x, y);
      if (this.cache.size > 400000) { this.cache.clear(); this.banks.clear(); }
      if (this.world.riverValue?.(x, y) < 0.044) this.banks.add(k);
      this.cache.set(k, v);
    }
    return v;
  }
  speedAt(x, y) {
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL);
    const v = this.cellSpeed(i, j);
    // A narrow crossing can share a routing cell with dry ground. Sample
    // movement on the actual deck or river while keeping A* on its cheap grid.
    return this.banks.has(i * 1000003 + j) ? this.world.speedAt(x, y) : v;
  }
  // Straight segment clear of water?
  clearLine(x0, y0, x1, y1) {
    if (this.speedAt(x1, y1) < 0.3) return false;
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / CELL);
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (this.cellSpeed(Math.floor(x / CELL), Math.floor(y / CELL)) < 0.3) return false;
    }
    return true;
  }
  find(x0, y0, x1, y1, maxNodes = 9000) {
    if (this.clearLine(x0, y0, x1, y1)) return this.overBridges(x0, y0, [[x1, y1]]);
    const sx = Math.floor(x0 / CELL), sy = Math.floor(y0 / CELL);
    let gx = Math.floor(x1 / CELL), gy = Math.floor(y1 / CELL);
    let goalSnapped = this.world.speedAt(x1, y1) <= 0 || this.cellSpeed(gx, gy) <= 0;
    if (this.cellSpeed(gx, gy) <= 0) { // goal in water: find nearest land cell
      let found = false;
      for (let r = 1; r < 12 && !found; r++) for (let i = -r; i <= r && !found; i++) for (let j = -r; j <= r; j++)
        if (this.cellSpeed(gx + i, gy + j) > 0) { gx += i; gy += j; found = true; break; }
    }
    const goalPt = goalSnapped ? [(gx + 0.5) * CELL, (gy + 0.5) * CELL] : [x1, y1];
    const key = (i, j) => i * 1000003 + j;
    const open = new Heap();
    const g = new Map(), came = new Map();
    const h = (i, j) => Math.hypot(i - gx, j - gy) * 0.9;
    g.set(key(sx, sy), 0); open.push([h(sx, sy), sx, sy]);
    let n = 0, bestK = key(sx, sy), bestH = h(sx, sy);
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (open.size && n++ < maxNodes) {
      const [score, ci, cj] = open.pop();
      const ck = key(ci, cj);
      if (ci === gx && cj === gy) { bestK = ck; break; }
      const gc = g.get(ck);
      const hh = h(ci, cj);
      // A better route can enqueue the same cell twice. Do not expand
      // superseded entries, but retain the same bounded search horizon.
      if (score > gc + hh) continue;
      if (hh < bestH) { bestH = hh; bestK = ck; }
      for (const [di, dj, c] of NB) {
        const ni = ci + di, nj = cj + dj;
        const sp = this.cellSpeed(ni, nj); if (sp <= 0) continue;
        const nk = key(ni, nj); const ng = gc + c / sp;
        if (ng < (g.get(nk) ?? Infinity)) { g.set(nk, ng); came.set(nk, ck); open.push([ng + h(ni, nj), ni, nj]); }
      }
    }
    // reconstruct
    const cells = [];
    let k = bestK;
    while (k !== undefined && k !== key(sx, sy)) { cells.push(k); k = came.get(k); }
    cells.reverse();
    let pts = cells.map(k => { const i = Math.round(k / 1000003); const j = k - i * 1000003; return [(i + 0.5) * CELL, (j + 0.5) * CELL]; });
    if (bestK === key(gx, gy)) pts.push(goalPt);
    // string pulling
    const out = []; let cx = x0, cy = y0, i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 23);
      while (j > i && !this.clearLine(cx, cy, pts[j][0], pts[j][1])) j--;
      out.push(pts[j]); cx = pts[j][0]; cy = pts[j][1]; i = j + 1;
    }
    const fallback = this.cellSpeed(gx, gy) > 0 ? goalPt : [x0, y0];
    return this.overBridges(x0, y0, out.length ? out : [fallback]);
  }
  // no open water on a straight leg (a bridge deck counts as dry)
  dryLine(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.5);
    for (let k = 1; k <= n; k++) { const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; if (this.world.height(x, y) < 0 && !this.world.bridgeOn(x, y, 1.5)) return false; }
    return true;
  }
  // Where a leg of the path touches a bridge, walk the deck from end to end instead of wading beside it.
  overBridges(x0, y0, pts) {
    const w = this.world; if (!w.bridgeOn) return pts;
    const out = [], used = new Set(); let cx = x0, cy = y0;
    for (const p of pts) {
      const d = Math.hypot(p[0] - cx, p[1] - cy), n = Math.ceil(d / 3);
      for (let k = 1; k <= n; k++) {
        const t = k / n, x = cx + (p[0] - cx) * t, y = cy + (p[1] - cy) * t;
        if (this.biomeAt(x, y) !== 'river' && w.height(x, y) >= 0) continue;
        const b = w.bridgeOn(x, y); if (!b || used.has(b.id)) continue;
        used.add(b.id);
        const nearA = Math.hypot(b.x0 - cx, b.y0 - cy) < Math.hypot(b.x1 - cx, b.y1 - cy);
        // step onto the deck from the bank, unless we are already standing on it
        if (Math.hypot((nearA ? b.x0 : b.x1) - cx, (nearA ? b.y0 : b.y1) - cy) > 0.5) out.push(nearA ? [b.x0, b.y0] : [b.x1, b.y1]);
        const [ex, ey] = nearA ? [b.x1, b.y1] : [b.x0, b.y0], ux = (ex - (nearA ? b.x0 : b.x1)) / b.len, uy = (ey - (nearA ? b.y0 : b.y1)) / b.len;
        out.push([ex, ey]);
        // off the far end, walk on along the road a few steps if cutting the corner would wade the shallows
        if (!this.dryLine(ex, ey, p[0], p[1])) for (const e of [2.5, 5, 8]) {
          const qx = ex + ux * e, qy = ey + uy * e;
          if (w.height(qx, qy) >= 0.2 && this.dryLine(qx, qy, p[0], p[1])) { out.push([qx, qy]); break; }
        }
        break;
      }
      out.push(p); cx = p[0]; cy = p[1];
    }
    return out;
  }
}
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(v) { const a = this.a; a.push(v); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
}
