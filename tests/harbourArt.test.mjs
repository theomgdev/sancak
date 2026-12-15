import test from 'node:test';
import assert from 'node:assert/strict';
import { harbourArt } from '../src/gfx/harbour.js';
import { setLang } from '../src/i18n/index.js';

// Hash drawing operations rather than pixels, which differ across font and
// raster backends. Exercise geometry, clipping, layout, captions and variants.
function paint(options, width = 1100) {
  const oldDocument = globalThis.document, oldWidth = globalThis.innerWidth;
  let depth = 0, signature = 7;
  const captions = [];
  const trace = (...args) => {
    for (const arg of args) {
      if (typeof arg === 'number' && !Number.isFinite(arg)) throw Error('Invalid canvas coordinate');
      for (const ch of String(arg)) signature = Math.imul(signature ^ ch.charCodeAt(0), 16777619);
    }
  };
  const gradient = (...args) => {
    trace(...args);
    return { addColorStop(fraction, col) {
      assert.ok(fraction >= 0 && fraction <= 1);
      assert.match(col, /^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
      trace(fraction, col);
    } };
  };
  const c = new Proxy({
    createLinearGradient: gradient, createRadialGradient: gradient,
    save() { depth++; }, restore() { assert.ok(depth > 0); depth--; },
    measureText: text => ({ width: text.length * 8 }),
    fillText(text, x, y) {
      assert.ok(x > 0 && x + text.length * 8 < 900 && y > 0 && y < 236);
      captions.push(text);
    },
  }, { get: (obj, key) => obj[key] || ((...args) => trace(key, ...args)) });
  globalThis.innerWidth = width;
  globalThis.document = { createElement(tag) {
    assert.equal(tag, 'canvas');
    return { style: {}, getContext: () => c, setAttribute(k, v) { this[k] = v; } };
  } };
  try {
    const canvas = harbourArt(options);
    assert.equal(depth, 0);
    assert.equal(canvas.width, 1800);
    assert.equal(canvas.height, 472);
    assert.equal(canvas.style.width, '100%');
    return { signature, captions, label: canvas['aria-label'] };
  } finally {
    if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument;
    if (oldWidth === undefined) delete globalThis.innerWidth; else globalThis.innerWidth = oldWidth;
  }
}

test('harbour engraving is reproducible and responds to port, weather, daylight, island and vessel', () => {
  const params = { seed: 13, hour: 11, weather: 'clear', ship: 'cog' };
  const first = paint(params);
  assert.deepEqual(first, paint(params));
  assert.deepEqual(first.captions, ['Latin yelken', 'Pruva', 'Kıç kasarası']);
  for (const change of [{ seed: 11 }, { weather: 'storm' }, { weather: 'fog' }, { hour: 20 },
    { island: true }, { ship: 'skiff' }, { ship: null }]) {
    assert.notEqual(first.signature, paint({ ...params, ...change }).signature);
  }
});

test('English captions identify owned vessels, narrow screens retain an accessible description', () => {
  setLang('en');
  try {
    const params = { seed: 'harbour', hour: 17, island: true, ship: 'skiff' };
    const wide = paint(params), narrow = paint(params, 390);
    assert.deepEqual(wide.captions, ['Lateen sail', 'Bow']);
    assert.deepEqual(narrow.captions, []);
    assert.equal(wide.label, narrow.label);
    assert.match(narrow.label, /Fishing island.*Skiff/);
    assert.deepEqual(paint({ ship: null }).captions, []);
  } finally { setLang('tr'); }
});
