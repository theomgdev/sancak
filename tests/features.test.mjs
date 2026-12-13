import { test } from 'node:test';
import assert from 'node:assert';
import { World } from '../src/world/worldgen.js';
import { featuresNear, featureAt, FEATURE_KINDS } from '../src/world/features.js';

test('the same seed names the same rivers and ranges, in the right place', () => {
  const a = featuresNear(new World(31), 0, 0, 5000), b = featuresNear(new World(31), 0, 0, 5000);
  assert.ok(a.length > 3);
  assert.deepEqual(a.map(f => f.name), b.map(f => f.name));
  const w = new World(31);
  for (const f of a) {
    assert.ok(FEATURE_KINDS[f.kind].biomes.includes(w.biome(f.x, f.y)), `${f.name} sits on its own ground`);
    assert.ok(f.name.endsWith(FEATURE_KINDS[f.kind].word) && f.legend);
  }
});

test('the frame budget defers unseen cells, and featureAt finds one nearby', () => {
  const w = new World(97);
  const few = featuresNear(w, 20000, 20000, 6000, 0);
  assert.equal(few.length, 0);
  const all = featuresNear(w, 20000, 20000, 6000);
  assert.ok(all.length > 0);
  const f = all[0]; assert.ok(featureAt(w, f.x, f.y));
});
