import { test } from 'node:test';
import assert from 'node:assert';
import { World, CROSSING_SPEED, TOWN_CELL, CASTLE_CELL } from '../src/world/worldgen.js';
import { PathFinder } from '../src/sim/pathfind.js';

// river cells found on a coarse scan, labelled by how they are crossed
function riverCells(w, n = 4000) {
  const out = { bridge: [], ford: [], deep: [] };
  for (let y = -n; y <= n; y += 12) for (let x = -n; x <= n; x += 12) {
    if (w.height(x, y) < 0 && w.isRiver(x, y)) out[w.crossing(x, y)].push([x, y]);
  }
  return out;
}

test('rivers are crossed at bridges, fords or deep water, and speed follows', () => {
  assert.ok(CROSSING_SPEED.bridge > CROSSING_SPEED.ford && CROSSING_SPEED.ford > CROSSING_SPEED.deep && CROSSING_SPEED.deep > 0);
  const w = new World(53), c = riverCells(w);
  assert.ok(c.deep.length > 0 && c.ford.length > 0, 'both deep water and fords exist');
  const total = c.bridge.length + c.ford.length + c.deep.length;
  assert.ok(c.deep.length / total > 0.4, 'most of a river is still deep water');
  for (const kind of ['bridge', 'ford', 'deep']) for (const [x, y] of c[kind].slice(0, 20)) assert.equal(w.speedAt(x, y), CROSSING_SPEED[kind]);
});

test('bridges stand only by towns and castles', () => {
  const w = new World(53), c = riverCells(w, 6000);
  for (const [x, y] of c.bridge.slice(0, 40)) {
    const near = ['town', 'castle'].some(kind => {
      const cell = kind === 'town' ? TOWN_CELL : CASTLE_CELL;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const s = w.siteInCell(kind, Math.floor(x / cell) + i, Math.floor(y / cell) + j);
        if (s && Math.hypot(s.x - x, s.y - y) < 140 && w.bridgeOn(x, y) && w.bridgeOn(x, y).site === s.id) return true;
      }
      return false;
    });
    assert.ok(near, `bridge at ${x},${y} has a town or castle beside it`);
  }
});

test('a path across a river prefers a ford or bridge to swimming', () => {
  const w = new World(53), pf = new PathFinder(w), c = riverCells(w);
  let crossed = 0, viaShallow = 0;
  for (const [x, y] of c.deep.slice(0, 200)) {
    if (crossed >= 12) break;
    // walk off the river on both sides, perpendicular-ish
    let a = null, b = null;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const p = [x - dx * 60, y - dy * 60], q = [x + dx * 60, y + dy * 60];
      if (w.height(...p) >= 0 && w.height(...q) >= 0 && w.speedAt(...p) > 0.3 && w.speedAt(...q) > 0.3) { a = p; b = q; break; }
    }
    if (!a) continue;
    const path = pf.find(a[0], a[1], b[0], b[1]);
    if (!path || !path.length) continue;
    crossed++;
    const pts = [a, ...path.map(p => Array.isArray(p) ? p : [p.x, p.y]), b];
    let swam = false;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 6);
      for (let k = 0; k <= n; k++) { const t = k / Math.max(1, n), px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t; if (w.height(px, py) < 0 && w.isRiver(px, py) && w.crossing(px, py) === 'deep') swam = true; }
    }
    if (!swam) viaShallow++;
  }
  assert.ok(crossed >= 5, `found ${crossed} river crossings to test`);
  assert.ok(viaShallow / crossed >= 0.15, // bridges are single spans now, so fewer crossings find one
    `${viaShallow}/${crossed} crossings avoided deep water`);
});

test('a road past a town crosses its river on the bridge deck, not wading beside it', () => {
  const w = new World(53), pf = new PathFinder(w);
  let tried = 0;
  for (let i = -10; i < 10 && tried < 15; i++) for (let j = -10; j < 10 && tried < 15; j++) for (const k of ['town', 'castle']) {
    const st = w.siteInCell(k, i, j); if (!st) continue; const b = w.siteBridge(st); if (!b) continue;
    assert.ok(b.len > 2 && b.len < 80 && b.rise > 0, 'a sensible span');
    const ux = (b.x1 - b.x0) / b.len, uy = (b.y1 - b.y0) / b.len;
    const a = [b.x0 - ux * 15 + uy * 8, b.y0 - uy * 15 - ux * 8], c = [b.x1 + ux * 15 - uy * 8, b.y1 + uy * 15 + ux * 8];
    if (w.height(...a) < 0.3 || w.height(...c) < 0.3) continue;
    tried++;
    const pts = [a, ...pf.find(a[0], a[1], c[0], c[1])];
    for (let q = 1; q < pts.length; q++) {
      const [x0, y0] = pts[q - 1], [x1, y1] = pts[q], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.5);
      for (let s = 0; s <= n; s++) { const t = s / Math.max(1, n), px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t; if (Math.hypot(px - b.cx, py - b.cy) < b.len / 2 + 3 && w.height(px, py) < 0 && w.isRiver(px, py)) assert.ok(w.bridgeOn(px, py, 1.2), `${st.id}: wet feet at ${px.toFixed(1)},${py.toFixed(1)}`); }
    }
    const mid = w.bridgeDeck(b, b.cx, b.cy); assert.ok(b.style === 'boats' ? mid > 0 && mid < 1 : mid > (b.h0 + b.h1) / 2, 'arches hump over the water, boats ride it');
  }
  assert.ok(tried >= 8, `${tried} bridges walked`);
});
