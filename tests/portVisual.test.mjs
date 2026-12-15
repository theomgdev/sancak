import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSettlementArrays, SettlementLayer } from '../src/render/settlementMeshes.js';
import { AtlasRenderer } from '../src/render/atlasRenderer.js';
import { ATLAS } from '../src/render/textures.js';
import { Scene } from '../src/vendor/three.module.js';

const site = { id: 'k', kind: 'town', x: -47, y: 17, size: .44, culture: 'west' };
function shore(angle) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const x = site.x + 33 * dx, y = site.y + 33 * dy;
  return { x, y, dx, dy, island: { x: x + 63 * dx, y: y + 63 * dy, id: 'S', name: 'Sedef' } };
}

test('the vessel, two-sided sail and island beacon remain at sea level regardless of town height and bearing', () => {
  for (const angle of [0, Math.PI/2, 2.4, 4.23, 5.8]) {
    const h = shore(angle);
    const height = (x,y) => ((h.x-x)*h.dx + (h.y-y)*h.dy) * (.11 + angle*.14);
    const land = buildSettlementArrays(site, height);
    const port = buildSettlementArrays({ ...site, harbour: h }, height);
    const a = port.arrays;
    assert.equal(land.radius, port.radius);
    assert.equal(land.houses, port.houses);
    assert.deepEqual(land.arrays.position, a.position.subarray(0, land.arrays.position.length));
    assert.ok(port.triCount - land.triCount < 3000);
    const mast = port.banners.at(-1), lamp = port.emitters.at(-1);
    assert.ok(Math.abs(mast.y + port.baseY - 4) < .0001);
    assert.ok(Math.abs(lamp.y + port.baseY - 2.85) < .0001);
    assert.ok(Math.hypot(site.x + lamp.x - h.island.x, site.y + lamp.z - h.island.y) < 1.3);
    let front = 0, back = 0, below = 0, island = 0;
    for (let i = land.arrays.count; i < a.count; i++) {
      const x = a.position[3*i] + site.x - h.x, z = a.position[3*i+2] + site.y - h.y;
      const y = a.position[3*i+1] + port.baseY;
      assert.ok(Number.isFinite(x+y+z));
      const u = x*h.dx + z*h.dy, v = z*h.dx - x*h.dy;
      if (u > 15) {
        island++;
        assert.ok(Math.hypot(u-63,v) < 6);
      } else if (v > .75) {
        if (y < 0) below++;
        if (ATLAS.cloth.every((k,j) => Math.abs(a.aRect[4*i+j]-k) < .000001)) {
          assert.ok(y > .95 && y < 3.61);
          if (a.normal[3*i+2]*h.dx - a.normal[3*i]*h.dy > 0) front++;
          else back++;
        }
      }
    }
    assert.ok(front > 50 && front === back && below > 0 && island > 500);
  }
});

test('distant silhouette is cheap, repeatable and invalidated when the island appears', () => {
  const harbour = shore(1.2), town = { ...site, coarse:true };
  const a = buildSettlementArrays(town), b = buildSettlementArrays({ ...town, harbour });
  assert.ok(b.triCount > a.triCount && b.triCount-a.triCount < 260);
  assert.deepEqual(buildSettlementArrays({ ...town, harbour }).arrays, b.arrays);
  const layer = new SettlementLayer(new Scene(), null, null, null);
  const pier = { ...town, harbour: { ...harbour, island: null } };
  assert.equal(layer.setList([pier]).length, 1);
  assert.equal(layer.setList([pier]).length, 0);
  assert.equal(layer.setList([{ ...town, harbour }]).length, 1);
  assert.equal(layer.pickables().length, 3);
  layer.dispose();
});

test('atlas glyphs resolve to their real port and do not overlap when zooming out', () => {
  const atlas = Object.create(AtlasRenderer.prototype), town = { ...site, harbour: shore(0) };
  Object.assign(atlas, { width:1024, height:768, cx:0, cy:0, dist:200, _parties:[], _sett:[town],
    canvas: { getBoundingClientRect: () => ({left:0, top:0}) } });
  const marks = atlas._seaMarks(town);
  assert.equal(marks.length, 2);
  for (const p of marks) assert.equal(atlas.pick(p.x,p.y).id, site.id);
  atlas.dist = 6000;
  assert.equal(atlas._seaMarks(town).length, 1);
});
