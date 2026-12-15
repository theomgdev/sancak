import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { World } from '../src/world/worldgen.js';

test('simulation and game draws resume independently, including zero and pre-stream saves', () => {
  const g = new Game(42), sim = new Sim(g);
  for (let i = 0; i < 155; i++) sim.rng.next();
  g.rng.s = 0;
  const save = serialize(g), restored = deserialize(save), replay = new Sim(restored);
  const draw = rng => Array.from({length: 24}, () => rng.next());
  assert.deepEqual(draw(replay.rng), draw(sim.rng));
  assert.deepEqual(draw(restored.rng), draw(g.rng));
  const old = JSON.parse(save);
  delete old.simRng;
  assert.equal(new Sim(deserialize(old)).rng.next(), new Sim(new Game(42)).rng.next());
});

test('high river valleys spread the descent over the foothills', () => {
  const steps = [];
  for (const seed of [1, 7, 4242, 556126989]) {
    const w = new World(seed);
    for (let x = -2600; x < 2600; x += 11) for (let y = -2000; y < 2000; y += 9) {
      if (w.riverValue(x, y) > .03 || w.rawHeight(x, y) < 20) continue;
      const h = w.naturalHeight(x, y);
      steps.push(Math.max(Math.abs(h - w.naturalHeight(x + 1, y)), Math.abs(h - w.naturalHeight(x, y + 1))));
    }
  }
  steps.sort((a,b) => a - b);
  const p99 = steps[Math.floor(.99 * steps.length)];
  assert.ok(steps.length > 1000 && p99 < 2.5, '99th percentile rise per unit ' + p99);
});


test('a fast-changing river field keeps a graded valley and continuous surface on the render grid', () => {
  const w = new World(556126989);
  for (let y = -58; y < 0; y += 2) {
    let wet = 0;
    for (let x = -2210; x < -2140; x += 2) {
      if (w.height(x,y,2) < 0) wet++;
      const h = w.naturalHeight(x,y);
      assert.ok(Math.abs(h - w.naturalHeight(x+1,y)) < 3.2);
    }
    assert.ok(wet, 'dry break at ' + y);
  }
});
