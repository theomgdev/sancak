import test from 'node:test';
import assert from 'node:assert/strict';
import { previewAges } from '../src/ui/creator.js';
import { randomFaceForCreator, renderPortrait, setCanvasFactory } from '../src/gfx/portrait.js';
import { CULTURE_IDS } from '../src/data/cultures.js';

test('creator previews stay chronological even at the 38–40 year boundary', () => {
  for (let a = 18; a <= 40; a++) {
    const times = previewAges(a);
    assert.equal(times[0], a);
    assert.equal(times.length, 4);
    assert.ok(times.every((v, i) => Number.isInteger(v) && (i === 0 || v > times[i - 1])));
  }
});

// Record invalid arguments outside the renderer because it can catch drawing errors.
const issues = [];
function instrument(width, height) {
  const canvas = { width, height, depth: 0, calls: 0 };
  const grad = { addColorStop(pos) { if (!(pos >= 0 && pos <= 1)) issues.push('stop'); } };
  const context = new Proxy({
    canvas,
    save() { canvas.depth++; },
    restore() { if (--canvas.depth < 0) issues.push('unbalanced restore'); },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  }, { get(obj, key) {
    if (key in obj) return obj[key];
    return (...args) => {
      canvas.calls++;
      if (args.some(v => v == null || (typeof v === 'number' && !Number.isFinite(v)))) issues.push(key);
      if (key === 'ellipse' && (args[2] < 0 || args[3] < 0)) issues.push(key);
      if (key === 'arc' && args[2] < 0) issues.push(key);
      return grad;
    };
  } });
  canvas.getContext = () => context;
  return canvas;
}
setCanvasFactory(instrument);

test('editing hair cannot return a cached portrait with headwear or change the saved face', () => {
  const g = randomFaceForCreator(2, 'desert', true);
  const original = structuredClone(g);
  const opts = { size: 440, age: 24 };
  const dressed = renderPortrait(g, opts);
  const bare = renderPortrait(g, { ...opts, bareHead: true });
  assert.notEqual(dressed, bare);
  assert.notEqual(dressed.calls, bare.calls, 'the scarf was removed for the hair editor');
  assert.equal(renderPortrait(g, opts), dressed);
  assert.deepEqual(g, original);
});

test('portraits keep balanced transforms and finite drawing coordinates at extreme yaw and ages', () => {
  let i = 0;
  for (const c of CULTURE_IDS) for (const female of [false, true]) for (const age of [1, 19, 40, 88]) {
    const g = randomFaceForCreator(++i, c, female);
    for (const sign of [-1, 1]) {
      const cv = renderPortrait({ ...g, yaw: sign * .35, tilt: sign * .08, faceW: +(sign > 0), faceL: +(sign < 0) },
        { age, size: 200, attire: { tier: i % 7 }, mood: sign < 0 ? 'angry' : 'happy' });
      assert.equal(cv.depth, 0, c + ' ' + age);
      assert.ok(cv.calls > 300, 'portrait completed');
      assert.deepEqual(issues, []);
    }
  }
});
