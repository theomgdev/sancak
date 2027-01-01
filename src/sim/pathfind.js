// Coarse-grid A* over the infinite terrain, with a cached speed field.
const CELL = 8;
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
const key = (i, j) => i * 1000003 + j;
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
    return !v || this.banks.has(key(i, j)) ? this.world.speedAt(x, y) : v;
  }
  // Visit every crossed cell. Sampling once per CELL skipped short clips of
  // coastal corners which the much smaller movement steps would then hit.
  clearLine(x0, y0, x1, y1) {
    if (![x0,y0,x1,y1].every(Number.isFinite)) return false;
    if (this.speedAt(x1, y1) < 0.3) return false;
    let i = Math.floor(x0 / CELL), j = Math.floor(y0 / CELL);
    const ex = Math.floor(x1 / CELL), ey = Math.floor(y1 / CELL);
    // A very distant order uses the bounded planner instead of scanning an
    // unbounded straight line (for instance a stale imported destination).
    if (Math.abs(ex-i) + Math.abs(ey-j) > 2048) return false;
    const dx = x1 - x0, dy = y1 - y0, sx = Math.sign(dx), sy = Math.sign(dy);
    const tx = Math.abs(CELL / dx), ty = Math.abs(CELL / dy);
    let u = dx ? ((i + (sx > 0 ? 1 : 0)) * CELL - x0) / dx : Infinity;
    let v = dy ? ((j + (sy > 0 ? 1 : 0)) * CELL - y0) / dy : Infinity;
    while (i !== ex || j !== ey) {
      if (j === ey || (i !== ex && u < v)) { i += sx; u += tx; }
      else { j += sy; v += ty; }
      if (this.cellSpeed(i, j) < 0.3) return false;
    }
    return true;
  }
  // True shoreline for a player's final route and for individual steps.
  // Fords and rivers are passable, unlike open sea.
  passable(x,y) {
    return this.world.passable ? this.world.passable(x,y) : this.world.speedAt(x,y) > 0;
  }
  returningToShore(x,y,wx,wy) {
    return !this.passable(x,y) && Math.hypot(wx-x,wy-y) <= CELL + 1e-6 && this.passable(wx,wy);
  }
  landLine(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1-x0, y1-y0) * 2));
    if (!Number.isFinite(n) || n > 65536) return false;
    for (let i = 1; i <= n; i++) {
      const x = x0 + (x1-x0)*i/n, y = y0 + (y1-y0)*i/n;
      if (!this.passable(x,y)) return false;
    }
    return true;
  }
  find(x0, y0, x1, y1, maxNodes = 9000, player = false) {
    if (![x0,y0,x1,y1].every(Number.isFinite)) return [];
    if (player && !this.passable(x1,y1)) return [];
    // Older saves used the centre of an eight-unit cell for collision. If
    // the party itself is offshore, walk back to the nearest dry footing
    // before routing. Never grant that exception to a party on land.
    if (player && !this.passable(x0,y0)) {
      for (let r = .5; r <= CELL; r += .5) for (const [dx,dy,len] of NB) {
        const x = x0 + dx*r/len, y = y0 + dy*r/len;
        if (!this.passable(x,y)) continue;
        const route = this.find(x,y,x1,y1,maxNodes,true);
        return route.length ? [[x,y], ...route] : [];
      }
      return [];
    }
    const budget = { left: maxNodes };
    if (!player) {
      const pts = this.clearLine(x0,y0,x1,y1) ? [[x1,y1]] : this.search(x0,y0,x1,y1,budget,CELL,false);
      return this.overBridges(x0,y0,pts);
    }
    // One click should plan all the way around a bay. Survey on a wider
    // lattice first, then refine only the legs that actually touch the sea.
    // AI orders retain the smaller, partial search and never pay this cost.
    const long = Math.hypot(x1-x0,y1-y0) > 320;
    const steps = long ? [CELL*3, CELL*4, CELL] : [CELL, CELL*3];
    if (this.clearLine(x0,y0,x1,y1)) steps.unshift(0);
    for (const step of steps) {
      if (budget.left <= 0) break;
      const pts = !step ? [[x1,y1]] :
        this.search(x0,y0,x1,y1,budget,step,true,Math.floor(maxNodes * (step > CELL ? .5 : .35)));
      if (!pts.length) continue;
      const route = [];
      let x = x0, y = y0;
      for (const [u,v] of this.overBridges(x0,y0,pts)) {
        if (this.landLine(x,y,u,v)) route.push([u,v]);
        else {
          const repair = this.search(x,y,u,v,budget,4,true,800);
          if (!repair.length) { route.length = 0; break; }
          route.push(...repair);
        }
        x = u; y = v;
      }
      if (route.length) return route;
    }
    return [];
  }
  search(x0,y0,x1,y1,budget,step,player,limit = budget.left) {
    const fine = step < CELL;
    const sx = Math.floor(x0 / step), sy = Math.floor(y0 / step);
    let gx = Math.floor(x1 / step), gy = Math.floor(y1 / step);
    const center = i => (i + .5) * step;
    // A continental survey need not generate villages and bridges for every
    // candidate cell. Rank by raw relief and use the full field on real legs.
    const survey = step !== CELL && this.world.rawHeight ? new Map() : null;
    const speed = (i,j) => {
      if (step === CELL) return this.cellSpeed(i,j);
      if (!survey) return this.world.speedAt(center(i),center(j));
      const k = key(i,j);
      let s = survey.get(k);
      if (s === undefined) {
        const h = this.world.rawHeight(center(i),center(j));
        s = h < 0 ? 0 : h > 46 ? .35 : h > 32 ? .75 : h < .9 ? .8 : 1;
        survey.set(k,s);
      }
      return s;
    };
    const goalSnapped = !player && (this.world.speedAt(x1, y1) <= 0 || speed(gx, gy) <= 0);
    if (!player && speed(gx, gy) <= 0) { // roaming orders may land in water
      let found = false;
      for (let r = 1; r < 12 && !found; r++) for (let i = -r; i <= r && !found; i++) for (let j = -r; j <= r; j++)
        if (speed(gx + i, gy + j) > 0) { gx += i; gy += j; found = true; break; }
      if (!found) return [];
    }
    const goalPt = goalSnapped ? [center(gx), center(gy)] : [x1, y1];
    if (fine && sx === gx && sy === gy) return this.landLine(x0,y0,x1,y1) ? [goalPt] : [];
    const open = new Heap();
    const g = new Map(), came = new Map();
    const weight = step > CELL ? 2.5 : player ? 1.5 : 1.2;
    const h = (i, j) => Math.hypot(i - gx, j - gy) * weight;
    const closed = new Set();
    g.set(key(sx, sy), 0); open.push([h(sx, sy), sx, sy]);
    let bestK = key(sx, sy), bestH = h(sx, sy);
    while (open.size && limit > 0 && budget.left > 0) {
      limit--; budget.left--;
      const [score, ci, cj] = open.pop();
      const ck = key(ci, cj);
      if (ci === gx && cj === gy) { bestK = ck; break; }
      const gc = g.get(ck);
      const hh = h(ci, cj);
      if (score > gc + hh || closed.has(ck)) continue;
      closed.add(ck);
      if (hh < bestH) { bestH = hh; bestK = ck; }
      for (const [di, dj, c] of NB) {
        const ni = ci + di, nj = cj + dj, nk = key(ni,nj);
        if (closed.has(nk)) continue;
        const end = player && ni === gx && nj === gy;
        const sp = end ? this.world.speedAt(x1,y1) : speed(ni,nj); if (sp <= 0) continue;
        const ng = gc + c / sp;
        if (ng >= (g.get(nk) ?? Infinity)) continue;
        if (!fine && di && dj && speed(ni,cj) <= 0 && speed(ci,nj) <= 0) continue;
        // Two dry cell centres on opposite spits can hide a long inlet.
        // Probe the intervening low ground before accepting a survey edge.
        if (survey && !fine && !end && (ci !== sx || cj !== sy) && (sp < 1 || speed(ci,cj) < 1)) {
          if (this.world.rawHeight(center(ci+di/3),center(cj+dj/3)) < 0 ||
              this.world.rawHeight(center(ni-di/3),center(nj-dj/3)) < 0) continue;
        }
        if (fine) {
          const start = ci === sx && cj === sy;
          if (!this.landLine(start ? x0 : center(ci),start ? y0 : center(cj),end ? x1 : center(ni),end ? y1 : center(nj))) continue;
        }
        g.set(nk, ng); came.set(nk, ck); open.push([ng + h(ni, nj), ni, nj]);
      }
    }
    if (player && bestK !== key(gx, gy)) return [];
    // reconstruct
    const cells = [];
    let k = bestK;
    while (k !== undefined && k !== key(sx, sy)) { cells.push(k); k = came.get(k); }
    cells.reverse();
    if (bestK === key(gx,gy)) cells.pop();
    const pts = cells.map(k => { const i = Math.round(k / 1000003); const j = k - i * 1000003; return [center(i),center(j)]; });
    if (bestK === key(gx, gy)) pts.push(goalPt);
    // string pulling
    const out = []; let cx = x0, cy = y0, i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + Math.floor(180/step));
      while (j > i && !(fine ? this.landLine(cx,cy,...pts[j]) : this.clearLine(cx,cy,...pts[j]))) j--;
      out.push(pts[j]); cx = pts[j][0]; cy = pts[j][1]; i = j + 1;
    }
    return out;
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
        if (w.riverValue?.(x,y) > .044) continue;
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
