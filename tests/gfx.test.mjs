// Run: node --test tests/gfx.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/rng.js';
import { CULTURE_IDS } from '../src/data/cultures.js';
import * as P from '../src/gfx/portrait.js';
import * as H from '../src/gfx/heraldry.js';

// Minimal no-op Canvas 2D stand-in that counts calls (node has no canvas).
let calls = 0;
function mockCanvas(w, h) {
  const grad = { addColorStop() { calls++; } };
  const ctx = new Proxy({
    canvas: null, globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => ({}),
    createImageData: (W, H2) => ({ width: W, height: H2, data: new Uint8ClampedArray(W * H2 * 4) }),
    getImageData: (x, y, W, H2) => ({ width: W, height: H2, data: new Uint8ClampedArray(W * H2 * 4) }),
    measureText: () => ({ width: 10 }), isPointInPath: () => false,
  }, {
    get(t, k) { if (k in t) return t[k]; return () => { calls++; }; },
    set(t, k, v) { t[k] = v; return true; },
  });
  const c = { width: w, height: h, getContext: () => ctx, toDataURL: () => 'data:image/png;base64,AAAA' };
  ctx.canvas = c;
  return c;
}
P.setCanvasFactory(mockCanvas);
H.setCanvasFactory(mockCanvas);

const NUM = ['faceW', 'faceL', 'jaw', 'chin', 'eyeSize', 'noseLen', 'mouthW', 'skin', 'browThick'];

test('makeGenes is deterministic and culture-aware', () => {
  for (const c of CULTURE_IDS) for (const f of [false, true]) {
    const a = P.makeGenes(new RNG(42), { culture: c, female: f }), b = P.makeGenes(new RNG(42), { culture: c, female: f });
    assert.deepEqual(a, b);
    assert.equal(a.culture, c); assert.equal(a.sex, f ? 'f' : 'm');
    for (const k of NUM) assert.ok(Number.isFinite(a[k]), k);
    assert.deepEqual(JSON.parse(JSON.stringify(a)), a, 'genes are plain JSON');
  }
  const x = P.makeGenes(new RNG(1), { culture: 'west' }), y = P.makeGenes(new RNG(2), { culture: 'west' });
  assert.notDeepEqual(x, y);
});

test('genes vary a lot across seeds', () => {
  const keys = new Set();
  for (let i = 0; i < 100; i++) { const g = P.makeGenes(new RNG(i), { culture: 'steppe', female: i % 2 === 0 }); keys.add([g.hairStyle, g.beard, g.eyeColor, g.hairColor].join('|')); }
  assert.ok(keys.size > 60, 'distinct looks: ' + keys.size);
});

test('inheritGenes blends parents and is deterministic', () => {
  const mom = P.makeGenes(new RNG(10), { culture: 'north', female: true });
  const dad = P.makeGenes(new RNG(11), { culture: 'north', female: false });
  const k1 = P.inheritGenes(new RNG(5), mom, dad, false), k2 = P.inheritGenes(new RNG(5), mom, dad, false);
  assert.deepEqual(k1, k2);
  assert.equal(k1.sex, 'm');
  // children land near the parents on average (blend + small mutation)
  let near = 0, total = 0;
  for (let i = 0; i < 60; i++) {
    const k = P.inheritGenes(new RNG(100 + i), mom, dad, i % 2 === 0);
    for (const key of ['faceW', 'noseLen', 'eyeSize', 'skin']) {
      const lo = Math.min(mom[key], dad[key]), hi = Math.max(mom[key], dad[key]), pad = 0.15 + (hi - lo) * 0.25;
      total++; if (k[key] >= lo - pad && k[key] <= hi + pad) near++;
    }
  }
  assert.ok(near / total > 0.85, 'blend rate ' + near / total);
  // survives missing parents
  assert.ok(P.inheritGenes(new RNG(1), null, dad, true).sex === 'f');
});

test('randomFaceForCreator is deterministic', () => {
  assert.deepEqual(P.randomFaceForCreator(7, 'desert', true), P.randomFaceForCreator(7, 'desert', true));
  assert.notDeepEqual(P.randomFaceForCreator(7, 'desert', true), P.randomFaceForCreator(8, 'desert', true));
});

