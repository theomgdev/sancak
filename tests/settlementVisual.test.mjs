import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSettlementArrays, STYLES } from '../src/render/settlementMeshes.js';
import { ATLAS } from '../src/render/textures.js';

function vertices(a, rect, accept) {
  const out = [];
  for (let i = 0; i < a.count; i++) {
    if (rect && !rect.every((v, k) => Math.abs(v - a.aRect[i*4+k]) < 1e-6)) continue;
    if (accept(i)) out.push([...a.position.subarray(3*i, 3*i+3)]);
  }
  return out;
}

test('the outward end of the castle approach meets the hillside, across bearings and cultures', () => {
  for (const culture of Object.keys(STYLES)) for (const size of [0, .65, 1]) {
    const terrain = (x, z) => 12 + .02 * x - .04 * z;
    const { arrays } = buildSettlementArrays({ id: culture + size, kind: 'castle', culture, size }, terrain, 1);
    const deck = vertices(arrays, ATLAS.cobble, i => arrays.normal[3*i+1] > .55);
    const dist = ([x,,z]) => Math.hypot(x,z);
    deck.sort((a,b) => dist(a)-dist(b));
    assert.ok(deck.length >= 4);
    const [x, y, z] = deck.at(-1);
    assert.ok(deck[0][1] > 1 && deck[0][1] < 1.25, 'threshold meets the gate');
    assert.ok(Math.abs(y - terrain(x,z) + 12) < .12, 'road at the foot of the ramp');
    assert.ok(dist(deck.at(-1)) > dist(deck[0]) + 2);
  }
});

test('all four rotating mill sails reach the spindle and turn in the same plane', () => {
  for (const [culture, style] of Object.entries(STYLES)) {
    if (!style.mill) continue;
    const { arrays: a } = buildSettlementArrays({ id: culture, kind: 'village', culture }, () => 12, 1);
    const blades = vertices(a, null, i => a.aAnim[4*i + 2] > .1);
    assert.ok(blades.length >= 32);
    const j = a.aAnim.findIndex((x, i) => i % 4 === 2 && x > .1);
    const [hx, hy, hz] = a.aHub.slice((j-2)/4*3, (j-2)/4*3+3);
    const roots = new Set();
    for (const [x,y,z] of blades) {
      assert.ok(Math.abs(x-hx) < .1);
      if (Math.hypot(y-hy,z-hz) < .09 && Math.abs(x-hx)<.07)
        roots.add(Math.round(2*Math.atan2(z-hz,y-hy)/Math.PI) & 3);
    }
    assert.equal(roots.size, 4, culture);
  }
});
