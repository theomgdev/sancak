import test from 'node:test';
import assert from 'node:assert/strict';
import { coatCut, drawKaftan } from '../src/scenes/garments.js';
import { figurePose } from '../src/scenes/interior.js';

test('coat hems follow the seat and clear the floor throughout the breathing cycle', () => {
  for (const pose of ['stand', 'sit', 'kneel', 'ground']) for (const robe of [false, true]) {
    for (let seed = 0; seed < 32; seed++) {
      const p = { pose, action: 'idle', phase: .4, speed: 1, sad: !!(seed & 1), merry: true };
      const look = { seed, robe, female: !!(seed & 2) };
      let hem;
      for (let step = 0; step < 240; step += 6) {
        const { Sy, hipY, lean } = figurePose(p, step / 60);
        const cut = coatCut(look, pose, Sy, hipY, lean);
        assert.ok(cut.waist > Sy + 54 && cut.waist < hipY);
        assert.ok(cut.hem > hipY && cut.hem < -2);
        if (pose === 'sit') assert.ok(cut.knee > 32 && cut.hem >= hipY + 10);
        hem ??= cut.hem;
        assert.equal(cut.hem, hem);
      }
    }
  }
});

test('individual folds are seeded and the outer cloth light remains translucent', () => {
  function sample(seed) {
    const curves = [], stops = [];
    let depth = 0;
    const canvas = new Proxy({
      save() { depth++; }, restore() { depth--; assert.ok(depth >= 0); },
      quadraticCurveTo(...args) { curves.push(args); },
      createLinearGradient() { return { addColorStop(_, colour) { stops.push(colour); } }; },
    }, { get: (target, key) => target[key] || (() => {}) });
    drawKaftan(canvas, { pose: 'stand', person: { role: 'commoner' },
      look: { seed, robe: true }, k: { side: 1, rim: 3, glint:'#ffd18a39', ink:'#25121a50' } }, -192, -108, 0);
    assert.equal(depth, 0);
    assert.ok(stops.length > 0);
    for (const colour of stops) {
      const alpha = colour.startsWith('#') ? parseInt(colour.slice(7), 16) / 255
        : Number(colour.match(/,([.\d]+)\)$/)?.[1]);
      assert.ok(alpha <= .24, colour);
    }
    return curves;
  }
  assert.deepEqual(sample(25), sample(25));
  assert.notDeepEqual(sample(25), sample(26));
});