test('renderPortrait draws and caches', () => {
  const g = P.makeGenes(new RNG(3), { culture: 'empire', female: false });
  for (const age of [5, 15, 30, 60, 85]) for (const tier of [0, 3, 6]) {
    calls = 0;
    const cv = P.renderPortrait(g, { age, size: 64, attire: { tier, ruler: tier === 6 }, mood: 'happy', frame: age > 50 ? 'shield' : 'round', dead: age === 85 });
    assert.ok(cv && cv.width > 0);
    assert.ok(calls > 50, 'drew something');
  }
  const a = P.renderPortrait(g, { age: 30, size: 96 }), b = P.renderPortrait(g, { age: 30, size: 96 });
  assert.equal(a, b, 'cache hit returns same canvas');
  assert.notEqual(a, P.renderPortrait(g, { age: 31, size: 96 }));
  assert.match(P.portraitDataURL(g, { age: 30, size: 96 }), /^data:image/);
});

test('makeBanner: deterministic, varied, tincture rule mostly respected', () => {
  assert.deepEqual(H.makeBanner(new RNG(9), { culture: 'west' }), H.makeBanner(new RNG(9), { culture: 'west' }));
  const keys = new Set(), charges = new Set(), divs = new Set();
  let ok = 0;
  const N = 200;
  for (let i = 0; i < N; i++) {
    const s = H.makeBanner(new RNG(1000 + i), { culture: CULTURE_IDS[i % CULTURE_IDS.length] });
    keys.add(H.bannerKey(s)); charges.add(s.charge); divs.add(s.division);
    if (H.tinctureRuleOK(s)) ok++;
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  }
  assert.ok(keys.size >= 190, 'distinct banners ' + keys.size);
  assert.ok(charges.size >= 20, 'charge variety ' + charges.size);
  assert.ok(divs.size >= 12, 'division variety ' + divs.size);
  assert.ok(ok / N >= 0.9, 'tincture rule rate ' + ok / N);
});

test('culture flavour: steppe favours tamgas, empire favours double eagle', () => {
  const count = (c, pred) => { let n = 0; for (let i = 0; i < 150; i++) if (pred(H.makeBanner(new RNG(i), { culture: c }).charge)) n++; return n; };
  assert.ok(count('steppe', (x) => x.startsWith('tamga')) > count('west', (x) => x.startsWith('tamga')) + 20);
  assert.ok(count('empire', (x) => x === 'eagle2') > 15);
});

test('heraldry helpers', () => {
  assert.ok(H.CHARGE_IDS.length >= 24);
  assert.ok(H.BANNER_OPTIONS.divisions.length >= 15 && H.BANNER_OPTIONS.charges.length >= 25 && H.BANNER_OPTIONS.tinctures.length >= 8);
  const s = H.makeBanner(new RNG(4), { culture: 'north', colors: ['#7a1f1f', '#b8903e'] });
  assert.equal(s.field, '#7a1f1f');
  const c = H.bannerColors(s);
  assert.match(c.primary, /^#[0-9a-f]{6}$/i); assert.match(c.secondary, /^#[0-9a-f]{6}$/i);
  const m = H.mutateBanner(s, 'charge', 'wolf');
  assert.equal(m.charge, 'wolf'); assert.notEqual(s.charge === 'wolf' ? null : s.charge, 'wolf');
  assert.equal(H.mutateBanner(s, 'charge', 'nonsense').charge, s.charge);
  assert.equal(H.mutateBanner(s, 'division', 'quarterly').division, 'quarterly');
  assert.notEqual(H.bannerKey(s), H.bannerKey(H.mutateBanner(s, 'field', 'azure')));
  // garbage in, sane out
  assert.equal(typeof H.bannerKey({}), 'string');
});

test('render functions draw and cache with every charge and division', () => {
  for (const id of H.CHARGE_IDS) {
    calls = 0;
    const cv = H.renderShield({ field: 'gules', charge: id, chargeT: 'or' }, 64);
    assert.ok(cv.width === 64 && calls > 20, id);
  }
  for (const d of H.BANNER_OPTIONS.divisions) {
    const s = { field: 'azure', field2: 'argent', division: d.id, charge: 'lion', chargeT: 'or', arrange: 'single' };
    assert.ok(H.renderShield(s, 48)); assert.ok(H.renderBanner(s, 96, 64)); assert.ok(H.renderBanner({ ...s, swallow: true }, 64, 96)); assert.ok(H.renderPennant(s, 96, 24));
  }
  const s = H.makeBanner(new RNG(77), { culture: 'steppe' });
  assert.equal(H.renderShield(s, 80), H.renderShield(s, 80));
  assert.equal(H.renderBanner(s, 128, 80), H.renderBanner(s, 128, 80));
});
