// Run: node --test tests/riverbank.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world/worldgen.js';

test('a town beside a river stands on a level bank, not astride a gorge', () => {
  let banks = 0;
  for (const seed of [1, 7, 4242, 556126989]) {
    const w = new World(seed);
    for (const s of w.sitesInRect(-1500, -1500, 1500, 1500, ['town'])) {
      for (let r = 3; r <= 13; r += 2.5) for (let k = 0; k < 24; k++) {
        const a = k / 24 * Math.PI * 2, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
        const natural = w.naturalHeight(x, y), carved = w._carved, h = w.height(x, y);
        if (natural <= 0.3 || !carved) { assert.equal(h, natural, 'water and uncarved land are left alone'); continue; }
        if (natural < s.h - 6) banks++;
        assert.ok(h >= s.h - 8, `seed ${seed} ${s.name}: ${h.toFixed(1)} under a town at ${s.h.toFixed(1)}`);
      }
    }
  }
  assert.ok(banks > 50, 'the sample includes river banks that needed levelling: ' + banks);
});

test('levelling does not move any site', () => {
  const a = new World(4242), b = new World(4242);
  b.height(0, 0); // any order of asking gives the same sites
  const key = w => w.sitesInRect(-900, -900, 900, 900).map(s => `${s.id}:${s.x.toFixed(3)},${s.y.toFixed(3)},${s.name}`);
  assert.deepEqual(key(b), key(a));
});

test('rivers leave no sheer walls where they climb into high ground', () => {
  const w = new World(556126989);
  let worst = 0;
  for (let y = -560; y < -390; y += 1) for (let x = 3550, prev = null; x < 3730; x += 1) {
    const h = w.naturalHeight(x, y);
    if (prev !== null) worst = Math.max(worst, Math.abs(h - prev));
    prev = h;
  }
  assert.ok(worst < 14, 'largest one-step jump: ' + worst.toFixed(1));
});
