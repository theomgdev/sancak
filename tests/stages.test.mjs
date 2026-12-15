import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldFrame, fieldMesh } from '../src/scenes/fieldRelief.js';
import { shower, listeningDistance } from '../src/audio/audio.js';

test('relief is seeded, indices fit 16 bits and gameplay lanes stay flat', () => {
  const rect = { x: -360, y: -180, w: 2120, h: 1340 };
  const { xyz, faces, elevation } = fieldMesh(12345, 'hills', rect);
  assert.deepEqual(xyz, fieldMesh(12345, 'hills', rect).xyz);
  assert.ok(xyz.length / 3 < 65536);
  assert.equal(faces.at(-2), xyz.length / 3 - 1);
  assert.ok(faces.every(i => 3 * i < xyz.length));
  let highest = 0;
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i], y = xyz[i+1], z = xyz[i+2];
    if (x >= 85 && x <= 1315 && y >= 120 && y <= 800) assert.equal(Math.abs(z), 0);
    highest = Math.max(highest, z);
  }
  assert.ok(highest > 60);
  for (let i = 0; i <= 320; i++) assert.equal(Math.abs(elevation(rect.x + rect.w*i/320, rect.y+rect.h)), 0);
  for (let i = 0; i < xyz.length; i+= 3*97) {
    assert.ok(Math.abs(elevation(xyz[i],xyz[i+1]) - xyz[i+2]) < .02);
  }
});

test('camera follows active formations without chasing a routed detachment', () => {
  const ranks = [300, 600].map(ay => ({ ax: 710, ay, w: 140, d: 42 }));
  const get = () => fieldFrame(ranks, 1600, 900, .6);
  const a = get();
  assert.equal(a.x, 710);
  assert.ok(a.z > 1.8 && a.z <= 3.6);
  ranks.push({ ax: -100, ay: -100, routing: true });
  assert.deepEqual(get(), a);
  ranks[1].ay -= 200;
  assert.ok(get().z > a.z);
  for (const v of ranks) v.gone = true;
  assert.equal(get(), null);
});

test('rain relents even at a fixed hour, shelter and music do not depend on zoom', () => {
  for (let start = 0; start < 150; start++) {
    const samples = Array.from({ length: 45 }, (_, i) => shower(start + i * .5));
    assert.ok(Math.min(...samples) < .16 && Math.max(...samples) > .57);
    assert.ok(samples.every(n => n > 0 && n <= 1));
  }
  for (const k of ['hall', 'battle', 'market', 'tavern', null]) assert.equal(listeningDistance(880, k), 1);
  assert.equal(listeningDistance(160, 'map'), 1);
  assert.ok(listeningDistance(32, 'map') > 1);
  assert.ok(listeningDistance(880, 'map') < .5);
  assert.equal(listeningDistance(NaN, 'map'), 1);
});
